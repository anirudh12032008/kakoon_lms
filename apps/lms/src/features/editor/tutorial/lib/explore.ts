import type { Node, Edge } from "@xyflow/react";
import { BOARDS, getBoard, type BoardId } from "@/entities/board";
import { pinDefaults, SIMPLE_SENSORS } from "@/entities/node/lib/blockDefaults";
import { NODE_CATEGORIES } from "@/entities/node/model";

/**
 * Explore mode helpers: the blocks of a finished project in the order the
 * program runs them, and a plain-language line for each block's settings.
 *
 * programOrder() walks the graph with the same rules as both code generators
 * (codegen.ts, arduinoCodegen.ts), so the walk and the generated program agree:
 *  - roots are blocks with no incoming plain edge, taken top to bottom (y);
 *  - a loop's body is its "body" handle targets (y order), or, with no body
 *    wire, every block wired below it;
 *  - an If/Else runs its "true" targets, then its "false" targets (y order);
 *  - the next block is the first plain edge out of a block (edge array order);
 *  - every block runs at most once in the walk (cycles stop there).
 */

type Data = Record<string, unknown>;

export type RunStatus =
  /** Top-level block before the main loop: runs once when the board starts. */
  | "once"
  /** Inside a loop: runs again and again. */
  | "repeats"
  /** The generated program never reaches it. */
  | "never";

export interface ProgramStep {
  node: Node;
  /** Nesting level: 0 = top level, 1 = inside the loop, 2 = inside an If inside the loop... */
  depth: number;
  /** Where the block sits, in words ("inside the loop, when light < 1500"). */
  context: string;
  status: RunStatus;
}

const LOOP_TYPES = ["forever_loop", "for_loop", "while_loop", "repeat"];
const BRANCH_HANDLES = ["body", "true", "false"];

const LABELS: Record<string, string> = Object.fromEntries(
  NODE_CATEGORIES.flatMap((c) => c.nodes.map((n) => [n.type, n.label])),
);

/** Palette name of a block type ("If-Else", "Light Sensor (LDR)"). */
export function blockLabel(type: string | undefined): string {
  if (!type) return "Block";
  return LABELS[type] ?? type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

/** "light < 1500" for an If/Else block. */
export function conditionText(data: Data): string {
  const left = String(data.left ?? "").trim();
  if (!left) return "(left side empty)";
  return `${left} ${String(data.op ?? "==")} ${String(data.right ?? 0)}`;
}

/** Plain edges (not loop body / If branches / command or event handles). */
function isPlainEdge(e: Edge): boolean {
  const h = e.sourceHandle ?? "";
  return !BRANCH_HANDLES.includes(h) && !h.startsWith("cmd_") && h !== "connected" && h !== "disconnected";
}

/**
 * Blocks in the order the program runs them. Setup blocks come first ("runs once
 * at start"), then the Forever Loop and its body, If branches true then false.
 * Blocks the generated program never reaches are listed last.
 *
 * `runtime` matters for one case only: a top-level block placed below the Forever
 * Loop. MicroPython never gets past `while True:`, while Arduino runs every
 * top-level block in setup() and the loop body in loop().
 */
export function programOrder(
  nodes: Node[],
  edges: Edge[],
  runtime: "micropython" | "arduino" = getBoard().runtime,
): ProgramStep[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const y = (n: Node) => n.position?.y ?? 0;
  const out: ProgramStep[] = [];
  const visited = new Set<string>();

  const targetsOf = (id: string, handle: string) =>
    edges
      .filter((e) => e.source === id && e.sourceHandle === handle)
      .map((e) => byId.get(e.target))
      .filter((n): n is Node => !!n)
      .sort((a, b) => y(a) - y(b));

  const hasBodyEdge = (id: string) => edges.some((e) => e.source === id && e.sourceHandle === "body");

  function bodyOf(node: Node): Node[] {
    const body = targetsOf(node.id, "body");
    if (body.length > 0) return body;
    // Loops wired without the "body" handle: every block wired below the loop.
    return edges
      .filter((e) => e.source === node.id && isPlainEdge(e))
      .map((e) => byId.get(e.target))
      .filter((n): n is Node => !!n && y(n) > y(node))
      .sort((a, b) => y(a) - y(b));
  }

  function nextOf(node: Node): string | null {
    const isLoop = LOOP_TYPES.includes(node.type ?? "");
    const noBody = isLoop && !hasBodyEdge(node.id);
    const edge = edges.find((e) => {
      if (e.source !== node.id || !isPlainEdge(e)) return false;
      if (noBody) {
        const t = byId.get(e.target);
        if (t && y(t) > y(node)) return false; // used as the body
      }
      return true;
    });
    return edge ? edge.target : null;
  }

  const join = (ctx: string[]) => ctx.join(", ");

  // Iterative over the chain, recursive into bodies and branches. Depth of
  // recursion is the nesting depth of the program, which stays small.
  function chain(startId: string | null, depth: number, ctx: string[], status: RunStatus, topLevel: boolean) {
    let id = startId;
    while (id && !visited.has(id)) {
      visited.add(id);
      const node = byId.get(id);
      if (!node) return;
      const d = (node.data ?? {}) as Data;
      const type = node.type ?? "";

      if (d.disabled) {
        out.push({ node, depth, context: join([...ctx, "switched off, so it is skipped"]), status: "never" });
        id = nextOf(node);
        continue;
      }

      if (topLevel && type === "forever_loop") {
        out.push({ node, depth, context: status === "never" ? join(ctx) : "the main loop: repeats forever", status: status === "never" ? "never" : "repeats" });
        const inner = status === "never" ? ctx : ["inside the loop"];
        for (const b of bodyOf(node)) chain(b.id, depth + 1, inner, status === "never" ? "never" : "repeats", false);
        // MicroPython: nothing after `while True:` ever runs. Arduino: the rest stays in setup().
        if (runtime === "micropython") {
          status = "never";
          ctx = ["after the Forever Loop, so it never runs"];
        }
      } else if (LOOP_TYPES.includes(type)) {
        out.push({ node, depth, context: join(ctx), status });
        const label = type === "forever_loop" ? "inside the inner Forever Loop" : `inside the ${blockLabel(type)}`;
        const innerStatus: RunStatus = status === "never" ? "never" : "repeats";
        for (const b of bodyOf(node)) chain(b.id, depth + 1, [...ctx, label], innerStatus, false);
        if (type === "forever_loop" && runtime === "micropython") {
          // An inner endless loop never hands control back either.
          status = "never";
          ctx = [...ctx, "after an endless loop, so it never runs"];
        }
      } else if (type === "if_else") {
        out.push({ node, depth, context: join(ctx), status });
        const cond = conditionText(d);
        for (const b of targetsOf(node.id, "true")) chain(b.id, depth + 1, [...ctx, `when ${cond}`], status, false);
        for (const b of targetsOf(node.id, "false")) chain(b.id, depth + 1, [...ctx, `otherwise (${cond} is false)`], status, false);
      } else {
        out.push({ node, depth, context: join(ctx), status });
        // Other branch handles (event blocks): walk them so nothing goes missing.
        const extra = [...new Set(edges.filter((e) => e.source === node.id && !isPlainEdge(e) && !BRANCH_HANDLES.includes(e.sourceHandle ?? "")).map((e) => e.sourceHandle as string))];
        for (const h of extra) for (const b of targetsOf(node.id, h)) chain(b.id, depth + 1, [...ctx, `on ${h.replace(/^cmd_/, "")}`], status, false);
      }
      id = nextOf(node);
    }
  }

  const hasIncoming = new Set(edges.filter(isPlainEdge).map((e) => e.target));
  const roots = nodes.filter((n) => !hasIncoming.has(n.id)).sort((a, b) => y(a) - y(b));

  // Top-level roots share one status: once before the main loop, "never" after it on MicroPython.
  let topStatus: RunStatus = "once";
  let topCtx = ["runs once at start"];
  for (const r of roots) {
    if (visited.has(r.id)) continue; // first block of a loop body or branch, already walked
    const before = out.length;
    chain(r.id, 0, topCtx, topStatus, true);
    if (runtime === "micropython" && out.slice(before).some((s) => s.depth === 0 && s.node.type === "forever_loop" && s.status === "repeats")) {
      topStatus = "never";
      topCtx = ["after the Forever Loop, so it never runs"];
    }
  }

  // Not reached by any chain: cycles with no start, or a second wire out of one output.
  for (const n of nodes) {
    if (!visited.has(n.id)) out.push({ node: n, depth: 0, context: "not connected: will not run", status: "never" });
  }
  return out;
}

const onOff = (on: boolean) => (on ? "ON" : "OFF");
const quote = (v: unknown) => `"${String(v ?? "")}"`;

/** One line, in plain words, of what a block is set to do ("LED on pin 2: ON"). */
export function describeBlock(node: Pick<Node, "type" | "data">, boardId: BoardId = getBoard().id): string {
  const d = (node.data ?? {}) as Data;
  const type = node.type ?? "";
  const P = pinDefaults(boardId);
  const board = BOARDS[boardId];
  const sensor = SIMPLE_SENSORS[type];
  if (sensor) {
    const analog = sensor.pin === "analog" || d.mode === "analog";
    const pin = d.pin ?? (analog ? P.analog : P[sensor.pin]);
    return `read ${blockLabel(type)} on pin ${String(pin)} into ${String(d.varName ?? sensor.varName)}`;
  }
  switch (type) {
    case "forever_loop":
      return d.sleepEnabled ? `repeat forever, waiting ${String(d.sleepMs ?? 1000)} ms each time round` : "repeat forever, as fast as it can";
    case "for_loop":
      return `for ${String(d.variable ?? "i")} from ${String(d.start ?? 0)} to ${String(d.end ?? 10)}`;
    case "while_loop":
      return `while ${String(d.condition ?? "True")}`;
    case "repeat":
      return `repeat ${String(d.times ?? 1)} times`;
    case "if_else":
      return `if ${conditionText(d)}`;
    case "led":
    case "relay": {
      const on = d.state !== false;
      return `${blockLabel(type)} on pin ${String(d.pin ?? P[type])}: ${onOff(on)}`;
    }
    case "sleep":
      return `wait ${String(d.seconds ?? 1)} s`;
    case "print":
      return `print ${String(d.text ?? "'Hello world'")} to the console`;
    case "variable":
      return `${String(d.name ?? "x")} = ${String(d.value ?? 0)}`;
    case "gpio_pin":
      return `set pin ${String(d.pin ?? P.gpio)} as ${d.mode === "IN" ? "an input" : "an output"}`;
    case "pin_write":
      return `pin ${String(d.pin ?? P.write)}: ${d.value ? "HIGH (on)" : "LOW (off)"}`;
    case "pin_read":
      return `read pin ${String(d.pin ?? P.read)} into ${String(d.varName ?? "value")}`;
    case "servo_motor": {
      const port = typeof d.servoPort === "string" && board && d.servoPort in board.servoPins ? d.servoPort : "S1";
      const pin = board?.servoPins[port];
      return `turn the servo on ${port}${pin !== undefined ? ` (pin ${pin})` : ""} to ${String(d.angle ?? 90)}°`;
    }
    case "ultrasonic":
    case "ultrasonic_sensor":
      return `measure distance in cm (trig ${String(d.trigPin ?? P.trig)}, echo ${String(d.echoPin ?? P.echo)}) into ${String(d.varName ?? "distance")}`;
    case "dht11":
      return `read ${String(d.tempVar ?? "temperature")} and ${String(d.humVar ?? "humidity")} on pin ${String(d.pin ?? P.dht)}`;
    case "soil_moisture":
      return `read soil moisture on pin ${String(d.pin ?? P.soil)} into ${String(d.varName ?? "value")}`;
    case "lcd_16x2":
      return `show ${quote(d.line1 ?? "Hello")} and ${quote(d.line2 ?? "World")} on the LCD`;
    case "rfid_reader":
      return `read a card's ID into ${String(d.varName ?? "card_uid")}`;
    case "buzzer_tone":
      return `play tone ${String(d.tone ?? "1")} on pin ${String(d.pin ?? P.buzzer)}`;
    case "pwm":
      return `PWM on pin ${String(d.pin ?? P.pwm)}, duty ${String(d.duty ?? 512)}`;
    case "adc":
      return `read analog pin ${String(d.pin ?? P.analog)} into ${String(d.varName ?? "value")}`;
  }
  // Anything else: its simple settings, as name: value.
  const parts = Object.entries(d)
    .filter(([k, v]) => k !== "disabled" && k !== "sendToViz" && ["string", "number", "boolean"].includes(typeof v))
    .slice(0, 4)
    .map(([k, v]) => `${k}: ${String(v)}`);
  return parts.length ? parts.join(", ") : "default settings";
}

/** Used when a project has no teaching note for a block. Short and generic, per block type. */
const GENERIC_NOTES: Record<string, string> = {
  forever_loop: "Everything wired into the loop runs from top to bottom, then starts again, for as long as the board has power. This is how the project keeps checking its sensors.",
  if_else: "The If/Else block makes a decision every time round the loop. Blocks on the true output run when the condition holds; blocks on the false output run otherwise.",
  led: "Switches an LED on or off through a digital output pin. In a real project the LED can stand for any light or indicator.",
  relay: "A relay is a switch your board flips with a small signal, so it can turn a pump, fan or lamp on that needs more power than a pin can give.",
  sleep: "Pauses the program for a moment. Pauses set the rhythm of the project and give slow parts time to react.",
  print: "Prints a message in the console, which is the quickest way to see what the program is doing.",
  variable: "A variable stores a value under a name so later blocks can use it, or so the program can remember it until the next time round.",
  gpio_pin: "Sets a pin up as an output once at the start, so later blocks can switch it on and off.",
  pin_write: "Sets a pin HIGH (on) or LOW (off). Here it drives a module, such as an active buzzer, wired to that pin.",
  servo_motor: "A servo turns to the angle you give it and holds there, which makes it good for lids, locks and pointers.",
  ultrasonic: "Sends a short sound pulse and times the echo to work out how far away the nearest object is, in centimetres.",
  dht11: "Reads the room temperature and humidity. The DHT11 is slow, so read it every second or two, not faster.",
  soil_moisture: "Reads how wet the soil is as a number. Compare it with a threshold to decide when the plant needs water.",
  lcd_16x2: "Shows two lines of text on the LCD. Names in {braces} are replaced with the current value of that variable.",
  rfid_reader: "Reads the ID of an RFID card held near the reader. When no card is there, the ID is empty.",
};

/** Generic note for a block when the guide has none. */
export function genericNote(type: string | undefined): string {
  if (type && GENERIC_NOTES[type]) return GENERIC_NOTES[type];
  if (type && SIMPLE_SENSORS[type]) {
    return `Reads the ${blockLabel(type)} and stores the reading in a variable, so the blocks after it can compare or show it.`;
  }
  return `This ${blockLabel(type)} block does its job when the program reaches it, using the settings shown above.`;
}

// ─── Code lines per block ──────────────────────────────────────────────────


/**
 * Non-blank line indexes of `full` that are not in `without`, from two optimal
 * line alignments: one that matches lines as early as it can, one as late.
 * When they disagree, a repeated line makes the answer ambiguous.
 */
function removedLines(full: string[], without: string[]): { early: number[]; late: number[] } {
  const n = full.length;
  const m = without.length;
  // lcs[i][j] = longest common subsequence of full[i..] and without[j..]
  const lcs: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] = full[i] === without[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const walk = (early: boolean) => {
    const removed: number[] = [];
    let i = 0;
    let j = 0;
    while (i < n) {
      const canMatch = j < m && full[i] === without[j] && lcs[i][j] === lcs[i + 1][j + 1] + 1;
      const canDrop = lcs[i + 1][j] === lcs[i][j]; // full[i] removed, still optimal
      const canSkip = j < m && lcs[i][j + 1] === lcs[i][j]; // without[j] added, still optimal
      if (canMatch && (early || (!canDrop && !canSkip))) { i++; j++; }
      else if (!early && canDrop) { removed.push(i); i++; }
      else if (canSkip) j++;
      else { removed.push(i); i++; }
    }
    // A line whose text is still there as often as before only moved (an
    // import or global declared in another order); it was not removed.
    return removed.filter((k) => full[k].trim() !== "" && (left.get(full[k]) ?? 0) < (have.get(full[k]) ?? 0));
  };
  const tally = (ls: string[]) => { const c = new Map<string, number>(); for (const l of ls) c.set(l, (c.get(l) ?? 0) + 1); return c; };
  const have = tally(full);
  const left = tally(without);
  return { early: walk(true), late: walk(false) };
}

const sameList = (a: number[], b: number[]) => a.length === b.length && a.every((v, k) => v === b[k]);

export interface CodeMap {
  /** The whole generated program, as lines. */
  lines: string[];
  /**
   * Lines each block adds, by node id. Plain blocks: every line that goes away
   * when the block is switched off. Loops and If/Else: their header line only
   * (`if ...`, `while True:`, or Arduino's `void loop() {`), since switching
   * them off also moves their inner blocks. Missing = no line belongs to that
   * block alone (a shared setup line), or it could not be told apart reliably.
   */
  byNode: Map<string, number[]>;
}

const IMPORT = /^(import |from \S+ import |#include )/;

const HEADER: Record<string, RegExp> = {
  if_else: /^if\b/,
  forever_loop: /^while\s*(\(true\)|True)/,
};

/**
 * Finds each block's lines in the generated program by generating it again with
 * that one block switched off (data.disabled, which both generators honour) and
 * diffing. `generate` is generateCode for the current board.
 */
export function mapCodeLines(nodes: Node[], edges: Edge[], generate: (n: Node[], e: Edge[]) => string): CodeMap {
  const full = generate(nodes, edges).split("\n");
  const count = new Map<string, number>();
  for (const l of full) count.set(l, (count.get(l) ?? 0) + 1);
  const byNode = new Map<string, number[]>();
  for (const node of nodes) {
    if ((node.data as Data | undefined)?.disabled) continue;
    const off = nodes.map((n) => (n.id === node.id ? { ...n, data: { ...n.data, disabled: true } } : n));
    const { early, late } = removedLines(full, generate(off, edges).split("\n"));
    const type = node.type ?? "";
    if (LOOP_TYPES.includes(type) || type === "if_else") {
      // The first removed header line, when its exact text occurs once in the program.
      const re = HEADER[type] ?? /^(for|while)\b/;
      const head = early.find((i) => re.test(full[i].trim()));
      if (head !== undefined && count.get(full[head]) === 1) {
        byNode.set(node.id, [head]);
      } else if (type === "forever_loop" && !edges.some((e) => e.target === node.id) && full.includes("void loop() {")) {
        // Arduino: a top-level Forever Loop has no header of its own; its body is loop().
        byNode.set(node.id, [full.indexOf("void loop() {")]);
      }
      continue;
    }
    // Import lines move about when another block's import goes away; they are not the block's code.
    const own = (l: number[]) => l.filter((i) => !IMPORT.test(full[i]));
    if (own(early).length > 0 && sameList(own(early), own(late))) byNode.set(node.id, own(early));
  }
  return { lines: full, byNode };
}
