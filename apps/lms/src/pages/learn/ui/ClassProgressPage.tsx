import { useEffect, useId, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowLeft, ArrowUp, Download, Search } from "lucide-react";
import { APP_NAME } from "@/shared/config/brand";
import { api, apiErrorMessage } from "@/shared/api/client";
import { useAuth } from "@/shared/auth/AuthContext";
import { DashboardHeader } from "@/pages/courses/ui/DashboardHeader";
import { CURRICULUM } from "../model/curriculum";

/** GET /progress/class */
interface ClassStudent {
  id: string;
  name: string;
  email: string;
  completed: string[];
  lastActive: string | null;
}

const TIERS = CURRICULUM.map((t) => ({
  id: t.id,
  label: t.title.split(":")[0],
  lessonIds: t.modules.flatMap((m) => (m.lessons ?? []).map((l) => l.id)),
}));
const TOTAL_LESSONS = TIERS.reduce((n, t) => n + t.lessonIds.length, 0);
const MODULES = CURRICULUM.flatMap((t) =>
  t.modules
    .filter((m) => m.lessons?.length)
    .map((m) => ({ id: m.id, title: m.title, tier: t.title.split(":")[0], lessonIds: m.lessons!.map((l) => l.id) }))
);
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

type SortKey = "name" | "progress" | "last";
type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; students: ClassStudent[]; loadedAt: number };

const formatDate = (ms: number) =>
  ms ? new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "Never";

/** Quotes a CSV cell and defuses spreadsheet formulas (names are user input). */
function csvCell(value: string | number) {
  const text = String(value);
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
}

function Bar({ value, max }: { value: number; max: number }) {
  return (
    <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-hover">
      <div className="h-full rounded-full bg-brand-gradient" style={{ width: `${max ? (value / max) * 100 : 0}%` }} />
    </div>
  );
}

function Card({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="rounded-lg border border-subtle bg-panel p-5">
      <dt className="text-[13px] font-semibold text-sub">{label}</dt>
      <dd className="mt-1 font-display text-3xl font-semibold text-body">{value}</dd>
      <dd className="mt-1 text-[13px] text-sub">{note}</dd>
    </div>
  );
}

function ClassProgress() {
  const searchId = useId();
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "name", dir: 1 });

  useEffect(() => {
    let cancelled = false;
    api
      .get<{ students: ClassStudent[] }>("/progress/class")
      .then(({ data }) => {
        if (!cancelled) setState({ status: "ready", students: data.students ?? [], loadedAt: Date.now() });
      })
      .catch((err) => {
        if (!cancelled) setState({ status: "error", message: apiErrorMessage(err, "The class list could not be loaded.") });
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const students = state.status === "ready" ? state.students : null;

  const rows = useMemo(
    () =>
      (students ?? []).map((s) => {
        const done = new Set(s.completed);
        const tiers = TIERS.map((t) => t.lessonIds.filter((id) => done.has(id)).length);
        return { ...s, done, tiers, total: tiers.reduce((a, b) => a + b, 0), last: s.lastActive ? Date.parse(s.lastActive) || 0 : 0 };
      }),
    [students]
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? rows.filter((r) => r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q)) : [...rows];
    const byName = (a: (typeof rows)[number], b: (typeof rows)[number]) => a.name.localeCompare(b.name);
    return list.sort((a, b) => {
      const diff = sort.key === "progress" ? a.total - b.total : sort.key === "last" ? a.last - b.last : byName(a, b);
      return diff * sort.dir || byName(a, b);
    });
  }, [rows, query, sort]);

  const modules = useMemo(
    () =>
      MODULES.map((m) => {
        const counts = rows.map((r) => m.lessonIds.filter((id) => r.done.has(id)).length);
        return { ...m, started: counts.filter((c) => c > 0).length, finished: counts.filter((c) => c === m.lessonIds.length).length };
      }),
    [rows]
  );

  if (state.status === "loading") return <p role="status" className="mt-8 text-sub">Loading class progress...</p>;

  if (state.status === "error") {
    return (
      <div role="alert" className="mt-8 rounded-lg border border-subtle bg-panel p-6">
        <h2 className="text-lg font-semibold text-body">Class progress is not available right now</h2>
        <p className="mt-2 text-[15px] text-sub">{state.message}</p>
        <button
          type="button"
          onClick={() => { setState({ status: "loading" }); setAttempt((n) => n + 1); }}
          className="mt-4 inline-flex min-h-11 items-center rounded-md border border-subtle px-4 text-sm font-semibold text-body hover:bg-hover"
        >
          Try again
        </button>
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="mt-8 rounded-lg border border-subtle bg-panel p-6">
        <h2 className="text-lg font-semibold text-body">No students yet</h2>
        <p className="mt-2 text-[15px] text-sub">Students appear here once they create an account. Their lessons show up as they finish them.</p>
      </div>
    );
  }

  const average = rows.reduce((n, r) => n + r.total, 0) / rows.length;
  const activeThisWeek = rows.filter((r) => r.last > state.loadedAt - WEEK_MS).length;
  const notStarted = rows.filter((r) => r.total === 0).length;

  const exportCsv = () => {
    const head = ["Name", "Email", ...TIERS.map((t) => `${t.label} (of ${t.lessonIds.length})`), `Total (of ${TOTAL_LESSONS})`, "Last active"];
    const lines = visible.map((r) => [r.name, r.email, ...r.tiers, r.total, r.last ? new Date(r.last).toISOString() : "Never"]);
    const csv = [head, ...lines].map((line) => line.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["﻿", csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "class-progress.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const sortHeader = (key: SortKey, label: string) => {
    const active = sort.key === key;
    const Icon = active && sort.dir === -1 ? ArrowDown : ArrowUp;
    return (
      <th scope="col" aria-sort={active ? (sort.dir === 1 ? "ascending" : "descending") : "none"} className="px-4 py-1 font-semibold">
        <button
          type="button"
          // Names start A to Z; progress and activity start with the highest first.
          onClick={() => setSort({ key, dir: active ? (sort.dir === 1 ? -1 : 1) : key === "name" ? 1 : -1 })}
          className="inline-flex min-h-11 items-center gap-1 font-semibold hover:text-body"
        >
          {label}
          <Icon className={`h-3.5 w-3.5 ${active ? "" : "opacity-0"}`} aria-hidden="true" />
        </button>
      </th>
    );
  };

  return (
    <>
      <dl className="mt-8 grid gap-4 sm:grid-cols-3">
        <Card label="Students" value={String(rows.length)} note={`${notStarted} not started yet`} />
        <Card label="Average lessons done" value={average.toFixed(1)} note={`of ${TOTAL_LESSONS} lessons`} />
        <Card label="Active this week" value={String(activeThisWeek)} note="students who finished a lesson in the last 7 days" />
      </dl>

      <section aria-labelledby="students-heading" className="mt-10">
        <h2 id="students-heading" className="text-xl font-semibold text-body">Students</h2>
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-1 basis-64">
            <label htmlFor={searchId} className="text-sm font-semibold text-body">Search students</label>
            <div className="relative mt-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-sub" aria-hidden="true" />
              <input
                id={searchId} type="search" value={query} autoComplete="off" placeholder="Name or email"
                onChange={(e) => setQuery(e.target.value)}
                className="input min-h-11 w-full border-subtle bg-panel pl-9 text-[15px] text-body placeholder:text-hint"
              />
            </div>
          </div>
          <button
            type="button" onClick={exportCsv} disabled={visible.length === 0}
            className="inline-flex min-h-11 items-center gap-2 rounded-md border border-subtle px-4 text-sm font-semibold text-body hover:bg-hover disabled:opacity-50"
          >
            <Download className="h-4 w-4" aria-hidden="true" /> Export CSV
          </button>
        </div>
        <p role="status" className="mt-3 text-[13px] text-sub">
          Showing {visible.length} of {rows.length} students
        </p>

        <div className="mt-2 overflow-x-auto rounded-md border border-subtle bg-panel">
          <table className="w-full min-w-[44rem] text-left text-sm">
            <caption className="sr-only">Lessons completed by each student, per tier</caption>
            <thead className="bg-raised text-[13px] text-sub">
              <tr>
                {sortHeader("name", "Student")}
                {TIERS.map((t) => <th key={t.id} scope="col" className="px-4 py-1 font-semibold">{t.label}</th>)}
                {sortHeader("progress", "Total")}
                {sortHeader("last", "Last active")}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--k-border)] text-body">
              {visible.map((r) => (
                <tr key={r.id}>
                  <th scope="row" className="max-w-56 px-4 py-2.5 font-normal">
                    <div className="truncate font-semibold">{r.name}</div>
                    <div className="truncate text-[13px] text-sub">{r.email}</div>
                  </th>
                  {TIERS.map((t, i) => (
                    <td key={t.id} className="px-4 py-2.5">
                      <div className="font-mono text-[13px]">{r.tiers[i]}/{t.lessonIds.length}</div>
                      <div className="mt-1 w-20"><Bar value={r.tiers[i]} max={t.lessonIds.length} /></div>
                    </td>
                  ))}
                  <td className="px-4 py-2.5 font-mono text-[13px] font-semibold">{r.total}/{TOTAL_LESSONS}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-sub">{formatDate(r.last)}</td>
                </tr>
              ))}
              {visible.length === 0 && (
                <tr><td colSpan={TIERS.length + 3} className="px-4 py-6 text-center text-sub">No student matches that search.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="modules-heading" className="mt-12">
        <h2 id="modules-heading" className="text-xl font-semibold text-body">Where the class is</h2>
        <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-sub">
          For each module: how many students have started it and how many have finished every lesson. A module that many started and few finished is where the class is stuck.
        </p>
        <div className="mt-4 overflow-x-auto rounded-md border border-subtle bg-panel">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <caption className="sr-only">Students who started and finished each module</caption>
            <thead className="bg-raised text-[13px] text-sub">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">Module</th>
                <th scope="col" className="px-4 py-3 font-semibold">Tier</th>
                <th scope="col" className="px-4 py-3 font-semibold">Started</th>
                <th scope="col" className="px-4 py-3 font-semibold">Finished</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--k-border)] text-body">
              {modules.map((m) => (
                <tr key={m.id}>
                  <th scope="row" className="px-4 py-2.5 font-normal">
                    <span className="mr-2 font-mono text-[13px] uppercase text-sub">{m.id}</span>{m.title}
                  </th>
                  <td className="px-4 py-2.5 text-sub">{m.tier}</td>
                  <td className="px-4 py-2.5 font-mono text-[13px]">{m.started}</td>
                  <td className="px-4 py-2.5">
                    <div className="font-mono text-[13px]">{m.finished} of {rows.length}</div>
                    <div className="mt-1 w-32"><Bar value={m.finished} max={rows.length} /></div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

export default function ClassProgressPage() {
  const { user } = useAuth();
  useEffect(() => { document.title = `Class progress · ${APP_NAME}`; }, []);
  return (
    <div className="h-full overflow-y-auto bg-page">
      <DashboardHeader />
      <main id="main" className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <Link to="/learn" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-sub hover:text-body">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Study plan
        </Link>
        <h1 className="mt-2 font-display text-4xl font-semibold text-body">Class progress</h1>
        {user?.role === "admin" ? (
          <>
            <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-sub">
              Lessons each student has marked as done, synced from their devices when they are signed in and online.
            </p>
            <ClassProgress />
          </>
        ) : (
          <div className="mt-8 rounded-lg border border-subtle bg-panel p-6">
            <h2 className="text-lg font-semibold text-body">This page is for instructors</h2>
            <p className="mt-2 text-[15px] text-sub">It shows how the whole class is doing. Your own progress is on the study plan.</p>
          </div>
        )}
      </main>
    </div>
  );
}
