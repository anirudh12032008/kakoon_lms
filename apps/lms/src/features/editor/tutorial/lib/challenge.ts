import type { Node, Edge } from "@xyflow/react";
import { BOARDS, getBoard, type BoardId } from "@/entities/board";
import { NODE_CATEGORIES } from "@/entities/node/model";
import { generateStepsFromFlow, type Tutorial } from "./tutorials";

/**
 * Challenge mode checker. The student builds the project from the goal alone;
 * this compares their canvas with the tutorial's finished graph by meaning:
 *  - blocks:    how many of each block type
 *  - settings:  fields that differ from a fresh block (same rule guided mode
 *               uses: generateStepsFromFlow), plus the pins in the wiring table
 *  - structure: what runs once, what runs in the loop, in which order, and
 *               which blocks sit on each If/Else branch
 * Node ids and canvas order never matter. Extra blocks (a debug Print) are fine.
 * Pure: the same tutorial, graph and board always give the same list.
 */
export interface Requirement {
  id: string;
  group: "blocks" | "settings" | "structure";
  label: string;
  done: boolean;
  detail?: string;
}

type Data = Record<string, unknown>;

/** One statement of the program: a block, and the blocks hanging off its branch outputs. */
export interface Stmt {
  node: Node;
  /** "body", "true", "false", "cmd_0"... in that order. */
  branches: { handle: string; seq: Stmt[] }[];
}

export interface Program {
  /** Top-level blocks outside the loop: they run once at start. */
  setup: Stmt[];
  loop: Stmt | null;
}

const LOOP_TYPES = ["forever_loop", "for_loop", "while_loop", "repeat"];
const isBranchHandle = (h: string) =>
  h === "body" || h === "true" || h === "false" || h === "connected" || h === "disconnected" || h.startsWith("cmd_");
const handleRank = (h: string) =>
  h === "body" ? 0 : h === "true" ? 1 : h === "false" ? 2 : 3;
const byY = (a: Node, b: Node) => a.position.y - b.position.y || a.position.x - b.position.x;

/** The flow as the code generators walk it (codegen.ts / arduinoCodegen.ts). */
export function buildProgram(nodes: Node[], edges: Edge[]): Program {
  const map = new Map(nodes.map((n) => [n.id, n]));
  const visited = new Set<string>();
  const targets = (id: string, pick: (e: Edge) => boolean) =>
    edges.filter((e) => e.source === id && pick(e))
      .map((e) => map.get(e.target)).filter((n): n is Node => !!n).sort(byY);

  const stmt = (node: Node): { s: Stmt; next: string | null } => {
    const isLoop = LOOP_TYPES.includes(node.type ?? "");
    const handles = [...new Set(edges.filter((e) => e.source === node.id && e.sourceHandle && isBranchHandle(e.sourceHandle))
      .map((e) => e.sourceHandle as string))].sort((a, b) => handleRank(a) - handleRank(b) || a.localeCompare(b));
    const hasBody = handles.includes("body");
    // A loop wired without its "body" output: every block wired below it is the body.
    const fallbackBody = isLoop && !hasBody
      ? targets(node.id, (e) => !e.sourceHandle || !isBranchHandle(e.sourceHandle)).filter((t) => t.position.y > node.position.y)
      : [];
    const nextEdge = edges.find((e) => e.source === node.id && !(e.sourceHandle && isBranchHandle(e.sourceHandle))
      && !fallbackBody.some((t) => t.id === e.target));
    const branches = handles.map((h) => ({ handle: h, seq: targets(node.id, (e) => e.sourceHandle === h).flatMap((t) => chain(t.id)) }));
    if (fallbackBody.length) branches.unshift({ handle: "body", seq: fallbackBody.flatMap((t) => chain(t.id)) });
    return { s: { node, branches }, next: nextEdge?.target ?? null };
  };

  function chain(id: string | null): Stmt[] {
    const out: Stmt[] = [];
    while (id && !visited.has(id)) {
      const node = map.get(id);
      if (!node) break;
      visited.add(id);
      if ((node.data as Data | undefined)?.disabled) { id = stmt(node).next; continue; }
      const { s, next } = stmt(node);
      out.push(s);
      id = next;
    }
    return out;
  }

  const incoming = new Set(edges.map((e) => e.target));
  const roots = nodes.filter((n) => !incoming.has(n.id)).sort(byY);
  const loops = nodes.filter((n) => n.type === "forever_loop").sort(byY);
  const withBody = (n: Node) => edges.some((e) => e.source === n.id);
  const main = loops.find((n) => !incoming.has(n.id) && withBody(n)) ?? loops.find(withBody) ?? loops[0];
  const loop = main ? chain(main.id)[0] ?? null : null;
  const setup = roots.filter((r) => r !== main).flatMap((r) => chain(r.id));
  return { setup, loop };
}

// ─── Fields ──────────────────────────────────────────────────────────────────

/**
 * Fields of a block that differ from a freshly dropped one, by asking the same
 * generator guided mode uses. A field missing here holds its default value.
 */
export function changedFields(node: Node, boardId: BoardId): Map<string, unknown> {
  const probe: Node = { id: "probe", type: node.type, position: { x: 0, y: 0 }, data: node.data ?? {} };
  const out = new Map<string, unknown>();
  for (const s of generateStepsFromFlow([probe], [], boardId))
    if (s.actionType === "edit_field" && s.fieldName) out.set(s.fieldName, s.fieldValue);
  return out;
}

const PIN_FIELDS = ["pin", "trigPin", "echoPin", "ssPin", "rstPin", "servoPort", "in1", "in2", "enPin", "pin1", "pin2", "pin3", "pin4"];

/** Pin fields a block type has (fields that exist in its defaults). */
function pinFieldsOf(type: string, boardId: BoardId): string[] {
  const probe: Node = { id: "probe", type, position: { x: 0, y: 0 }, data: Object.fromEntries(PIN_FIELDS.map((f) => [f, "__probe__"])) };
  return [...changedFields(probe, boardId).keys()];
}

const FIELD_NAMES: Record<string, string> = {
  pin: "pin", trigPin: "Trig pin", echoPin: "Echo pin", ssPin: "SS pin", rstPin: "RST pin", servoPort: "servo port",
  varName: "variable name", name: "variable name", left: "left box", op: "operator", right: "right box",
  seconds: "wait time", sleepMs: "Sleep time", sleepEnabled: "Sleep switch", state: "State", value: "value",
  angle: "angle", line1: "line 1", line2: "line 2", text: "text", sendToViz: "Send to Viz",
};
const fieldName = (f: string) => FIELD_NAMES[f] ?? f;
/** "an LED", "an If-Else", "a Relay": initials that are said with a vowel sound count. */
const an = (title: string) => `${/^[aeiou]/i.test(title) || /^[FHLMNRSX][A-Z0-9]/.test(title) ? "an" : "a"} ${title}`;

/** Where a setting lives on the block, in the words printed on the block itself. */
function howTo(type: string, field: string, t: unknown, fallback: string): string {
  if (type === "forever_loop" && field === "sleepEnabled") return "Open Advanced on the Forever Loop and switch Sleep on.";
  if (type === "forever_loop" && field === "sleepMs") return `Under Advanced on the Forever Loop, set the Sleep time to ${t} ms.`;
  if (type === "if_else" && field === "left") return `Type ${t} in the left box of the If-Else.`;
  if (type === "if_else" && field === "op") return `Pick ${t} in the middle of the If-Else.`;
  if (type === "if_else" && field === "right") return `Type ${t} in the right box of the If-Else.`;
  if (field === "state") return `One ${blockTitle(type)} needs its State switched ${showValue(field, t, type)}.`;
  return fallback;
}

const INEQUALITY = new Set(["<", ">", "<=", ">="]);
/** Why a threshold moves the way it does, by the variable it compares. */
const THRESHOLD_WHY: Record<string, string> = {
  light: "LDR readings fall in the dark",
  moisture: "dry soil reads higher",
  gas: "gas in the air pushes the reading up",
  rain: "a wet rain board reads lower",
  water_level: "the reading rises as the tank fills",
  distance: "the sensor reports centimetres",
  temperature: "the DHT11 reports degrees C",
};
/** Thresholds are tuned to the room: anything within this fraction of the project's value counts. */
export const THRESHOLD_TOLERANCE = 0.5;

const toBool = (v: unknown) => v === true || v === 1 || v === "1" || v === "true";
const isNum = (v: unknown) => v !== "" && v !== null && typeof v !== "boolean" && Number.isFinite(Number(v));
/** Code text: no spaces, one kind of quote. */
const normCode = (v: unknown) => String(v ?? "").replace(/\s+/g, "").replace(/'/g, '"');
const isStringLiteral = (v: unknown) => /^\s*(['"]).*\1\s*$/.test(String(v ?? ""));
const placeholders = (v: unknown) => [...String(v ?? "").matchAll(/\{\s*(\w+)\s*\}/g)].map((m) => m[1]);

/** How a value reads in the checklist. */
export function showValue(field: string, v: unknown, type?: string): string {
  if (typeof v === "boolean" || (field === "state" && v !== undefined)) {
    if (type === "pin_write" && field === "value") return toBool(v) ? "HIGH" : "LOW";
    return toBool(v) ? "On" : "Off";
  }
  if (field === "seconds") return `${v} s`;
  if (field === "sleepMs") return `${v} ms`;
  if (field === "angle") return `${v}°`;
  return String(v);
}

interface FieldResult { ok: boolean; note?: string; detail?: string }

/**
 * One field of a live block against the project. `t` is the project's value,
 * or undefined when the project keeps the default. `targetData` gives context
 * (the If/Else operator and variable for thresholds).
 */
export function checkField(type: string, field: string, t: unknown, live: Map<string, unknown>, targetData: Data = {}): FieldResult {
  const name = fieldName(field);
  if (t === undefined) {
    if (!live.has(field)) return { ok: true };
    // Labels and charts are the student's choice.
    if (["sendToViz", "line1", "line2", "text"].includes(field)) return { ok: true };
    return { ok: false, detail: `The ${name} is ${showValue(field, live.get(field), type)}; this project leaves it at the block's default.` };
  }
  if (!live.has(field)) {
    // lcd lines without placeholders and printed messages are free text.
    if ((field === "line1" || field === "line2") && placeholders(t).length === 0) return { ok: true };
    return { ok: false, detail: howTo(type, field, t, `Set the ${name} to ${showValue(field, t, type)}.`) };
  }
  const v = live.get(field);

  const tolerant = (field === "right" && type === "if_else" && INEQUALITY.has(String(targetData.op)) && isNum(t) && Math.abs(Number(t)) > 1)
    || (field === "sleepMs" && type === "forever_loop" && isNum(t));
  if (tolerant) {
    const name = field === "sleepMs" ? "Sleep time" : "threshold";
    if (!isNum(v)) return { ok: false, detail: `The ${name} should be a number, like ${t}.` };
    const tn = Number(t), vn = Number(v);
    if (tn === vn) return { ok: true };
    const why = THRESHOLD_WHY[String(targetData.left ?? "").trim()];
    const unit = field === "sleepMs" ? " ms" : "";
    if (Math.abs(vn - tn) <= THRESHOLD_TOLERANCE * Math.abs(tn))
      return { ok: true, note: `Your ${name} ${vn}${unit} is close to the ${tn}${unit} this project uses, so it counts. Tune it to your room${why ? `: ${why}` : ""}.` };
    return { ok: false, detail: `Your ${name} ${vn}${unit} is well ${vn > tn ? "above" : "below"} the ${tn}${unit} this project uses${why ? `; ${why}` : ""}.` };
  }

  if (field === "line1" || field === "line2") {
    const need = placeholders(t), have = new Set(placeholders(v));
    const missing = need.filter((p) => !have.has(p));
    return missing.length ? { ok: false, detail: `Show {${missing[0]}} on ${name} of the display, for example "${t}".` } : { ok: true };
  }
  if (field === "text" && isStringLiteral(t))
    return String(v ?? "").trim() ? { ok: true } : { ok: false, detail: `Type a message for the Print block, for example ${t}.` };
  if (field === "left" || field === "value" || field === "text" || field === "name") {
    if (typeof t === "boolean") return toBool(v) === t ? { ok: true } : { ok: false, detail: `Set the ${name} to ${showValue(field, t, type)}.` };
    // Card ids and other quoted text are the student's own: compare the shape.
    const shape = (x: unknown) => normCode(x).replace(/"[^"]*"/g, '""');
    if (isNum(t) && isNum(v) ? Number(t) === Number(v) : shape(t) === shape(v)) return { ok: true };
    return { ok: false, detail: `The ${name} should be ${t} (yours is ${String(v) || "empty"}).` };
  }
  if (typeof t === "boolean") return toBool(v) === t ? { ok: true } : { ok: false, detail: howTo(type, field, t, `Switch the ${name} to ${showValue(field, t, type)}.`) };
  if (isNum(t) && isNum(v) ? Number(t) === Number(v) : String(v).trim() === String(t).trim()) return { ok: true };
  if (field === "op") return { ok: false, detail: `Use the "${t}" operator (yours is "${v}"), so the true branch runs at the right time.` };
  if (PIN_FIELDS.includes(field)) return { ok: false, detail: `This project wires it to ${name} ${t} (yours is ${v}). Pins must match the wiring table.` };
  return { ok: false, detail: `Set the ${name} to ${showValue(field, t, type)} (yours is ${showValue(field, v, type)}).` };
}

/** Every field of a live block against a project block: the first problem, and any notes. */
function compareBlock(target: Node, live: Node, boardId: BoardId, skip: (f: string) => boolean = () => false) {
  const t = changedFields(target, boardId), l = changedFields(live, boardId);
  let ok = 0, failed: string | undefined;
  const notes: string[] = [];
  for (const f of new Set([...t.keys(), ...l.keys()])) {
    if (skip(f)) continue;
    const r = checkField(target.type ?? "", f, t.get(f), l, (target.data ?? {}) as Data);
    if (r.ok) { ok++; if (r.note) notes.push(r.note); } else failed ??= r.detail;
  }
  return { pass: failed === undefined, ok, failed, notes };
}

// ─── Labels ──────────────────────────────────────────────────────────────────

const TITLES = new Map(NODE_CATEGORIES.flatMap((c) => c.nodes.map((n) => [n.type, n.label] as const)));
export const blockTitle = (type: string | undefined) =>
  TITLES.get(type ?? "") ?? (type ?? "block").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
const NUMBER_WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];

/** A block as the student would say it: "LED pin 25 On", "Wait 5 s", "Servo S1 at 90°". */
export function describeBlock(node: Node): string {
  const d = (node.data ?? {}) as Data;
  const type = node.type ?? "";
  if (type === "sleep") return `Wait ${d.seconds ?? 1} s`;
  if (type === "if_else") return `If ${d.left ?? "?"} ${d.op ?? "=="} ${d.right ?? 0}`;
  if (type === "variable") return `Set ${d.name ?? "x"} = ${d.value ?? 0}`;
  if (type === "print") return `Print ${d.text ?? ""}`.trim();
  const parts = [blockTitle(type)];
  if (d.pin !== undefined) parts.push(`pin ${d.pin}`);
  if (d.servoPort !== undefined) parts.push(String(d.servoPort));
  if (d.angle !== undefined) parts.push(`at ${d.angle}°`);
  if (type === "pin_write") parts.push(toBool(d.value) ? "HIGH" : "LOW");
  if (d.state !== undefined) parts.push(toBool(d.state) ? "On" : "Off");
  return parts.join(" ");
}

function settingsLabel(node: Node, fields: Map<string, unknown>): string {
  const d = (node.data ?? {}) as Data;
  if (node.type === "if_else") return `If-Else checks ${d.left} ${d.op} ${d.right}`;
  if (node.type === "forever_loop") return `Forever Loop waits ${d.sleepMs ?? 1000} ms each time round`;
  const shown = [...fields].filter(([f]) => f !== "sendToViz" || fields.size === 1)
    .map(([f, v]) => (f === "state" || (node.type === "pin_write" && f === "value")) ? showValue(f, v, node.type) : `${fieldName(f)} ${showValue(f, v, node.type)}`);
  return `${blockTitle(node.type)}: ${shown.join(", ")}`;
}

function containerLabel(owner: Node, handle: string): string {
  if (handle === "body") return "Inside the Forever Loop";
  const cond = owner.type === "if_else" ? describeBlock(owner).replace(/^If /, "") : "";
  if (handle === "true") return cond ? `When ${cond} is true` : "When the If-Else is true";
  if (handle === "false") return cond ? `Otherwise (${cond} is false)` : "Otherwise";
  if (handle.startsWith("cmd_")) {
    const map = ((owner.data ?? {}) as Data).cmdMap as { trigger?: string }[] | undefined;
    const trig = map?.[Number(handle.slice(4))]?.trigger;
    return `On Bluetooth command ${trig ? `"${trig}"` : handle}`;
  }
  return `On the ${handle} output`;
}

const where = (handle: string) =>
  handle === "setup" ? "outside the loop" : handle === "body" ? "directly in the loop"
    : handle === "true" ? "on the If-Else True output" : handle === "false" ? "on the If-Else False output" : `on the ${handle} output`;

// ─── Check ───────────────────────────────────────────────────────────────────

function preorder(p: Program): { s: Stmt; handle: string }[] {
  const out: { s: Stmt; handle: string }[] = [];
  const walk = (seq: Stmt[], handle: string) => {
    for (const s of seq) { out.push({ s, handle }); for (const b of s.branches) walk(b.seq, b.handle); }
  };
  walk(p.setup, "setup");
  if (p.loop) { out.push({ s: p.loop, handle: "top" }); for (const b of p.loop.branches) walk(b.seq, b.handle); }
  return out;
}

export function boardIdFor(tutorial: Tutorial): BoardId {
  const hit = (Object.keys(BOARDS) as BoardId[]).find((id) => BOARDS[id].label === tutorial.board);
  return hit ?? getBoard().id;
}

export function checkChallenge(tutorial: Tutorial, nodes: Node[], edges: Edge[], boardId: BoardId = boardIdFor(tutorial)): Requirement[] {
  const target = buildProgram(tutorial.nodes, tutorial.edges);
  const live = buildProgram(nodes, edges);
  const tOrder = preorder(target);
  const lOrder = preorder(live);
  // Live blocks in program order first, then anything not wired in.
  const reached = new Set(lOrder.map((x) => x.s.node.id));
  const liveAll = [...lOrder.map((x) => x.s.node), ...nodes.filter((n) => !reached.has(n.id)).sort(byY)];
  const reqs: Requirement[] = [];

  // Blocks: count per type, in the order the program uses them.
  const tAll = [...tOrder.map((x) => x.s.node), ...tutorial.nodes.filter((n) => !tOrder.some((x) => x.s.node.id === n.id))];
  const counts = new Map<string, number>();
  for (const n of tAll) counts.set(n.type ?? "", (counts.get(n.type ?? "") ?? 0) + 1);
  for (const [type, need] of counts) {
    const have = nodes.filter((n) => n.type === type).length;
    const title = blockTitle(type);
    reqs.push({
      id: `blocks:${type}`, group: "blocks", done: have >= need,
      label: `${NUMBER_WORDS[need] ?? need} ${title} block${need > 1 ? "s" : ""}`,
      ...(have < need && { detail: have ? `You have ${have} of ${need}. Drag ${need - have} more ${title} from the palette.` : `Find ${title} in the palette and drag it onto the canvas.` }),
    });
  }

  // Settings: each configured project block needs its own live block with those settings.
  const configured = tAll.map((n) => ({ n, f: changedFields(n, boardId) })).filter((x) => x.f.size > 0);
  const claimed = new Set<string>();
  const sorted = [...configured].sort((a, b) => b.f.size - a.f.size); // most specific first, so it is not out-claimed
  const settingsDone = new Map<string, Requirement>();
  for (const { n, f } of sorted) {
    const cands = liveAll.filter((l) => l.type === n.type && !claimed.has(l.id));
    let best: ReturnType<typeof compareBlock> | undefined;
    let pick: Node | undefined;
    for (const c of cands) {
      const r = compareBlock(n, c, boardId);
      if (r.pass) { best = r; pick = c; break; }
      if (!best || r.ok > best.ok) best = r;
    }
    if (pick) claimed.add(pick.id);
    settingsDone.set(n.id, {
      id: `settings:${n.id}`, group: "settings", label: settingsLabel(n, f), done: !!pick,
      ...(pick ? (best?.notes.length ? { detail: best.notes.join(" ") } : {})
        : { detail: best?.failed ?? `Add ${an(blockTitle(n.type))} block first.` }),
    });
  }
  for (const { n } of configured) reqs.push(settingsDone.get(n.id)!);

  // Wiring: every block of a project type sits on a pin the project uses for it.
  const DEFAULT = "\u0000default";
  const allowed = new Map<string, Set<string>>(); // "type.field" -> pin values
  let pinBlocks = 0;
  for (const n of tAll) {
    const pins = pinFieldsOf(n.type ?? "", boardId);
    if (pins.length) pinBlocks++;
    const f = changedFields(n, boardId);
    for (const p of pins) {
      const key = `${n.type}.${p}`;
      if (!allowed.has(key)) allowed.set(key, new Set());
      allowed.get(key)!.add(f.has(p) ? String(f.get(p)) : DEFAULT);
    }
  }
  if (pinBlocks) {
    let wrong: string | undefined, livePinBlocks = 0;
    for (const l of liveAll) {
      if (!counts.has(l.type ?? "")) continue;
      const pins = pinFieldsOf(l.type ?? "", boardId);
      if (pins.length) livePinBlocks++;
      const f = changedFields(l, boardId);
      for (const p of pins) {
        const ok = allowed.get(`${l.type}.${p}`);
        const v = f.has(p) ? String(f.get(p)) : DEFAULT;
        if (ok && !ok.has(v) && !wrong) {
          const list = [...ok].map((x) => (x === DEFAULT ? "the block's default" : x)).join(" or ");
          wrong = `${blockTitle(l.type)} is on ${fieldName(p)} ${v === DEFAULT ? "the default" : v}; the wiring table uses ${list}.`;
        }
      }
    }
    const enough = livePinBlocks >= pinBlocks;
    reqs.push({
      id: "settings:wiring", group: "settings", label: "Every block uses the pins from the Wiring table above",
      done: enough && !wrong, ...((wrong || !enough) && { detail: wrong ?? "Add all the blocks first, then check their pins." }),
    });
  }

  // Structure.
  const structKey = (t: Node, l: Node) => {
    if (t.type !== l.type) return false;
    if (t.type === "if_else" || LOOP_TYPES.includes(t.type ?? "")) return true;
    return compareBlock(t, l, boardId, (f) => ["sendToViz", "line1", "line2", "text", "varName"].includes(f)).pass;
  };
  const liveWhere = new Map(lOrder.map((x) => [x.s.node.id, x.handle]));
  const pairs = new Map<string, Stmt>(); // target node id -> live stmt
  const usedLive = new Set<string>();

  /** Greedy ordered subsequence: the project's blocks, in order, among the student's. */
  let outOfOrder = -1; // first project block the student placed too early, from the last embed
  const embed = (tSeq: Stmt[], lSeq: Stmt[], ordered: boolean) => {
    let i = 0;
    outOfOrder = -1;
    for (let k = 0; k < tSeq.length; k++) {
      const t = tSeq[k];
      if (ordered && outOfOrder < 0 && lSeq.slice(0, i).some((l) => !usedLive.has(l.node.id) && structKey(t.node, l.node))) outOfOrder = k;
      let j = ordered ? i : 0;
      while (j < lSeq.length && (usedLive.has(lSeq[j].node.id) || !structKey(t.node, lSeq[j].node))) j++;
      if (j >= lSeq.length) return k;
      pairs.set(t.node.id, lSeq[j]); usedLive.add(lSeq[j].node.id);
      i = j + 1;
    }
    return -1;
  };

  const missDetail = (tSeq: Stmt[], k: number, lSeq: Stmt[], here: string) => {
    if (outOfOrder > 0) k = outOfOrder;
    const t = tSeq[k].node, desc = describeBlock(t);
    const sameHere = lSeq.find((l) => structKey(t, l.node));
    if (sameHere) return `Check the order: "${desc}" should come ${k > 0 ? `after "${describeBlock(tSeq[k - 1].node)}"` : "first"}.`;
    const elsewhere = liveAll.find((l) => structKey(t, l));
    if (elsewhere) {
      const w = liveWhere.get(elsewhere.id);
      return w ? `"${desc}" is ${where(w)}; it belongs ${here}.` : `"${desc}" is on the canvas but not wired in. Connect it ${here}.`;
    }
    if (liveAll.some((l) => l.type === t.type)) return `You have ${an(blockTitle(t.type))}, but none set as "${desc}" ${here}. Check its settings.`;
    return `Add "${desc}" ${here}.`;
  };

  const seqLabel = (seq: Stmt[]) => seq.length > 4
    ? `all ${seq.length} steps in order, starting with ${describeBlock(seq[0].node)}`
    : seq.map((s) => describeBlock(s.node)).join(", then ");

  if (target.setup.length) {
    const k = embed(target.setup, live.setup, false);
    reqs.push({
      id: "structure:setup", group: "structure", done: k < 0,
      label: `Runs once, outside the loop: ${target.setup.map((s) => describeBlock(s.node)).join(", ")}`,
      ...(k >= 0 && { detail: missDetail(target.setup, k, live.setup, "on its own, not wired into the loop") }),
    });
  }

  if (target.loop) {
    const lLoop = live.loop;
    if (lLoop) pairs.set(target.loop.node.id, lLoop);
    const walk = (owner: Stmt) => {
      const lOwner = pairs.get(owner.node.id);
      for (const b of owner.branches) {
        if (!b.seq.length) continue; // an empty branch asks nothing
        const here = containerLabel(owner.node, b.handle);
        const lSeq = lOwner?.branches.find((x) => x.handle === b.handle)?.seq ?? [];
        const k = lOwner ? embed(b.seq, lSeq, true) : 0;
        const label = b.handle === "body" ? `The Forever Loop runs ${seqLabel(b.seq)}` : `${here}: ${seqLabel(b.seq)}`;
        reqs.push({
          id: `structure:${owner.node.id}:${b.handle}`, group: "structure", label, done: !!lOwner && k < 0,
          ...(!lOwner ? { detail: owner.node.type === "forever_loop"
            ? "Add a Forever Loop and wire its body output (the right side) to the first block."
            : `Wire the ${blockTitle(owner.node.type)} into the program first.` }
            : k >= 0 ? { detail: missDetail(b.seq, k, lSeq, b.handle === "body" ? "inside the loop" : b.handle === "true" ? "on the True output" : b.handle === "false" ? "on the False output" : `on the ${b.handle} output`) } : {}),
        });
        for (const s of b.seq) if (s.branches.length) walk(s);
      }
    };
    walk(target.loop);
  }
  return reqs;
}

/** Progress, 0-100. */
export const progressOf = (reqs: Requirement[]) =>
  reqs.length ? Math.round((reqs.filter((r) => r.done).length / reqs.length) * 100) : 0;

/** A hint made from the first unmet requirement, for projects without written hints. */
export function hintFor(reqs: Requirement[]): string | undefined {
  const r = reqs.find((x) => !x.done);
  if (!r) return undefined;
  const lead = r.group === "blocks" ? "Start with the parts." : r.group === "settings" ? "Look at the block settings." : "Look at how the blocks connect.";
  return `${lead} ${r.label}. ${r.detail ?? ""}`.trim();
}
