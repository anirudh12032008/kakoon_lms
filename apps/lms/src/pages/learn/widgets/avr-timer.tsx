import { useId, useState } from "react";
import { Choice, Frame, Readouts, si } from "./kit";

/**
 * ATmega328P timer calculator at 16 MHz: normal, CTC, Fast PWM and phase-correct PWM on
 * Timer0, Timer1 and Timer2, plus a search for prescaler and TOP. Used in i5.
 * Formulas from the ATmega328P datasheet timer chapters (same as the lesson).
 */

export type TimerId = "0" | "1" | "2";
export type Mode = "normal" | "ctc" | "fast8" | "fastTop" | "pc8" | "pcTop";

export const F_CLK = 16_000_000;
const TIMERS: Record<TimerId, { bits: 8 | 16; pres: number[]; pinA: string; pinB: string }> = {
  "0": { bits: 8, pres: [1, 8, 64, 256, 1024], pinA: "D6", pinB: "D5" },
  "1": { bits: 16, pres: [1, 8, 64, 256, 1024], pinA: "D9", pinB: "D10" },
  "2": { bits: 8, pres: [1, 8, 32, 64, 128, 256, 1024], pinA: "D11", pinB: "D3" },
};
const WGM: Record<Mode, [number, number]> = { normal: [0, 0], ctc: [2, 4], fast8: [3, 5], fastTop: [7, 14], pc8: [1, 1], pcTop: [5, 10] };
const variableTop = (m: Mode) => m === "ctc" || m === "fastTop" || m === "pcTop";
const isPwm = (m: Mode) => m !== "normal" && m !== "ctc";
/** Smallest TOP the datasheet allows: 2-bit PWM (TOP = 3); CTC can match at 0. */
const minTop = (m: Mode) => (isPwm(m) ? 3 : 0);

export interface TimerResult {
  top: number; tick: number;
  f: number;          // overflow rate (normal), match rate (CTC) or PWM frequency
  fPin: number;       // pin frequency: CTC toggle gives f / 2, PWM gives f
  bits: number | null; duty: number | null; wgm: number; cs: string;
}

/** What the timer does for these settings. `top` and `ocr` are clamped to legal values. */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for a self-check
export function timerOut(timer: TimerId, mode: Mode, N: number, topIn: number, ocrIn: number, fclk = F_CLK): TimerResult {
  const T = TIMERS[timer], max = 2 ** T.bits - 1;
  const top = mode === "normal" ? max : mode === "fast8" || mode === "pc8" ? 255 : Math.min(max, Math.max(minTop(mode), Math.round(topIn)));
  const ocr = Math.min(top, Math.max(0, Math.round(ocrIn)));
  const tick = N / fclk;
  const pc = mode === "pc8" || mode === "pcTop";
  const f = pc ? fclk / (2 * N * top) : fclk / (N * (top + 1));
  const duty = !isPwm(mode) ? null : pc ? ocr / top : (ocr + 1) / (top + 1);
  return {
    top, tick, f, fPin: mode === "ctc" ? f / 2 : f,
    bits: isPwm(mode) ? Math.log2(top + 1) : null, duty,
    wgm: WGM[mode][timer === "1" ? 1 : 0],
    cs: (T.pres.indexOf(N) + 1).toString(2).padStart(3, "0"),
  };
}

export interface Fit { N: number; top: number; f: number; err: number }

/**
 * Settings that give `target` Hz (the match rate in CTC, the PWM or overflow rate otherwise).
 * Variable-TOP modes: every prescaler whose rounded TOP fits, smallest prescaler first (best resolution).
 * Fixed-TOP modes: every prescaler, closest first.
 */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for a self-check
export function findSettings(timer: TimerId, mode: Mode, target: number, fclk = F_CLK): Fit[] {
  const T = TIMERS[timer], max = 2 ** T.bits - 1, out: Fit[] = [];
  for (const N of T.pres) {
    let top: number;
    if (variableTop(mode)) {
      top = Math.round(mode === "pcTop" ? fclk / (2 * N * target) : fclk / (N * target) - 1);
      if (top < minTop(mode) || top > max) continue;
    } else top = timerOut(timer, mode, N, 0, 0, fclk).top;
    const f = timerOut(timer, mode, N, top, 0, fclk).f;
    out.push({ N, top, f, err: (f - target) / target });
  }
  return variableTop(mode) ? out : out.sort((a, b) => Math.abs(a.err) - Math.abs(b.err));
}

const MODES: { value: Mode; label: string }[] = [
  { value: "normal", label: "Normal" },
  { value: "ctc", label: "CTC" },
  { value: "fast8", label: "Fast PWM 8-bit" },
  { value: "fastTop", label: "Fast PWM, variable TOP" },
  { value: "pc8", label: "Phase-correct 8-bit" },
  { value: "pcTop", label: "Phase-correct, variable TOP" },
];

const PRESETS: { label: string; timer: TimerId; mode: Mode; N: number; top: number; ocr: number }[] = [
  { label: "2 Hz CTC event", timer: "1", mode: "ctc", N: 256, top: 31249, ocr: 0 },
  { label: "1 kHz on D11", timer: "2", mode: "ctc", N: 64, top: 124, ocr: 0 },
  { label: "50 Hz servo", timer: "1", mode: "fastTop", N: 8, top: 39999, ocr: 2999 },
  { label: "D5, D6 default", timer: "0", mode: "fast8", N: 64, top: 255, ocr: 127 },
  { label: "D9, D10 default", timer: "1", mode: "pc8", N: 64, top: 255, ocr: 127 },
  { label: "20 kHz motor PWM", timer: "1", mode: "fastTop", N: 1, top: 799, ocr: 399 },
];

function NumField({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block font-semibold">{label}</label>
      <input id={id} type="number" inputMode="numeric" min={min} max={max} step={1} value={value}
        onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v)) onChange(Math.min(max, Math.max(min, Math.round(v)))); }}
        className="input input-sm mt-1 w-32 border-subtle bg-raised font-mono text-body" />
      <span className="ml-2 text-[12px] text-sub">{min} to {max}</span>
    </div>
  );
}

const hz = (f: number) => (f >= 1000 ? si(f, "Hz", 4) : `${+f.toPrecision(4)} Hz`);

export default function AvrTimer() {
  const targetId = useId();
  const [timer, setTimer] = useState<TimerId>("1");
  const [mode, setMode] = useState<Mode>("ctc");
  const [N, setN] = useState(256);
  const [top, setTop] = useState(31249);
  const [ocr, setOcr] = useState(0);
  const [target, setTarget] = useState("2");

  const T = TIMERS[timer], max = 2 ** T.bits - 1;
  const r = timerOut(timer, mode, N, top, ocr);
  const ocrShown = Math.min(r.top, ocr);
  const topReg = timer === "1" && mode !== "ctc" ? "ICR1" : `OCR${timer}A`;
  const dutyReg = mode === "fastTop" || mode === "pcTop" ? (timer === "1" ? "OCR1A" : `OCR${timer}B`) : `OCR${timer}A`;
  const dutyPin = mode === "fastTop" || mode === "pcTop" ? (timer === "1" ? T.pinA : T.pinB) : T.pinA;

  const pickTimer = (t: TimerId) => {
    setTimer(t);
    if (!TIMERS[t].pres.includes(N)) setN(64);         // 32 and 128 exist only on Timer2
    const m = 2 ** TIMERS[t].bits - 1;
    setTop((v) => Math.min(m, v)); setOcr((v) => Math.min(m, v));
  };
  const pickMode = (m: Mode) => { setMode(m); if (isPwm(m)) setTop((v) => Math.max(minTop(m), v)); };
  const preset = (p: (typeof PRESETS)[number]) => {
    setTimer(p.timer); setMode(p.mode); setN(p.N); setTop(p.top); setOcr(p.ocr);
    setTarget(String(+timerOut(p.timer, p.mode, p.N, p.top, p.ocr).f.toPrecision(6)));
  };

  const tgt = Number(target);
  const fits = Number.isFinite(tgt) && tgt > 0 ? findSettings(timer, mode, tgt) : [];
  const fLabel = mode === "normal" ? "Overflow rate" : mode === "ctc" ? "Match rate (interrupt)" : "PWM frequency";

  return (
    <Frame title="ATmega328P timer calculator (16 MHz)"
      note="Load each preset and check it against the lesson: 2 Hz from N = 256 and OCR1A = 31249, 50 Hz from ICR1 = 39999, 976.6 Hz and 490.2 Hz for analogWrite. Then type a target frequency and see which prescalers can reach it.">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Presets from the lesson">
        {PRESETS.map((p) => (
          <button key={p.label} type="button" onClick={() => preset(p)}
            className="min-h-9 rounded-md border border-subtle px-3 text-[13px] font-semibold text-sub hover:bg-hover">{p.label}</button>
        ))}
      </div>
      <Choice label="Timer" value={timer} onChange={pickTimer}
        options={[{ value: "0", label: "Timer0 (8-bit)" }, { value: "1", label: "Timer1 (16-bit)" }, { value: "2", label: "Timer2 (8-bit)" }]} />
      <Choice label="Mode" value={mode} onChange={pickMode} options={MODES} />
      <Choice label="Prescaler N" value={String(N)} onChange={(v) => setN(Number(v))} options={T.pres.map((p) => ({ value: String(p), label: String(p) }))} />
      <div className="flex flex-wrap gap-4">
        {variableTop(mode)
          ? <NumField label={`TOP = ${topReg}`} value={r.top} min={minTop(mode)} max={max} onChange={setTop} />
          : <p className="self-center text-[13px]">TOP is fixed at <span className="font-mono">{r.top}</span>{mode === "normal" ? ` (counter maximum, 2^${T.bits} - 1)` : " (8-bit mode)"}.</p>}
        {isPwm(mode) && <NumField label={`Duty: ${dutyReg} (pin ${dutyPin})`} value={ocrShown} min={0} max={r.top} onChange={setOcr} />}
      </div>
      <p className="font-mono text-[13px] text-sub">
        {mode === "normal" && `f = 16 MHz / (${N} × 2^${T.bits})`}
        {(mode === "ctc" || mode === "fast8" || mode === "fastTop") && `f = 16 MHz / (${N} × (1 + ${r.top}))`}
        {(mode === "pc8" || mode === "pcTop") && `f = 16 MHz / (2 × ${N} × ${r.top})`}
        {` = ${hz(r.f)}`}
        {r.duty !== null && (mode === "pc8" || mode === "pcTop" ? `, duty = ${ocrShown} / ${r.top}` : `, duty = (${ocrShown} + 1) / (${r.top} + 1)`)}
      </p>
      <Readouts items={[
        { label: fLabel, value: hz(r.f) },
        { label: "Period", value: si(1 / r.f, "s", 4) },
        ...(mode === "ctc" ? [{ label: `Pin ${T.pinA} if toggled`, value: hz(r.fPin) }] : []),
        { label: "Tick (N / f_clk)", value: si(r.tick, "s") },
        ...(r.bits !== null ? [{ label: "Resolution", value: `${r.top + 1} steps, ${r.bits.toFixed(2)} bits` }] : []),
        ...(r.duty !== null ? [{ label: "Duty (non-inverting)", value: `${(100 * r.duty).toFixed(2)} %`, tone: mode === "fast8" || mode === "fastTop" ? (ocrShown === 0 ? "warn" as const : undefined) : undefined }] : []),
        ...(r.duty !== null ? [{ label: "High time per period", value: si(r.duty / r.f, "s", 4) }] : []),
        { label: "WGM mode, CS2:0 bits", value: `mode ${r.wgm}, ${r.cs}` },
      ]} />
      {r.duty !== null && (mode === "fast8" || mode === "fastTop") && ocrShown === 0 &&
        <p className="text-warning-c">In Fast PWM, OCR = 0 still gives a one-tick spike each period; the pin is never fully off.</p>}
      {timer === "0" && <p className="text-warning-c">Timer0 drives millis() and delay(): changing it breaks them.</p>}

      <div className="space-y-2 rounded-md border border-subtle p-3">
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={targetId} className="font-semibold">Find settings for a target {mode === "ctc" ? "match rate" : "frequency"}</label>
          <input id={targetId} type="number" min={0} step="any" value={target} onChange={(e) => setTarget(e.target.value)}
            className="input input-sm w-32 border-subtle bg-raised font-mono text-body" />
          <span>Hz</span>
        </div>
        {mode === "ctc" && <p className="text-[13px] text-sub">In CTC a toggled pin runs at half the match rate: for a 1 kHz square wave, ask for 2000 Hz.</p>}
        {fits.length === 0
          ? <p className="text-warning-c">No prescaler on Timer{timer} reaches that {variableTop(mode) ? `with TOP from ${minTop(mode)} to ${max}` : "frequency"}. Try another timer or mode.</p>
          : (
            <table className="w-full text-left text-[13px]">
              <caption className="text-left text-sub">{variableTop(mode) ? "Every prescaler that fits, smallest first (finest resolution)." : "TOP is fixed, so only the prescaler changes; closest first."}</caption>
              <thead><tr className="text-sub"><th className="py-1 font-normal">N</th><th className="font-normal">TOP</th><th className="font-normal">gives</th><th className="font-normal">error</th><th><span className="sr-only">Apply</span></th></tr></thead>
              <tbody className="font-mono">
                {fits.map((s) => (
                  <tr key={s.N} className="border-t border-subtle">
                    <td className="py-1">{s.N}</td><td>{s.top}</td><td>{hz(s.f)}</td>
                    <td className={Math.abs(s.err) < 1e-9 ? "text-success-c" : Math.abs(s.err) > 0.01 ? "text-warning-c" : ""}>{Math.abs(s.err) < 1e-9 ? "exact" : `${(100 * s.err).toFixed(3)} %`}</td>
                    <td><button type="button" onClick={() => { setN(s.N); setTop(s.top); }} className="min-h-8 rounded border border-subtle px-3 font-sans font-semibold hover:bg-hover" aria-label={`Use N = ${s.N}, TOP = ${s.top}`}>Use</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </div>
    </Frame>
  );
}
