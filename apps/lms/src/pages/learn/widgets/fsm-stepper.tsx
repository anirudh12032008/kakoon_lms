import { useEffect, useState } from "react";
import { Choice, Frame, Readouts } from "./kit";

/**
 * The i6 exit-project traffic junction, stepped by hand. step() is a direct port of the
 * sketch's step() and enter(): same states, durations, 250 ms EV_TICK and request latch.
 */

export type St = "MAIN_GREEN" | "MAIN_YELLOW" | "ALL_RED_1" | "PED_WALK" | "PED_FLASH" | "ALL_RED_2" | "SIDE_GREEN" | "SIDE_YELLOW" | "ALL_RED_3";
type Head = "red" | "yellow" | "green";
const INFO: Record<St, { ms: number; main: Head; side: Head; ped: "walk" | "wait" | "flash" }> = {
  MAIN_GREEN: { ms: 20000, main: "green", side: "red", ped: "wait" },
  MAIN_YELLOW: { ms: 3000, main: "yellow", side: "red", ped: "wait" },
  ALL_RED_1: { ms: 1000, main: "red", side: "red", ped: "wait" },
  PED_WALK: { ms: 8000, main: "red", side: "red", ped: "walk" },
  PED_FLASH: { ms: 4000, main: "red", side: "red", ped: "flash" },
  ALL_RED_2: { ms: 1000, main: "red", side: "red", ped: "wait" },
  SIDE_GREEN: { ms: 8000, main: "red", side: "green", ped: "wait" },
  SIDE_YELLOW: { ms: 3000, main: "red", side: "yellow", ped: "wait" },
  ALL_RED_3: { ms: 1000, main: "red", side: "red", ped: "wait" },
};
export const MAIN_MIN = 10000;
export const TICK_MS = 250;

export interface Transition { from: St; to: St; at: number; why: string }
export interface Sim { now: number; state: St; enteredAt: number; requested: boolean; flashOn: boolean; log: Transition[] }

/** Power-up: enter(ALL_RED_3) at t = 0, as main() does. */
// eslint-disable-next-line react-refresh/only-export-components -- pure state machine exported for a self-check
export function boot(): Sim {
  return { now: 0, state: "ALL_RED_3", enteredAt: 0, requested: false, flashOn: false, log: [] };
}

/** One event: "tick" advances time by 250 ms then runs step(EV_TICK); "request" runs step(EV_REQUEST) now. */
// eslint-disable-next-line react-refresh/only-export-components -- pure state machine exported for a self-check
export function step(s: Sim, e: "tick" | "request"): Sim {
  const now = e === "tick" ? s.now + TICK_MS : s.now;
  const inState = now - s.enteredAt;
  let requested = s.requested, flashOn = s.flashOn;
  if (e === "request" && s.state !== "PED_WALK") requested = true;
  const done = inState >= INFO[s.state].ms;
  let next: St | null = null, why = `${INFO[s.state].ms / 1000} s`;
  switch (s.state) {
    case "MAIN_GREEN":
      if (done || (requested && inState >= MAIN_MIN)) next = "MAIN_YELLOW";
      why = done ? "20 s maximum" : "request, after 10 s minimum";
      break;
    case "MAIN_YELLOW": if (done) next = "ALL_RED_1"; break;
    case "ALL_RED_1": if (done) { next = requested ? "PED_WALK" : "SIDE_GREEN"; why += requested ? ", request latched" : ", no request"; } break;
    case "PED_WALK": if (done) next = "PED_FLASH"; break;
    case "PED_FLASH":
      if (e === "tick") flashOn = !flashOn;
      if (done) next = "ALL_RED_2";
      break;
    case "ALL_RED_2": if (done) next = "SIDE_GREEN"; break;
    case "SIDE_GREEN": if (done) next = "SIDE_YELLOW"; break;
    case "SIDE_YELLOW": if (done) next = "ALL_RED_3"; break;
    case "ALL_RED_3": if (done) next = "MAIN_GREEN"; break;
  }
  if (!next) return { ...s, now, requested, flashOn };
  return {
    now, state: next, enteredAt: now,
    requested: next === "PED_WALK" ? false : requested,      // request served
    flashOn: next === "PED_FLASH" ? false : flashOn,
    log: [{ from: s.state, to: next, at: now, why }, ...s.log].slice(0, 6),
  };
}

// ---------- drawing ----------
const BW = 120, BH = 36;
const POS: Record<St, [number, number]> = {
  MAIN_GREEN: [75, 30], MAIN_YELLOW: [320, 30], ALL_RED_1: [565, 30],
  PED_WALK: [565, 120], PED_FLASH: [565, 210],
  ALL_RED_2: [565, 300], SIDE_GREEN: [320, 300], SIDE_YELLOW: [75, 300],
  ALL_RED_3: [75, 165],
};
const EDGES: { from: St; to: St; label: string; lx: number; ly: number; anchor?: "start" | "end" }[] = [
  { from: "MAIN_GREEN", to: "MAIN_YELLOW", label: "20 s, or [req] 10 s", lx: 197, ly: 22 },
  { from: "MAIN_YELLOW", to: "ALL_RED_1", label: "3 s", lx: 442, ly: 22 },
  { from: "ALL_RED_1", to: "PED_WALK", label: "1 s [request]", lx: 557, ly: 79, anchor: "end" },
  { from: "PED_WALK", to: "PED_FLASH", label: "8 s", lx: 557, ly: 169, anchor: "end" },
  { from: "PED_FLASH", to: "ALL_RED_2", label: "4 s", lx: 557, ly: 259, anchor: "end" },
  { from: "ALL_RED_2", to: "SIDE_GREEN", label: "1 s", lx: 442, ly: 332 },
  { from: "SIDE_GREEN", to: "SIDE_YELLOW", label: "8 s", lx: 197, ly: 332 },
  { from: "SIDE_YELLOW", to: "ALL_RED_3", label: "3 s", lx: 83, ly: 236, anchor: "start" },
  { from: "ALL_RED_3", to: "MAIN_GREEN", label: "1 s", lx: 83, ly: 101, anchor: "start" },
  { from: "ALL_RED_1", to: "SIDE_GREEN", label: "1 s [no request]", lx: 420, ly: 170, anchor: "end" },
];
/** Point where the line from a's centre towards b leaves a's box. */
function clip([ax, ay]: [number, number], [bx, by]: [number, number]): [number, number] {
  const dx = bx - ax, dy = by - ay;
  const t = Math.min(dx ? BW / 2 / Math.abs(dx) : Infinity, dy ? BH / 2 / Math.abs(dy) : Infinity);
  return [ax + dx * t, ay + dy * t];
}
const nice = (s: St) => s.replace(/_/g, " ").toLowerCase();

function Lamp({ x, y, on, fill, letter }: { x: number; y: number; on: boolean; fill: string; letter: string }) {
  return (
    <g>
      <circle cx={x} cy={y} r={11} fill={on ? fill : "none"} stroke={on ? fill : "var(--k-border)"} strokeWidth={2} />
      <text x={x} y={y + 4} textAnchor="middle" fontSize="10" fontWeight={700} fill={fill.includes("error") ? "#fff" : "#111"}>{on ? letter : ""}</text>
    </g>
  );
}

const SPEEDS = { "1": 1, "4": 4, "10": 10 } as const;

export default function FsmStepper() {
  const [sim, setSim] = useState<Sim>(boot);
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState<keyof typeof SPEEDS>("4");

  useEffect(() => {
    if (!running) return;
    const h = setInterval(() => setSim((s) => step(s, "tick")), TICK_MS / SPEEDS[speed]);
    return () => clearInterval(h);
  }, [running, speed]);

  const info = INFO[sim.state], inState = sim.now - sim.enteredAt;
  const last = sim.log[0];
  const walkOn = info.ped === "walk" || (info.ped === "flash" && sim.flashOn);
  const waitOn = info.ped === "wait";
  const pedText = info.ped === "flash" ? `walk flashing (${sim.flashOn ? "on" : "off"})` : info.ped;
  const sec = (ms: number) => `${(ms / 1000).toFixed(2)} s`;
  const lampDesc = `Main road ${info.main}, side road ${info.side}, pedestrian ${pedText}.`;
  const ticks = (n: number) => setSim((s) => { let r = s; for (let i = 0; i < n; i++) r = step(r, "tick"); return r; });

  const head = (x: number, label: string, lit: Head) => (
    <g>
      <rect x={x - 18} y={8} width={36} height={86} rx={6} fill="none" stroke="var(--k-border)" />
      <Lamp x={x} y={24} on={lit === "red"} fill="var(--k-error)" letter="R" />
      <Lamp x={x} y={51} on={lit === "yellow"} fill="var(--k-warning)" letter="Y" />
      <Lamp x={x} y={78} on={lit === "green"} fill="var(--k-success)" letter="G" />
      <text x={x} y={110} textAnchor="middle" fontSize="11">{label}</text>
    </g>
  );

  return (
    <Frame title="Traffic junction state machine, step by step"
      note="Run it to MAIN GREEN, press the pedestrian button 4 s in, and check the lesson's trace: the request is latched, waits for the 10 s minimum, and the walk lamp lights about 10 s after the press. Press during PED WALK and see that it is ignored.">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setSim((s) => step(s, "tick"))} className="min-h-9 rounded-md border border-subtle px-3 font-semibold hover:bg-hover">Tick (+250 ms)</button>
        <button type="button" onClick={() => ticks(4)} className="min-h-9 rounded-md border border-subtle px-3 font-semibold hover:bg-hover">+1 s</button>
        <button type="button" onClick={() => setRunning((r) => !r)} aria-pressed={running} className="min-h-9 rounded-md border border-subtle px-3 font-semibold hover:bg-hover">{running ? "Pause" : "Run"}</button>
        <button type="button" onClick={() => setSim((s) => step(s, "request"))} className="min-h-9 rounded-md border border-[var(--k-primary-text)] bg-primary-tint px-3 font-semibold text-body">Press pedestrian button</button>
        <button type="button" onClick={() => { setRunning(false); setSim(boot()); }} className="min-h-9 rounded-md border border-subtle px-3 font-semibold text-sub hover:bg-hover">Reset</button>
      </div>
      <Choice label="Run speed" value={speed} onChange={setSpeed} options={[{ value: "1", label: "1×" }, { value: "4", label: "4×" }, { value: "10", label: "10×" }]} />

      <svg viewBox="0 0 640 340" className="w-full text-sub" role="img"
        aria-label={`State diagram of the junction. Current state ${nice(sim.state)}${last ? `, entered from ${nice(last.from)}` : ""}.`}>
        <defs>
          <marker id="fsm-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="var(--k-border)" />
          </marker>
          <marker id="fsm-arrow-hot" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="var(--k-primary-text)" />
          </marker>
        </defs>
        <g fontSize="12" fill="currentColor">
          {EDGES.map((e) => {
            const [x1, y1] = clip(POS[e.from], POS[e.to]), [x2, y2] = clip(POS[e.to], POS[e.from]);
            const hot = last && last.from === e.from && last.to === e.to;
            return (
              <g key={`${e.from}-${e.to}`}>
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={hot ? "var(--k-primary-text)" : "var(--k-border)"} strokeWidth={hot ? 3 : 1.5}
                  markerEnd={`url(#${hot ? "fsm-arrow-hot" : "fsm-arrow"})`} />
                <text x={e.lx} y={e.ly} textAnchor={e.anchor ?? "middle"} fontWeight={hot ? 700 : 400} fill={hot ? "var(--k-primary-text)" : "currentColor"}>{e.label}</text>
              </g>
            );
          })}
          {(Object.keys(POS) as St[]).map((s) => {
            const [x, y] = POS[s], cur = s === sim.state;
            return (
              <g key={s}>
                <rect x={x - BW / 2} y={y - BH / 2} width={BW} height={BH} rx={8}
                  fill={cur ? "var(--k-primary-text)" : "var(--k-base-200)"} fillOpacity={cur ? 0.15 : 1}
                  stroke={cur ? "var(--k-primary-text)" : "var(--k-border)"} strokeWidth={cur ? 3 : 1.5} />
                <text x={x} y={y + (cur ? -1 : 5)} textAnchor="middle" fontSize="13" fontWeight={cur ? 700 : 500} fill={cur ? "var(--k-primary-text)" : "currentColor"}>{s}</text>
                {cur && <text x={x} y={y + 14} textAnchor="middle" fontSize="11" fontWeight={700} fill="var(--k-primary-text)">now: {sec(inState)}</text>}
              </g>
            );
          })}
        </g>
      </svg>

      <div className="grid gap-4 sm:grid-cols-[auto_1fr] sm:items-start">
        <svg viewBox="0 0 240 120" className="w-full max-w-[280px] text-sub" role="img" aria-label={lampDesc}>
          <g fill="currentColor">
            {head(30, "main", info.main)}
            {head(90, "side", info.side)}
            <rect x={142} y={8} width={86} height={86} rx={6} fill="none" stroke="var(--k-border)" />
            <Lamp x={185} y={34} on={walkOn} fill="var(--k-success)" letter="W" />
            <text x={185} y={58} textAnchor="middle" fontSize="10">WALK</text>
            <Lamp x={185} y={72} on={waitOn} fill="var(--k-error)" letter="" />
            <text x={185} y={92} textAnchor="middle" fontSize="10">WAIT</text>
            <text x={185} y={110} textAnchor="middle" fontSize="11">pedestrian</text>
          </g>
        </svg>
        <div className="space-y-3">
          <p className="text-[13px]" aria-live="polite">{lampDesc}</p>
          <Readouts items={[
            { label: "Time since power-up", value: sec(sim.now) },
            { label: "State", value: nice(sim.state) },
            { label: "Time in state", value: sim.state === "MAIN_GREEN" ? `${sec(inState)} (10 to 20 s)` : `${sec(inState)} of ${info.ms / 1000} s` },
            { label: "Request latched", value: sim.requested ? "yes" : "no", tone: sim.requested ? "warn" : undefined },
          ]} />
        </div>
      </div>
      <div>
        <p className="font-semibold">Transitions taken (newest first)</p>
        {sim.log.length === 0
          ? <p className="text-[13px] text-sub">None yet. Starts in ALL_RED_3, as main() does.</p>
          : <ol className="mt-1 space-y-0.5 font-mono text-[12px]">
              {sim.log.map((t, i) => (
                <li key={`${t.at}-${i}`} className={i === 0 ? "font-semibold text-body" : "text-sub"}>t = {sec(t.at)}: {t.from} → {t.to} ({t.why})</li>
              ))}
            </ol>}
      </div>
    </Frame>
  );
}
