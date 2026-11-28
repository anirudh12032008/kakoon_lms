import { useState } from "react";
import { Choice, Frame, Plot, Readouts, Slider, si } from "./kit";

const E12 = [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82];
const VBE = 0.7; // V across the base when the transistor is on

/** Largest E12 standard value at or below r (ohms): a smaller resistor gives a bit more base current, never less. */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for a self-check
export function e12AtOrBelow(r: number): number {
  let best = 10;
  for (let k = 0; k <= 6; k++) for (const m of E12) {
    const v = m * 10 ** k;
    if (v <= r * (1 + 1e-9)) best = v;
  }
  return best;
}

/**
 * Base resistor for a transistor switch. The minimum base current is load / gain;
 * the design gives `overdrive` times that so the transistor switches fully on.
 */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for a self-check
export function baseResistor(vPin: number, load: number, gain: number, overdrive: number) {
  const ibMin = load / gain;
  const exact = (vPin - VBE) / (ibMin * overdrive);
  const std = e12AtOrBelow(exact);
  const ib = (vPin - VBE) / std;
  return { ibMin, exact, std, ib, times: ib / ibMin };
}

type Board = "uno" | "esp32";
type Load = "relay" | "pump" | "strip";
const LOADS: Record<Load, { label: string; amps: number; volts: number; coil: boolean; tauMs: number }> = {
  relay: { label: "Relay coil (5 V, 70 Ω)", amps: 5 / 70, volts: 5, coil: true, tauMs: 1.4 },      // 0.1 H / 70 Ω
  pump: { label: "Small 5 V pump", amps: 0.2, volts: 5, coil: true, tauMs: 1 },
  strip: { label: "12 V LED strip, 0.5 A", amps: 0.5, volts: 12, coil: false, tauMs: 0 },
};

const T_OFF = 3, T_END = 10; // ms: the pin goes LOW at T_OFF

/** Voltage at the transistor around switch-off (a sketch, not to scale for the spike). */
function sketch(vs: number, coil: boolean, diode: boolean, tauMs: number): [number, number][] {
  const on: [number, number][] = [[0, 0.2], [T_OFF, 0.2]];
  if (!coil) return [...on, [T_OFF, vs], [T_END, vs]];
  if (diode) return [...on, [T_OFF, vs + VBE], [T_OFF + 3 * tauMs, vs + VBE], [T_OFF + 3 * tauMs, vs], [T_END, vs]];
  return [...on, [T_OFF, 700], [T_OFF + 0.05, vs], [T_END, vs]]; // the plot clips the 700 V peak
}

/** Transistor switch: base resistor, pin current and the flyback diode. Used in b7. */
export default function TransistorSwitch() {
  const [board, setBoard] = useState<Board>("uno");
  const [load, setLoad] = useState<Load>("relay");
  const [gain, setGain] = useState(100);
  const [over, setOver] = useState(5);
  const [diode, setDiode] = useState<"yes" | "no">("yes");
  const vPin = board === "uno" ? 5 : 3.3;
  const L = LOADS[load];
  const r = baseResistor(vPin, L.amps, gain, over);
  const ib1k = (vPin - VBE) / 1000;
  const pinBad = r.ib > 0.02;

  return (
    <Frame title="Transistor switch: base resistor and flyback diode"
      note="The defaults are the lesson's relay: 71 mA at gain 100 needs at least 0.71 mA, and the lesson's 1 kΩ gives 4.3 mA on the Uno or 2.6 mA on the ESP32. Now pick the 12 V LED strip and watch the pin current pass 20 mA, then remove the diode on the relay to see the spike.">
      <Choice label="Board pin" value={board} onChange={setBoard} options={[
        { value: "uno", label: "Uno (5 V pin)" }, { value: "esp32", label: "ESP32 (3.3 V pin)" },
      ]} />
      <Choice label="Load" value={load} onChange={setLoad} options={(Object.keys(LOADS) as Load[]).map((k) => ({ value: k, label: LOADS[k].label }))} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Slider label="Transistor gain (hFE)" value={gain} min={30} max={300} step={10} onChange={setGain} />
        <Slider label="Base current, times the minimum" value={over} min={1} max={10} onChange={setOver} format={(v) => `${v}×`} />
      </div>
      <Readouts items={[
        { label: "Load current", value: si(L.amps, "A") },
        { label: "Minimum base current = load / gain", value: si(r.ibMin, "A") },
        { label: `Base resistor for ${over}× (exact)`, value: si(r.exact, "Ω") },
        { label: "Standard value (next one down)", value: si(r.std, "Ω") },
        { label: "Pin current with that value", value: si(r.ib, "A"), tone: pinBad ? "bad" : "ok" },
        { label: "With the lesson's 1 kΩ", value: `${si(ib1k, "A")}, ${(ib1k / r.ibMin).toFixed(1)}×`, tone: ib1k / r.ibMin < 2 ? "warn" : undefined },
      ]} />
      <p className="text-[13px] text-sub">Pin current = (pin voltage − 0.7 V) / base resistor. The 0.7 V is lost across the transistor's base.</p>
      {pinBad && (
        <p role="status" className="rounded-md border border-[var(--k-warning)] px-3 py-2 text-[13px]"><strong>Warning: </strong>
          The pin would have to give more than 20 mA. A small transistor cannot switch this load from a pin; use a logic-level MOSFET instead.</p>
      )}

      <Choice label="Flyback diode across the load" value={diode} onChange={setDiode} options={[
        { value: "yes", label: "Fitted" }, { value: "no", label: "Missing" },
      ]} />
      <Plot x={[0, T_END]} y={[0, 20]} xLabel="time (ms)" yLabel="voltage at transistor (V)" height={200}
        series={[{ label: "sketch, not to scale", points: sketch(L.volts, L.coil, diode === "yes", L.tauMs) }]}
        markers={[{ x: T_OFF, label: "pin goes LOW" }]} />
      <p className="-mt-3 text-[12px] text-sub">A sketch, not to scale: before switch-off the transistor is fully on and drops about 0.2 V.</p>
      <p role="status" className="text-[13px]">
        {!L.coil ? "An LED strip has no coil, so it gives no kick-back: the voltage simply rises to the supply. No flyback diode is needed."
          : diode === "yes" ? `The coil's current loops round through the diode and dies away in a few milliseconds. The transistor sees only ${(L.volts + VBE).toFixed(1)} V, the supply plus 0.7 V.`
          : "No diode: the coil's current is cut dead and the spike shoots off the top of this chart, to hundreds of volts (about 700 V in the lesson's example). That can destroy the transistor."}
      </p>
    </Frame>
  );
}
