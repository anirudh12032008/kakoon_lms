import { useState } from "react";
import { Choice, Frame, Readouts } from "./kit";

/**
 * ROS 2 QoS request-versus-offer matching (Jazzy and Lyrical rules, from the docs.ros.org QoS concepts page).
 * History and depth never affect matching. Used in a11.
 */

export interface Qos {
  reliability: "reliable" | "best_effort";
  durability: "volatile" | "transient_local";
  depth: number;
  deadline: number | null;      // ms, null = default (infinite)
  liveliness: "automatic" | "manual_by_topic";
  lease: number | null;         // ms, null = default (infinite)
}

export interface Check { policy: string; ok: boolean; reason: string }

const inf = (v: number | null) => v ?? Infinity;
const dur = (v: number | null) => (v === null ? "default (infinite)" : `${v} ms`);

/** Every compatibility-relevant policy: the publisher must offer at least what the subscription requests. */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export function match(pub: Qos, sub: Qos): Check[] {
  return [
    {
      policy: "Reliability",
      ok: !(pub.reliability === "best_effort" && sub.reliability === "reliable"),
      reason: pub.reliability === "best_effort" && sub.reliability === "reliable"
        ? "subscriber requests RELIABLE, publisher only offers BEST_EFFORT"
        : pub.reliability === sub.reliability ? "same on both sides" : "publisher offers RELIABLE, more than the BEST_EFFORT requested",
    },
    {
      policy: "Durability",
      ok: !(pub.durability === "volatile" && sub.durability === "transient_local"),
      reason: pub.durability === "volatile" && sub.durability === "transient_local"
        ? "subscriber requests TRANSIENT_LOCAL (old messages), publisher keeps none (VOLATILE)"
        : pub.durability === "transient_local" && sub.durability === "transient_local" ? "late joiner gets stored messages too"
        : "subscriber gets new messages only",
    },
    {
      policy: "Deadline",
      ok: inf(pub.deadline) <= inf(sub.deadline),
      reason: inf(pub.deadline) <= inf(sub.deadline)
        ? `publisher promises ${dur(pub.deadline)}, within the ${dur(sub.deadline)} requested`
        : `subscriber requests a message every ${dur(sub.deadline)}, publisher only promises ${dur(pub.deadline)}`,
    },
    {
      policy: "Liveliness",
      ok: !(pub.liveliness === "automatic" && sub.liveliness === "manual_by_topic"),
      reason: pub.liveliness === "automatic" && sub.liveliness === "manual_by_topic"
        ? "subscriber requests MANUAL_BY_TOPIC, publisher only offers AUTOMATIC"
        : "offer is at least the request",
    },
    {
      policy: "Lease duration",
      ok: inf(pub.lease) <= inf(sub.lease),
      reason: inf(pub.lease) <= inf(sub.lease)
        ? `publisher's ${dur(pub.lease)} is within the ${dur(sub.lease)} requested`
        : `subscriber requests ${dur(sub.lease)}, publisher offers ${dur(pub.lease)}`,
    },
  ];
}

const BASE = { deadline: null, liveliness: "automatic", lease: null } as const;
// eslint-disable-next-line react-refresh/only-export-components -- profiles exported for the self-check
export const PROFILES: Record<"default" | "sensor" | "map", { label: string; q: Qos }> = {
  default: { label: "Default", q: { ...BASE, reliability: "reliable", durability: "volatile", depth: 10 } },
  sensor: { label: "Sensor data", q: { ...BASE, reliability: "best_effort", durability: "volatile", depth: 5 } },
  map: { label: "Map (latched)", q: { ...BASE, reliability: "reliable", durability: "transient_local", depth: 1 } },
};

const SCENARIOS: { label: string; pub: Qos; sub: Qos }[] = [
  { label: "Quiz: LiDAR driver + default subscriber", pub: PROFILES.sensor.q, sub: PROFILES.default.q },
  { label: "The fix: qos_profile_sensor_data", pub: PROFILES.sensor.q, sub: PROFILES.sensor.q },
  { label: "Map latched, late subscriber", pub: PROFILES.map.q, sub: PROFILES.map.q },
  { label: "Volatile publisher, transient-local subscriber", pub: PROFILES.default.q, sub: PROFILES.map.q },
  { label: "Deadline 100 ms offered, 50 ms requested", pub: { ...PROFILES.default.q, deadline: 100 }, sub: { ...PROFILES.default.q, deadline: 50 } },
];

const TIMES = [null, 50, 100, 500] as const;
const tOpts = TIMES.map((v) => ({ value: v === null ? "default" : String(v), label: v === null ? "default" : `${v} ms` }));
const toT = (s: string) => (s === "default" ? null : Number(s));
const fromT = (v: number | null) => (v === null ? "default" : String(v));

function Side({ title, q, set }: { title: string; q: Qos; set: (q: Qos) => void }) {
  const p = (patch: Partial<Qos>) => set({ ...q, ...patch });
  return (
    <fieldset className="space-y-2 rounded-md border border-subtle p-3">
      <legend className="px-1 font-semibold">{title}</legend>
      <div className="flex flex-wrap gap-2">
        <span className="text-[12px] text-sub self-center">Profile:</span>
        {Object.values(PROFILES).map((pr) => (
          <button key={pr.label} type="button" onClick={() => set(pr.q)} aria-label={`${title}: load ${pr.label} profile`}
            className="min-h-9 rounded-md border border-subtle px-2 text-[12px] font-semibold text-body hover:bg-hover">{pr.label}</button>
        ))}
      </div>
      <Choice label="Reliability" value={q.reliability} onChange={(v) => p({ reliability: v })}
        options={[{ value: "reliable", label: "RELIABLE" }, { value: "best_effort", label: "BEST_EFFORT" }]} />
      <Choice label="Durability" value={q.durability} onChange={(v) => p({ durability: v })}
        options={[{ value: "volatile", label: "VOLATILE" }, { value: "transient_local", label: "TRANSIENT_LOCAL" }]} />
      <Choice label="History depth (KEEP_LAST)" value={String(q.depth) as "1" | "5" | "10"} onChange={(v) => p({ depth: Number(v) })}
        options={[{ value: "1", label: "1" }, { value: "5", label: "5" }, { value: "10", label: "10" }]} />
      <details className="text-[13px]">
        <summary className="cursor-pointer text-sub">Deadline and liveliness (optional)</summary>
        <div className="mt-2 space-y-2">
          <Choice label="Deadline" value={fromT(q.deadline)} onChange={(v) => p({ deadline: toT(v) })} options={tOpts} />
          <Choice label="Liveliness" value={q.liveliness} onChange={(v) => p({ liveliness: v })}
            options={[{ value: "automatic", label: "AUTOMATIC" }, { value: "manual_by_topic", label: "MANUAL_BY_TOPIC" }]} />
          <Choice label="Lease" value={fromT(q.lease)} onChange={(v) => p({ lease: toT(v) })} options={tOpts} />
        </div>
      </details>
    </fieldset>
  );
}

export default function QosMatcher() {
  const [pub, setPub] = useState<Qos>(SCENARIOS[0].pub);
  const [sub, setSub] = useState<Qos>(SCENARIOS[0].sub);
  const checks = match(pub, sub);
  const connects = checks.every((c) => c.ok);
  const late = pub.durability === "transient_local" && sub.durability === "transient_local";

  return (
    <Frame title="QoS matcher: request versus offer"
      note="The first scenario is the quiz: a best-effort LiDAR driver and a default (reliable) subscriber never connect, and the callback silently never runs. Change only the subscriber's reliability and watch it connect; change only the depth and nothing changes.">
      <div className="flex flex-wrap gap-2">
        {SCENARIOS.map((s) => (
          <button key={s.label} type="button" onClick={() => { setPub(s.pub); setSub(s.sub); }}
            className="min-h-9 rounded-md border border-subtle px-3 text-[13px] font-semibold text-body hover:bg-hover">{s.label}</button>
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Side title="Publisher (offers)" q={pub} set={setPub} />
        <Side title="Subscriber (requests)" q={sub} set={setSub} />
      </div>
      <Readouts items={[
        { label: "Connection", value: connects ? "connects" : "no connection", tone: connects ? "ok" : "bad" },
        { label: "Subscriber receives", value: !connects ? "nothing (incompatible QoS warning)" : late ? "stored + new messages" : "new messages only" },
        { label: "Losses possible", value: !connects ? "-" : pub.reliability === "best_effort" || sub.reliability === "best_effort" ? "yes (best effort)" : "no, resent until acked" },
      ]} />
      <div className="overflow-x-auto">
        <table className="w-full text-left text-[13px]">
          <caption className="mb-1 text-left text-sub">Each policy must be compatible; one failure is enough to block the match.</caption>
          <thead><tr className="border-b border-subtle"><th className="py-1 pr-2">Policy</th><th className="pr-2">Result</th><th>Why</th></tr></thead>
          <tbody>
            {checks.map((c) => (
              <tr key={c.policy} className="border-b border-subtle">
                <td className="py-1 pr-2 font-semibold">{c.policy}</td>
                <td className={`pr-2 font-mono ${c.ok ? "text-success-c" : "text-error-c"}`}>{c.ok ? "✓ ok" : "✗ incompatible"}</td>
                <td className="text-sub">{c.reason}</td>
              </tr>
            ))}
            <tr className="border-b border-subtle">
              <td className="py-1 pr-2 font-semibold">History depth</td>
              <td className="pr-2 font-mono text-sub">not checked</td>
              <td className="text-sub">depth never affects matching; it sizes each side's queue{late ? `, and how many old messages a late joiner can get (publisher keeps ${pub.depth})` : ""}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </Frame>
  );
}
