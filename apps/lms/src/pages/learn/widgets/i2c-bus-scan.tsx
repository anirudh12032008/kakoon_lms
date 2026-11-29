import { useState } from "react";
import { Choice, Frame } from "./kit";

type Board = "uno" | "esp32";
type DevId = "lcd" | "bmp" | "mpu" | "rtc";

/**
 * Datasheet addresses (7-bit). PCF8574 is 0x20 to 0x27 and PCF8574A 0x38 to 0x3F set by A0 to A2;
 * LCD backpacks leave all three high. BMP280 picks 0x76/0x77 with SDO, MPU6050 0x68/0x69 with AD0.
 * The DS3231 is fixed at 0x68; the usual RTC module also carries an AT24C32 memory chip at 0x57.
 */
const DEVICES: Record<DevId, { name: string; options: { label: string; addrs: number[] }[] }> = {
  lcd: { name: "LCD backpack", options: [{ label: "PCF8574", addrs: [0x27] }, { label: "PCF8574A", addrs: [0x3f] }] },
  bmp: { name: "BMP280 pressure", options: [{ label: "SDO to GND", addrs: [0x76] }, { label: "SDO to VCC", addrs: [0x77] }] },
  mpu: { name: "MPU6050 motion", options: [{ label: "AD0 to GND", addrs: [0x68] }, { label: "AD0 to VCC", addrs: [0x69] }] },
  rtc: { name: "DS3231 clock module", options: [{ label: "fixed", addrs: [0x68, 0x57] }] },
};

const hex = (a: number) => `0x${a.toString(16)}`;

/** What the I2C Scanner prints, and which addresses more than one device answers to. */
// eslint-disable-next-line react-refresh/only-export-components -- pure logic exported for a self-check
export function scan(board: Board, devices: number[][]) {
  const all = devices.flat();
  const found = [...new Set(all)].sort((a, b) => a - b);
  const clashes = found.filter((a) => all.filter((b) => b === a).length > 1);
  // Uno: Serial.print(a, HEX) gives capital letters. ESP32: Python hex() gives small letters in a list.
  const line = board === "uno"
    ? `I2C devices found:${found.map((a) => ` 0x${a.toString(16).toUpperCase()}`).join("")}`
    : `I2C devices found: [${found.map((a) => `'${hex(a)}'`).join(", ")}]`;
  return { found, clashes, line };
}

/** Devices on an I2C bus, the scanner's output, and address clashes. Used in b8. */
export default function I2cBusScan() {
  const [board, setBoard] = useState<Board>("uno");
  const [on, setOn] = useState<Record<DevId, boolean>>({ lcd: true, bmp: false, mpu: false, rtc: false });
  const [pick, setPick] = useState<Record<DevId, string>>({ lcd: "0", bmp: "0", mpu: "0", rtc: "0" });
  const ids = (Object.keys(DEVICES) as DevId[]).filter((d) => on[d]);
  const addrsOf = (d: DevId) => DEVICES[d].options[Number(pick[d])].addrs;
  const s = scan(board, ids.map(addrsOf));

  const W = 560, slot = (W - 120) / 4;
  return (
    <Frame title="I2C bus: who answers the scan?"
      note="Start with the LCD alone: the scan shows 0x27. Add the clock module and the MPU6050 and both answer at 0x68, so the scan still lists 0x68 only once. Move the MPU6050's AD0 pin to VCC to fix it.">
      <Choice label="Board" value={board} onChange={setBoard} options={[
        { value: "uno", label: "Arduino Uno" }, { value: "esp32", label: "ESP32" },
      ]} />
      <div className="space-y-3">
        {(Object.keys(DEVICES) as DevId[]).map((d) => (
          <div key={d} className="flex flex-wrap items-center gap-3">
            <label className="flex min-h-9 items-center gap-2 font-semibold">
              <input type="checkbox" className="h-4 w-4 accent-[var(--k-primary-text)]" checked={on[d]} onChange={(e) => setOn({ ...on, [d]: e.target.checked })} />
              {DEVICES[d].name}
            </label>
            {DEVICES[d].options.length > 1 && on[d] && (
              <Choice label="Type" value={pick[d]} onChange={(v) => setPick({ ...pick, [d]: v })}
                options={DEVICES[d].options.map((o, i) => ({ value: String(i), label: `${o.label} (${o.addrs.map(hex).join(", ")})` }))} />
            )}
          </div>
        ))}
      </div>

      <svg viewBox={`0 0 ${W} 150`} className="w-full text-sub" role="img"
        aria-label={`I2C bus with ${ids.length} device${ids.length === 1 ? "" : "s"}: ${ids.map((d) => `${DEVICES[d].name} at ${addrsOf(d).map(hex).join(" and ")}`).join("; ") || "none"}${s.clashes.length ? `. Clash at ${s.clashes.map(hex).join(", ")}` : ""}`}>
        <g fontSize="11" fill="currentColor">
          <rect x="6" y="20" width="84" height="50" rx="6" fill="none" stroke="var(--k-border-strong)" strokeWidth="2" />
          <text x="48" y="42" textAnchor="middle" className="text-body" fontWeight="600">{board === "uno" ? "Uno" : "ESP32"}</text>
          <text x="48" y="58" textAnchor="middle">controller</text>
          <line x1="90" x2={W - 6} y1="32" y2="32" stroke="var(--k-primary-text)" strokeWidth="2" />
          <line x1="90" x2={W - 6} y1="58" y2="58" stroke="var(--k-warning)" strokeWidth="2" strokeDasharray="6 3" />
          <text x={W - 8} y="27" textAnchor="end">SDA</text>
          <text x={W - 8} y="53" textAnchor="end">SCL</text>
          {ids.map((d, i) => {
            const cx = 120 + slot * i + slot / 2, bad = addrsOf(d).some((a) => s.clashes.includes(a));
            return (
              <g key={d}>
                <line x1={cx - 8} x2={cx - 8} y1="32" y2="84" stroke="var(--k-primary-text)" strokeWidth="2" />
                <line x1={cx + 8} x2={cx + 8} y1="58" y2="84" stroke="var(--k-warning)" strokeWidth="2" strokeDasharray="6 3" />
                <rect x={cx - slot / 2 + 6} y="84" width={slot - 12} height="56" rx="6" fill="none"
                  stroke={bad ? "var(--k-error)" : "var(--k-border-strong)"} strokeWidth={bad ? 3 : 2} />
                <text x={cx} y="102" textAnchor="middle" className="text-body">{DEVICES[d].name.split(" ")[0]}</text>
                <text x={cx} y="118" textAnchor="middle" fontFamily="monospace">{addrsOf(d).map(hex).join(" ")}</text>
                {bad && <text x={cx} y="134" textAnchor="middle" fill="var(--k-error-text)" fontWeight="700">clash!</text>}
              </g>
            );
          })}
        </g>
      </svg>

      <div>
        <p className="font-semibold">Serial terminal</p>
        <pre className="mt-1 overflow-x-auto rounded-md border border-subtle bg-raised p-3 font-mono text-[12px]">{s.line}</pre>
      </div>
      {s.clashes.length > 0 && (
        <p role="status" className="rounded-md border border-[var(--k-error)] px-3 py-2 text-[13px]"><strong>Address clash: </strong>
          two devices answer at {s.clashes.map(hex).join(", ")}. The scan cannot show this: it lists the address once because both reply at the same moment. Neither device's messages can be read.</p>
      )}
      {on.rtc && <p className="text-[13px] text-sub">The clock module shows two addresses: 0x68 is the DS3231 clock and 0x57 is a small memory chip on the same board. More addresses than devices is normal here.</p>}
      <p className="text-[13px] text-sub">The DHT11 is not here on purpose: it is not an I2C device. It uses its own one-wire signal on a separate pin, so a scan never finds it.</p>
    </Frame>
  );
}
