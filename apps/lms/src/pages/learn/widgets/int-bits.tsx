import { useId, useState } from "react";
import { Choice, Frame, Readouts } from "./kit";

/**
 * Integer bits explorer: what a value looks like when stored in a fixed-width C type,
 * two's complement, the 60 * 1000 trap on AVR vs ESP32, and bitwise operators. Used in i4.
 */

export type IntType = "uint8" | "int8" | "uint16" | "int16" | "uint32" | "int32";
const TYPES: Record<IntType, { bits: number; signed: boolean; c: string }> = {
  uint8: { bits: 8, signed: false, c: "uint8_t" },
  int8: { bits: 8, signed: true, c: "int8_t" },
  uint16: { bits: 16, signed: false, c: "uint16_t" },
  int16: { bits: 16, signed: true, c: "int16_t" },
  uint32: { bits: 32, signed: false, c: "uint32_t" },
  int32: { bits: 32, signed: true, c: "int32_t" },
};

/** Store an exact integer in a type of `bits` width: keep the low bits (what GCC does on AVR and ESP32). */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for a self-check
export function wrap(v: bigint, bits: number, signed: boolean): bigint {
  return signed ? BigInt.asIntN(bits, v) : BigInt.asUintN(bits, v);
}

/**
 * Evaluate an integer expression exactly (no overflow, C precedence and truncating division):
 * numbers in decimal, 0x hex or 0b binary (U/L suffixes ignored), + - * / % << >> & ^ | ~ and brackets.
 * Returns null if the text is not a valid expression.
 */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for a self-check
export function evalExpr(text: string): bigint | null {
  const toks = text.replace(/×/g, "*").match(/0x[0-9a-f]+|0b[01]+|\d+|<<|>>|[-+*/%&|^~()]|\S/gi) ?? [];
  let i = 0;
  const peek = () => toks[i];
  const num = (t: string): bigint | null => {
    if (/^0x[0-9a-f]+$/i.test(t) || /^0b[01]+$/i.test(t) || /^\d+$/.test(t)) return BigInt(t.toLowerCase());
    return null;
  };
  const levels = [["|"], ["^"], ["&"], ["<<", ">>"], ["+", "-"], ["*", "/", "%"]];
  const apply = (op: string, a: bigint, b: bigint): bigint => {
    switch (op) {
      case "|": return a | b;
      case "^": return a ^ b;
      case "&": return a & b;
      case "<<": if (b < 0n || b > 64n) throw new Error("shift"); return a << b;
      case ">>": if (b < 0n || b > 64n) throw new Error("shift"); return a >> b;
      case "+": return a + b;
      case "-": return a - b;
      case "*": return a * b;
      case "/": if (b === 0n) throw new Error("div0"); return a / b;
      default: if (b === 0n) throw new Error("div0"); return a % b;
    }
  };
  const unary = (): bigint => {
    const t = peek();
    if (t === "-") { i++; return -unary(); }
    if (t === "+") { i++; return unary(); }
    if (t === "~") { i++; return ~unary(); }
    if (t === "(") {
      i++;
      const v = bin(0);
      if (peek() !== ")") throw new Error("bracket");
      i++;
      return v;
    }
    const v = t === undefined ? null : num(t);
    if (v === null) throw new Error("token");
    i++;
    while (/^[uUlL]+$/.test(peek() ?? "")) i++;   // 60UL: suffix letters arrive as separate tokens
    return v;
  };
  const bin = (lvl: number): bigint => {
    if (lvl === levels.length) return unary();
    let a = bin(lvl + 1);
    while (levels[lvl].includes(peek() ?? "")) { const op = toks[i++]; a = apply(op, a, bin(lvl + 1)); }
    return a;
  };
  try {
    if (toks.length === 0) return null;
    const v = bin(0);
    return i === toks.length ? v : null;
  } catch {
    return null;
  }
}

export type BitOp = "&" | "|" | "^" | "~" | "<<" | ">>";

/** a op b in C, with the result stored back into the type (shift count limited to 0 to width - 1). */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for a self-check
export function bitOp(a: bigint, op: BitOp, b: bigint, bits: number, signed: boolean): bigint {
  const r = op === "&" ? a & b : op === "|" ? a | b : op === "^" ? a ^ b : op === "~" ? ~a : op === "<<" ? a << b : a >> b;
  return wrap(r, bits, signed);
}

/** The 60 * 1000 example: int is 16 bits on AVR, 32 on ESP32; the result is then stored in an unsigned long. */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for a self-check
export function sixtyThousand(intBits: 16 | 32, ul: boolean) {
  const product = ul ? wrap(60n * 1000n, 32, false) : wrap(60n * 1000n, intBits, true);
  return { product, stored: wrap(product, 32, false) };
}

const hex = (v: bigint, bits: number) => "0x" + BigInt.asUintN(bits, v).toString(16).toUpperCase().padStart(bits / 4, "0");
const bin = (v: bigint, bits: number) => BigInt.asUintN(bits, v).toString(2).padStart(bits, "0");
const group = (s: string) => s.replace(/(.{4})(?=.)/g, "$1 ");

/** One row of bits, MSB on the left, grouped in bytes that wrap onto new lines on narrow screens. */
function BitRow({ label, v, bits, signed }: { label: string; v: bigint; bits: number; signed: boolean }) {
  const s = bin(v, bits);
  const bytes = Array.from({ length: bits / 8 }, (_, k) => s.slice(k * 8, k * 8 + 8));
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="w-20 shrink-0 font-semibold">{label}</span>
      <span className="flex flex-wrap gap-2" role="img" aria-label={`${label}: ${group(s)} binary, ${hex(v, bits)}, ${wrap(v, bits, signed)}`}>
        {bytes.map((byte, k) => (
          <span key={k} className="flex">
            {[...byte].map((b, j) => {
              const idx = bits - 1 - (k * 8 + j);
              return (
                <span key={j} className={`flex w-[22px] flex-col items-center border border-subtle font-mono ${b === "1" ? "bg-primary-tint font-bold text-body" : "text-sub"}`}>
                  <span className="text-[9px] leading-tight text-sub">{idx}</span>
                  <span className="text-[13px] leading-tight">{b}</span>
                </span>
              );
            })}
          </span>
        ))}
      </span>
    </div>
  );
}

const OPS: BitOp[] = ["&", "|", "^", "~", "<<", ">>"];

export default function IntBits() {
  const exprId = useId(), maskId = useId();
  const [type, setType] = useState<IntType>("int16");
  const [text, setText] = useState("60 * 1000");
  const [op, setOp] = useState<BitOp>("&");
  const [maskText, setMaskText] = useState("0x00FF");
  const t = TYPES[type];

  const exact = evalExpr(text);
  const v = exact ?? 0n;
  const stored = wrap(v, t.bits, t.signed);
  const min = t.signed ? -(1n << BigInt(t.bits - 1)) : 0n, max = t.signed ? (1n << BigInt(t.bits - 1)) - 1n : (1n << BigInt(t.bits)) - 1n;
  const fits = v >= min && v <= max;
  const asU = wrap(v, t.bits, false), asS = wrap(v, t.bits, true);

  const isShift = op === "<<" || op === ">>";
  const maskExact = evalExpr(maskText);
  const rawB = maskExact ?? 0n;
  const b = isShift ? (rawB < 0n ? 0n : rawB > BigInt(t.bits - 1) ? BigInt(t.bits - 1) : rawB) : wrap(rawB, t.bits, t.signed);
  const res = bitOp(stored, op, b, t.bits, t.signed);
  const cOp = op === "~" ? `~a` : `a ${op} ${isShift ? String(b) : "b"}`;

  const avr = sixtyThousand(16, false), esp = sixtyThousand(32, false), ul = sixtyThousand(16, true);

  return (
    <Frame title="Integer widths, two's complement and bits"
      note="Start with the lesson's 60 * 1000 in int16_t (an int on the Uno): it reads back as -5536. Switch to int32_t (an int on the ESP32) and it fits. Then try 255 + 1 in uint8_t, and ~0x0F with the bit operators.">
      <Choice label="Type" value={type} onChange={setType}
        options={(Object.keys(TYPES) as IntType[]).map((k) => ({ value: k, label: TYPES[k].c }))} />
      <p className="text-[13px] text-sub">On the Uno (AVR) <code>int</code> is <code>int16_t</code>; on the ESP32 it is <code>int32_t</code>. <code>long</code> is 32 bits on both.</p>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={exprId} className="font-semibold">Value or expression</label>
        <input id={exprId} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} aria-invalid={exact === null}
          className="input input-sm w-56 max-w-full border-subtle bg-raised font-mono text-body" />
      </div>
      {exact === null
        ? <p className="text-error-c">Not understood. Use integers (decimal, 0x hex, 0b binary), + - * / % &lt;&lt; &gt;&gt; &amp; | ^ ~ and brackets. Showing 0.</p>
        : <p className="text-[13px]">Exact result <span className="font-mono">{exact.toString()}</span>{fits
            ? <> fits in {t.c} ({min.toString()} to {max.toString()}).</>
            : <span className="text-warning-c"> does not fit in {t.c} ({min.toString()} to {max.toString()}). Only the low {t.bits} bits are kept, so it reads back as <span className="font-mono">{stored.toString()}</span>{t.signed ? " (signed overflow is undefined in C; this is what AVR-GCC and ESP32 GCC store)" : " (unsigned wrap is defined: modulo 2^" + t.bits + ")"}.</span>}</p>}
      <BitRow label={t.c} v={stored} bits={t.bits} signed={t.signed} />
      <Readouts items={[
        { label: `Stored in ${t.c}`, value: stored.toString(), tone: fits ? undefined : "warn" },
        { label: "Hex", value: hex(stored, t.bits) },
        { label: "Same bits as unsigned", value: asU.toString() },
        { label: "Same bits as signed (two's complement)", value: asS.toString() },
        { label: "Top bit (sign if signed)", value: (asU >> BigInt(t.bits - 1)) & 1n ? "1" : "0" },
        ...(t.bits === 16 ? [{ label: "As Q8.8 (÷ 256)", value: String(Number(asS) / 256) }] : []),
      ]} />

      <div className="rounded-md border border-subtle p-3">
        <p className="mb-2 font-semibold"><code>unsigned long timeout = 60 * 1000;</code></p>
        <dl className="grid gap-1 font-mono text-[13px] sm:grid-cols-[auto_1fr] sm:gap-x-4">
          <dt className="text-sub">Uno: 16-bit int</dt>
          <dd>60 * 1000 = <span className="text-error-c font-semibold">{avr.product.toString()}</span>, stored as {avr.stored.toString()} (wrong)</dd>
          <dt className="text-sub">ESP32: 32-bit int</dt>
          <dd>60 * 1000 = {esp.product.toString()}, stored as <span className="text-success-c font-semibold">{esp.stored.toString()}</span> (right)</dd>
          <dt className="text-sub">Both: 60UL * 1000</dt>
          <dd>done in 32-bit unsigned long: <span className="text-success-c font-semibold">{ul.stored.toString()}</span> (right)</dd>
        </dl>
      </div>

      <div className="space-y-3 rounded-md border border-subtle p-3">
        <p className="font-semibold">Bit operators on a = the value above, as {t.c}</p>
        <Choice label="Operator" value={op} onChange={setOp} options={OPS.map((o) => ({ value: o, label: o }))} />
        {op !== "~" && (
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor={maskId} className="font-semibold">{isShift ? "Shift by" : "b (mask)"}</label>
            <input id={maskId} value={maskText} onChange={(e) => setMaskText(e.target.value)} spellCheck={false} aria-invalid={maskExact === null}
              className="input input-sm w-36 border-subtle bg-raised font-mono text-body" />
            {isShift && <span className="text-[13px] text-sub">0 to {t.bits - 1}</span>}
          </div>
        )}
        <BitRow label="a" v={stored} bits={t.bits} signed={t.signed} />
        {op !== "~" && !isShift && <BitRow label="b" v={b} bits={t.bits} signed={t.signed} />}
        <BitRow label={cOp} v={res} bits={t.bits} signed={t.signed} />
        <p className="font-mono text-[13px]">{cOp} = {hex(res, t.bits)} = {res.toString()}</p>
        <p className="text-[13px] text-sub">
          C first promotes types narrower than int, so for uint8_t, ~a is calculated as an int; the result shown is after storing it back into {t.c}.
          {op === ">>" && t.signed && " Right shift of a negative signed value copies the sign bit in GCC (implementation-defined in C)."}
        </p>
      </div>
    </Frame>
  );
}
