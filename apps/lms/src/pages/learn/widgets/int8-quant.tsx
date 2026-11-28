import { useState } from "react";
import { Frame, Plot, Readouts, Slider } from "./kit";

/** Affine int8 quantisation: scale, zero point, round trip error and the cost of an outlier. Used in a17. */

/** Round half away from zero, as TFLite does. */
const rnd = (x: number) => Math.sign(x) * Math.round(Math.abs(x));

/** Scale and zero point for [rmin, rmax], widened to include 0.0 (lesson formula). */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export function qparams(rmin: number, rmax: number) {
  const lo = Math.min(rmin, 0), hi = Math.max(rmax, 0);
  const s = (hi - lo) / 255 || 1 / 255; // a zero-width range would divide by zero
  return { s, z: rnd(-128 - lo / s) };
}
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export const quant = (r: number, s: number, z: number) => Math.max(-128, Math.min(127, rnd(r / s) + z));
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export const dequant = (q: number, s: number, z: number) => s * (q - z);

const SAMPLES = [-2, 0, 1, 6];
const X: [number, number] = [-8, 8];

export default function Int8Quant() {
  const [rmin, setRmin] = useState(-2);
  const [rmax, setRmax] = useState(6);
  const [outlier, setOutlier] = useState(0); // 0 = none in the calibration data
  const [r, setR] = useState(1);

  const top = Math.max(rmax, outlier);
  const { s, z } = qparams(rmin, top);
  const clean = qparams(rmin, rmax);
  const q = quant(r, s, z), back = dequant(q, s, z), err = back - r;
  const clipped = r < s * (-128 - z) || r > s * (127 - z);
  const usedLevels = Math.round((rmax - Math.min(rmin, 0)) / s) + 1;

  const n = 400;
  const xs = Array.from({ length: n + 1 }, (_, i) => X[0] + ((X[1] - X[0]) * i) / n);
  const stair = xs.map((x): [number, number] => [x, dequant(quant(x, s, z), s, z)]);
  const errPts = xs.map((x): [number, number] => [x, dequant(quant(x, s, z), s, z) - x]);

  return (
    <Frame title="Int8 quantisation: scale and zero point"
      note="Defaults are the lesson's activations from -2.0 to 6.0: s ≈ 0.031373, z = -64, and r = 1.0 becomes q = -32, read back as 1.0039. Now add an outlier at 40 and watch the step grow and the useful range get only a few dozen of the 256 levels.">
      <div className="grid gap-4 sm:grid-cols-2">
        <Slider label="r_min (calibration)" value={rmin} min={-8} max={0} step={0.1} onChange={setRmin} format={(v) => v.toFixed(1)} />
        <Slider label="r_max (calibration)" value={rmax} min={0} max={8} step={0.1} onChange={setRmax} format={(v) => v.toFixed(1)} />
        <Slider label="One outlier in the calibration data" value={outlier} min={0} max={60} step={1} onChange={setOutlier} format={(v) => (v <= rmax ? "none" : v.toFixed(0))} />
        <Slider label="Value r to quantise" value={r} min={X[0]} max={X[1]} step={0.01} onChange={setR} format={(v) => v.toFixed(2)} />
      </div>
      <Readouts items={[
        { label: "Scale s = range / 255", value: s.toFixed(6) },
        { label: "Zero point z", value: String(z) },
        { label: `q = clamp(round(r/s) + z)`, value: String(q), tone: clipped ? "bad" : undefined },
        { label: "Dequantised s(q - z)", value: back.toFixed(4) },
        { label: `Error (limit s/2 = ${(s / 2).toFixed(4)})`, value: `${err >= 0 ? "+" : ""}${err.toFixed(4)}${clipped ? " clipped" : ""}`, tone: clipped ? "bad" : "ok" },
        { label: "Levels covering r_min to r_max", value: `${Math.min(256, usedLevels)} of 256`, tone: outlier > rmax ? "warn" : undefined },
      ]} />
      {outlier > rmax && (
        <p className="text-[13px] text-sub">Without the outlier the step would be {clean.s.toFixed(4)}; with it the step is {s.toFixed(4)}, {(s / clean.s).toFixed(1)} times coarser for every ordinary value.</p>
      )}
      <Plot x={X} y={[-8, 8]} xLabel="float value r" yLabel="value after int8 round trip"
        series={[{ label: "float r", points: [[X[0], X[0]], [X[1], X[1]]], dashed: true, color: "var(--k-border-strong)" }, { label: "dequantised", points: stair }]}
        markers={[{ x: r, label: `r = ${r.toFixed(2)}` }]} />
      <Plot x={X} y={[-0.25, 0.25]} height={160} xLabel="float value r" yLabel="error"
        series={[{ label: "dequantised minus float", points: errPts, color: "var(--k-error)" }]}
        markers={[{ y: s / 2, label: "+s/2" }, { y: -s / 2, label: "-s/2" }]} />
      <div className="overflow-x-auto">
        <table className="w-full text-left text-[13px]">
          <caption className="mb-1 text-left text-sub">The lesson's sample values with the current s and z</caption>
          <thead><tr className="border-b border-subtle"><th className="py-1 pr-2">r</th><th className="pr-2">q</th><th className="pr-2">s(q - z)</th><th>error</th></tr></thead>
          <tbody className="font-mono">
            {SAMPLES.map((v) => {
              const qv = quant(v, s, z), d = dequant(qv, s, z);
              return (
                <tr key={v} className="border-b border-subtle">
                  <td className="py-1 pr-2">{v.toFixed(1)}</td><td className="pr-2">{qv}</td><td className="pr-2">{d.toFixed(4)}</td><td>{(d - v).toFixed(4)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Frame>
  );
}
