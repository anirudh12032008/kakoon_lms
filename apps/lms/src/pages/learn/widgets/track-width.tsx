import { useState } from "react";
import { Choice, Frame, Readouts, Slider, si } from "./kit";

/** IPC-2221 track width for a current, plus resistance and voltage drop of the drawn track. Used in a3. */

const MIL = 0.0254;          // mm per mil
const OZ_MIL = 1.378;        // 1 oz copper thickness in mil (0.035 mm), as in the lesson
const RHO20 = 1.72e-8;       // copper resistivity at 20 °C, Ω·m
const ALPHA = 0.0039;        // per °C

/** IPC-2221: I = k ΔT^0.44 A^0.725, solved for area (mil²) and width. */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export function ipcWidth(i: number, dT: number, oz: number, inner: boolean) {
  const k = inner ? 0.024 : 0.048;
  const area = (i / (k * dT ** 0.44)) ** (1 / 0.725);
  const widthMil = area / (OZ_MIL * oz);
  return { area, widthMil, widthMm: widthMil * MIL };
}

/** Track resistance R = ρ L / (w t) at temperature tC. Width and length in mm. */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export function trackR(wMm: number, oz: number, lenMm: number, tC = 20) {
  const rho = RHO20 * (1 + ALPHA * (tC - 20));
  return (rho * lenMm * 1e-3) / (wMm * 1e-3 * 0.035e-3 * oz);
}

/** Current a via barrel carries by the same IPC-2221 outer-layer formula, treating the plating as a strip π·d wide. */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export function viaCurrent(drillMm: number, platingMm: number, dT: number) {
  const area = (Math.PI * drillMm * platingMm) / (MIL * MIL);
  return 0.048 * dT ** 0.44 * area ** 0.725;
}

export default function TrackWidth() {
  const [i, setI] = useState(1);
  const [dT, setDT] = useState(10);
  const [oz, setOz] = useState<"1" | "2">("1");
  const [layer, setLayer] = useState<"outer" | "inner">("outer");
  const [w, setW] = useState(0.3);
  const [len, setLen] = useState(50);
  const [rail, setRail] = useState(3.3);

  const o = Number(oz), inner = layer === "inner";
  const { area, widthMil, widthMm } = ipcWidth(i, dT, o, inner);
  const r20 = trackR(w, o, len), rHot = trackR(w, o, len, 20 + dT);
  const drop = i * r20, pct = (100 * drop) / rail;
  const narrow = w < widthMm * 0.99;
  const viaIpc = viaCurrent(0.3, 0.02, dT);

  return (
    <Frame title="Track width for current (IPC-2221)"
      note="The defaults are the lesson's worked example: 1 A, 10 °C rise, outer 1 oz gives about 0.30 mm, and 50 mm of it drops 80 mV. Double the current, then switch to an inner layer and see how much more copper IPC-2221 asks for.">
      <div className="grid gap-4 sm:grid-cols-2">
        <Slider label="Current I" value={i} min={0.1} max={5} step={0.1} onChange={setI} format={(v) => `${v.toFixed(1)} A`} />
        <Slider label="Allowed rise ΔT" value={dT} min={5} max={60} step={1} onChange={setDT} format={(v) => `${v} °C`} />
      </div>
      <div className="space-y-2">
        <Choice label="Copper" value={oz} onChange={setOz} options={[{ value: "1", label: "1 oz (0.035 mm)" }, { value: "2", label: "2 oz (0.070 mm)" }]} />
        <Choice label="Layer" value={layer} onChange={setLayer} options={[{ value: "outer", label: "External (k 0.048)" }, { value: "inner", label: "Internal (k 0.024)" }]} />
      </div>
      <Readouts items={[
        { label: "Cross-section A", value: `${area.toFixed(1)} mil²` },
        { label: "Minimum width", value: `${widthMil.toFixed(1)} mil` },
        { label: "Minimum width", value: `${widthMm.toFixed(2)} mm` },
      ]} />
      {inner && <p className="text-[13px] text-warning-c">IPC-2221's internal curve is known to be pessimistic: IPC-2152 measurements show inner tracks next to planes cool almost as well as outer ones. Use a 2152-based calculator for inner power.</p>}

      <div className="grid gap-4 sm:grid-cols-3">
        <Slider label="Width you draw" value={w} min={0.1} max={3} step={0.05} onChange={setW} format={(v) => `${v.toFixed(2)} mm`} />
        <Slider label="Track length" value={len} min={5} max={200} step={5} onChange={setLen} format={(v) => `${v} mm`} />
        <Slider label="Rail voltage" value={rail} min={1.8} max={12} step={0.1} onChange={setRail} format={(v) => `${v.toFixed(1)} V`} />
      </div>
      <Readouts items={[
        { label: "Drawn vs minimum", value: narrow ? "too narrow" : "wide enough", tone: narrow ? "bad" : "ok" },
        { label: "R at 20 °C", value: si(r20, "Ω") },
        { label: `R at ${20 + dT} °C`, value: si(rHot, "Ω") },
        { label: "Voltage drop I × R", value: si(drop, "V") },
        { label: "Drop, % of rail", value: `${pct.toFixed(1)}%`, tone: pct > 3 ? "warn" : undefined },
        { label: "Heat in track I²R", value: si(i * i * r20, "W") },
      ]} />

      <p className="rounded-md border border-subtle bg-raised px-3 py-2 text-[13px] text-sub">
        Vias: the lesson's rule of thumb is about 0.5 A per 0.3 mm via, so this current wants at least <strong className="text-body">{Math.ceil(i / 0.5)}</strong> in parallel.
        For comparison, treating a 0.3 mm barrel as a strip π × 0.3 mm wide with 20 µm plating (an assumed typical value; ask your fab) in the same formula estimates {viaIpc.toFixed(1)} A at {dT} °C. That is an estimate only; the rule of thumb leaves margin for thin plating and heat from neighbours.
      </p>
    </Frame>
  );
}
