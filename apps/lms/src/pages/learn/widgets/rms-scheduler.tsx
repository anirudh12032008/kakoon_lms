import { useState } from "react";
import { Frame, Readouts } from "./kit";

/** Rate-monotonic scheduling: utilisation bound, response-time analysis and a pre-emptive timeline. Used in a5. */

export interface Task { name: string; c: number; t: number }

/** Liu and Layland bound n(2^(1/n) - 1). */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export const llBound = (n: number) => n * (2 ** (1 / n) - 1);

/** Task indices in rate-monotonic priority order (shortest period first; ties keep list order). */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export const rmOrder = (tasks: Task[]) => tasks.map((_, i) => i).sort((a, b) => tasks[a].t - tasks[b].t || a - b);

/** Exact response times (D = T), tasks given highest priority first; null when R exceeds T. Same as the lesson's Python. */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export function responseTimes(prio: Task[]): (number | null)[] {
  return prio.map(({ c, t }, i) => {
    const hp = prio.slice(0, i);
    let r = c + hp.reduce((s, j) => s + j.c, 0), next: number;
    for (;;) {
      next = c + hp.reduce((s, j) => s + Math.ceil(r / j.t) * j.c, 0);
      if (next === r || next > t) break;
      r = next;
    }
    return next <= t ? next : null;
  });
}

/**
 * Pre-emptive fixed-priority simulation in 1 ms ticks, all tasks released at t = 0.
 * A job still unfinished at its next release is a missed deadline; it keeps running late.
 */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export function simulate(prio: Task[], window: number) {
  const rem = prio.map(() => 0);
  const runs: [number, number, number][] = []; // [task, start, end]
  const misses: [number, number][] = [];       // [task, time]
  for (let now = 0; now <= window; now++) {
    prio.forEach((p, i) => {
      if (now % p.t !== 0) return;
      if (rem[i] > 0) misses.push([i, now]);
      if (now < window) rem[i] += p.c;
    });
    if (now === window) break;
    const k = rem.findIndex((x) => x > 0);
    if (k < 0) continue;
    rem[k]--;
    const last = runs[runs.length - 1];
    if (last && last[0] === k && last[2] === now) last[2] = now + 1; else runs.push([k, now, now + 1]);
  }
  return { runs, misses };
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const MAX_WINDOW = 200;

const PRESETS: { label: string; tasks: Task[] }[] = [
  { label: "Exact-test example (U 0.85)", tasks: [{ name: "τ1", c: 3, t: 10 }, { name: "τ2", c: 5, t: 20 }, { name: "τ3", c: 12, t: 40 }] },
  { label: "Data logger (U 0.65)", tasks: [{ name: "control", c: 2, t: 10 }, { name: "filter", c: 4, t: 20 }, { name: "logger", c: 10, t: 40 }] },
  { label: "Logger doubled (U 0.90)", tasks: [{ name: "control", c: 2, t: 10 }, { name: "filter", c: 4, t: 20 }, { name: "logger", c: 20, t: 40 }] },
  { label: "Misses (U 0.97)", tasks: [{ name: "A", c: 2, t: 5 }, { name: "B", c: 4, t: 7 }] },
];

const clampInt = (v: string, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(Number(v) || lo)));

export default function RmsScheduler() {
  const [tasks, setTasks] = useState<Task[]>(PRESETS[0].tasks);
  const edit = (i: number, patch: Partial<Task>) => setTasks(tasks.map((t, k) => (k === i ? { ...t, ...patch } : t)));

  const order = rmOrder(tasks), prio = order.map((i) => tasks[i]);
  const u = tasks.reduce((s, t) => s + t.c / t.t, 0), bound = llBound(tasks.length);
  const resp = responseTimes(prio);
  const hyper = prio.reduce((l, p) => (l * p.t) / gcd(l, p.t), 1);
  const win = Math.min(hyper, MAX_WINDOW);
  const { runs, misses } = simulate(prio, win);
  const allMet = resp.every((r) => r !== null);

  // Gantt geometry
  const W = 560, L = 72, R = 10, rowH = 30, top = 8, H = top + prio.length * rowH + 26;
  const fx = (v: number) => L + (v / win) * (W - L - R);
  const tickStep = [1, 2, 5, 10, 20, 25, 50].find((s) => win / s <= 10) ?? 50;
  const colour = ["var(--k-primary-text)", "var(--k-success)", "var(--k-warning)", "var(--k-error)"];

  const inputCls = "min-h-9 w-full rounded-md border border-subtle bg-raised px-2 font-mono text-[13px] text-body";

  return (
    <Frame title="Rate-monotonic scheduler"
      note="Defaults are the deep section's set (3, 10), (5, 20), (12, 40): U = 0.85 is above the 0.780 bound, yet the response times are 3, 8 and 34 ms, all within deadline. Load the miss preset, or raise a WCET, and find the first late job on the timeline.">
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button key={p.label} type="button" onClick={() => setTasks(p.tasks)}
            className="min-h-9 rounded-md border border-subtle px-3 text-[13px] font-semibold text-body hover:bg-hover">{p.label}</button>
        ))}
      </div>
      <div className="space-y-2">
        {tasks.map((t, i) => (
          <div key={i} className="grid grid-cols-[1fr_4.5rem_4.5rem_auto] items-end gap-2">
            <label className="text-[12px] text-sub">Name
              <input className={inputCls} value={t.name} maxLength={10} onChange={(e) => edit(i, { name: e.target.value })} />
            </label>
            <label className="text-[12px] text-sub">C (ms)
              <input className={inputCls} type="number" min={1} max={100} value={t.c} onChange={(e) => edit(i, { c: clampInt(e.target.value, 1, 100) })} />
            </label>
            <label className="text-[12px] text-sub">T = D (ms)
              <input className={inputCls} type="number" min={1} max={100} value={t.t} onChange={(e) => edit(i, { t: clampInt(e.target.value, 1, 100) })} />
            </label>
            <button type="button" disabled={tasks.length === 1} onClick={() => setTasks(tasks.filter((_, k) => k !== i))}
              aria-label={`Remove ${t.name || `task ${i + 1}`}`}
              className="min-h-9 rounded-md border border-subtle px-2 text-[13px] text-sub hover:bg-hover disabled:opacity-40">Remove</button>
          </div>
        ))}
        {tasks.length < 4 && (
          <button type="button" onClick={() => setTasks([...tasks, { name: `τ${tasks.length + 1}`, c: 1, t: 50 }])}
            className="min-h-9 rounded-md border border-subtle px-3 text-[13px] font-semibold text-body hover:bg-hover">Add task</button>
        )}
      </div>

      <Readouts items={[
        { label: "Utilisation U = Σ C/T", value: u.toFixed(3), tone: u > 1 ? "bad" : undefined },
        { label: `Liu and Layland bound, n = ${tasks.length}`, value: bound.toFixed(3) },
        { label: "Bound test", value: u <= bound ? "passes: schedulable" : u <= 1 ? "inconclusive" : "U > 1: impossible", tone: u <= bound ? "ok" : u <= 1 ? "warn" : "bad" },
        { label: "Exact test (response times)", value: allMet ? "all deadlines met" : "deadline missed", tone: allMet ? "ok" : "bad" },
      ]} />

      <div className="overflow-x-auto">
        <table className="w-full text-left text-[13px]">
          <caption className="mb-1 text-left text-sub">Rate-monotonic priorities, highest first</caption>
          <thead><tr className="border-b border-subtle"><th className="py-1 pr-2">Priority</th><th className="pr-2">Task</th><th className="pr-2">C</th><th className="pr-2">T = D</th><th className="pr-2">U</th><th>Worst response R</th></tr></thead>
          <tbody className="font-mono">
            {prio.map((p, k) => (
              <tr key={order[k]} className="border-b border-subtle">
                <td className="py-1 pr-2">{prio.length - k}{k === 0 ? " (top)" : ""}</td>
                <td className="pr-2 font-sans">{p.name}</td>
                <td className="pr-2">{p.c}</td>
                <td className="pr-2">{p.t}</td>
                <td className="pr-2">{(p.c / p.t).toFixed(3)}</td>
                <td className={resp[k] === null ? "text-error-c" : "text-success-c"}>{resp[k] === null ? `> ${p.t}: misses` : `${resp[k]} ms: met`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <figure>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full text-sub" role="img"
          aria-label={`Timeline of ${win} ms from a simultaneous release. ${misses.length ? `${misses.length} missed deadline(s): ${misses.map(([i, at]) => `${prio[i].name} at ${at} ms`).join(", ")}` : "No missed deadlines."}`}>
          <g fontSize="11" fill="currentColor">
            {Array.from({ length: Math.floor(win / tickStep) + 1 }, (_, k) => k * tickStep).map((v) => (
              <g key={v}>
                <line x1={fx(v)} x2={fx(v)} y1={top} y2={H - 22} stroke="var(--k-border)" />
                <text x={fx(v)} y={H - 8} textAnchor="middle">{v}</text>
              </g>
            ))}
            {prio.map((p, i) => {
              const y = top + i * rowH;
              return (
                <g key={i}>
                  <text x={L - 6} y={y + rowH / 2 + 4} textAnchor="end" className="text-body" fill="currentColor">{p.name}</text>
                  {Array.from({ length: Math.floor(win / p.t) + 1 }, (_, k) => k * p.t).map((rt) => (
                    <path key={rt} d={`M${fx(rt)} ${y + rowH - 4} v-8 l-3 3 m3 -3 l3 3`} stroke="currentColor" fill="none" />
                  ))}
                </g>
              );
            })}
          </g>
          {runs.map(([i, a, b], k) => (
            <rect key={k} x={fx(a)} y={top + i * rowH + 6} width={Math.max(1, fx(b) - fx(a))} height={rowH - 14} rx={2}
              fill={colour[i % colour.length]} opacity={0.85} />
          ))}
          {misses.map(([i, at], k) => (
            <g key={k} fontSize="12" fontWeight="bold" fill="var(--k-error)">
              <text x={fx(at)} y={top + i * rowH + 12} textAnchor="middle">✗</text>
            </g>
          ))}
        </svg>
        <figcaption className="mt-1 text-[12px] text-sub">
          {win === hyper ? `One hyperperiod, ${hyper} ms` : `First ${win} ms (hyperperiod ${hyper} ms)`}. Bars are execution, arrows are releases, ✗ marks a job still unfinished at its deadline.
          {misses.length > 0 && <span className="text-error-c"> Missed: {misses.map(([i, at]) => `${prio[i].name} at ${at} ms`).join(", ")}.</span>}
        </figcaption>
      </figure>
    </Frame>
  );
}
