import { useEffect, useState } from "react";
import { Choice, Frame, Readouts, Slider } from "./kit";

type Board = "uno" | "esp32";
type Colour = "red" | "green" | "yellow";

/** Order the traffic signal project runs its lights in, with the pin each board uses (collegeDemos.ts). */
const PHASES: { colour: Colour; name: string; uno: number; esp32: number; fill: string }[] = [
  { colour: "red", name: "Red", uno: 5, esp32: 25, fill: "var(--k-error)" },
  { colour: "green", name: "Green", uno: 3, esp32: 27, fill: "var(--k-success)" },
  { colour: "yellow", name: "Yellow", uno: 4, esp32: 26, fill: "var(--k-warning)" },
];

/** Line i of the nine-line loop body: 3 lines per phase (on, wait, off). */
// eslint-disable-next-line react-refresh/only-export-components -- pure logic exported for a self-check
export function codeLine(board: Board, i: number, durations: number[]): string {
  const p = PHASES[Math.floor(i / 3)], kind = i % 3, s = durations[Math.floor(i / 3)];
  if (board === "uno") {
    if (kind === 1) return `  delay(${Math.round(s * 1000)});`;
    return `  digitalWrite(${p.uno}, ${kind === 0 ? "HIGH" : "LOW"});  // led ${kind === 0 ? "on" : "off"}`;
  }
  if (kind === 1) return `    time.sleep(${s})`;
  return `    _out_${p.esp32}.value(${kind === 0 ? 1 : 0})  # led ${kind === 0 ? "on" : "off"}`;
}

/** Which phase is showing t seconds into the cycle (index into PHASES). */
// eslint-disable-next-line react-refresh/only-export-components -- pure logic exported for a self-check
export function phaseAt(t: number, durations: number[]): number {
  let start = 0;
  for (let k = 0; k < durations.length; k++) {
    if (t < start + durations[k]) return k;
    start += durations[k];
  }
  return durations.length - 1;
}

const TICK = 0.1; // s

/** Traffic signal sequence: delays, one cycle on a timeline, and the code line running. Used in b3. */
export default function TrafficSequence() {
  const [board, setBoard] = useState<Board>("uno");
  const [dur, setDur] = useState([5, 5, 2]);
  const [t, setT] = useState(0);           // seconds into the cycle
  const [stepLine, setLine] = useState(1); // highlighted code line when paused, 0 to 8
  const [playing, setPlaying] = useState(false);
  const total = dur[0] + dur[1] + dur[2];
  const starts = [0, dur[0], dur[0] + dur[1]];

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      setT((old) => (old + TICK) % total);
    }, TICK * 1000);
    return () => clearInterval(id);
  }, [playing, total]);

  const setPhase = (k: number, v: number) => {
    setPlaying(false); setT(0); setLine(1);
    setDur(dur.map((d, i) => (i === k ? v : d)));
  };
  // While playing, the board is almost always inside a wait, so the wait line of the current phase is shown.
  const line = playing ? phaseAt(t, dur) * 3 + 1 : stepLine;
  const pause = () => { setLine(line); setPlaying(false); };
  const step = () => {
    setPlaying(false);
    const n = (line + 1) % 9, k = Math.floor(n / 3);
    setLine(n);
    // On and off lines take no time; the wait line spans its whole phase.
    setT(n % 3 === 2 ? (starts[k] + dur[k] - 0.001) : starts[k]);
  };

  const phase = Math.floor(line / 3);
  const lit = line % 3 !== 2 ? phase : -1; // after an "off" line nothing is lit until the next "on"
  const litName = lit < 0 ? "none (all off for a moment)" : PHASES[lit].name;
  const W = 560, L = 10, R = 10, barW = W - L - R;
  const x = (s: number) => L + (s / total) * barW;

  return (
    <Frame title="Traffic signal: sequence and delays"
      note="The defaults are the project's 5 s, 5 s and 2 s, so one cycle is 12 s. Press Step to walk through the nine lines one at a time, then set red 4, green 6 and yellow 1 as in the practice task and check the new cycle time.">
      <Choice label="Board" value={board} onChange={setBoard} options={[
        { value: "uno", label: "Arduino Uno" }, { value: "esp32", label: "ESP32" },
      ]} />
      <div className="grid gap-4 sm:grid-cols-3">
        {PHASES.map((p, k) => (
          <Slider key={p.colour} label={`${p.name} lasts`} value={dur[k]} min={1} max={10} onChange={(v) => setPhase(k, v)} format={(v) => `${v} s`} />
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <svg viewBox="0 0 60 160" className="h-36 w-auto shrink-0" role="img" aria-label={`Signal: ${litName} lit`}>
          <rect x="4" y="4" width="52" height="152" rx="10" fill="none" stroke="var(--k-border-strong)" strokeWidth="2" />
          {PHASES.map((p, k) => {
            // Physical order on the pole is red, yellow, green from the top.
            const cy = p.colour === "red" ? 30 : p.colour === "yellow" ? 80 : 130;
            return (
              <g key={p.colour}>
                <circle cx="30" cy={cy} r="19" fill="none" stroke="var(--k-border-strong)" strokeWidth="2" />
                <circle cx="30" cy={cy} r="17" fill={p.fill} opacity={lit === k ? 1 : 0.12} />
              </g>
            );
          })}
        </svg>
        <div className="space-y-2">
          <p>Lit now: <strong>{litName}</strong></p>
          <p className="font-mono text-[13px]">t = {t.toFixed(1)} s of {total} s</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => (playing ? pause() : setPlaying(true))}
              className="min-h-9 rounded-md border border-subtle px-3 text-[13px] font-semibold hover:bg-hover">
              {playing ? "Pause" : "Play"}
            </button>
            <button type="button" onClick={step}
              className="min-h-9 rounded-md border border-subtle px-3 text-[13px] font-semibold hover:bg-hover">
              Step one line
            </button>
            <button type="button" onClick={() => { setPlaying(false); setT(0); setLine(1); }}
              className="min-h-9 rounded-md border border-subtle px-3 text-[13px] font-semibold hover:bg-hover">
              Restart
            </button>
          </div>
        </div>
      </div>

      <svg viewBox={`0 0 ${W} 54`} className="w-full text-sub" role="img"
        aria-label={`One cycle of ${total} s: ${PHASES.map((p, k) => `${p.name} ${dur[k]} s`).join(", ")}`}>
        {PHASES.map((p, k) => (
          <g key={p.colour}>
            <rect x={x(starts[k])} y="6" width={x(dur[k]) - L} height="26" fill={p.fill} opacity="0.85" stroke="var(--k-border-strong)" />
            <text x={x(starts[k] + dur[k] / 2)} y="24" textAnchor="middle" fontSize="12" fill="currentColor" className="text-body">{p.name} {dur[k]} s</text>
          </g>
        ))}
        <line x1={x(t)} x2={x(t)} y1="0" y2="38" stroke="currentColor" strokeWidth="2" className="text-body" />
        <text x={L} y="50" fontSize="11" fill="currentColor">0 s</text>
        <text x={W - R} y="50" fontSize="11" fill="currentColor" textAnchor="end">{total} s, then repeat</text>
      </svg>

      <pre aria-label="Generated loop code, current line marked" className="overflow-x-auto rounded-md border border-subtle bg-raised p-3 font-mono text-[12px] leading-5">
        <span className="block text-sub">{board === "uno" ? "void loop() {" : "while True:"}</span>
        {Array.from({ length: 9 }, (_, i) => (
          <span key={i} className={`block ${i === line ? "rounded bg-primary-tint font-semibold text-body" : "text-sub"}`}>
            {i === line ? "▶" : " "}{codeLine(board, i, dur)}
          </span>
        ))}
        {board === "uno" && <span className="block text-sub">{"}"}</span>}
      </pre>

      <Readouts items={[
        { label: "One cycle = sum of the waits", value: `${dur.join(" + ")} = ${total} s` },
        { label: "Cycles in one minute", value: String(+(60 / total).toFixed(2)) },
        { label: "Line running now", value: line % 3 === 1 ? "wait" : line % 3 === 0 ? "LED on" : "LED off" },
      ]} />
    </Frame>
  );
}
