import { useState } from "react";
import { Choice, Frame, Plot, Readouts, Slider, fmt } from "./kit";

/** Link budget: free-space path loss against the allowed path loss for a chosen radio. Used in i10. */

type Radio = "mcs7" | "b1" | "ble" | "lora";
type Sf = "7" | "8" | "9" | "10" | "11" | "12";

/** Sensitivities: ESP32 datasheet (Wi-Fi, BLE) and Semtech SX1276 at 125 kHz (LoRa). BLE is not in the lesson. */
const RADIOS: Record<Radio, { label: string; mhz: number; tx: number; sens: number }> = {
  mcs7: { label: "Wi-Fi MCS7", mhz: 2440, tx: 20, sens: -73 },
  b1: { label: "Wi-Fi 1 Mbit/s", mhz: 2440, tx: 20, sens: -98 },
  ble: { label: "BLE 1M", mhz: 2440, tx: 9, sens: -97 },
  lora: { label: "LoRa 866 MHz", mhz: 866, tx: 14, sens: -137 },
};
const LORA_SENS: Record<Sf, number> = { "7": -123, "8": -126, "9": -129, "10": -132, "11": -134.5, "12": -137 };

/** Free-space path loss in dB, distance in km, frequency in MHz. */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export const fspl = (dKm: number, fMhz: number) => 20 * Math.log10(dKm) + 20 * Math.log10(fMhz) + 32.44;
/** Largest path loss the link can absorb and still keep the fade margin. */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export const allowedLoss = (tx: number, gtx: number, grx: number, cable: number, sens: number, fade: number) =>
  tx + gtx + grx - cable - sens - fade;
/** Distance in km at which free-space loss equals the allowed loss. */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export const maxRangeKm = (loss: number, fMhz: number) => 10 ** ((loss - 32.44 - 20 * Math.log10(fMhz)) / 20);

const km = (d: number) => (d < 1 ? `${fmt(d * 1000)} m` : `${fmt(d)} km`);

export default function LinkBudget() {
  const [radio, setRadio] = useState<Radio>("mcs7");
  const [sf, setSf] = useState<Sf>("12");
  const [tx, setTx] = useState(20);
  const [gtx, setGtx] = useState(2);
  const [grx, setGrx] = useState(2);
  const [cable, setCable] = useState(0);
  const [fade, setFade] = useState(20);
  const [logD, setLogD] = useState(-1); // log10 of distance in km; -1 is 100 m

  const r = RADIOS[radio], f = r.mhz, d = 10 ** logD;
  const sens = radio === "lora" ? LORA_SENS[sf] : r.sens;
  const loss = fspl(d, f), prx = tx + gtx + grx - cable - loss;
  const allowed = allowedLoss(tx, gtx, grx, cable, sens, fade), range = maxRangeKm(allowed, f);
  const margin = prx - sens, spare = margin - fade;

  const curve = Array.from({ length: 121 }, (_, i): [number, number] => { const x = 10 ** (-3 + i / 20); return [x, fspl(x, f)]; });

  return (
    <Frame title="Link budget and free-space range"
      note="Defaults are the lesson's two ESP32s: 80.19 dB at 100 m, P_rx = -56.2 dBm, 16.8 dB over the MCS7 sensitivity. Now pick LoRa at SF12 with 14 dBm: 135 dB allowed with a 20 dB fade margin, about 155 km in free space, then step down to SF7.">
      <Choice label="Radio" value={radio} onChange={(v) => { setRadio(v); setTx(RADIOS[v].tx); }}
        options={(Object.keys(RADIOS) as Radio[]).map((k) => ({ value: k, label: RADIOS[k].label }))} />
      {radio === "lora" && (
        <Choice label="Spreading factor" value={sf} onChange={setSf}
          options={(Object.keys(LORA_SENS) as Sf[]).map((k) => ({ value: k, label: `SF${k}` }))} />
      )}
      <div className="grid gap-4 sm:grid-cols-3">
        <Slider label="TX power" value={tx} min={-10} max={30} onChange={setTx} format={(v) => `${v} dBm`} />
        <Slider label="TX antenna gain" value={gtx} min={0} max={12} step={0.5} onChange={setGtx} format={(v) => `${v} dBi`} />
        <Slider label="RX antenna gain" value={grx} min={0} max={12} step={0.5} onChange={setGrx} format={(v) => `${v} dBi`} />
        <Slider label="Cable loss (total)" value={cable} min={0} max={10} step={0.5} onChange={setCable} format={(v) => `${v} dB`} />
        <Slider label="Fade margin" value={fade} min={0} max={30} onChange={setFade} format={(v) => `${v} dB`} />
        <Slider label="Distance" value={logD} min={-3} max={3} step={0.05} onChange={setLogD} format={() => km(d)} />
      </div>
      <p className="text-[13px] text-sub">{f} MHz, sensitivity {sens} dBm{radio === "ble" ? " (ESP32 datasheet figure, not from the lesson)" : ""}.</p>
      <Plot logX x={[0.001, 1000]} y={[20, 170]} xLabel="distance (km, log scale)" yLabel="path loss (dB)"
        series={[{ label: `free-space loss at ${f} MHz`, points: curve }]}
        markers={[{ y: allowed, label: `allowed ${allowed.toFixed(1)} dB` }, { x: d, label: km(d) }]} />
      <Readouts items={[
        { label: `FSPL at ${km(d)}`, value: `${loss.toFixed(2)} dB` },
        { label: "Received power P_rx", value: `${prx.toFixed(1)} dBm` },
        { label: "Margin over sensitivity", value: `${margin.toFixed(1)} dB`, tone: margin < 0 ? "bad" : undefined },
        { label: `Spare after ${fade} dB fade margin`, value: `${spare.toFixed(1)} dB`, tone: spare >= 0 ? "ok" : "bad" },
        { label: "Allowed path loss", value: `${allowed.toFixed(1)} dB` },
        { label: "Max free-space range", value: km(range) },
      ]} />
    </Frame>
  );
}
