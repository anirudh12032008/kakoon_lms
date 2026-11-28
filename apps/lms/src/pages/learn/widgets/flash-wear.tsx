import { useState } from "react";
import { Choice, Frame, Readouts, Slider, fmt, si } from "./kit";

/** Flash wear: lifetime of one rewritten sector against writes spread over a partition. Used in i11. */

type Fmt = "csv" | "json" | "bin";
const FORMATS: Record<Fmt, { label: string; bytes: number }> = {
  csv: { label: "CSV", bytes: 30 },
  json: { label: "JSON", bytes: 50 },
  bin: { label: "Binary", bytes: 12 },
};
type Part = "1m" | "def" | "4m";
const PARTS: Record<Part, { label: string; bytes: number }> = {
  "1m": { label: "1 MB", bytes: 1048576 },
  def: { label: "1.4 MB (0x160000, default)", bytes: 0x160000 },
  "4m": { label: "4 MB", bytes: 4194304 },
};

/**
 * Days until the worn sector reaches its erase limit. Model: every record is committed,
 * costing one erase of each sector it touches (ceil(record / sector), at least 1).
 * Without levelling one sector takes every erase; with levelling they spread over all sectors.
 */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export function lifetimeDays(recordBytes: number, perMin: number, sectorBytes: number, endurance: number, partBytes: number, levelled: boolean) {
  const erasesPerDay = perMin * 1440 * Math.max(1, Math.ceil(recordBytes / sectorBytes));
  const sectors = levelled ? Math.floor(partBytes / sectorBytes) : 1;
  return (sectors * endurance) / erasesPerDay;
}

const span = (days: number) => (days < 365.25 ? `${fmt(days)} days` : `${fmt(days / 365.25)} years`);

export default function FlashWear() {
  const [rec, setRec] = useState(12);
  const [logRate, setLogRate] = useState(0); // log10 of records per minute
  const [sector, setSector] = useState<"4" | "64">("4");
  const [logEnd, setLogEnd] = useState(5); // log10 of erase cycles
  const [part, setPart] = useState<Part>("def");
  const [lev, setLev] = useState<"on" | "off">("on");

  const perMin = +(10 ** logRate).toPrecision(3), endurance = Math.round(10 ** logEnd);
  const sectorBytes = Number(sector) * 1024, partBytes = PARTS[part].bytes;
  const naive = lifetimeDays(rec, perMin, sectorBytes, endurance, partBytes, false);
  const levelled = lifetimeDays(rec, perMin, sectorBytes, endurance, partBytes, true);
  const yours = lev === "on" ? levelled : naive;
  const perDay = (b: number) => b * perMin * 1440;

  return (
    <Frame title="Flash wear and record formats"
      note="Defaults are the lesson's numbers: one write a minute, 4 kB sectors, 100 000 cycles, 352 sectors. One fixed sector lasts 69 days; levelled it is about 67 years. Pick the 1 MB partition to match the table's 24, 14 and 60 days to fill. Turn levelling off and raise the rate to one a second to see a board die in under two days.">
      <div className="flex flex-wrap gap-4">
        <Choice label="Format" value={(Object.keys(FORMATS) as Fmt[]).find((k) => FORMATS[k].bytes === rec) ?? ("" as Fmt)} onChange={(v) => setRec(FORMATS[v].bytes)}
          options={(Object.keys(FORMATS) as Fmt[]).map((k) => ({ value: k, label: `${FORMATS[k].label} ${FORMATS[k].bytes} B` }))} />
        <Choice label="Wear levelling" value={lev} onChange={setLev} options={[{ value: "on", label: "On" }, { value: "off", label: "Off" }]} />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Slider label="Record size" value={rec} min={1} max={256} onChange={setRec} format={(v) => `${v} B`} />
        <Slider label="Records per minute" value={logRate} min={-2} max={2} step={0.05} onChange={setLogRate} format={() => fmt(perMin)} />
        <Slider label="Erase endurance" value={logEnd} min={3} max={6} step={0.05} onChange={setLogEnd} format={() => `${fmt(endurance)} cycles`} />
      </div>
      <div className="flex flex-wrap gap-4">
        <Choice label="Sector" value={sector} onChange={setSector} options={[{ value: "4", label: "4 kB" }, { value: "64", label: "64 kB" }]} />
        <Choice label="Partition" value={part} onChange={setPart} options={(Object.keys(PARTS) as Part[]).map((k) => ({ value: k, label: PARTS[k].label }))} />
      </div>
      <Readouts items={[
        { label: "Erases per day", value: fmt(perMin * 1440 * Math.max(1, Math.ceil(rec / sectorBytes))) },
        { label: "Sectors in partition", value: String(Math.floor(partBytes / sectorBytes)) },
        { label: "One fixed sector lasts", value: span(naive), tone: naive < 3650 ? "bad" : undefined },
        { label: "Wear-levelled lasts", value: span(levelled), tone: levelled >= 3650 ? "ok" : "warn" },
        { label: `Your design (levelling ${lev})`, value: span(yours), tone: yours >= 3650 ? "ok" : "bad" },
      ]} />
      <div className="overflow-x-auto">
        <table className="w-full text-left text-[13px]">
          <caption className="mb-1 text-left text-sub">Record formats at {fmt(perMin)} per minute into {PARTS[part].label}</caption>
          <thead><tr className="border-b border-subtle"><th className="py-1 pr-2">Format</th><th className="pr-2">Bytes per record</th><th className="pr-2">Per day</th><th>Days to fill</th></tr></thead>
          <tbody className="font-mono">
            {(Object.keys(FORMATS) as Fmt[]).map((k) => (
              <tr key={k} className="border-b border-subtle">
                <td className="py-1 pr-2 font-sans">{FORMATS[k].label}</td>
                <td className="pr-2">{FORMATS[k].bytes}</td>
                <td className="pr-2">{si(perDay(FORMATS[k].bytes), "B")}</td>
                <td>{fmt(partBytes / perDay(FORMATS[k].bytes))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Frame>
  );
}
