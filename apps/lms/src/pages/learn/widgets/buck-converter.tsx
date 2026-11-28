import { useState } from "react";
import { Frame, Plot, Readouts, Slider, si } from "./kit";

/**
 * Ideal diode buck with a regulated output. CCM: D = Vout/Vin, triangle of ΔI around Iout.
 * DCM (Iout < ΔI_CCM/2): the controller lowers D so that Iout = ½ Ipk (D + D2), with D2 = D (Vin - Vout)/Vout.
 * Output and input-capacitor ripple are found by integrating the waveform over one period, so both modes use one path.
 */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for a self-check
export function buck(vin: number, vout: number, iout: number, fsw: number, l: number, cout: number, esr: number) {
  const T = 1 / fsw;
  const dCcm = vout / vin;
  const dICcm = ((vin - vout) * dCcm * T) / l;
  const boundary = dICcm / 2;
  const ccm = iout >= boundary;
  const d = ccm ? dCcm : Math.sqrt((2 * l * fsw * iout * vout) / ((vin - vout) * vin));
  const d2 = ccm ? 1 - d : (d * (vin - vout)) / vout;
  const rise = ((vin - vout) * d * T) / l;
  const imin = ccm ? iout - rise / 2 : 0;
  const ipk = imin + rise;
  /** Inductor current at time t (any t, periodic). */
  const iL = (t: number) => {
    const x = ((t % T) + T) % T / T;
    if (x < d) return imin + (rise * x) / d;
    if (x < d + d2) return ipk - ((ipk - imin) * (x - d)) / d2;
    return 0;
  };
  // Integrate one period: capacitor charge swing, input current RMS ripple.
  const N = 4000;
  let q = 0, qMin = 0, qMax = 0, sumIn = 0, sumIn2 = 0;
  for (let k = 0; k < N; k++) {
    const t = ((k + 0.5) / N) * T;
    const i = iL(t);
    q += ((i - iout) * T) / N;
    qMin = Math.min(qMin, q); qMax = Math.max(qMax, q);
    const iin = t < d * T ? i : 0;
    sumIn += iin / N; sumIn2 += (iin * iin) / N;
  }
  return {
    ccm, d, d2, ripple: ipk - imin, ipk, imin, boundary, iL,
    vRipC: (qMax - qMin) / cout, vRipEsr: (ipk - imin) * esr,
    icinRms: Math.sqrt(Math.max(0, sumIn2 - sumIn * sumIn)),
  };
}

const PERIODS = 3;

/** Buck converter design check with the inductor current waveform. Used in a2. */
export default function BuckConverter() {
  const [vin, setVin] = useState(12);
  const [vout, setVout] = useState(5);
  const [iout, setIout] = useState(2);
  const [fsw, setFsw] = useState(500e3);
  const [l, setL] = useState(10e-6);
  const [cout, setCout] = useState(22e-6);
  const [esr, setEsr] = useState(0.005);
  const vo = Math.min(vout, vin - 0.5);
  const b = buck(vin, vo, iout, fsw, l, cout, esr);
  const wave: [number, number][] = [];
  for (let i = 0; i <= 600; i++) { const p = (PERIODS * i) / 600; wave.push([p, b.iL(p / fsw)]); }
  return (
    <Frame title="Buck converter ripple and conduction mode"
      note="The defaults are the lesson's 12 V to 5 V, 2 A, 500 kHz design with 10 µH: 0.583 A ripple and a 2.29 A peak. Lower the load below 0.29 A and watch the current sit at zero for part of each cycle (DCM).">
      <div className="grid gap-4 sm:grid-cols-2">
        <Slider label="Vin" value={vin} min={3} max={36} step={0.5} onChange={setVin} format={(v) => `${v.toFixed(1)} V`} />
        <Slider label="Vout" value={vo} min={0.8} max={30} step={0.1} onChange={(v) => setVout(Math.min(v, vin - 0.5))} format={(v) => `${v.toFixed(1)} V`} />
        <Slider label="Iout" value={iout} min={0.02} max={5} step={0.01} onChange={setIout} format={(v) => `${v.toFixed(2)} A`} />
        <Slider label="f_sw" value={Math.log10(fsw)} min={4.7} max={6.5} step={0.01} onChange={(v) => setFsw(+(10 ** v).toPrecision(2))} format={() => si(fsw, "Hz")} />
        <Slider label="L" value={Math.log10(l)} min={-6.3} max={-4} step={0.01} onChange={(v) => setL(+(10 ** v).toPrecision(2))} format={() => si(l, "H")} />
        <Slider label="Cout (effective)" value={Math.log10(cout)} min={-6} max={-3.3} step={0.01} onChange={(v) => setCout(+(10 ** v).toPrecision(2))} format={() => si(cout, "F")} />
        <Slider label="ESR" value={esr * 1000} min={1} max={100} step={1} onChange={(v) => setEsr(v / 1000)} format={(v) => `${v} mΩ`} />
      </div>
      <Readouts items={[
        { label: "Mode", value: b.ccm ? "CCM" : "DCM", tone: b.ccm ? "ok" : "warn" },
        { label: b.ccm ? "Duty D = Vout/Vin" : "Duty D (DCM, lowered)", value: b.d.toFixed(3) },
        { label: "Ripple ΔI_L (p-p)", value: si(b.ripple, "A") },
        { label: "Peak inductor current", value: si(b.ipk, "A") },
        { label: "DCM boundary Iout = ΔI/2", value: si(b.boundary, "A") },
        { label: "Output ripple (C)", value: si(b.vRipC, "V") },
        { label: "Output ripple (ESR)", value: si(b.vRipEsr, "V") },
        { label: "Output ripple (sum)", value: si(b.vRipC + b.vRipEsr, "V"), tone: b.vRipC + b.vRipEsr > 0.02 ? "warn" : "ok" },
        { label: "Input cap RMS current", value: si(b.icinRms, "A") },
      ]} />
      <Plot x={[0, PERIODS]} y={[0, 6]} xLabel="time (switching periods)" yLabel="inductor current (A)"
        series={[{ label: "i_L", points: wave }]} markers={[{ y: iout, label: "Iout" }]} />
    </Frame>
  );
}
