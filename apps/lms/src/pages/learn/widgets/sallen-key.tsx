import { useState } from "react";
import { Choice, Frame, Plot, Readouts, Slider, si } from "./kit";

type Series = "e24" | "e96";
type Topo = "unequal" | "equal";

const E24 = [1.0, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2.0, 2.2, 2.4, 2.7, 3.0, 3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1];
const E96 = Array.from({ length: 96 }, (_, i) => +(10 ** (i / 96)).toPrecision(3));

/** Nearest standard value (in ratio, not difference) from E24 or E96. */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for a self-check
export function snap(v: number, series: Series) {
  const d = 10 ** Math.floor(Math.log10(v));
  const cands = [...(series === "e24" ? E24 : E96), 10].map((m) => m * d);
  return cands.reduce((best, c) => (Math.abs(Math.log(c / v)) < Math.abs(Math.log(best / v)) ? c : best));
}

/**
 * Unity-gain Sallen-Key low-pass design. Unequal solution: R1 R2 = P, R1 + R2 = S, roots of a quadratic
 * (real only if C1/C2 >= 4Q²). Equal-R alternative: R = 1/(ω0 √(C1C2)), Q forced to ½√(C1/C2).
 */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for a self-check
export function skDesign(f0: number, q: number, c1: number, c2: number) {
  const w0 = 2 * Math.PI * f0;
  const P = 1 / (w0 * w0 * c1 * c2), S = 1 / (w0 * q * c2);
  const disc = S * S - 4 * P;
  const ok = disc > -1e-9 * S * S; // float noise at the C1/C2 = 4Q² edge
  const root = Math.sqrt(Math.max(0, disc));
  return { ok, r1: (S + root) / 2, r2: (S - root) / 2, rEq: 1 / (w0 * Math.sqrt(c1 * c2)), qEq: 0.5 * Math.sqrt(c1 / c2), minRatio: 4 * q * q };
}

/** Realised f0, Q, -3 dB frequency and |H| in dB at f, for given parts. */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for a self-check
export function skAnalyse(r1: number, r2: number, c1: number, c2: number) {
  const a = r1 * r2 * c1 * c2, b = (r1 + r2) * c2;
  const f0 = 1 / (2 * Math.PI * Math.sqrt(a));
  const q = Math.sqrt(a) / b;
  const k = b * b - 2 * a; // |H|² = 1/2 solved for ω²
  const f3 = Math.sqrt((-k + Math.sqrt(k * k + 4 * a * a)) / (2 * a * a)) / (2 * Math.PI);
  const db = (f: number) => { const w = 2 * Math.PI * f; return -10 * Math.log10((1 - a * w * w) ** 2 + (b * w) ** 2); };
  return { f0, q, f3, db };
}

const CAPS = [1e-9, 1.5e-9, 2.2e-9, 3.3e-9, 4.7e-9, 6.8e-9, 10e-9, 15e-9, 20e-9, 22e-9, 33e-9, 47e-9, 68e-9, 100e-9];
const PRESETS = [
  { value: "bessel", label: "Bessel 0.577", q: 0.577 },
  { value: "butter", label: "Butterworth 0.707", q: Math.SQRT1_2 },
  { value: "cheby", label: "Chebyshev 1 dB 0.956", q: 0.956 },
];
const FR: [number, number] = [10, 1e6];

/** Unity-gain Sallen-Key low-pass designer with E-series snapping. Used in a1. */
export default function SallenKey() {
  const [f0, setF0] = useState(1000);
  const [q, setQ] = useState(Math.SQRT1_2);
  const [i1, setI1] = useState(CAPS.indexOf(20e-9));
  const [i2, setI2] = useState(CAPS.indexOf(10e-9));
  const [series, setSeries] = useState<Series>("e96");
  const [topo, setTopo] = useState<Topo>("unequal");
  const c1 = CAPS[i1], c2 = CAPS[i2];
  const d = skDesign(f0, q, c1, c2);
  const exact = topo === "equal" ? [d.rEq, d.rEq] : [d.r1, d.r2];
  const usable = topo === "equal" || d.ok;
  const [s1, s2] = exact.map((r) => snap(r, series));
  const ideal = skAnalyse(exact[0], exact[1], c1, c2);
  const real = skAnalyse(s1, s2, c1, c2);
  const preset = PRESETS.find((p) => Math.abs(p.q - q) < 1e-6)?.value ?? "custom";
  const pts = (fn: (f: number) => number) => Array.from({ length: 241 }, (_, i) => { const f = 10 ** (1 + (5 * i) / 240); return [f, fn(f)] as [number, number]; });
  return (
    <Frame title="Sallen-Key low-pass designer"
      note="The defaults are the lesson's 1 kHz Butterworth: 20 nF and 10 nF give 11.3 kΩ twice and 996 Hz. Now pick Chebyshev and see it fail until C1/C2 reaches 4Q², or switch to equal R and see Q drift.">
      <Choice label="Response" value={preset} onChange={(v) => { const p = PRESETS.find((x) => x.value === v); if (p) setQ(p.q); }}
        options={PRESETS.map(({ value, label }) => ({ value, label }))} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Slider label="Target f0" value={Math.log10(f0)} min={1} max={5} step={0.01} onChange={(v) => setF0(+(10 ** v).toPrecision(3))} format={() => si(f0, "Hz")} />
        <Slider label="Target Q" value={q} min={0.5} max={2} step={0.001} onChange={setQ} format={(v) => v.toFixed(3)} />
        <Slider label="C1 (node A to output)" value={i1} min={0} max={CAPS.length - 1} onChange={setI1} format={() => si(c1, "F")} />
        <Slider label="C2 (node B to ground)" value={i2} min={0} max={CAPS.length - 1} onChange={setI2} format={() => si(c2, "F")} />
      </div>
      <Choice label="Resistors" value={topo} onChange={setTopo} options={[{ value: "unequal", label: "Solve R1, R2" }, { value: "equal", label: "Equal R" }]} />
      <Choice label="Snap to" value={series} onChange={setSeries} options={[{ value: "e24", label: "E24 (5%)" }, { value: "e96", label: "E96 (1%)" }]} />
      {usable ? <>
        <Readouts items={[
          { label: "Exact R1, R2", value: `${si(exact[0], "Ω")}, ${si(exact[1], "Ω")}` },
          { label: "Snapped R1, R2", value: `${si(s1, "Ω")}, ${si(s2, "Ω")}` },
          { label: "Realised f0", value: si(real.f0, "Hz", 4) },
          { label: "Realised Q", value: real.q.toFixed(3), tone: Math.abs(real.q / q - 1) > 0.05 ? "warn" : "ok" },
          { label: "Realised f -3 dB", value: si(real.f3, "Hz", 4) },
          { label: "Gain at 10 f0 (target)", value: `${real.db(10 * f0).toFixed(1)} dB` },
          { label: "C1/C2 vs 4Q²", value: `${(c1 / c2).toFixed(2)} vs ${d.minRatio.toFixed(2)}` },
          ...(topo === "unequal" ? [{ label: "Equal-R option", value: `${si(d.rEq, "Ω")}, Q = ${d.qEq.toFixed(3)}` }] : []),
        ]} />
        <Plot logX x={FR} y={[-80, 10]} xLabel="frequency (Hz)" yLabel="gain (dB)" height={220}
          series={[{ label: "target response", points: pts(ideal.db), dashed: true }, { label: "with snapped resistors", points: pts(real.db) }]}
          markers={[{ x: real.f3, label: "f -3 dB" }, { y: -3, label: "-3 dB" }]} />
      </> : (
        <Readouts items={[
          { label: "No real R1, R2", value: `need C1/C2 ≥ 4Q² = ${d.minRatio.toFixed(2)}`, tone: "bad" },
          { label: "C1/C2 now", value: (c1 / c2).toFixed(2), tone: "bad" },
        ]} />
      )}
    </Frame>
  );
}
