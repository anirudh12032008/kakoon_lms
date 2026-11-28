import { useState } from "react";
import { Choice, Frame, Plot, Readouts, Slider, fmt } from "./kit";

/**
 * Brushed DC motor (the lesson's TT gear motor) behind an H-bridge driver: speed-torque line,
 * current and operating point, with driver losses. Used in i9.
 */

// The lesson's measured TT motor: R = 4.0 Ω, 200 rpm and 0.15 A at no load on 6.0 V, 1:48 gearbox at 60%.
const MOTOR = { R: 4.0, I0: 0.15, G: 48, etaG: 0.6, K: (6.0 - 0.15 * 4.0) / ((200 * 48 * 2 * Math.PI) / 60) };

export type Driver = "ideal" | "l298n" | "tb6612" | "drv8833";
const DRIVERS: Record<Driver, { label: string; ron: number; rating: number; peak?: number }> = {
  ideal: { label: "None (direct)", ron: 0, rating: Infinity },
  l298n: { label: "L298N", ron: 0, rating: 2 },
  tb6612: { label: "TB6612FNG", ron: 0.5, rating: 1.2, peak: 3.2 },
  drv8833: { label: "DRV8833", ron: 0.36, rating: 1.5 },
};

export interface MotorIn { Vs: number; duty: number; tauOut: number; driver: Driver; l298Drop: number }
export interface MotorOut {
  I: number; w: number; rpmOut: number; Vm: number; stalled: boolean;
  Istall: number; tauStallOut: number; pIn: number; pShaft: number; pOut: number; pDriver: number; eff: number;
}

/**
 * Steady state, averaged over the PWM period, motor-shaft torque = K (I - I0).
 * MOSFET drivers (slow decay): the motor sees duty × Vs through R + Ron the whole period.
 * L298N: a fixed bipolar drop during the on time, so the motor sees duty × (Vs - drop).
 * ponytail: ignores inductance ripple, switching loss and the L298N drop's rise with current.
 */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for a self-check
export function motorPoint(p: MotorIn): MotorOut {
  const { R, I0, G, etaG, K } = MOTOR, d = DRIVERS[p.driver];
  const isL = p.driver === "l298n";
  const veff = Math.max(0, isL ? p.duty * (p.Vs - p.l298Drop) : p.duty * p.Vs);
  const rTot = R + d.ron;
  const Istall = veff / rTot;
  const tauM = p.tauOut / (G * etaG);
  let I = I0 + tauM / K, w = (veff - I * rTot) / K, stalled = false;
  if (w <= 0) { w = 0; I = Istall; stalled = true; }
  const Vm = isL ? veff : veff - I * d.ron;
  const pIn = p.duty * p.Vs * I;
  const pDriver = isL ? p.l298Drop * I * p.duty : I * I * d.ron;
  const pShaft = stalled ? 0 : tauM * w;
  return {
    I, w, rpmOut: (w / G) * 60 / (2 * Math.PI), Vm, stalled, Istall,
    tauStallOut: Math.max(0, K * (Istall - I0) * G * etaG),
    pIn, pShaft, pOut: pShaft * etaG, pDriver, eff: pIn > 0 ? pShaft / pIn : 0,
  };
}

const TMAX = 0.3;

export default function DcMotor() {
  const [Vs, setVs] = useState(6);
  const [duty, setDuty] = useState(100);
  const [tau, setTau] = useState(0.104);
  const [driver, setDriver] = useState<Driver>("ideal");
  const [drop, setDrop] = useState(2.0);

  const base = { Vs, duty: duty / 100, driver, l298Drop: drop };
  const op = motorPoint({ ...base, tauOut: tau });
  const speed: [number, number][] = [], current: [number, number][] = [];
  for (let i = 0; i <= 150; i++) {
    const t = (TMAX * i) / 150, q = motorPoint({ ...base, tauOut: t });
    speed.push([t, q.rpmOut]); current.push([t, q.I]);
  }
  const d = DRIVERS[driver];
  const over = op.I > d.rating;
  const startOver = op.Istall > (d.peak ?? d.rating);

  return (
    <Frame title="DC motor and H-bridge driver"
      note="With no driver, 6 V, 100% duty and 0.104 N·m you are at the lesson's maximum-power point: about 100 rpm, 0.83 A, 1.82 W and 37%. Now pick the L298N and watch speed and efficiency fall, then a MOSFET driver.">
      <Choice label="Driver" value={driver} onChange={setDriver}
        options={(Object.keys(DRIVERS) as Driver[]).map((k) => ({ value: k, label: DRIVERS[k].label }))} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Slider label="Supply voltage" value={Vs} min={3} max={12} step={0.1} onChange={setVs} format={(v) => `${v.toFixed(1)} V`} />
        <Slider label="PWM duty" value={duty} min={0} max={100} step={1} onChange={setDuty} format={(v) => `${v} %`} />
        <Slider label="Load torque (output shaft)" value={tau} min={0} max={TMAX} step={0.001} onChange={setTau}
          format={(v) => `${v.toFixed(3)} N·m (${(v * 10.197).toFixed(2)} kg·cm)`} />
        {driver === "l298n" && <Slider label="L298N total drop" value={drop} min={1.8} max={3.2} step={0.1} onChange={setDrop} format={(v) => `${v.toFixed(1)} V`} />}
      </div>
      <p className="text-[13px] text-sub">
        Motor: R = 4.0 Ω, K = {(MOTOR.K * 1000).toFixed(2)} mV·s/rad, I0 = 0.15 A, 1:48 gearbox at 60%.
        {d.ron > 0 && ` ${d.label}: ${d.ron} Ω on-resistance (high side + low side) in series.`}
        {driver === "l298n" && " L298N: two bipolar switches, a roughly fixed drop (datasheet 1.8 to 3.2 V at 1 A)."}
      </p>
      <Plot x={[0, TMAX]} y={[0, 450]} height={190} xLabel="load torque at output shaft (N·m)" yLabel="speed (rpm)"
        series={[{ label: "speed", points: speed }]}
        markers={[{ x: tau, label: "load" }, { y: op.rpmOut, label: `${op.rpmOut.toFixed(0)} rpm` }]} />
      <Plot x={[0, TMAX]} y={[0, 3]} height={170} xLabel="load torque at output shaft (N·m)" yLabel="current (A)"
        series={[{ label: "current", points: current, color: "var(--k-warning)" }]}
        markers={[{ x: tau, label: "load" }, { y: op.I, label: `${op.I.toFixed(2)} A` }, ...(Number.isFinite(d.rating) ? [{ y: d.rating, label: `${d.label} rating` }] : [])]} />
      <Readouts items={[
        { label: "Output speed", value: op.stalled ? "0 rpm (stalled)" : `${op.rpmOut.toFixed(1)} rpm`, tone: op.stalled ? "bad" : undefined },
        { label: "Motor current", value: `${op.I.toFixed(3)} A`, tone: over ? "bad" : undefined },
        { label: "Average motor voltage", value: `${op.Vm.toFixed(2)} V` },
        { label: "Motor shaft power", value: `${fmt(op.pShaft)} W` },
        { label: "Driver loss", value: `${fmt(op.pDriver)} W`, tone: op.pDriver > 1 ? "warn" : undefined },
        { label: "Efficiency (motor shaft / supply)", value: `${(100 * op.eff).toFixed(1)} %` },
        { label: "Stall current (every start)", value: `${op.Istall.toFixed(2)} A`, tone: startOver ? "warn" : undefined },
        { label: "Stall torque (output shaft)", value: `${op.tauStallOut.toFixed(3)} N·m` },
        { label: "Supply power", value: `${fmt(op.pIn)} W` },
      ]} />
      {over && <p className="text-error-c">Warning: {op.I.toFixed(2)} A is above the {d.label}'s {d.rating} A continuous rating. It will overheat or shut down.</p>}
      {!over && startOver && <p className="text-warning-c">Warning: the stall current {op.Istall.toFixed(2)} A, drawn at every start, is above the {d.label}'s {d.peak ? `${d.peak} A peak` : `${d.rating} A`} rating.</p>}
      {op.stalled && <p className="text-warning-c">The load is more than the motor can turn at this voltage and duty: it is stalled and drawing V / R.</p>}
    </Frame>
  );
}
