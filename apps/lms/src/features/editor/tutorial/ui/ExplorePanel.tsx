import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import type { Node, Edge } from "@xyflow/react";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Compass, ListOrdered, Code2, Hammer, Trophy, X, BookOpen, RotateCcw } from "lucide-react";
import { useBoard } from "@/entities/board";
import { generateCode } from "@/entities/node/lib/codegen";
import type { Tutorial } from "../lib/tutorials";
import { blockNote, type TutorialGuide, type TutorialMode } from "../lib/guide";
import { programOrder, describeBlock, blockLabel, genericNote, mapCodeLines, type RunStatus } from "../lib/explore";

export interface ExplorePanelProps {
  tutorial: Tutorial;
  guide?: TutorialGuide;
  /** Live canvas (the finished project is loaded onto it when Explore starts). */
  nodes: Node[];
  edges: Edge[];
  onQuit: () => void;
  onSwitchMode: (mode: TutorialMode) => void;
  /** Pan/zoom the canvas so this node is in view, if the canvas supports it. */
  focusNode?: (nodeId: string) => void;
}

const btn = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--k-focus)]";
const btnGhost = `${btn} border border-subtle bg-raised text-body hover:bg-hover disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-raised`;
const btnPrimary = `${btn} bg-brand-gradient text-on-primary hover:opacity-90`;
const iconBtn = "flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-sub hover:bg-hover hover:text-body focus-visible:outline-2 focus-visible:outline-[var(--k-focus)]";

const STATUS: Record<RunStatus, { label: string; cls: string }> = {
  once: { label: "Runs once", cls: "bg-info-tint text-info-c" },
  repeats: { label: "Repeats", cls: "bg-success-tint text-success-c" },
  never: { label: "Never runs", cls: "bg-warning-tint text-warning-c" },
};

function useReducedMotion() {
  const query = "(prefers-reduced-motion: reduce)";
  const [reduced, setReduced] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.(query).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}

/**
 * Outline that follows one block on the canvas (it moves with pan, zoom and
 * drags), positioned every frame like TutorialHelper's highlights.
 */
function BlockOutline({ nodeId, reduced }: { nodeId: string | null; reduced: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !nodeId) return;
    const selector = `.react-flow__node[data-id="${CSS.escape(nodeId)}"]`;
    let frame = 0;
    const tick = () => {
      const target = document.querySelector(selector);
      const r = target?.getBoundingClientRect();
      if (r && r.width > 4 && r.height > 4) {
        el.style.display = "block";
        el.style.transform = `translate(${r.left - 6}px, ${r.top - 6}px)`;
        el.style.width = `${r.width + 12}px`;
        el.style.height = `${r.height + 12}px`;
      } else {
        el.style.display = "none"; // block scrolled away, or canvas hidden (code view)
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      el.style.display = "none";
    };
  }, [nodeId]);
  return (
    <div
      ref={ref}
      aria-hidden="true"
      style={{
        display: "none",
        left: 0,
        top: 0,
        borderColor: "var(--k-primary)",
        boxShadow: "0 0 0 4px color-mix(in srgb, var(--k-primary) 22%, transparent), 0 0 18px color-mix(in srgb, var(--k-primary) 35%, transparent)",
      }}
      className={`pointer-events-none fixed z-30 rounded-xl border-2 ${reduced ? "" : "animate-[pulse_2.4s_ease-in-out_infinite]"}`}
    />
  );
}

/** Lines without their shared leading indent, for showing a block's code on its own. */
function dedent(lines: string[]): string[] {
  const pad = Math.min(...lines.map((l) => l.match(/^\s*/)?.[0].length ?? 0));
  return lines.map((l) => l.slice(pad));
}

/** Explore mode: walk the finished project block by block in program order. */
export function ExplorePanel({ tutorial, guide, nodes, edges, onQuit, onSwitchMode, focusNode }: ExplorePanelProps) {
  const board = useBoard();
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(true);
  const [listOpen, setListOpen] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [atEnd, setAtEnd] = useState(false);

  // The canvas array changes on every drag frame; recompute only when the program could have changed.
  const signature = JSON.stringify([
    board.id,
    nodes.map((n) => [n.id, n.type, Math.round(n.position?.y ?? 0), n.data]),
    edges.map((e) => [e.source, e.target, e.sourceHandle ?? ""]),
  ]);
  const { order, code } = useMemo(() => ({
    order: programOrder(nodes, edges, board.runtime),
    code: mapCodeLines(nodes, edges, generateCode),
  }),
  // eslint-disable-next-line react-hooks/exhaustive-deps -- signature captures nodes, edges and board
  [signature]);

  const total = order.length;
  const found = order.findIndex((s) => s.node.id === currentId);
  const index = found >= 0 ? found : 0;
  const step = total > 0 ? order[index] : undefined;
  const stepId = atEnd ? null : step?.node.id ?? null;

  // Pan the canvas to the current block when it changes.
  const focusRef = useRef(focusNode);
  useEffect(() => { focusRef.current = focusNode; }, [focusNode]);
  useEffect(() => {
    if (stepId) focusRef.current?.(stepId);
  }, [stepId]);

  const goTo = (i: number) => {
    if (total === 0) return;
    if (i >= total) { setAtEnd(true); return; }
    setAtEnd(false);
    setCurrentId(order[Math.max(0, i)].node.id);
  };
  const next = () => goTo(index + 1);
  const prev = () => (atEnd ? goTo(total - 1) : goTo(index - 1));

  const onStepperKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const keys: Record<string, () => void> = {
      ArrowRight: next, ArrowDown: next, ArrowLeft: prev, ArrowUp: prev,
      Home: () => goTo(0), End: () => goTo(total - 1),
    };
    const act = keys[e.key];
    if (!act) return;
    e.preventDefault();
    e.stopPropagation(); // the canvas moves selected blocks with the arrow keys
    act();
  };

  const label = step ? blockLabel(step.node.type) : "";
  const summary = step ? describeBlock(step.node, board.id) : "";
  const note = step ? blockNote(guide, step.node) ?? genericNote(step.node.type) : "";
  const ownLines = step ? code.byNode.get(step.node.id) : undefined;
  const highlighted = new Set(atEnd ? [] : ownLines ?? []);
  const announce = atEnd
    ? "End of the walk-through."
    : step ? `Block ${index + 1} of ${total}: ${label}. ${step.context}.` : "";

  // A new step or the summary starts at the top of the panel.
  const scrollBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scrollBox.current) scrollBox.current.scrollTop = 0;
  }, [stepId, atEnd]);

  // Keep the highlighted code in view when the program is open.
  const codeBox = useRef<HTMLPreElement>(null);
  const firstLine = ownLines?.[0];
  useEffect(() => {
    if (!codeOpen || firstLine === undefined) return;
    // Scroll the code box only (scrollIntoView would also move the panel).
    const box = codeBox.current;
    const line = box?.querySelector<HTMLElement>(`[data-line="${firstLine}"]`);
    if (box && line) box.scrollTo({ top: Math.max(0, line.offsetTop - box.clientHeight / 3), behavior: reduced ? "auto" : "smooth" });
  }, [codeOpen, firstLine, reduced, stepId]);

  if (!open) {
    return (
      <>
        <BlockOutline nodeId={stepId} reduced={reduced} />
        <section aria-label={`Explore: ${tutorial.title}`} className="fixed right-3 top-[100px] z-40 flex items-center gap-1 rounded-2xl border border-subtle bg-panel p-1 text-body shadow-2xl">
          <button type="button" onClick={() => setOpen(true)} aria-expanded={false} className={`${btn} text-body hover:bg-hover`}>
            <Compass className="h-4 w-4 text-primary-c" aria-hidden="true" />
            {atEnd ? "Explore: done" : `Explore: block ${index + 1} of ${total}`}
            <ChevronDown className="h-4 w-4 text-sub" aria-hidden="true" />
          </button>
          <button type="button" onClick={onQuit} aria-label="Quit Explore" className={iconBtn}><X className="h-4 w-4" aria-hidden="true" /></button>
        </section>
      </>
    );
  }

  return (
    <>
      <BlockOutline nodeId={stepId} reduced={reduced} />
      <section
        aria-label={`Explore: ${tutorial.title}`}
        className="fixed right-3 top-[100px] z-40 flex max-h-[calc(100vh-170px)] w-[300px] flex-col overflow-hidden rounded-2xl border border-subtle bg-panel text-body shadow-2xl xl:w-[340px]"
      >
        <div aria-live="polite" role="status" className="sr-only">{announce}</div>

        {/* Header */}
        <div className="flex items-start gap-2 border-b border-subtle p-3 pb-2">
          <Compass className="mt-1 h-4 w-4 shrink-0 text-primary-c" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-sub">Explore the finished project</p>
            <h2 className="text-[15px] font-semibold leading-snug text-body">{tutorial.title}</h2>
          </div>
          <button type="button" onClick={() => setOpen(false)} aria-expanded={true} aria-label="Collapse Explore panel" className={iconBtn}>
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" onClick={onQuit} aria-label="Quit Explore" className={iconBtn}>
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div ref={scrollBox} className="min-h-0 flex-1 overflow-y-auto">
          <p className="px-3 pt-2 text-[13px] leading-relaxed text-sub">{guide?.goal ?? tutorial.description}</p>

          {total === 0 ? (
            <p className="m-3 rounded-lg border border-subtle bg-raised p-3 text-[13px] text-sub">
              There are no blocks on the canvas yet. Load the project again from the Tutorials list to explore it.
            </p>
          ) : atEnd ? (
            /* End of the walk */
            <div className="space-y-3 p-3">
              <h3 className="text-[14px] font-semibold text-body">You have seen all {total} blocks.</h3>
              {guide?.observe && guide.observe.length > 0 && (
                <div>
                  <h4 className="text-[12px] font-semibold uppercase tracking-wide text-sub">When it runs, you should see</h4>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-[13px] leading-relaxed text-body">
                    {guide.observe.map((o) => <li key={o}>{o}</li>)}
                  </ul>
                </div>
              )}
              {guide?.tryNext && guide.tryNext.length > 0 && (
                <div>
                  <h4 className="text-[12px] font-semibold uppercase tracking-wide text-sub">Try next</h4>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-[13px] leading-relaxed text-body">
                    {guide.tryNext.map((t) => <li key={t}>{t}</li>)}
                  </ul>
                </div>
              )}
              {guide?.lesson && (
                <Link to={`/learn/${guide.lesson}`} className="inline-flex min-h-11 items-center gap-2 text-[13px] font-semibold text-primary-c hover:underline">
                  <BookOpen className="h-4 w-4" aria-hidden="true" /> Read the lesson behind this project
                </Link>
              )}
              <div className="grid gap-2">
                <button type="button" onClick={() => onSwitchMode("guided")} className={btnPrimary}>
                  <Hammer className="h-4 w-4" aria-hidden="true" /> Build it step by step
                </button>
                <button type="button" onClick={() => onSwitchMode("challenge")} className={btnGhost}>
                  <Trophy className="h-4 w-4" aria-hidden="true" /> Take the challenge
                </button>
                <button type="button" onClick={() => goTo(0)} className={btnGhost}>
                  <RotateCcw className="h-4 w-4" aria-hidden="true" /> Walk through again
                </button>
              </div>
            </div>
          ) : step && (
            /* Current block */
            <div className="space-y-2 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[15px] font-semibold text-body">{label}</h3>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS[step.status].cls}`}>{STATUS[step.status].label}</span>
              </div>
              <p className="text-[12.5px] text-sub">
                <span className="font-semibold text-body">Where: </span>{step.context}
              </p>
              <p className="rounded-md border border-subtle bg-raised px-2 py-1.5 font-mono text-[12.5px] text-body">{summary}</p>
              <p className="text-[13px] leading-relaxed text-body">{note}</p>
              {ownLines && ownLines.length > 0 && (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-sub">In the {board.runtime === "arduino" ? "sketch" : "program"}</p>
                  <pre className="mt-1 max-h-32 overflow-auto rounded-md border border-subtle bg-raised px-2 py-1.5 font-mono text-[11.5px] leading-relaxed text-body">
                    {dedent(ownLines.map((i) => code.lines[i])).join("\n")}
                  </pre>
                </div>
              )}
            </div>
          )}

          {/* Block list */}
          {total > 0 && (
            <div className="border-t border-subtle">
              <button type="button" onClick={() => setListOpen((v) => !v)} aria-expanded={listOpen} aria-controls="explore-block-list"
                className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-[13px] font-semibold text-body hover:bg-hover">
                <ListOrdered className="h-4 w-4 text-sub" aria-hidden="true" />
                <span className="flex-1">All blocks, in the order they run</span>
                {listOpen ? <ChevronUp className="h-4 w-4 text-sub" aria-hidden="true" /> : <ChevronDown className="h-4 w-4 text-sub" aria-hidden="true" />}
              </button>
              {listOpen && (
                <ol id="explore-block-list" className="px-2 pb-2">
                  {order.map((s, i) => {
                    const current = !atEnd && i === index;
                    return (
                      <li key={s.node.id}>
                        <button type="button" onClick={() => goTo(i)} aria-current={current ? "step" : undefined}
                          style={{ paddingLeft: `${8 + s.depth * 14}px` }}
                          className={`flex min-h-11 w-full items-center gap-2 rounded-md pr-2 text-left text-[12.5px] ${current ? "bg-primary-tint font-semibold text-body" : "text-sub hover:bg-hover hover:text-body"}`}>
                          <span className="w-5 shrink-0 text-right tabular-nums text-hint">{i + 1}</span>
                          <span className="min-w-0 flex-1 truncate">{blockLabel(s.node.type)}<span className="text-hint"> · {describeBlock(s.node, board.id)}</span></span>
                          {s.status === "never" && <span className="sr-only">(never runs)</span>}
                        </button>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          )}

          {/* Full program */}
          {total > 0 && (
            <div className="border-t border-subtle">
              <button type="button" onClick={() => setCodeOpen((v) => !v)} aria-expanded={codeOpen} aria-controls="explore-full-program"
                className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-[13px] font-semibold text-body hover:bg-hover">
                <Code2 className="h-4 w-4 text-sub" aria-hidden="true" />
                <span className="flex-1">Full program</span>
                {codeOpen ? <ChevronUp className="h-4 w-4 text-sub" aria-hidden="true" /> : <ChevronDown className="h-4 w-4 text-sub" aria-hidden="true" />}
              </button>
              {codeOpen && (
                <div id="explore-full-program" className="px-3 pb-3">
                  {!atEnd && (
                    <p className="mb-1 text-[12px] text-sub">
                      {highlighted.size > 0 ? "Lines from this block are highlighted." : "No line in the program belongs to this block alone."}
                    </p>
                  )}
                  <pre ref={codeBox} className="relative max-h-64 overflow-auto rounded-md border border-subtle bg-raised py-1.5 font-mono text-[11px] leading-relaxed text-body">
                    {code.lines.map((l, i) => (
                      <div key={i} data-line={i} className={`px-2 ${highlighted.has(i) ? "bg-primary-tint" : ""}`}
                        style={highlighted.has(i) ? { boxShadow: "inset 3px 0 0 var(--k-primary)" } : undefined}>
                        {l || " "}
                      </div>
                    ))}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Stepper */}
        {total > 0 && (
          <div
            role="group"
            aria-label="Step through the blocks (arrow keys, Home, End)"
            tabIndex={0}
            onKeyDown={onStepperKey}
            className="flex items-center gap-2 border-t border-subtle p-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--k-focus)]"
          >
            <button type="button" onClick={prev} disabled={!atEnd && index === 0} className={btnGhost}>
              <ChevronLeft className="h-4 w-4" aria-hidden="true" /> Previous
            </button>
            <span className="flex-1 text-center text-[12.5px] font-semibold tabular-nums text-sub">
              {atEnd ? "Done" : `Block ${index + 1} of ${total}`}
            </span>
            {atEnd ? (
              <button type="button" onClick={() => goTo(0)} className={btnGhost}>Restart</button>
            ) : (
              <button type="button" onClick={next} className={btnPrimary}>
                {index === total - 1 ? "Finish" : "Next"} <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </section>
    </>
  );
}
