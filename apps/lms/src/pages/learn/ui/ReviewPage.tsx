import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, CircleCheck, CircleX } from "lucide-react";
import { DashboardHeader } from "@/pages/courses/ui/DashboardHeader";
import { APP_NAME } from "@/shared/config/brand";
import { useAuth } from "@/shared/auth/AuthContext";
import { CURRICULUM, LESSON_ORDER, findLesson, useLearnProgress, type Lesson, type ModuleContent, type QuizItem } from "../model/curriculum";
import { INTERVALS, MAX_BOX, daysUntil, localDay, type Card } from "../model/leitner";
import { dueIds, qHash, qid, useQuizHistory } from "../model/quizHistory";
import { Rich } from "./Rich";

// Same chunks the lesson page loads, so nothing is downloaded twice.
const CONTENT = import.meta.glob<{ default: ModuleContent }>("../content/*.ts");

const DUE_SIZE = 15;
const MIXED_SIZE = 10;
const PASS_MARK = 70;

interface Q { id: string; lessonId: string; item: QuizItem; /** Display order of the options, shuffled once per session. */ order: number[] }
interface Session { kind: "due" | "test" | "mixed"; title: string; moduleId?: string; qs: Q[] }
interface Move { from?: Card; to: Card }
interface Result { session: Session; picks: Record<number, number>; moves: Record<number, Move>; at: Date }

function shuffle<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const toQ = (lessonId: string, index: number, item: QuizItem): Q =>
  ({ id: qid(lessonId, index), lessonId, item, order: shuffle(item.options.map((_, k) => k)) });

async function loadLessons(lessonIds: string[]): Promise<Map<string, Lesson>> {
  const mods = [...new Set(lessonIds.map((id) => findLesson(id)?.mod.id))].filter((m) => m && CONTENT[`../content/${m}.ts`]);
  const loaded = await Promise.all(mods.map((m) => CONTENT[`../content/${m}.ts`]().then((x) => x.default)));
  return new Map(loaded.flatMap((m) => Object.entries(m)));
}

/** Save one answer and report where the card went. */
function record(userId: string, q: Q, correct: boolean): Move {
  const hash = qHash(q.item.q);
  const old = useQuizHistory.getState().byUser[userId]?.q[q.id];
  useQuizHistory.getState().answer(userId, q.id, hash, correct);
  const now = useQuizHistory.getState().byUser[userId].q[q.id];
  return { from: old?.h === hash ? { box: old.b, due: old.d } : undefined, to: { box: now.b, due: now.d } };
}

const inDays = (n: number) => (n <= 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const lessonTitle = (lessonId: string) => findLesson(lessonId)?.meta.title ?? "Lesson";

function moveText(m: Move, correct: boolean, at: Date): string {
  const when = inDays(daysUntil(m.to.due, at));
  if (!correct) return `${m.from && m.from.box > 1 ? "Back to box 1" : "In box 1"}, returns ${when}.`;
  if (!m.from || m.from.box !== m.to.box) return `Box ${m.from?.box ?? 1} to box ${m.to.box}, returns ${when}.`;
  return m.from.due === m.to.due ? `Stays in box ${m.to.box}: it was not due yet, returns ${when}.` : `Stays in box ${m.to.box}, the top box, returns ${when}.`;
}

const BTN = "inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50";
const BTN_PRIMARY = `${BTN} bg-brand-gradient text-on-primary hover:opacity-90`;
const BTN_PLAIN = `${BTN} border border-[var(--k-border-strong)] bg-panel text-body hover:bg-hover`;
const CARD = "rounded-lg border border-subtle bg-panel p-5";

function LessonLink({ lessonId }: { lessonId: string }) {
  return (
    <Link to={`/learn/${lessonId}`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary-c hover:underline">
      Lesson: {lessonTitle(lessonId)} <span className="font-normal text-sub">(opens in a new tab)</span>
    </Link>
  );
}

// ── One question at a time ──────────────────────────────────────────────────
function Runner({ session, userId, onFinish, onLeave }: { session: Session; userId: string; onFinish: (r: Result) => void; onLeave: () => void }) {
  const exam = session.kind === "test"; // exam style: answers can change, nothing is marked until the end
  const name = useId();
  const [pos, setPos] = useState(0);
  const [picks, setPicks] = useState<Record<number, number>>({});
  const [moves, setMoves] = useState<Record<number, Move>>({});
  const [startedAt] = useState(() => new Date());
  const headRef = useRef<HTMLHeadingElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const total = session.qs.length;
  const q = session.qs[pos];
  const pick = picks[pos];
  const locked = !exam && pick !== undefined;
  const right = pick === q.item.answer;
  const last = pos === total - 1;
  const answered = Object.keys(picks).length;

  const choose = (j: number) => {
    if (locked) return;
    if (!exam) {
      const move = record(userId, q, j === q.item.answer);
      setMoves((m) => ({ ...m, [pos]: move }));
    }
    setPicks((p) => ({ ...p, [pos]: j }));
  };

  const finish = () => {
    let all = moves;
    if (exam) {
      all = {};
      session.qs.forEach((item, i) => { if (picks[i] !== undefined) all[i] = record(userId, item, picks[i] === item.item.answer); });
    }
    onFinish({ session, picks, moves: all, at: new Date() });
  };

  // Number keys choose an option, in the order shown.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement;
      if (el.tagName === "SELECT" || el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && (el as HTMLInputElement).type !== "radio")) return;
      const k = Number(e.key) - 1;
      if (Number.isInteger(k) && k >= 0 && k < q.order.length) choose(q.order[k]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => { headRef.current?.focus(); }, [pos]);
  // Locked radios drop focus, so hand it to the next step.
  useEffect(() => { if (locked) nextRef.current?.focus(); }, [locked]);

  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-[13px] font-semibold text-sub">
        <p>{session.title}</p>
        <p>Question {pos + 1} of {total}</p>
      </div>
      <div aria-hidden="true" className="mt-2 h-1.5 overflow-hidden rounded-full bg-hover">
        <div className="h-full rounded-full bg-brand-gradient transition-[width]" style={{ width: `${((pos + (locked ? 1 : 0)) / total) * 100}%` }} />
      </div>

      <fieldset key={pos} className="mt-6 min-w-0">
        <legend className="w-full">
          <h2 ref={headRef} tabIndex={-1} className="text-lg font-semibold leading-snug text-body"><Rich text={q.item.q} /></h2>
        </legend>
        <div className="mt-3 space-y-1.5">
          {q.order.map((j, k) => {
            const chosen = pick === j;
            const isAnswer = j === q.item.answer;
            const tone = locked
              ? isAnswer ? "border-[var(--k-success-text)] bg-raised" : chosen ? "border-[var(--k-error-text)] bg-raised" : "border-subtle"
              : chosen ? "cursor-pointer border-[var(--k-primary-text)] bg-raised" : "cursor-pointer border-subtle hover:bg-hover";
            return (
              <label key={j} className={`flex min-h-11 items-center gap-3 rounded-md border px-3 py-2 text-sm text-body ${tone}`}>
                <input type="radio" name={name} checked={chosen} disabled={locked} onChange={() => choose(j)} className="radio radio-sm shrink-0" />
                <span aria-hidden="true" className="shrink-0 font-mono text-xs text-sub">{k + 1}</span>
                <span className="min-w-0 flex-1 break-words"><Rich text={q.item.options[j]} /></span>
                {locked && isAnswer && <CircleCheck className="h-4 w-4 shrink-0 text-success-c" aria-label="Right answer" />}
                {locked && chosen && !isAnswer && <CircleX className="h-4 w-4 shrink-0 text-error-c" aria-label="Your answer" />}
              </label>
            );
          })}
        </div>
      </fieldset>

      <div role="status" className="mt-3 min-h-5 space-y-1.5 text-sm leading-relaxed text-body">
        {locked && (
          <>
            <p>
              <strong className={`font-semibold ${right ? "text-success-c" : "text-error-c"}`}>{right ? "Correct. " : "Not quite. "}</strong>
              {!right && <>The right answer: <Rich text={q.item.options[q.item.answer]} /></>}
            </p>
            <p><Rich text={q.item.why} /></p>
            <p className="text-[13px] text-sub">{moveText(moves[pos], right, startedAt)}</p>
          </>
        )}
      </div>
      {locked && <LessonLink lessonId={q.lessonId} />}

      <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-subtle pt-5">
        {exam && <button onClick={() => setPos(pos - 1)} disabled={pos === 0} className={BTN_PLAIN}><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back</button>}
        {last
          ? <button ref={nextRef} onClick={finish} disabled={!exam && !locked} className={BTN_PRIMARY}>{exam ? "Finish and mark" : "See results"}</button>
          : <button ref={nextRef} onClick={() => setPos(pos + 1)} disabled={!exam && !locked} className={BTN_PRIMARY}>Next <ArrowRight className="h-4 w-4" aria-hidden="true" /></button>}
        {exam
          ? <button onClick={onLeave} className={`${BTN} text-sub hover:text-body`}>Leave without marking</button>
          : answered > 0 && !last && <button onClick={finish} className={`${BTN} text-sub hover:text-body`}>Stop here</button>}
      </div>
      <p className="mt-3 text-[13px] text-sub">
        {exam && last && answered < total ? `${plural(total - answered, "question")} not answered yet. You can go back, or finish as it is. ` : ""}
        No timer. Keys 1 to {q.order.length} choose an answer.
      </p>
    </div>
  );
}

// ── End screen ──────────────────────────────────────────────────────────────
function Summary({ result, best, onAgain, onMenu }: { result: Result; best?: number; onAgain: () => void; onMenu: () => void }) {
  const { session, picks, moves, at } = result;
  const headRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { headRef.current?.focus(); }, []);
  const exam = session.kind === "test";
  const rows = session.qs.map((q, i) => ({ q, i, pick: picks[i], ok: picks[i] === q.item.answer })).filter((r) => exam || r.pick !== undefined);
  const right = rows.filter((r) => r.ok).length;
  const percent = rows.length ? Math.round((right / rows.length) * 100) : 0;
  const up = rows.filter((r) => r.ok && moves[r.i] && moves[r.i].from?.box !== moves[r.i].to.box).length;
  const byLesson = [...new Set(rows.map((r) => r.q.lessonId))].map((id) => ({ id, rows: rows.filter((r) => r.q.lessonId === id) }));

  return (
    <div className="mt-4">
      <p className="text-[13px] font-semibold text-sub">{session.title}</p>
      <h2 ref={headRef} tabIndex={-1} className="mt-1 font-display text-3xl font-semibold text-body">
        {exam ? `${percent}%` : `${right} of ${rows.length} correct`}
      </h2>

      {exam ? (
        <div className="mt-2 space-y-1 text-[15px] leading-relaxed text-sub">
          <p>{right} of {rows.length} correct. The pass mark is {PASS_MARK}%.{best !== undefined && ` Your best so far: ${best}%.`}</p>
          <p className="font-semibold text-body">
            {percent >= PASS_MARK ? "Passed. Well done." : "Not at the pass mark yet. The lessons below show what to read again; take the test again whenever you like."}
          </p>
          {right < rows.length && <p>Questions you missed will show up under Due today from tomorrow.</p>}
        </div>
      ) : (
        <p className="mt-2 text-[15px] leading-relaxed text-sub">
          {[up && `${plural(up, "question")} moved to a later box`, rows.length - right && `${plural(rows.length - right, "question")} will come back tomorrow`]
            .filter(Boolean).join(", ") || "No box changes this time"}.
        </p>
      )}

      {exam ? (
        <ol className="mt-6 space-y-4">
          {byLesson.map(({ id, rows: mine }) => {
            const wrong = mine.filter((r) => !r.ok);
            return (
              <li key={id} className={CARD}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <LessonLink lessonId={id} />
                  <span className="text-[13px] font-semibold text-sub">{mine.length - wrong.length} of {mine.length} correct</span>
                </div>
                {wrong.length > 0 && (
                  <ul className="mt-2 space-y-4 border-t border-subtle pt-4 text-sm leading-relaxed text-sub">
                    {wrong.map(({ q, i, pick }) => (
                      <li key={i}>
                        <p className="font-semibold text-body"><Rich text={q.item.q} /></p>
                        <p className="mt-1"><span className="font-semibold text-error-c">Your answer: </span>{pick === undefined ? "not answered" : <Rich text={q.item.options[pick]} />}</p>
                        <p><span className="font-semibold text-success-c">Right answer: </span><Rich text={q.item.options[q.item.answer]} /></p>
                        <p className="mt-1"><Rich text={q.item.why} /></p>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ol>
      ) : (
        <ol className="mt-6 divide-y divide-[var(--k-border)] border-y border-subtle">
          {rows.map(({ q, i, ok }) => (
            <li key={i} className="flex gap-3 py-3 text-sm leading-relaxed">
              {ok ? <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-success-c" aria-label="Correct" /> : <CircleX className="mt-0.5 h-4 w-4 shrink-0 text-error-c" aria-label="Not correct" />}
              <div className="min-w-0">
                <p className="font-medium text-body"><Rich text={q.item.q} /></p>
                <p className="text-[13px] text-sub">{moveText(moves[i], ok, at)}</p>
                {!ok && <LessonLink lessonId={q.lessonId} />}
              </div>
            </li>
          ))}
        </ol>
      )}

      <div className="mt-6 flex flex-wrap gap-3">
        <button onClick={onMenu} className={BTN_PRIMARY}>Back to review</button>
        {session.kind !== "due" && <button onClick={onAgain} className={BTN_PLAIN}>{exam ? "Take the test again" : "Another mixed set"}</button>}
      </div>
    </div>
  );
}

// ── Review page ─────────────────────────────────────────────────────────────
const TESTABLE = CURRICULUM.map((t) => ({ tier: t, modules: t.modules.filter((m) => m.lessons?.length) })).filter((t) => t.modules.length);

export default function ReviewPage() {
  const { user } = useAuth();
  const userId = user?.id ?? "guest";
  const mine = useQuizHistory((s) => s.byUser[userId]);
  const doneList = useLearnProgress((s) => s.byUser[userId]);
  const done = useMemo(() => new Set(doneList ?? []), [doneList]);
  const [now] = useState(() => new Date());
  const [session, setSession] = useState<Session | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [testChoice, setTestChoice] = useState("");
  const [mixChoice, setMixChoice] = useState("");
  const [lastBuild, setLastBuild] = useState<(() => Promise<Session | string>) | null>(null);
  const ids = useId();

  useEffect(() => { document.title = `Review · ${APP_NAME}`; }, []);

  const entries = Object.values(mine?.q ?? {});
  const due = dueIds(mine, localDay(now)).length;
  const nextDue = entries.reduce<string | null>((min, e) => (min === null || e.d < min ? e.d : min), null);
  const boxes = INTERVALS.map((_, b) => entries.filter((e) => e.b === b + 1).length);
  const doneCount = LESSON_ORDER.filter((l) => done.has(l.id)).length;

  const isComplete = (lessons: { id: string }[]) => lessons.every((l) => done.has(l.id));
  const allModules = TESTABLE.flatMap((t) => t.modules);
  // Suggest a finished module that has no test score yet.
  const testId = testChoice || (allModules.find((m) => isComplete(m.lessons!) && mine?.tests[m.id] === undefined) ?? allModules.find((m) => isComplete(m.lessons!)) ?? allModules[0])?.id || "";
  const mixId = mixChoice || (doneCount > 0 ? "done" : CURRICULUM[0].id);

  const start = async (build: () => Promise<Session | string>) => {
    setBusy(true);
    setError("");
    try {
      const built = await build();
      if (typeof built === "string") setError(built);
      else { setLastBuild(() => build); setResult(null); setSession(built); }
    } catch {
      setError("The questions could not be loaded. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const buildDue = async (): Promise<Session | string> => {
    const history = useQuizHistory.getState().byUser[userId];
    const dueNow = dueIds(history, localDay(new Date()));
    const lessons = await loadLessons(dueNow.map((id) => id.slice(0, id.lastIndexOf(":"))));
    const qs: Q[] = [];
    const stale: string[] = [];
    for (const id of dueNow) {
      const cut = id.lastIndexOf(":");
      const index = Number(id.slice(cut + 1));
      const item = lessons.get(id.slice(0, cut))?.quiz[index];
      // A question that was removed or rewritten leaves review instead of being asked under old history.
      if (!item || qHash(item.q) !== history.q[id].h) stale.push(id);
      else if (qs.length < DUE_SIZE) qs.push(toQ(id.slice(0, cut), index, item));
    }
    useQuizHistory.getState().prune(userId, stale);
    return qs.length ? { kind: "due", title: "Due today", qs: shuffle(qs) } : "Nothing is due right now.";
  };

  const buildTest = async (): Promise<Session | string> => {
    const mod = allModules.find((m) => m.id === testId);
    if (!mod) return "Choose a module first.";
    const lessons = await loadLessons(mod.lessons!.map((l) => l.id));
    const qs = shuffle(mod.lessons!.flatMap((l) => (lessons.get(l.id)?.quiz ?? []).map((item, i) => toQ(l.id, i, item))));
    return qs.length ? { kind: "test", title: `Module test: ${mod.title}`, moduleId: mod.id, qs } : "This module has no questions yet.";
  };

  const buildMixed = async (): Promise<Session | string> => {
    const pool = mixId === "done"
      ? LESSON_ORDER.filter((l) => done.has(l.id))
      : CURRICULUM.find((t) => t.id === mixId)?.modules.flatMap((m) => m.lessons ?? []) ?? [];
    const chosen = shuffle(pool).slice(0, MIXED_SIZE);
    const lessons = await loadLessons(chosen.map((l) => l.id));
    const qs = shuffle(chosen.flatMap((l) => (lessons.get(l.id)?.quiz ?? []).map((item, i) => toQ(l.id, i, item)))).slice(0, MIXED_SIZE);
    return qs.length ? { kind: "mixed", title: "Mixed practice", qs } : "Complete a lesson first, or choose a tier to draw questions from.";
  };

  const finish = (r: Result) => {
    if (r.session.moduleId) {
      const right = r.session.qs.filter((q, i) => r.picks[i] === q.item.answer).length;
      useQuizHistory.getState().setBest(userId, r.session.moduleId, Math.round((right / r.session.qs.length) * 100));
    }
    setSession(null);
    setResult(r);
  };

  const menu = () => { setSession(null); setResult(null); };

  return (
    <div className="h-full overflow-y-auto bg-page">
      <DashboardHeader />
      <main id="main" className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <Link to="/learn" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-sub hover:text-body">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Study plan
        </Link>

        {session ? (
          <Runner key={session.title + session.qs[0].id} session={session} userId={userId} onFinish={finish} onLeave={menu} />
        ) : result ? (
          <Summary result={result} best={result.session.moduleId ? mine?.tests[result.session.moduleId] : undefined}
            onAgain={() => lastBuild && start(lastBuild)} onMenu={menu} />
        ) : (
          <>
            <h1 className="mt-2 font-display text-4xl font-semibold text-body">Review</h1>
            <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-sub">
              Every quiz question you answer in a lesson comes back here a few times, further apart each time you get it right. There is no timer and nothing to lose: go at your own pace.
            </p>
            <p role="alert" className="mt-3 min-h-5 text-sm font-semibold text-error-c">{error}</p>

            <div className="mt-2 space-y-4">
              <section aria-labelledby={`${ids}-due`} className={CARD}>
                <h2 id={`${ids}-due`} className="text-lg font-semibold text-body">Due today</h2>
                <p className="mt-1 text-sm leading-relaxed text-sub">
                  {entries.length === 0
                    ? "Nothing here yet. Answer the quiz at the end of any lesson and its questions will come back for review."
                    : due > 0
                      ? `${plural(due, "question")} due.${due > DUE_SIZE ? ` One session is ${DUE_SIZE} questions; the rest wait for the next one.` : ""}`
                      : `Nothing due today. The next review is ${inDays(daysUntil(nextDue!, now))}.`}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-sub">
                  A wrong answer returns the next day. A right answer moves up a box and returns after {INTERVALS.slice(1).join(", ")} days.
                </p>
                {entries.length > 0 && (
                  <p className="mt-2 text-[13px] font-semibold text-sub">
                    {boxes.map((n, b) => `Box ${b + 1}: ${n}`).join(" · ")}<span className="sr-only"> (box {MAX_BOX} is the longest gap)</span>
                  </p>
                )}
                <button onClick={() => start(buildDue)} disabled={busy || due === 0} className={`${BTN_PRIMARY} mt-4`}>
                  {due > 0 ? `Review ${Math.min(due, DUE_SIZE)} now` : "Nothing due"}
                </button>
              </section>

              <section aria-labelledby={`${ids}-test`} className={CARD}>
                <h2 id={`${ids}-test`} className="text-lg font-semibold text-body">Module test</h2>
                <p className="mt-1 text-sm leading-relaxed text-sub">
                  All the questions of one module, shuffled. Nothing is marked until you finish, then you get a breakdown by lesson. The pass mark is {PASS_MARK}% and your best score is kept.
                </p>
                <div className="mt-4 flex flex-wrap items-end gap-3">
                  <label className="flex min-w-0 flex-1 basis-60 flex-col gap-1 text-sm font-semibold text-body">
                    Module
                    <select value={testId} onChange={(e) => setTestChoice(e.target.value)} className="select min-h-11 w-full text-sm font-semibold">
                      {TESTABLE.map(({ tier, modules }) => (
                        <optgroup key={tier.id} label={tier.title}>
                          {modules.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.title}{isComplete(m.lessons!) ? " (completed)" : ""}{mine?.tests[m.id] !== undefined ? `, best ${mine.tests[m.id]}%` : ""}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </label>
                  <button onClick={() => start(buildTest)} disabled={busy} className={BTN_PRIMARY}>Start test</button>
                </div>
              </section>

              <section aria-labelledby={`${ids}-mix`} className={CARD}>
                <h2 id={`${ids}-mix`} className="text-lg font-semibold text-body">Mixed practice</h2>
                <p className="mt-1 text-sm leading-relaxed text-sub">
                  {MIXED_SIZE} questions picked at random, with the explanation after each one.
                </p>
                <div className="mt-4 flex flex-wrap items-end gap-3">
                  <label className="flex min-w-0 flex-1 basis-60 flex-col gap-1 text-sm font-semibold text-body">
                    Questions from
                    <select value={mixId} onChange={(e) => setMixChoice(e.target.value)} className="select min-h-11 w-full text-sm font-semibold">
                      <option value="done" disabled={doneCount === 0}>Lessons I have completed ({doneCount})</option>
                      {TESTABLE.map(({ tier }) => <option key={tier.id} value={tier.id}>{tier.title}</option>)}
                    </select>
                  </label>
                  <button onClick={() => start(buildMixed)} disabled={busy} className={BTN_PRIMARY}>Start practice</button>
                </div>
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
