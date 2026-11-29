import { useEffect, useLayoutEffect, useState, useRef, useMemo, useCallback } from "react";
import { Link } from "react-router-dom";
import type { Node, Edge } from "@xyflow/react";
import {
  Check, X, ArrowLeft, ArrowRight, ChevronDown, ChevronUp, ListChecks, Lightbulb, Clock,
  Play, Trophy, Target, BookOpen, Minimize2,
} from "lucide-react";
import { type Tutorial, type TutorialStep } from "@/features/editor/tutorial/lib/tutorials";
import { blockNote, type TutorialGuide, type TutorialMode } from "@/features/editor/tutorial/lib/guide";
import { estimateMinutes, type TutorialPhase } from "@/features/editor/tutorial/model/useTutorial";
import { NODE_CATEGORIES } from "@/entities/node/model";
import { pinDefaults } from "@/entities/node/lib/blockDefaults";
import { BOARDS, useBoardStore } from "@/entities/board";
import { BOARD_LAYOUTS, pinForGpio, wiresFor } from "@/widgets/hardware-view/model/boardPins";
import { useTutorialFocus } from "@/features/editor/tutorial/model/tutorialFocus";

interface TutorialHelperProps {
  tutorial: Tutorial;
  guide?: TutorialGuide;
  /** Live canvas. */
  nodes: Node[];
  edges: Edge[];
  phase: TutorialPhase;
  stepIndex: number;
  onStart: () => void;
  onNext: () => void;
  onBack: () => void;
  onQuit: () => void;
  /** Finish screen "Run it": close the guide and keep the build. */
  onRunIt: () => void;
  onSwitchMode: (mode: TutorialMode) => void;
  onBackToExamples: () => void;
}

// ─── Wording ────────────────────────────────────────────────────────────────

const NODE_DEFS = NODE_CATEGORIES.flatMap((c) => c.nodes.map((n) => ({ ...n, category: c.label, categoryId: c.id })));
const defOf = (type?: string) => NODE_DEFS.find((d) => d.type === type);

function blockLabel(type?: string): string {
  if (!type) return "block";
  return defOf(type)?.label ?? type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

/** "a" or "an" by sound: an LDR, an LED, an If Else, a DHT11, a Servo. */
function article(label: string): string {
  const word = label.trim().split(/\s+/)[0] ?? "";
  const acronym = /^[A-Z0-9-]{2,}$/.test(word);
  if (acronym) return /^[AEFHILMNORSX]/.test(word) ? "an" : "a";
  if (/^(uni|use|usu|one|eu)/i.test(word)) return "a";
  if (/^(hour|honest)/i.test(word)) return "an";
  return /^[aeiou]/i.test(word) ? "an" : "a";
}

const ORDINALS = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];

/** Field names as the blocks show them, where the shared table says something else. */
const FIELD_NAMES: Record<string, string> = { sleepEnabled: "Sleep", sleepMs: "Sleep time (ms)" };
/** Fields that only show after opening Advanced on the block. */
const ADVANCED_FIELDS = new Set(["sleepEnabled", "sleepMs"]);

const getCategoryForNodeType = (nodeType: string): string => defOf(nodeType)?.categoryId ?? "general";

interface StepCopy { title: string; detail: string; why?: string }

/** Instructions built from the step's fields, so saved and imported tutorials read well too. */
function useStepCopy(tutorial: Tutorial, guide: TutorialGuide | undefined) {
  return useCallback((step: TutorialStep): StepCopy => {
    const totalOf = (type?: string) => tutorial.nodes.filter((n) => n.type === type).length;
    const occurrence = (id?: string, type?: string) => {
      const add = tutorial.steps.find((s) => s.actionType === "add_node" && s.nodeId === id);
      if (add?.minCount) return add.minCount;
      const same = tutorial.nodes.filter((n) => n.type === type);
      return Math.max(1, same.findIndex((n) => n.id === id) + 1);
    };
    // "the LED", or "the second LED" when the project has several.
    const theBlock = (id?: string, type?: string) => {
      const label = blockLabel(type);
      return totalOf(type) > 1 ? `the ${ORDINALS[occurrence(id, type) - 1] ?? `#${occurrence(id, type)}`} ${label}` : `the ${label}`;
    };
    const noteFor = (id?: string, type?: string) => (id || type ? blockNote(guide, { id: id ?? "", type }) : undefined);

    if (step.actionType === "add_node" && step.nodeType) {
      const label = blockLabel(step.nodeType);
      const several = totalOf(step.nodeType) > 1;
      const title = several ? `Add ${theBlock(step.nodeId, step.nodeType)} block` : `Add ${article(label)} ${label} block`;
      const category = defOf(step.nodeType)?.category;
      const detail = `Drag it from the ${category ? `${category} section of the ` : ""}palette on the left onto the canvas.`;
      return { title, detail, why: noteFor(step.nodeId, step.nodeType) };
    }

    if (step.actionType === "edit_field" && step.fieldName) {
      const field = FIELD_NAMES[step.fieldName] ?? (step.fieldLabel || step.fieldName);
      const advanced = ADVANCED_FIELDS.has(step.fieldName) ? " It sits under Advanced at the bottom of the block." : "";
      const v = step.fieldValue;
      const shown = typeof v !== "boolean" ? String(v) : step.fieldName === "value" ? String(Number(v)) : v ? "On" : "Off";
      const why = noteFor(step.nodeId, step.nodeType);
      // With several blocks of a type, the title says which one.
      const onWhich = totalOf(step.nodeType) > 1 ? ` on ${theBlock(step.nodeId, step.nodeType)}` : "";
      if (typeof v === "boolean" && step.fieldName !== "value") {
        return {
          title: `Turn ${field} ${shown.toLowerCase()}${onWhich}`,
          detail: `On ${theBlock(step.nodeId, step.nodeType)} block, switch ${field} to ${shown}.${advanced}`,
          why,
        };
      }
      const choose = ["port", "direction", "mode", "op"].includes(step.fieldName);
      return {
        title: `Set ${field} to ${shown}${onWhich}`,
        detail: `On ${theBlock(step.nodeId, step.nodeType)} block, ${choose ? "choose" : "type"} ${shown} in the ${field} field.${advanced}`,
        why,
      };
    }

    if (step.actionType === "connect") {
      const src = theBlock(step.sourceId, step.sourceType);
      const tgt = theBlock(step.targetId, step.targetType);
      const tgtLabel = blockLabel(step.targetType);
      const detail =
        step.sourceHandle === "body" ? `Drag from the dot on the right of ${src} to the top dot of ${tgt}. Blocks wired here run inside the loop, again and again.`
        : step.sourceHandle === "true" ? `Drag from the right-hand (true) dot of ${src} to the top dot of ${tgt}. It runs only when the condition is true.`
        : step.sourceHandle === "false" ? `Drag from the left-hand (false) dot of ${src} to the top dot of ${tgt}. It runs only when the condition is false.`
        : `Drag from the bottom dot of ${src} to the top dot of ${tgt}, so the ${tgtLabel} runs right after it.`;
      return { title: `Connect ${src} to ${tgt}`, detail, why: noteFor(step.targetId, step.targetType) };
    }

    return { title: step.title, detail: step.description };
  }, [tutorial, guide]);
}

// ─── Canvas helpers ─────────────────────────────────────────────────────────

const findLiveNodeByTutorialId = (
  targetId: string | undefined,
  targetType: string | undefined,
  tutorialNodes: Node[],
  liveNodes: Node[]
): Node | null => {
  if (!targetId && !targetType) return null;
  if (targetId && tutorialNodes.length > 0) {
    const tutNode = tutorialNodes.find((n) => n.id === targetId);
    if (tutNode) {
      const type = tutNode.type;
      const occurrenceIndex = tutorialNodes.filter((n) => n.type === type).findIndex((n) => n.id === targetId);
      const sameTypeLiveNodes = liveNodes.filter((n) => n.type === type);
      if (sameTypeLiveNodes[occurrenceIndex]) return sameTypeLiveNodes[occurrenceIndex];
    }
  }
  if (targetType) return liveNodes.find((n) => n.type === targetType) ?? null;
  return null;
};

const getElementForField = (nodeId: string, fieldName: string): HTMLElement | null => {
  const container = document.querySelector(`[data-id="${nodeId}"]`);
  if (!container) return null;
  if (fieldName === "port") return container.querySelector("select");
  if (["pin", "pin1", "pin2", "pin3", "pin4", "trigPin", "echoPin"].includes(fieldName))
    return container.querySelector('input[type="number"]');
  if (fieldName === "varName" || fieldName === "name")
    return container.querySelector('input[type="text"]') || container.querySelector("input:not([type='number'])");
  if (fieldName === "left") return container.querySelectorAll("input")[0] || null;
  if (fieldName === "right") return container.querySelectorAll("input")[1] || null;
  return container.querySelector("input") || container.querySelector("select");
};

function useReducedMotion() {
  const query = "(prefers-reduced-motion: reduce)";
  const [reduced, setReduced] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}

/** Where the flow canvas sits on screen (it moves with split view and the palette width). */
function useCanvasBox() {
  const [box, setBox] = useState<{ center: number; bottom: number; width: number; clip: string } | null>(null);
  useLayoutEffect(() => {
    let frame = 0;
    const measure = () => {
      const el = document.querySelector(".react-flow");
      const r = el?.getBoundingClientRect();
      const next = r && r.width >= 280
        ? {
          center: r.left + r.width / 2,
          bottom: window.innerHeight - r.bottom,
          width: r.width,
          // Keeps block hints inside the canvas, off the code panel.
          clip: `inset(${r.top}px ${window.innerWidth - r.right}px ${window.innerHeight - r.bottom}px ${r.left}px)`,
        }
        : null;
      setBox((prev) => (prev && next && prev.clip === next.clip) ? prev : next);
    };
    measure();
    const ro = new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure); });
    const el = document.querySelector(".react-flow");
    if (el) ro.observe(el);
    ro.observe(document.body);
    window.addEventListener("resize", measure);
    // The canvas also slides when the code panel opens; a slow poll catches that.
    const poll = window.setInterval(measure, 500);
    return () => { ro.disconnect(); window.removeEventListener("resize", measure); window.clearInterval(poll); cancelAnimationFrame(frame); };
  }, []);
  return box;
}

const graphKey = (nodes: Node[], edges: Edge[]) => JSON.stringify([
  nodes.map((n) => [n.id, n.type, n.data]),
  edges.map((e) => [e.source, e.target, e.sourceHandle ?? null, e.targetHandle ?? null]),
]);

const isTypingTarget = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));

// ─── Hands ──────────────────────────────────────────────────────────────────

const HAND_PATH_FILL = "M28.09,9.74a4,4,0,0,0-1.16.19c-.19-1.24-1.55-2.18-3.27-2.18A4,4,0,0,0,22.13,8,3.37,3.37,0,0,0,19,6.3a3.45,3.45,0,0,0-2.87,1.32,3.65,3.65,0,0,0-1.89-.51A3.05,3.05,0,0,0,11,9.89v.91c-1.06.4-4.11,1.8-4.91,4.84s.34,8,2.69,11.78a25.21,25.21,0,0,0,5.9,6.41.9.9,0,0,0,.53.17H25.55a.92.92,0,0,0,.55-.19,13.13,13.13,0,0,0,3.75-6.13A25.8,25.8,0,0,0,31.41,18v-5.5A3.08,3.08,0,0,0,28.09,9.74Z";
const HAND_PATH_LINE = "M28.09,9.74a4,4,0,0,0-1.16.19c-.19-1.24-1.55-2.18-3.27-2.18A4,4,0,0,0,22.13,8,3.37,3.37,0,0,0,19,6.3a3.45,3.45,0,0,0-2.87,1.32,3.65,3.65,0,0,0-1.89-.51A3.05,3.05,0,0,0,11,9.89v.91c-1.06.4-4.11,1.8-4.91,4.84s.34,8,2.69,11.78a25.21,25.21,0,0,0,5.9,6.41.9.9,0,0,0,.53.17H25.55a.92.92,0,0,0,.55-.19,13.13,13.13,0,0,0,3.75-6.13A25.8,25.8,0,0,0,31.41,18v-5.5A3.08,3.08,0,0,0,28.09,9.74ZM29.61,18a24,24,0,0,1-1.47,9.15A12.46,12.46,0,0,1,25.2,32.2H15.47a23.75,23.75,0,0,1-5.2-5.72c-2.37-3.86-3-8.23-2.48-10.39A5.7,5.7,0,0,1,11,12.76v7.65a.9.9,0,0,0,1.8,0V9.89c0-.47.59-1,1.46-1s1.49.52,1.49,1v5.72h1.8V8.81c0-.28.58-.71,1.46-.71s1.53.48,1.53.75v6.89h1.8V10l.17-.12a2.1,2.1,0,0,1,1.18-.32c.93,0,1.5.44,1.5.68l0,6.5H27V11.87a1.91,1.91,0,0,1,1.12-.33c.86,0,1.52.51,1.52.94Z";

function Hand({ className }: { className: string }) {
  // The hand is a drawn glyph on a busy canvas: white with a dark outline reads on both themes.
  return (
    <div className={`pointer-events-none select-none ${className}`}>
      <svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 36 36" aria-hidden="true"
        style={{ filter: "drop-shadow(rgba(0,0,0,0.45) 0px 2px 5px)" }}>
        <g transform="rotate(0 18 18)">
          <path d={HAND_PATH_FILL} fill="white" />
          <path d={HAND_PATH_LINE} fill="black" />
        </g>
      </svg>
    </div>
  );
}

// ─── Intro ──────────────────────────────────────────────────────────────────

export function SignalWiring({ tutorial }: { tutorial: Tutorial }) {
  const boardId = useBoardStore((s) => s.boardId);
  const layout = BOARD_LAYOUTS[boardId];
  const rows = useMemo(() => {
    if (!layout) return [];
    const P = pinDefaults(boardId);
    const pinName = (gpio: number) => pinForGpio(layout, gpio)?.label ?? String(gpio);
    const all = tutorial.nodes.flatMap((n) => {
      const type = n.type ?? "";
      const d = (n.data ?? {}) as Record<string, unknown>;
      const part = blockLabel(type);
      if (type === "rfid_reader") {
        return ([["SDA / SS", d.ssPin ?? P.rfidSs], ["RST", d.rstPin ?? P.rfidRst], ["SCK", P.sck], ["MOSI", P.mosi], ["MISO", P.miso]] as const)
          .map(([role, gpio]) => ({ part, role, pin: pinName(Number(gpio)) }));
      }
      if (type === "gpio_pin" && typeof d.pin === "number") return [{ part: "Output on a plain pin", role: "Signal", pin: pinName(d.pin) }];
      return wiresFor(type, d, BOARDS[boardId]).map((w) => ({ part, role: w.label || "Signal", pin: pinName(w.gpio) }));
    });
    return all.filter((r, i) => all.findIndex((o) => o.part === r.part && o.role === r.role && o.pin === r.pin) === i);
  }, [tutorial, boardId, layout]);

  if (!layout || rows.length === 0) {
    return <p className="text-[13px] text-sub">Open the Hardware view (top bar) to see where each wire goes on your board.</p>;
  }
  return (
    <div className="overflow-x-auto rounded-md border border-subtle">
      <table className="w-full text-left text-[13px]">
        <caption className="sr-only">Signal wiring on {BOARDS[boardId].label}</caption>
        <thead className="bg-raised text-sub">
          <tr>
            <th scope="col" className="px-3 py-1.5 font-semibold">Part</th>
            <th scope="col" className="px-3 py-1.5 font-semibold">Signal</th>
            <th scope="col" className="px-3 py-1.5 font-semibold">{BOARDS[boardId].label} pin</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--k-border)] text-body">
          {rows.map((r, i) => (
            <tr key={i}><td className="px-3 py-1.5">{r.part}</td><td className="px-3 py-1.5">{r.role}</td><td className="px-3 py-1.5 font-mono font-semibold">{r.pin}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-4">
      <h3 className="text-[12px] font-semibold uppercase tracking-wide text-sub">{title}</h3>
      <div className="mt-1.5">{children}</div>
    </section>
  );
}

const btnBase = "inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap justify-center gap-1.5 rounded-md px-4 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--k-focus)] disabled:cursor-not-allowed disabled:opacity-40";
const btnPrimary = `${btnBase} bg-brand-gradient text-on-primary hover:opacity-90`;
const btnQuiet = `${btnBase} border border-subtle bg-raised text-body hover:bg-hover`;
const iconBtn = "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-sub transition-colors hover:bg-hover hover:text-body focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--k-focus)]";

function Dialog({ labelId, onEscape, children }: { labelId: string; onEscape: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  // Focus the first action when the dialog opens, and give focus back afterwards.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    return () => { if (before && document.contains(before)) before.focus(); };
  }, []);
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" style={{ background: "color-mix(in srgb, var(--k-base-100) 55%, transparent)" }}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelId}
        onKeyDown={(e) => {
          if (e.key === "Escape") { e.stopPropagation(); onEscape(); }
          // Keep Tab inside the dialog.
          if (e.key === "Tab" && ref.current) {
            const f = Array.from(ref.current.querySelectorAll<HTMLElement>("a[href],button:not([disabled]),[tabindex]:not([tabindex='-1'])"));
            if (f.length === 0) return;
            const first = f[0], last = f[f.length - 1];
            if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
          }
        }}
        className="relative flex max-h-[min(640px,calc(100vh-2rem))] w-full max-w-[560px] flex-col overflow-hidden rounded-lg border border-subtle bg-panel text-body shadow-2xl"
      >
        {children}
      </div>
    </div>
  );
}

function IntroScreen({ tutorial, guide, onStart, onQuit, onSwitchMode }: {
  tutorial: Tutorial; guide?: TutorialGuide; onStart: () => void; onQuit: () => void; onSwitchMode: (m: TutorialMode) => void;
}) {
  const minutes = estimateMinutes(tutorial, guide?.minutes);
  const blocks = useMemo(() => Array.from(new Set(tutorial.nodes.map((n) => blockLabel(n.type)))), [tutorial]);
  return (
    <Dialog labelId="tut-intro-title" onEscape={onQuit}>
      <div className="flex items-start gap-3 border-b border-subtle px-5 py-4">
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-semibold uppercase tracking-wide text-primary-c">Guided build</p>
          <h2 id="tut-intro-title" className="mt-0.5 text-lg font-bold leading-snug text-body">{tutorial.title}</h2>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-sub">
            <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" aria-hidden="true" />About {minutes} min</span>
            <span>{tutorial.steps.length} steps</span>
            <span>{tutorial.difficulty}</span>
          </p>
        </div>
        <button type="button" onClick={onQuit} className={iconBtn} aria-label="Close guided build">
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 pb-5">
        <Section title="Goal">
          <p className="flex gap-2 text-[14px] leading-relaxed text-body">
            <Target className="mt-0.5 h-4 w-4 shrink-0 text-primary-c" aria-hidden="true" />
            <span>{guide?.goal ?? tutorial.description}</span>
          </p>
        </Section>

        {guide?.concepts?.length ? (
          <Section title="You will learn">
            <ul className="flex flex-wrap gap-1.5">
              {guide.concepts.map((c) => (
                <li key={c} className="rounded-full border border-primary-tint bg-primary-tint px-2.5 py-0.5 text-[12px] font-medium text-primary-c">{c}</li>
              ))}
            </ul>
          </Section>
        ) : null}

        <Section title={guide?.parts?.length ? "Parts" : "Blocks you will use"}>
          <ul className="list-disc space-y-0.5 pl-5 text-[13px] leading-relaxed text-body">
            {(guide?.parts?.length ? guide.parts : blocks).map((p) => <li key={p}>{p}</li>)}
          </ul>
        </Section>

        <Section title="Wiring">
          {guide?.wiring && <p className="mb-2 text-[13px] leading-relaxed text-body">{guide.wiring}</p>}
          <SignalWiring tutorial={tutorial} />
        </Section>

        <p className="mt-4 text-[12px] text-hint">
          The hint hand appears if you pause on a step; press Show me any time. Alt + Left and Alt + Right move between steps.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-subtle bg-raised px-5 py-3">
        <button type="button" onClick={() => onSwitchMode("challenge")} className={`${btnBase} px-2 text-sub hover:text-body`}>
          Try it as a challenge instead
        </button>
        <button type="button" data-autofocus onClick={onStart} className={btnPrimary}>
          <Play className="h-4 w-4" aria-hidden="true" />
          Start step 1
        </button>
      </div>
    </Dialog>
  );
}

// ─── Finish ─────────────────────────────────────────────────────────────────

function FinishScreen({ tutorial, guide, onRunIt, onSwitchMode, onBackToExamples, onBack }: {
  tutorial: Tutorial; guide?: TutorialGuide; onRunIt: () => void; onSwitchMode: (m: TutorialMode) => void; onBackToExamples: () => void; onBack: () => void;
}) {
  const observe = guide?.observe?.length ? guide.observe : [
    "Connect your board, then press Run (or Upload) in the bar at the bottom.",
    "Open the Code view to read the program your blocks made.",
  ];
  const tryNext = guide?.tryNext?.length ? guide.tryNext : [
    "Change one number in a block, run it again and see what changes.",
    "Build it again as a challenge, without the steps.",
  ];
  return (
    <Dialog labelId="tut-finish-title" onEscape={onRunIt}>
      <div className="flex items-start gap-3 border-b border-subtle px-5 py-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-success-tint bg-success-tint text-success-c">
          <Trophy className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 id="tut-finish-title" className="text-lg font-bold leading-snug text-body">You built {tutorial.title}</h2>
          <p className="mt-0.5 text-[13px] text-sub">All {tutorial.steps.length} steps done. Now see it work.</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 pb-5">
        <Section title="When it runs, look for">
          <ul className="list-disc space-y-1 pl-5 text-[13px] leading-relaxed text-body">
            {observe.map((o) => <li key={o}>{o}</li>)}
          </ul>
        </Section>
        <Section title="Try next">
          <ol className="list-decimal space-y-1 pl-5 text-[13px] leading-relaxed text-body">
            {tryNext.map((t) => <li key={t}>{t}</li>)}
          </ol>
        </Section>
        {guide?.lesson && (
          <Link to={`/learn/${guide.lesson}`} className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 text-[13px] font-semibold text-primary-c underline-offset-2 hover:underline">
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            Read the lesson behind this project
          </Link>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-subtle bg-raised px-5 py-3">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onBack} className={btnQuiet}><ArrowLeft className="h-4 w-4" aria-hidden="true" />Last step</button>
          <button type="button" onClick={onBackToExamples} className={btnQuiet}>Back to examples</button>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => onSwitchMode("challenge")} className={btnQuiet}>Try as a challenge</button>
          <button type="button" data-autofocus onClick={onRunIt} className={btnPrimary}><Play className="h-4 w-4" aria-hidden="true" />Run it</button>
        </div>
      </div>
    </Dialog>
  );
}

/** The guide's reason for this block. */
function WhyNote({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const body = <><span className="font-semibold text-primary-c">Why: </span>{text}</>;
  if (text.length <= 120) return <p className="mt-2 rounded-md bg-raised px-3 py-2 text-[13px] leading-relaxed text-body">{body}</p>;
  // Long notes fold to two lines; the whole box is the toggle (a big target).
  return (
    <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open}
      className="mt-2 block min-h-[44px] w-full rounded-md bg-raised px-3 py-2 text-left text-[13px] leading-relaxed text-body hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--k-focus)]">
      <span className={open ? "block" : "line-clamp-2"}>{body}</span>
      <span className="mt-0.5 inline-flex items-center gap-1 text-[12px] font-semibold text-primary-c">
        {open ? "Less" : "More"}{open ? <ChevronUp className="h-3 w-3" aria-hidden="true" /> : <ChevronDown className="h-3 w-3" aria-hidden="true" />}
      </span>
    </button>
  );
}

// ─── Helper ─────────────────────────────────────────────────────────────────

const IDLE_HINT_MS = 8000;

export function TutorialHelper({
  tutorial, guide, nodes, edges, phase, stepIndex,
  onStart, onNext, onBack, onQuit, onRunIt, onSwitchMode, onBackToExamples,
}: TutorialHelperProps) {
  const inSteps = phase === "steps";
  const step: TutorialStep | undefined = inSteps ? tutorial.steps[stepIndex] : undefined;
  const copyFor = useStepCopy(tutorial, guide);
  const copy = step ? copyFor(step) : null;
  const reducedMotion = useReducedMotion();
  const canvasBox = useCanvasBox();

  const [collapsed, setCollapsed] = useState(false);
  const [showList, setShowList] = useState(false);
  // Hint state belongs to one step: a new step starts hidden again.
  const [hintChoice, setHintChoice] = useState<{ step: number; on: boolean } | null>(null);
  const [idleStep, setIdleStep] = useState<number | null>(null);
  const chosen = hintChoice?.step === stepIndex ? hintChoice.on : null;
  const showHint = inSteps && !!step && (chosen ?? idleStep === stepIndex);

  // Hint after a pause: any canvas change restarts the clock.
  useEffect(() => {
    if (!inSteps || chosen !== null || idleStep === stepIndex) return;
    const t = window.setTimeout(() => setIdleStep(stepIndex), IDLE_HINT_MS);
    return () => window.clearTimeout(t);
  }, [inSteps, stepIndex, nodes, edges, chosen, idleStep]);

  // A stale node graph must not complete step 1 right as the canvas clear lands.
  // On a resumed tutorial the canvas comes back with nodes, so a timeout ends the guard.
  const [initializing, setInitializing] = useState(true);
  useEffect(() => {
    const timeout = setTimeout(() => setInitializing(false), 600);
    return () => clearTimeout(timeout);
  }, [tutorial.id, phase]);

  // After Back, the previous step is already done: hold auto-advance until the canvas changes.
  // Selecting or moving blocks is not a change here: only blocks, settings and wires count.
  const heldRef = useRef<string | null>(null);
  const goBack = useCallback(() => { heldRef.current = graphKey(nodes, edges); onBack(); }, [nodes, edges, onBack]);
  const goNext = useCallback(() => { heldRef.current = null; onNext(); }, [onNext]);

  // Tell the palette which section to auto-open for an "add block" step.
  const setFocus = useTutorialFocus((s) => s.setFocus);
  useEffect(() => {
    if (step?.actionType === "add_node" && step.nodeType) setFocus(getCategoryForNodeType(step.nodeType), step.nodeType);
    else setFocus(null, null);
  }, [step, setFocus]);
  useEffect(() => () => setFocus(null, null), [setFocus]);

  // Auto-advance when the canvas matches the step.
  useEffect(() => {
    if (initializing || !step) return;
    if (heldRef.current !== null) {
      if (heldRef.current === graphKey(nodes, edges)) return;
      heldRef.current = null;
    }
    let done = false;
    if (step.actionType === "add_node") {
      done = nodes.filter((n) => n.type === step.nodeType).length >= (step.minCount ?? 1);
    } else if (step.actionType === "edit_field" && step.fieldName) {
      const live = findLiveNodeByTutorialId(step.nodeId, step.nodeType, tutorial.nodes || [], nodes);
      const v = live?.data?.[step.fieldName];
      done = v !== undefined && String(v) === String(step.fieldValue);
    } else if (step.actionType === "connect") {
      // The exact occurrence this step means (the second LED), not any node of the type.
      const src = findLiveNodeByTutorialId(step.sourceId, step.sourceType, tutorial.nodes || [], nodes);
      const tgt = findLiveNodeByTutorialId(step.targetId, step.targetType, tutorial.nodes || [], nodes);
      done = !!src && !!tgt && edges.some((e) =>
        e.source === src.id && e.target === tgt.id &&
        (!step.sourceHandle || e.sourceHandle === step.sourceHandle) &&
        (!step.targetHandle || e.targetHandle === step.targetHandle));
    }
    if (done) onNext();
  }, [nodes, edges, step, onNext, initializing, tutorial.nodes]);

  // Keyboard: Alt + Right / Left between steps, Alt + H for the hint.
  useEffect(() => {
    if (!inSteps) return;
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || isTypingTarget(e.target)) return;
      if (e.key === "ArrowRight") { e.preventDefault(); goNext(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); goBack(); }
      else if (e.code === "KeyH") { e.preventDefault(); setHintChoice({ step: stepIndex, on: !showHint }); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inSteps, goNext, goBack, stepIndex, showHint]);

  // ── Hint overlays (outlines, the hand, the connection path) ──
  const catOutlineRef = useRef<HTMLDivElement>(null);
  const palOutlineRef = useRef<HTMLDivElement>(null);
  const srcNodeOutlineRef = useRef<HTMLDivElement>(null);
  const tgtNodeOutlineRef = useRef<HTMLDivElement>(null);
  const srcHandleRingRef = useRef<HTMLDivElement>(null);
  const tgtHandleRingRef = useRef<HTMLDivElement>(null);
  const svgConnectingRef = useRef<SVGSVGElement>(null);
  const connectingPathRef = useRef<SVGPathElement>(null);
  const handRef = useRef<HTMLDivElement>(null);
  const fieldHighlightRef = useRef<HTMLDivElement>(null);
  // The step card sits on the canvas: a hint whose target is under it says so in the card.
  const cardRef = useRef<HTMLElement>(null);
  const [covered, setCovered] = useState(false);

  // Bring the palette block into view when the hint asks for it.
  useEffect(() => {
    if (!showHint || step?.actionType !== "add_node" || !step.nodeType) return;
    const t = window.setTimeout(() => {
      document.querySelector(`[data-node-type="${step.nodeType}"]`)?.scrollIntoView({ block: "nearest", behavior: reducedMotion ? "auto" : "smooth" });
    }, 150); // after the palette section has opened
    return () => window.clearTimeout(t);
  }, [showHint, step, reducedMotion]);

  useEffect(() => {
    if (!showHint || !step) return;
    let frame = 0;
    const all = [catOutlineRef, palOutlineRef, srcNodeOutlineRef, tgtNodeOutlineRef, srcHandleRingRef, tgtHandleRingRef, svgConnectingRef, handRef, fieldHighlightRef];
    const hide = (...refs: { current: HTMLElement | SVGElement | null }[]) => refs.forEach((r) => { if (r.current) r.current.style.display = "none"; });
    const place = (el: HTMLElement | null, rect: DOMRect, pad: number) => {
      if (!el) return;
      el.style.display = "block";
      el.style.left = `${rect.left - pad}px`;
      el.style.top = `${rect.top - pad}px`;
      el.style.width = `${rect.width + pad * 2}px`;
      el.style.height = `${rect.height + pad * 2}px`;
    };
    const putHand = (x: number, y: number, rotate: number) => {
      const el = handRef.current;
      if (!el) return;
      if (reducedMotion) { el.style.display = "none"; return; }
      el.style.display = "block";
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      el.querySelector("g")?.setAttribute("transform", `rotate(${rotate} 18 18)`);
    };

    let wasCovered = false;
    const update = () => {
      hide(...all);
      let hit = false;
      const under = (p: { x: number; y: number } | null) => {
        const c = cardRef.current?.getBoundingClientRect();
        if (p && c && p.x >= c.left && p.x <= c.right && p.y >= c.top && p.y <= c.bottom) hit = true;
      };
      if (step.actionType === "add_node" && step.nodeType) {
        const palItem = document.querySelector(`[data-node-type="${step.nodeType}"]`);
        const catBtn = document.querySelector(`[data-category-id="${getCategoryForNodeType(step.nodeType)}"]`);
        if (palItem) {
          const rect = palItem.getBoundingClientRect();
          place(palOutlineRef.current, rect, 2);
          // The hand drags from the palette block towards the canvas centre.
          const t = (Date.now() % 2200) / 2200;
          const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
          const sx = rect.left + rect.width / 2, sy = rect.top + rect.height / 2;
          const ex = canvasBox ? canvasBox.center : window.innerWidth * 0.6, ey = window.innerHeight * 0.45;
          putHand(sx + (ex - sx) * eased, sy + (ey - sy) * eased, 0);
        } else if (catBtn) {
          const rect = catBtn.getBoundingClientRect();
          place(catOutlineRef.current, rect, 2);
          putHand(rect.right + 35, rect.top + rect.height / 2, -45);
        }
      } else if (step.actionType === "connect") {
        const src = findLiveNodeByTutorialId(step.sourceId, step.sourceType, tutorial.nodes || [], nodes);
        const tgt = findLiveNodeByTutorialId(step.targetId, step.targetType, tutorial.nodes || [], nodes);
        const srcEl = src && document.querySelector(`[data-id="${src.id}"]`);
        const tgtEl = tgt && document.querySelector(`[data-id="${tgt.id}"]`);
        if (srcEl) place(srcNodeOutlineRef.current, srcEl.getBoundingClientRect(), 4);
        if (tgtEl) place(tgtNodeOutlineRef.current, tgtEl.getBoundingClientRect(), 4);
        if (src && tgt) {
          const srcSel = step.sourceHandle
            ? `.react-flow__handle.source[data-nodeid="${src.id}"][data-handleid="${step.sourceHandle}"]`
            : `.react-flow__handle.source[data-nodeid="${src.id}"]:not([data-handleid])`;
          const tgtSel = step.targetHandle
            ? `.react-flow__handle.target[data-nodeid="${tgt.id}"][data-handleid="${step.targetHandle}"]`
            : `.react-flow__handle.target[data-nodeid="${tgt.id}"]:not([data-handleid])`;
          const center = (el: Element | null) => {
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
          };
          const s = center(document.querySelector(srcSel));
          const g = center(document.querySelector(tgtSel));
          const ring = (el: HTMLDivElement | null, p: { x: number; y: number } | null) => {
            if (!el || !p) return;
            el.style.display = "block";
            el.style.left = `${p.x}px`;
            el.style.top = `${p.y}px`;
          };
          ring(srcHandleRingRef.current, s);
          ring(tgtHandleRingRef.current, g);
          under(s); under(g);
          if (s && g) {
            if (svgConnectingRef.current) svgConnectingRef.current.style.display = "block";
            connectingPathRef.current?.setAttribute("d", `M ${s.x} ${s.y} C ${s.x + 90} ${s.y}, ${g.x - 90} ${g.y}, ${g.x} ${g.y}`);
            const t = (Date.now() % 2400) / 2400;
            const mt = 1 - t;
            const x = mt ** 3 * s.x + 3 * mt * mt * t * (s.x + 90) + 3 * mt * t * t * (g.x - 90) + t ** 3 * g.x;
            const y = mt ** 3 * s.y + 3 * mt * mt * t * s.y + 3 * mt * t * t * g.y + t ** 3 * g.y;
            putHand(x, y, 0);
          }
        }
      } else if (step.actionType === "edit_field" && step.fieldName) {
        const live = findLiveNodeByTutorialId(step.nodeId, step.nodeType, tutorial.nodes || [], nodes);
        const fieldEl = live && getElementForField(live.id, step.fieldName);
        const pill = fieldHighlightRef.current;
        if (fieldEl && pill) {
          const rect = fieldEl.getBoundingClientRect();
          under({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
          pill.style.display = "flex";
          pill.style.left = `${rect.right + 12}px`;
          pill.style.top = `${rect.top + rect.height / 2 - 14}px`;
          const span = pill.querySelector("span");
          const v = step.fieldValue;
          const shown = typeof v !== "boolean" ? String(v) : step.fieldName === "value" ? String(Number(v)) : v ? "On" : "Off";
          if (span) span.textContent = `${step.fieldName === "port" ? "Select" : "Set"} ${shown}`;
        } else if (live) {
          // A switch or custom control the field lookup cannot find: outline the whole block.
          const el = document.querySelector(`[data-id="${live.id}"]`);
          if (el) place(srcNodeOutlineRef.current, el.getBoundingClientRect(), 4);
        }
      }
      if (hit !== wasCovered) { wasCovered = hit; setCovered(hit); }
      frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(update);
    return () => { cancelAnimationFrame(frame); hide(...all); setCovered(false); };
  }, [showHint, step, nodes, tutorial.nodes, reducedMotion, canvasBox]);

  if (phase === "intro") {
    return <IntroScreen tutorial={tutorial} guide={guide} onStart={onStart} onQuit={onQuit} onSwitchMode={onSwitchMode} />;
  }
  if (phase === "finish" || !step || !copy) {
    return <FinishScreen tutorial={tutorial} guide={guide} onRunIt={onRunIt} onSwitchMode={onSwitchMode} onBackToExamples={onBackToExamples} onBack={goBack} />;
  }

  const total = tutorial.steps.length;
  const progressPercent = Math.round((stepIndex / total) * 100);
  const pulse = reducedMotion ? "" : "animate-[pulse_1.5s_infinite]";
  const outline = `fixed z-40 pointer-events-none rounded-lg border-2 border-[var(--k-focus)] bg-primary-tint ${pulse}`;
  const cardWidth = Math.min(520, Math.max(280, (canvasBox?.width ?? window.innerWidth) - 16));
  const narrow = cardWidth < 400;
  const dock = canvasBox
    ? { left: canvasBox.center, bottom: canvasBox.bottom + 12 }
    : { left: window.innerWidth / 2, bottom: 68 };

  return (
    <>
      <style>{`
        @keyframes tutHandPoint { 0%, 100% { transform: translateY(0) scale(1); } 50% { transform: translateY(-8px) scale(0.95); } }
        .tut-hand { animation: tutHandPoint 1s ease-in-out infinite; }
        @keyframes tutRing { 0% { transform: scale(0.8); opacity: 0.9; } 100% { transform: scale(2.2); opacity: 0; } }
        .tut-ring { animation: tutRing 1.5s cubic-bezier(0, 0, 0.2, 1) infinite; }
        @keyframes tutDash { to { stroke-dashoffset: -28; } }
        .tut-dash { animation: tutDash 1.5s linear infinite; }
        @media (prefers-reduced-motion: reduce) { .tut-hand, .tut-ring, .tut-dash { animation: none; } }
      `}</style>

      {/* Hint overlays: shown on "Show me" or after a pause. Never catch the pointer. */}
      <div ref={catOutlineRef} style={{ display: "none" }} className={outline} aria-hidden="true" />
      <div ref={palOutlineRef} style={{ display: "none" }} className={outline} aria-hidden="true" />
      <div className="pointer-events-none fixed inset-0 z-40" style={{ clipPath: canvasBox?.clip }} aria-hidden="true">
        <div ref={srcNodeOutlineRef} style={{ display: "none" }} className="fixed pointer-events-none rounded-xl border-2 border-[var(--k-focus)]" />
        <div ref={tgtNodeOutlineRef} style={{ display: "none" }} className="fixed pointer-events-none rounded-xl border-2 border-[var(--k-focus)]" />
        <svg ref={svgConnectingRef} style={{ display: "none" }} className="fixed inset-0 h-full w-full pointer-events-none">
          <path ref={connectingPathRef} className="tut-dash" fill="none" stroke="var(--k-focus)" strokeWidth="4" strokeDasharray="8 6" strokeLinecap="round" />
        </svg>
        {[srcHandleRingRef, tgtHandleRingRef].map((r, i) => (
          <div key={i} ref={r} style={{ display: "none" }}
            className="fixed pointer-events-none h-8 w-8 -translate-x-1/2 -translate-y-1/2">
            <div className="tut-ring absolute inset-0 rounded-full border-4 border-[var(--k-focus)]" />
            <div className="absolute inset-[6px] rounded-full border-2 border-[var(--k-focus)] bg-primary-tint" />
          </div>
        ))}
      </div>
      <div ref={handRef} aria-hidden="true" style={{ display: "none" }} className="fixed z-40 pointer-events-none -translate-x-1/2 -translate-y-1/2">
        <Hand className="tut-hand" />
      </div>
      <div ref={fieldHighlightRef} aria-hidden="true" style={{ display: "none" }}
        className="fixed z-40 pointer-events-none select-none items-center rounded-md bg-brand-gradient px-3 py-1.5 text-xs font-bold text-on-primary shadow-lg">
        <div className="absolute right-full top-1/2 -translate-y-1/2 border-[6px] border-transparent border-r-[var(--k-focus)]" />
        <span />
      </div>

      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {`Step ${stepIndex + 1} of ${total}: ${copy.title}`}
      </div>

      {/* Step card, docked at the bottom centre of the canvas. */}
      <div
        className="pointer-events-none fixed z-50 -translate-x-1/2"
        style={{ left: dock.left, bottom: dock.bottom, width: cardWidth }}
      >
        <section
          ref={cardRef}
          aria-label={`Guided build: ${tutorial.title}`}
          className="pointer-events-auto overflow-hidden rounded-lg border border-subtle bg-panel text-body shadow-xl"
        >
          {showList && !collapsed && (
            <ol aria-label="All steps" className="max-h-[38vh] space-y-0.5 overflow-y-auto border-b border-subtle p-2">
              {tutorial.steps.map((s, idx) => {
                const done = idx < stepIndex, current = idx === stepIndex;
                return (
                  <li key={s.id} aria-current={current ? "step" : undefined}
                    className={`flex items-start gap-2 rounded-md px-2 py-1.5 text-[12px] leading-snug ${current ? "bg-primary-tint text-body" : done ? "text-sub" : "text-hint"}`}>
                    <span className={`mt-px flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold ${done ? "border-success-tint bg-success-tint text-success-c" : current ? "border-[var(--k-focus)] text-primary-c" : "border-subtle"}`}>
                      {done ? <Check className="h-3 w-3" aria-hidden="true" /> : idx + 1}
                    </span>
                    <span className={done ? "line-through" : ""}>{copyFor(s).title}</span>
                    {done && <span className="sr-only">(done)</span>}
                  </li>
                );
              })}
            </ol>
          )}

          <div className="flex items-center gap-2 pl-4 pr-1">
            <span className="shrink-0 text-[12px] font-semibold text-sub">Step {stepIndex + 1} of {total}</span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-raised" role="progressbar" aria-label="Progress"
              aria-valuemin={0} aria-valuemax={total} aria-valuenow={stepIndex}>
              <div className="h-full rounded-full bg-[var(--k-success)] transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${progressPercent}%` }} />
            </div>
            {collapsed && <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-body">{copy.title}</span>}
            {!collapsed && (
              <button type="button" onClick={() => setShowList((v) => !v)} className={iconBtn}
                aria-expanded={showList} aria-label={showList ? "Hide all steps" : "Show all steps"} title="All steps">
                <ListChecks className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            <button type="button" onClick={() => setCollapsed((v) => !v)} className={iconBtn}
              aria-expanded={!collapsed} aria-label={collapsed ? "Expand step card" : "Collapse step card"} title={collapsed ? "Expand" : "Collapse"}>
              {collapsed ? <ChevronUp className="h-4 w-4" aria-hidden="true" /> : <Minimize2 className="h-4 w-4" aria-hidden="true" />}
            </button>
            <button type="button" onClick={onQuit} className={iconBtn} aria-label="Quit guided build" title="Quit">
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {!collapsed && (
            <div className="px-4 pb-3">
              <h2 className="text-[15px] font-bold leading-snug text-body">{copy.title}</h2>
              <p className="mt-1 text-[13px] leading-relaxed text-sub">{copy.detail}</p>
              {copy.why && <WhyNote key={stepIndex} text={copy.why} />}
              {showHint && covered && (
                <p role="status" className="mt-2 text-[12px] leading-snug text-warning-c">
                  The part this hint points at is behind this card. Collapse the card (the button at its top right) or drag the canvas to bring it into view.
                </p>
              )}
              <div className="mt-3 flex items-center gap-2">
                <button type="button" onClick={goBack} className={narrow ? `${btnQuiet} w-11 px-0` : btnQuiet} aria-keyshortcuts="Alt+ArrowLeft"
                  aria-label={narrow ? "Back" : undefined} title="Previous step (Alt + Left)">
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />{!narrow && "Back"}
                </button>
                <button type="button" onClick={() => setHintChoice({ step: stepIndex, on: !showHint })} className={btnQuiet}
                  aria-pressed={showHint} aria-keyshortcuts="Alt+H" title="Show where to drag (Alt + H)">
                  <Lightbulb className="h-4 w-4" aria-hidden="true" />{showHint ? "Hide hint" : "Show me"}
                </button>
                <span className="flex-1" />
                <button type="button" onClick={goNext} className={btnQuiet} aria-keyshortcuts="Alt+ArrowRight" title="Skip this step (Alt + Right)">
                  {stepIndex === total - 1 ? "Finish" : "Skip"}<ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
