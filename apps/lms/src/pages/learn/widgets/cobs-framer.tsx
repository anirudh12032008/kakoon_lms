import { useState } from "react";
import { Choice, Frame, Readouts, Slider } from "./kit";

/** COBS framing with CRC-16/CCITT-FALSE, encode and decode, with a bit-flip test. Same algorithms as a6's link.py. Used in a6. */

/** CRC-16/CCITT-FALSE: poly 0x1021, init 0xFFFF, no reflection, no final XOR. */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export function crc16(data: number[]): number {
  let crc = 0xffff;
  for (const b of data) {
    crc ^= b << 8;
    for (let k = 0; k < 8; k++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return crc;
}

/** COBS blocks exactly as link.py builds them: each is a code byte followed by its data. */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export function cobsBlocks(data: number[]): { code: number; data: number[] }[] {
  const out: { code: number; data: number[] }[] = [];
  let block: number[] = [];
  for (const b of data) {
    if (b === 0) { out.push({ code: block.length + 1, data: block }); block = []; }
    else {
      block.push(b);
      if (block.length === 254) { out.push({ code: 0xff, data: block }); block = []; }
    }
  }
  out.push({ code: block.length + 1, data: block });
  return out;
}

// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export const cobsEncode = (data: number[]) => cobsBlocks(data).flatMap((b) => [b.code, ...b.data]);

/** COBS decode as in link.py; null for a malformed frame. */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export function cobsDecode(enc: number[]): number[] | null {
  const out: number[] = [];
  let i = 0;
  while (i < enc.length) {
    const code = enc[i];
    if (code === 0 || i + code > enc.length) return null;
    out.push(...enc.slice(i + 1, i + code));
    i += code;
    if (code < 0xff && i < enc.length) out.push(0);
  }
  return out;
}

export type Rx =
  | { kind: "ok"; raw: number[] }
  | { kind: "cobs"; at: number }
  | { kind: "short"; at: number; raw: number[] | null }
  | { kind: "crc"; raw: number[]; want: number; got: number };

/**
 * Receiver: collect bytes up to the first 0x00, COBS-decode, then (with a CRC) check the last two bytes, little-endian.
 * `wire` includes the trailing delimiter.
 */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export function receive(wire: number[], withCrc: boolean): Rx {
  const end = wire.indexOf(0);
  const chunk = wire.slice(0, end);
  const raw = cobsDecode(chunk);
  if (end < wire.length - 1) return { kind: "short", at: end, raw };
  if (!raw) return { kind: "cobs", at: end };
  if (!withCrc) return { kind: "ok", raw };
  if (raw.length < 4) return { kind: "short", at: end, raw };
  const want = crc16(raw.slice(0, -2)), got = raw[raw.length - 2] | (raw[raw.length - 1] << 8);
  return want === got ? { kind: "ok", raw } : { kind: "crc", raw, want, got };
}

/** "11 22 0x00 33" or "112200" to bytes; null on bad input. */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export function parseHex(s: string): number[] | null {
  const t = s.replace(/0x/gi, "").replace(/[\s,]+/g, "");
  if (!/^[0-9a-f]*$/i.test(t) || t.length % 2) return null;
  return Array.from({ length: t.length / 2 }, (_, k) => parseInt(t.slice(2 * k, 2 * k + 2), 16));
}

const h2 = (b: number) => b.toString(16).toUpperCase().padStart(2, "0");
const hex = (a: number[]) => a.map(h2).join(" ");
const MAX = 300;

type Mode = "frame" | "raw";
const PRESETS: { label: string; mode: Mode; type?: string; seq?: string; bytes: string }[] = [
  { label: "LED command (self-test)", mode: "frame", type: "10", seq: "07", bytes: "01" },
  { label: "Hand example 11 22 00 33", mode: "raw", bytes: "11 22 00 33" },
  { label: "Quiz 05 00 07", mode: "raw", bytes: "05 00 07" },
  { label: "Check string 123456789", mode: "raw", bytes: "31 32 33 34 35 36 37 38 39" },
  { label: "All zeros", mode: "raw", bytes: "00 00 00" },
];

const cellCls = "inline-flex min-w-[2.1rem] justify-center rounded border px-1 py-0.5 font-mono text-[13px]";

export default function CobsFramer() {
  const [mode, setMode] = useState<Mode>("frame");
  const [type, setType] = useState("10");
  const [seq, setSeq] = useState("07");
  const [text, setText] = useState("01");
  const [flip, setFlip] = useState(false);
  const [fByte, setFByte] = useState(2);
  const [fBit, setFBit] = useState(2);

  const payload = parseHex(text);
  const t = parseHex(type), q = parseHex(seq);
  const headerOk = mode === "raw" || (t?.length === 1 && q?.length === 1);
  const ok = payload !== null && headerOk && payload.length <= MAX;

  const body = ok ? (mode === "frame" ? [t![0], q![0], ...payload!] : payload!) : [];
  const crc = crc16(body);
  const raw = mode === "frame" ? [...body, crc & 0xff, crc >> 8] : body;
  const blocks = cobsBlocks(raw);
  const enc = blocks.flatMap((b) => [b.code, ...b.data]);
  const wire = [...enc, 0];

  const byteIdx = Math.min(fByte, enc.length - 1);
  const rxWire = flip ? wire.map((b, k) => (k === byteIdx ? b ^ (1 << fBit) : b)) : wire;
  const rx = receive(rxWire, mode === "frame");
  const changed = rx.kind === "ok" && hex(rx.raw) !== hex(raw);

  const load = (p: (typeof PRESETS)[number]) => {
    setMode(p.mode); setText(p.bytes); if (p.type) setType(p.type); if (p.seq) setSeq(p.seq);
    setFlip(false); setFByte(2); setFBit(2);
  };

  const inputCls = "min-h-9 w-full rounded-md border border-subtle bg-raised px-2 font-mono text-[13px] text-body";
  const verdict = {
    ok: changed ? "decoded, but the data is wrong and nothing noticed" : mode === "frame" ? "CRC matches: frame accepted" : "decoded",
    cobs: "COBS decode failed: frame dropped",
    short: "a 00 appeared inside the frame: it ends early and is dropped",
    crc: "CRC mismatch: frame dropped",
  }[rx.kind];
  const tone = rx.kind === "ok" ? (changed ? "bad" : "ok") : "warn";

  return (
    <Frame title="COBS framer with CRC-16"
      note="The LED preset is link.py's self-test frame: CRC 0x0649, wire bytes 06 10 07 01 49 06 00. Tick the bit flip (byte 2, bit 2, as in the self-test) and watch the CRC reject it; then do the same in raw mode, where a flipped bit goes straight through.">
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button key={p.label} type="button" onClick={() => load(p)}
            className="min-h-9 rounded-md border border-subtle px-3 text-[13px] font-semibold text-body hover:bg-hover">{p.label}</button>
        ))}
      </div>
      <Choice label="What gets framed" value={mode} onChange={setMode}
        options={[{ value: "frame", label: "type | seq | payload | CRC" }, { value: "raw", label: "Raw bytes, COBS only" }]} />
      <div className={`grid gap-2 ${mode === "frame" ? "grid-cols-[4.5rem_4.5rem_1fr]" : "grid-cols-1"}`}>
        {mode === "frame" && <>
          <label className="text-[12px] text-sub">Type (hex)<input className={inputCls} value={type} maxLength={4} onChange={(e) => setType(e.target.value)} /></label>
          <label className="text-[12px] text-sub">Seq (hex)<input className={inputCls} value={seq} maxLength={4} onChange={(e) => setSeq(e.target.value)} /></label>
        </>}
        <label className="text-[12px] text-sub">{mode === "frame" ? "Payload" : "Bytes"} (hex, spaces optional)
          <input className={inputCls} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
        </label>
      </div>
      {!ok && <p role="alert" className="text-[13px] text-error-c">{payload && payload.length > MAX ? `Keep it to ${MAX} bytes.` : "Enter whole bytes in hex, for example 11 22 00 33 (type and seq one byte each)."}</p>}

      {ok && <>
        <div className="space-y-3">
          <div>
            <p className="text-[12px] text-sub">Before COBS ({raw.length} byte{raw.length === 1 ? "" : "s"}; zeros marked)</p>
            <div className="mt-1 flex flex-wrap gap-1">
              {raw.map((b, k) => (
                <span key={k} className={`${cellCls} ${b === 0 ? "border-[var(--k-error)] text-error-c font-bold" : "border-subtle"}`}
                  title={mode === "frame" ? (k === 0 ? "type" : k === 1 ? "seq" : k >= raw.length - 2 ? (k === raw.length - 2 ? "crc lo" : "crc hi") : "payload") : undefined}>{h2(b)}</span>
              ))}
              {raw.length === 0 && <span className="text-sub">(empty)</span>}
            </div>
          </div>
          <div>
            <p className="text-[12px] text-sub">On the wire: each block is a code byte (boxed, = distance to the next replaced zero) then its data, then the 00 delimiter</p>
            <div className="mt-1 flex flex-wrap gap-1">
              {blocks.map((bl, k) => (
                <span key={k} className="inline-flex flex-wrap gap-1 rounded border border-dashed border-subtle p-0.5">
                  <span className={`${cellCls} border-[var(--k-primary-text)] bg-primary-tint font-bold`}>{h2(bl.code)}</span>
                  {bl.data.map((b, j) => <span key={j} className={`${cellCls} border-subtle`}>{h2(b)}</span>)}
                </span>
              ))}
              <span className={`${cellCls} border-[var(--k-border-strong)] font-bold`}>00</span>
            </div>
            <ol className="mt-2 list-decimal space-y-0.5 pl-5 text-[12px] text-sub">
              {blocks.map((bl, k) => (
                <li key={k}><span className="font-mono">{h2(bl.code)}</span>: copy {bl.code - 1} byte{bl.code === 2 ? "" : "s"}
                  {bl.code === 0xff ? ", a full 254-byte block, so no zero follows" : k === blocks.length - 1 ? ", end of data, so no zero is added" : ", then insert the 00 that was here"}</li>
              ))}
            </ol>
          </div>
        </div>

        <Readouts items={[
          { label: mode === "frame" ? "CRC over type, seq, payload" : "CRC-16 of these bytes", value: `0x${crc.toString(16).toUpperCase().padStart(4, "0")}` },
          { label: "Check value of 123456789", value: `0x${crc16([0x31, 0x32, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39]).toString(16).toUpperCase()}`, tone: "ok" },
          { label: "Overhead (code bytes + delimiter)", value: `${wire.length - raw.length} byte${wire.length - raw.length === 1 ? "" : "s"}` },
        ]} />

        <div className="space-y-3 rounded-md border border-subtle p-3">
          <p className="font-semibold">Receiver</p>
          <label className="flex items-center gap-2 text-[13px]">
            <input type="checkbox" className="checkbox checkbox-sm" checked={flip} onChange={(e) => setFlip(e.target.checked)} />
            Flip one bit in transit (noise)
          </label>
          {flip && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Slider label="Byte on the wire" value={byteIdx} min={0} max={enc.length - 1} onChange={setFByte} format={(v) => `${v} (was ${h2(wire[v])}, now ${h2(rxWire[v])})`} />
              <Slider label="Bit" value={fBit} min={0} max={7} onChange={setFBit} format={(v) => `${v} (XOR 0x${h2(1 << v)})`} />
            </div>
          )}
          <p className="font-mono text-[13px] break-all">received: {hex(rxWire)}</p>
          <p className="font-mono text-[13px] break-all">decoded:&nbsp; {"raw" in rx && rx.raw ? hex(rx.raw) : "(malformed)"}</p>
          {rx.kind === "crc" && <p className="font-mono text-[13px]">CRC computed 0x{rx.want.toString(16).toUpperCase().padStart(4, "0")}, received 0x{rx.got.toString(16).toUpperCase().padStart(4, "0")}</p>}
          <Readouts items={[{ label: "Result", value: verdict, tone }]} />
          {changed && <p className="text-[13px] text-error-c">Without a CRC the receiver cannot tell: COBS only finds frame boundaries, it does not check content.</p>}
        </div>
      </>}
    </Frame>
  );
}
