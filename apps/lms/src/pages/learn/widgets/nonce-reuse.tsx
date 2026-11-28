import { useEffect, useState } from "react";
import { Choice, Frame, Readouts, Slider } from "./kit";

/**
 * Nonce reuse with real AES-CTR (the counter mode inside GCM) and an HMAC-SHA-256 tamper check, both via WebCrypto.
 * Keys are fixed demo values, never real keys. Used in a16.
 */

const enc = new TextEncoder();
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export const xor = (a: Uint8Array, b: Uint8Array) => Uint8Array.from({ length: Math.min(a.length, b.length) }, (_, i) => a[i] ^ b[i]);
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export const toHex = (a: Uint8Array) => Array.from(a, (b) => b.toString(16).padStart(2, "0")).join(" ");
const printable = (a: Uint8Array) => Array.from(a, (b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : "·")).join("");
const fromHex = (h: string) => Uint8Array.from(h.match(/../g)!, (x) => parseInt(x, 16));

/** Constant-time comparison, like Python's hmac.compare_digest. */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export function ctEqual(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

// Demo keys. The HMAC key is the lesson's KEY = bytes.fromhex("8f3a" * 16).
// eslint-disable-next-line react-refresh/only-export-components -- constants exported for the self-check
export const AES_KEY = fromHex("000102030405060708090a0b0c0d0e0f");
// eslint-disable-next-line react-refresh/only-export-components -- constants exported for the self-check
export const HMAC_KEY = fromHex("8f3a".repeat(16));

/** AES-128-CTR with a 96-bit nonce and a 32-bit block counter starting at 2, the keystream GCM uses for data. */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export async function ctr(key: Uint8Array, nonce: Uint8Array, data: Uint8Array) {
  const k = await crypto.subtle.importKey("raw", key as BufferSource, "AES-CTR", false, ["encrypt"]);
  const counter = new Uint8Array(16);
  counter.set(nonce); counter[15] = 2;
  return new Uint8Array(await crypto.subtle.encrypt({ name: "AES-CTR", counter, length: 32 }, k, data as BufferSource));
}

/** HMAC-SHA-256 truncated to 16 bytes, as the lesson's make_cmd does. */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export async function tag16(key: Uint8Array, body: Uint8Array) {
  const k = await crypto.subtle.importKey("raw", key as BufferSource, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, body as BufferSource)).slice(0, 16);
}

/** The lesson's command body: big-endian uint32 counter then the action bytes. */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export function body(counter: number, action: string) {
  const a = enc.encode(action), out = new Uint8Array(4 + a.length);
  new DataView(out.buffer).setUint32(0, counter >>> 0);
  out.set(a, 4);
  return out;
}

const NONCE1 = fromHex("cafe00000000000000000001"), NONCE2 = fromHex("cafe00000000000000000002");

interface Out { ks1: Uint8Array; c1: Uint8Array; c2: Uint8Array; msg: Uint8Array; good: Uint8Array }

export default function NonceReuse() {
  const [p1, setP1] = useState("STATUS temp=21.5C ok");
  const [p2, setP2] = useState("UNLOCK door=3 pin=4821");
  const [nonce, setNonce] = useState<"same" | "fresh">("same");
  const [action, setAction] = useState("relay=on");
  const [counter, setCounter] = useState(1);
  const [flip, setFlip] = useState(false);
  const [fByte, setFByte] = useState(4);
  const [fBit, setFBit] = useState(0);
  const [out, setOut] = useState<Out | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const hasSubtle = typeof crypto !== "undefined" && !!crypto.subtle;

  useEffect(() => {
    if (!hasSubtle) return;
    let stale = false;
    (async () => {
      const P1 = enc.encode(p1), P2 = enc.encode(p2), b = body(counter, action);
      const n2 = nonce === "same" ? NONCE1 : NONCE2;
      const [ks1, c1, c2, t] = await Promise.all([
        ctr(AES_KEY, NONCE1, new Uint8Array(Math.max(P1.length, P2.length))), ctr(AES_KEY, NONCE1, P1), ctr(AES_KEY, n2, P2), tag16(HMAC_KEY, b),
      ]);
      const msg = new Uint8Array(b.length + 16); msg.set(b); msg.set(t, b.length);
      if (!stale) { setOut({ ks1, c1, c2, msg, good: t }); setErr(null); }
    })().catch((e: unknown) => { if (!stale) setErr(String(e)); });
    return () => { stale = true; };
  }, [hasSubtle, p1, p2, nonce, action, counter]);

  // The device side: recompute the tag over the received body and compare in constant time.
  const [check, setCheck] = useState<{ rx: Uint8Array; ok: boolean } | null>(null);
  const msg = out?.msg;
  const idx = msg ? Math.min(fByte, msg.length - 1) : 0;
  useEffect(() => {
    if (!msg) return;
    let stale = false;
    const rx = flip ? msg.map((v, k) => (k === idx ? v ^ (1 << fBit) : v)) : msg;
    tag16(HMAC_KEY, rx.slice(0, -16)).then((t) => { if (!stale) setCheck({ rx, ok: ctEqual(t, rx.slice(-16)) }); }).catch(() => {});
    return () => { stale = true; };
  }, [msg, flip, idx, fBit]);

  if (!hasSubtle) {
    return (
      <Frame title="Nonce reuse and HMAC tamper check">
        <p className="text-[13px] text-warning-c">This demo needs the browser's Web Crypto API, which is only available on a secure page (https or localhost).</p>
      </Frame>
    );
  }

  const inputCls = "min-h-9 w-full rounded-md border border-subtle bg-raised px-2 font-mono text-[13px] text-body";
  const P1 = enc.encode(p1), P2 = enc.encode(p2);
  const row = (label: string, v: Uint8Array, tone?: string) => (
    <tr className="border-b border-subtle align-top">
      <th scope="row" className="py-1 pr-2 text-left font-semibold whitespace-nowrap">{label}</th>
      <td className={`break-all font-mono text-[12px] ${tone ?? ""}`}>{toHex(v)}</td>
    </tr>
  );
  const x12 = out ? xor(out.c1, out.c2) : null;
  const p12 = xor(P1, P2);
  const cancels = !!x12 && ctEqual(x12, p12);
  const recovered = x12 ? xor(x12, P1) : null;
  const gotIt = !!recovered && ctEqual(recovered, P2.slice(0, recovered.length));

  return (
    <Frame title="Nonce reuse and HMAC tamper check"
      note="With the same nonce, C1 ⊕ C2 equals P1 ⊕ P2 and the known status message unlocks the secret one. Switch to a fresh nonce and the same attack yields noise. Below, flip any bit of the authenticated command and the HMAC check rejects it.">
      <p className="text-[12px] text-sub">Real AES-128 in counter mode (the encryption inside GCM: nonce ‖ block counter from 2) via your browser's Web Crypto. The GCM tag is not computed here, and the keys are fixed demo values.</p>
      {err && <p role="alert" className="text-[13px] text-error-c">Web Crypto failed: {err}</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-[12px] text-sub">P1, a message the attacker knows<input className={inputCls} value={p1} maxLength={48} onChange={(e) => setP1(e.target.value)} /></label>
        <label className="text-[12px] text-sub">P2, the secret<input className={inputCls} value={p2} maxLength={48} onChange={(e) => setP2(e.target.value)} /></label>
      </div>
      <Choice label="Nonce for message 2" value={nonce} onChange={setNonce}
        options={[{ value: "same", label: "Same as message 1 (the bug)" }, { value: "fresh", label: "Next counter value (correct)" }]} />
      {out && x12 && recovered && <>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <caption className="mb-1 text-left text-sub">Hex bytes. The attacker sees only C1 and C2 (and knows P1).</caption>
            <tbody>
              {row("Keystream 1", out.ks1.slice(0, Math.max(P1.length, P2.length)))}
              {row("C1 = P1 ⊕ KS1", out.c1)}
              {row(`C2 = P2 ⊕ KS${nonce === "same" ? "1" : "2"}`, out.c2)}
              {row("C1 ⊕ C2", x12, cancels ? "text-error-c" : undefined)}
              {row("P1 ⊕ P2", p12, cancels ? "text-error-c" : undefined)}
            </tbody>
          </table>
        </div>
        <Readouts items={[
          { label: "C1 ⊕ C2 = P1 ⊕ P2?", value: cancels ? "yes: keystream cancelled" : "no", tone: cancels ? "bad" : "ok" },
          { label: "C1 ⊕ C2 ⊕ P1", value: `"${printable(recovered)}"`, tone: gotIt ? "bad" : "ok" },
          { label: "Secret recovered", value: gotIt ? `yes, ${recovered.length} of ${P2.length} bytes` : "no", tone: gotIt ? "bad" : "ok" },
        ]} />
        {gotIt && recovered.length < P2.length && <p className="text-[12px] text-sub">Only as many bytes as the known message is long can be read this way.</p>}
      </>}

      <div className="space-y-3 rounded-md border border-subtle p-3">
        <p className="font-semibold">HMAC-SHA-256 tamper check (the lesson's make_cmd, tag truncated to 16 bytes)</p>
        <div className="grid grid-cols-[6rem_1fr] gap-2">
          <label className="text-[12px] text-sub">Counter<input className={inputCls} type="number" min={0} max={4294967295} value={counter} onChange={(e) => setCounter(Math.max(0, Math.min(4294967295, Math.floor(Number(e.target.value) || 0))))} /></label>
          <label className="text-[12px] text-sub">Action<input className={inputCls} value={action} maxLength={32} onChange={(e) => setAction(e.target.value)} /></label>
        </div>
        {out && <p className="break-all font-mono text-[12px]">sent: {toHex(out.msg.slice(0, -16))} | tag {toHex(out.good)}</p>}
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" className="checkbox checkbox-sm" checked={flip} onChange={(e) => setFlip(e.target.checked)} /> Attacker flips one bit
        </label>
        {flip && msg && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Slider label="Byte" value={idx} min={0} max={msg.length - 1} onChange={setFByte} format={(v) => `${v} (${v < msg.length - 16 ? (v < 4 ? "counter" : "action") : "tag"})`} />
            <Slider label="Bit" value={fBit} min={0} max={7} onChange={setFBit} />
          </div>
        )}
        {check && <>
          <p className="break-all font-mono text-[12px]">received: {toHex(check.rx.slice(0, -16))} | tag {toHex(check.rx.slice(-16))}</p>
          <Readouts items={[
            { label: "Received action", value: `"${printable(check.rx.slice(4, -16))}"` },
            { label: "Recomputed tag matches?", value: check.ok ? "yes: accepted" : "no: rejected", tone: check.ok ? "ok" : "bad" },
          ]} />
        </>}
      </div>
    </Frame>
  );
}
