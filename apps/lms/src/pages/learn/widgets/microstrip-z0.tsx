import { useState } from "react";
import { Frame, Plot, Readouts, Slider, si } from "./kit";

const C_MM_PS = 0.2998;

/** IPC-2141 surface microstrip. Only meaningful for roughly 0.1 < w/h < 2. Lengths in mm. */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for a self-check
export function z0Ipc(w: number, h: number, t: number, er: number) {
  return (87 / Math.sqrt(er + 1.41)) * Math.log((5.98 * h) / (0.8 * w + t));
}

/** Hammerstad-Jensen effective dielectric constant for u = w/h (both branches). */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for a self-check
export function eEff(u: number, er: number) {
  const base = (er + 1) / 2 + ((er - 1) / 2) * (1 + 12 / u) ** -0.5;
  return u < 1 ? base + ((er - 1) / 2) * 0.04 * (1 - u) ** 2 : base;
}

/**
 * Hammerstad-Jensen Z0. Copper thickness is folded in as a wider effective track
 * (w + (t/π)(1 + ln(2h/t)) for w/h ≥ 1/2π); εeff uses the drawn width, as in the lesson.
 */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for a self-check
export function z0Hj(w: number, h: number, t: number, er: number) {
  const ee = eEff(w / h, er);
  const dw = t > 0 ? (t / Math.PI) * (1 + Math.log(w / h >= 1 / (2 * Math.PI) ? (2 * h) / t : (4 * Math.PI * w) / t)) : 0;
  const u = (w + dw) / h;
  const z = u <= 1 ? (60 / Math.sqrt(ee)) * Math.log(8 / u + u / 4) : (120 * Math.PI) / (Math.sqrt(ee) * (u + 1.393 + 0.667 * Math.log(u + 1.444)));
  return { z0: z, eeff: ee, tpd: Math.sqrt(ee) / C_MM_PS };
}

const W: [number, number] = [0.05, 1.5];

/** Microstrip impedance by IPC-2141 and Hammerstad-Jensen, plus delay and critical length. Used in a4. */
export default function MicrostripZ0() {
  const [w, setW] = useState(0.35);
  const [h, setH] = useState(0.2104);
  const [t, setT] = useState(0.035);
  const [er, setEr] = useState(4.4);
  const [tr, setTr] = useState(1); // ns
  const ipcOk = w / h > 0.1 && w / h < 2;
  const ipc = z0Ipc(w, h, t, er);
  const hj = z0Hj(w, h, t, er);
  const lcrit = (tr * 1000) / (6 * hj.tpd);
  const ipcPts: [number, number][] = [], hjPts: [number, number][] = [];
  for (let i = 0; i <= 200; i++) {
    const x = W[0] + ((W[1] - W[0]) * i) / 200;
    if (x / h > 0.1 && x / h < 2) ipcPts.push([x, z0Ipc(x, h, t, er)]);
    hjPts.push([x, z0Hj(x, h, t, er).z0]);
  }
  return (
    <Frame title="Microstrip impedance calculator"
      note="The defaults are L1 on JLC04161H-7628: 0.35 mm gives about 50 Ω by IPC-2141. Hammerstad-Jensen reads a few ohms higher because it ignores the solder mask; that spread is why you finish with a field solver.">
      <div className="grid gap-4 sm:grid-cols-2">
        <Slider label="Track width w" value={w} min={0.05} max={1.5} step={0.005} onChange={setW} format={(v) => `${v.toFixed(3)} mm`} />
        <Slider label="Dielectric height h" value={h} min={0.05} max={1.6} step={0.0002} onChange={setH} format={(v) => `${v.toFixed(4)} mm`} />
        <Slider label="Copper thickness t" value={t} min={0.0175} max={0.07} step={0.0005} onChange={setT} format={(v) => `${(v * 1000).toFixed(1)} µm`} />
        <Slider label="εr" value={er} min={2} max={6} step={0.05} onChange={setEr} format={(v) => v.toFixed(2)} />
        <Slider label="Edge rise time t_r" value={tr} min={0.1} max={10} step={0.1} onChange={setTr} format={(v) => si(v * 1e-9, "s")} />
      </div>
      <Readouts items={[
        { label: "Z0, IPC-2141", value: ipcOk ? `${ipc.toFixed(1)} Ω` : "w/h out of range", tone: ipcOk ? undefined : "warn" },
        { label: "Z0, Hammerstad-Jensen", value: `${hj.z0.toFixed(1)} Ω` },
        { label: "w/h", value: (w / h).toFixed(3) },
        { label: "εeff", value: hj.eeff.toFixed(2) },
        { label: "Delay t_pd", value: `${hj.tpd.toFixed(2)} ps/mm` },
        { label: "Critical length t_r / (6 t_pd)", value: `${lcrit.toFixed(1)} mm` },
      ]} />
      <Plot x={W} y={[10, 130]} xLabel="track width (mm)" yLabel="Z0 (Ω)"
        series={[{ label: "IPC-2141 (0.1 < w/h < 2 only)", points: ipcPts }, { label: "Hammerstad-Jensen", points: hjPts, dashed: true }]}
        markers={[{ x: w, label: "w" }, { y: 50, label: "50 Ω" }]} />
    </Frame>
  );
}
