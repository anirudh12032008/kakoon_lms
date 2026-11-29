import { useState } from "react";
import { Choice, Frame, Readouts, Slider } from "./kit";

type Mode = "none" | "lockout" | "stable";

const T_END = 400;   // ms shown
const DT = 0.1;      // ms between the program's reads of the pin
/** The real presses: [press, release] in ms. The first two are close together on purpose. */
const PRESSES: [number, number][] = [[20, 90], [150, 235], [295, 370]];

/** Small seeded random generator (mulberry32), so a given seed always draws the same bounce. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Times (ms) at which the contacts change, starting released (0). Each press bounces
 * 3 to 6 times over about 3 to 16 ms before settling at 1.
 */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for a self-check
export function bounceEdges(seed: number): number[] {
  const r = rng(seed), edges: number[] = [];
  for (const [down, up] of PRESSES) {
    let t = down;
    const n = 3 + Math.floor(r() * 4);
    for (let k = 0; k < n; k++) {
      edges.push(t);                      // touch (to 1)
      t += 0.4 + r() * 1.0;
      edges.push(t);                      // spring apart (to 0)
      t += 0.4 + r() * 0.8;
    }
    edges.push(t);                        // final touch, settles at 1
    // ponytail: release is drawn clean; real contacts bounce a little on release too.
    edges.push(up);
  }
  return edges;
}

/** Contact level at time t from the edge list. */
const levelAt = (edges: number[], t: number) => edges.filter((e) => e <= t).length % 2;

/**
 * What the program counts as presses. Reads the pin every DT ms.
 * none: every change from 0 to 1 counts.
 * lockout: a change to 1 counts, then the pin is ignored for wait ms (the lesson's method).
 * stable: a press counts once the pin has read 1 without a change for wait ms.
 */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for a self-check
export function countPresses(edges: number[], mode: Mode, wait: number): number[] {
  const counts: number[] = [];
  let prev = 0, lockUntil = -Infinity, lastChange = 0, stable = 0;
  for (let i = 0; i * DT <= T_END; i++) {
    const t = i * DT, v = levelAt(edges, t);
    if (mode === "none" && v === 1 && prev === 0) counts.push(t);
    if (mode === "lockout" && v === 1 && prev === 0 && t >= lockUntil) { counts.push(t); lockUntil = t + wait; }
    if (mode === "stable") {
      if (v !== prev) lastChange = t;
      if (v !== stable && t - lastChange >= wait) { stable = v; if (v === 1) counts.push(t); }
    }
    prev = v;
  }
  return counts;
}

/** Switch bounce: what a program counts with no debounce, a time lockout, or a wait until stable. Used in b4. */
export default function ButtonBounce() {
  const [mode, setMode] = useState<Mode>("lockout");
  const [wait, setWait] = useState(50);
  const [seed, setSeed] = useState(7);
  const edges = bounceEdges(seed);
  const counts = countPresses(edges, mode, wait);
  const lampOn = counts.length % 2 === 1;
  const realOn = PRESSES.length % 2 === 1;

  const W = 560, L = 40, R = 10, x = (t: number) => L + (t / T_END) * (W - L - R);
  const yHi = 22, yLo = 62, ledHi = 112, ledLo = 142;
  const trace = (pts: [number, number][]) => pts.map(([t, y]) => `${x(t).toFixed(1)},${y}`).join(" ");
  const contactPts: [number, number][] = [[0, yLo]];
  edges.forEach((e, k) => contactPts.push([e, k % 2 ? yHi : yLo], [e, k % 2 ? yLo : yHi]));
  contactPts.push([T_END, yLo]);
  const Z0 = 18, Z1 = 38, zx = (t: number) => L + ((t - Z0) / (Z1 - Z0)) * (W - L - R);
  const zoomCounts = counts.filter((c) => c >= Z0 && c <= Z1).length;
  const ledPts: [number, number][] = [[0, ledLo]];
  counts.forEach((c, k) => ledPts.push([c, k % 2 ? ledHi : ledLo], [c, k % 2 ? ledLo : ledHi]));
  ledPts.push([T_END, counts.length % 2 ? ledHi : ledLo]);

  return (
    <Frame title="Switch bounce: counting a press once"
      note="The default is the lesson's cure: act on the first 1, then ignore the pin for 50 ms, so 3 real presses count as 3. Try no debounce, then push the wait up past 150 ms and watch the second press, which comes soon after the first, get swallowed.">
      <Choice label="Program" value={mode} onChange={setMode} options={[
        { value: "none", label: "No debounce" }, { value: "lockout", label: "Act, then wait" }, { value: "stable", label: "Wait until steady" },
      ]} />
      {mode !== "none" && (
        <Slider label={mode === "lockout" ? "Ignore the pin for" : "Must stay pressed for"} value={wait} min={1} max={200} onChange={setWait} format={(v) => `${v} ms`} />
      )}
      <svg viewBox={`0 0 ${W} 176`} className="w-full text-sub" role="img"
        aria-label={`Button contacts over ${T_END} ms with ${PRESSES.length} real presses and their bounce. The program counts ${counts.length} presses and the LED ends ${lampOn ? "on" : "off"}.`}>
        <g fontSize="11" fill="currentColor">
          {mode === "lockout" && counts.map((c) => (
            <rect key={`w${c}`} x={x(c)} y={yHi - 8} width={Math.max(1, x(Math.min(c + wait, T_END)) - x(c))} height={yLo - yHi + 16} fill="var(--k-primary-text)" opacity="0.12" />
          ))}
          {[0, 100, 200, 300, 400].map((t) => (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1={yHi - 8} y2={ledLo + 4} stroke="var(--k-border)" />
              <text x={x(t)} y={170} textAnchor={t === T_END ? "end" : "middle"}>{t} ms</text>
            </g>
          ))}
          <text x={4} y={yHi + 4}>1</text><text x={4} y={yLo + 4}>0</text>
          <text x={L} y={yHi - 10}>Button contacts (1 = touching)</text>
          <text x={L} y={ledHi - 8}>LED, flipped on each counted press</text>
          <text x={4} y={ledHi + 4}>on</text><text x={4} y={ledLo + 4}>off</text>
          {counts.map((c, k) => (
            <g key={`c${c}`}>
              <line x1={x(c)} x2={x(c)} y1={yLo + 2} y2={yLo + 14} stroke="var(--k-error)" strokeWidth="2" />
              {(k === 0 || c - counts[k - 1] > 8) && <text x={x(c)} y={yLo + 26} textAnchor="middle" fill="var(--k-error-text)">{k + 1}</text>}
            </g>
          ))}
        </g>
        <polyline fill="none" stroke="var(--k-primary-text)" strokeWidth="1.5" points={trace(contactPts)} />
        <polyline fill="none" stroke="var(--k-warning)" strokeWidth="2" points={trace(ledPts)} />
      </svg>
      <svg viewBox={`0 0 ${W} 74`} className="w-full text-sub" role="img"
        aria-label={`Close-up of the first press, ${Z0} to ${Z1} ms: the contacts touch and spring apart several times before settling, and the program counts ${zoomCounts} of these touches.`}>
        <g fontSize="11" fill="currentColor">
          <text x={L} y={10}>Close-up of the first press, {Z0} to {Z1} ms</text>
          {[Z0, Z0 + 5, Z0 + 10, Z0 + 15, Z1].map((t) => (
            <g key={t}>
              <line x1={zx(t)} x2={zx(t)} y1={16} y2={52} stroke="var(--k-border)" />
              <text x={zx(t)} y={68} textAnchor={t === Z1 ? "end" : "middle"}>{t} ms</text>
            </g>
          ))}
          {counts.filter((c) => c >= Z0 && c <= Z1).map((c) => (
            <line key={`z${c}`} x1={zx(c)} x2={zx(c)} y1={48} y2={58} stroke="var(--k-error)" strokeWidth="2" />
          ))}
        </g>
        <polyline fill="none" stroke="var(--k-primary-text)" strokeWidth="1.5"
          points={[...contactPts.filter(([t]) => t <= Z1), [Z1, levelAt(edges, Z1) ? yHi : yLo] as [number, number]]
            .map(([t, y]) => `${zx(Math.max(t, Z0)).toFixed(1)},${16 + (y - yHi) * 0.8}`).join(" ")} />
      </svg>
      <p className="text-[13px] text-sub">Red ticks are the presses the program counts{mode === "lockout" ? "; the shaded areas are where it ignores the pin" : ""}. Bounce on the real board is over in 1 to 20 ms.</p>
      <button type="button" onClick={() => setSeed(seed + 1)}
        className="min-h-9 rounded-md border border-subtle px-3 text-[13px] font-semibold hover:bg-hover">
        Press again (new bounce)
      </button>
      <Readouts items={[
        { label: "Real presses", value: String(PRESSES.length) },
        { label: "Presses counted", value: String(counts.length), tone: counts.length === PRESSES.length ? "ok" : "bad" },
        { label: "LED at the end", value: `${lampOn ? "on" : "off"} (should be ${realOn ? "on" : "off"})`, tone: lampOn === realOn ? "ok" : "bad" },
      ]} />
    </Frame>
  );
}
