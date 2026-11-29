import { useEffect, useMemo, useRef, useState } from "react";
import type { Node, Edge } from "@xyflow/react";
import { Check, ChevronDown, ChevronRight, Circle, Flag, Lightbulb, Search, X } from "lucide-react";
import type { Tutorial } from "../lib/tutorials";
import type { TutorialGuide, TutorialMode } from "../lib/guide";
import { blockTitle, checkChallenge, hintFor, progressOf, type Requirement } from "../lib/challenge";
import { SignalWiring } from "./TutorialHelper";

export interface ChallengePanelProps {
  tutorial: Tutorial;
  guide?: TutorialGuide;
  /** Live canvas. */
  nodes: Node[];
  edges: Edge[];
  onQuit: () => void;
  /** Called once when every requirement is met and the student confirms. */
  onComplete: () => void;
  onSwitchMode: (mode: TutorialMode) => void;
}

const GROUPS: { id: Requirement["group"]; title: string }[] = [
  { id: "blocks", title: "Blocks" },
  { id: "settings", title: "Settings" },
  { id: "structure", title: "How it fits together" },
];

/** The canvas changes on every drag frame: check it once the student pauses. */
function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

const btn = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold transition-colors";
const btnGhost = `${btn} border border-subtle bg-raised text-body hover:bg-hover`;
const btnPrimary = `${btn} bg-[var(--k-primary)] text-[var(--color-primary-content)] hover:opacity-90`;

/** Challenge mode: goal and parts, a live requirement checklist, progressive hints. Mount with key={tutorial.id} so a new project starts fresh. */
export function ChallengePanel({ tutorial, guide, nodes, edges, onQuit, onComplete, onSwitchMode }: ChallengePanelProps) {
  const [open, setOpen] = useState(true);
  const [hintsShown, setHintsShown] = useState(0);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");
  const [confirmQuit, setConfirmQuit] = useState(false);
  const [saved, setSaved] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const prevDone = useRef<Set<string> | null>(null);
  const itemRefs = useRef(new Map<string, HTMLLIElement>());

  const snapshot = useDebounced(useMemo(() => ({ nodes, edges }), [nodes, edges]), 300);
  const reqs = useMemo(() => checkChallenge(tutorial, snapshot.nodes, snapshot.edges), [tutorial, snapshot]);
  const progress = progressOf(reqs);
  const doneCount = reqs.filter((r) => r.done).length;
  const allDone = reqs.length > 0 && doneCount === reqs.length;

  // Announce items that just became done (not the ones already done on mount).
  useEffect(() => {
    const now = new Set(reqs.filter((r) => r.done).map((r) => r.id));
    const before = prevDone.current;
    prevDone.current = now;
    if (!before) return;
    const fresh = reqs.filter((r) => r.done && !before.has(r.id));
    if (!fresh.length) return;
    setAnnounce(allDone
      ? "Every requirement is met. Challenge complete."
      : `Done: ${fresh.map((r) => r.label).join("; ")}. ${doneCount} of ${reqs.length}.`);
    if (focusId && fresh.some((r) => r.id === focusId)) setFocusId(null);
  }, [reqs, allDone, doneCount, focusId]);

  const goal = guide?.goal ?? tutorial.description;
  const parts = guide?.parts?.length ? guide.parts : tutorial.components.map(blockTitle);
  const written = guide?.hints ?? [];
  const autoHint = written.length ? undefined : hintFor(reqs);

  const checkBuild = () => {
    const first = reqs.find((r) => !r.done);
    if (!first) { setAnnounce("Every requirement is met."); return; }
    setOpen(true);
    setFocusId(first.id);
    setAnnounce(`Not yet: ${first.label}. ${first.detail ?? ""}`);
    requestAnimationFrame(() => {
      const el = itemRefs.current.get(first.id);
      el?.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
      el?.focus();
    });
  };

  // The finish card is the first thing in the list: bring it into view when the last item is ticked.
  useEffect(() => {
    if (!allDone) return;
    requestAnimationFrame(() => bodyRef.current?.scrollTo({ top: 0 }));
  }, [allDone]);

  const finish = () => {
    if (saved) return;
    setSaved(true);
    setAnnounce("Saved. This project now shows Challenge done in the examples.");
    onComplete();
  };

  const quit = () => {
    if (doneCount > 0 && !allDone && !confirmQuit) { setConfirmQuit(true); return; }
    onQuit();
  };

  return (
    <section
      aria-label={`Challenge: ${tutorial.title}`}
      className="fixed right-3 top-[100px] z-40 flex max-h-[calc(100vh-170px)] w-[280px] flex-col overflow-hidden rounded-2xl border border-subtle bg-panel text-body shadow-2xl xl:w-[320px]"
    >
      <div aria-live="polite" role="status" className="sr-only">{announce}</div>

      {/* Header: always visible, collapses the rest */}
      <div className="flex items-center gap-1 border-b border-subtle px-2 py-1.5">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg px-1.5 text-left hover:bg-hover"
        >
          <Flag className="h-4 w-4 shrink-0 text-primary-c" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block text-[11px] font-semibold uppercase tracking-wide text-sub">Challenge</span>
            <span className="block truncate text-[13px] font-bold">{tutorial.title}</span>
          </span>
          <span className="shrink-0 text-[12px] font-semibold text-sub">{doneCount}/{reqs.length}</span>
          {open ? <ChevronDown className="h-4 w-4 shrink-0 text-sub" aria-hidden /> : <ChevronRight className="h-4 w-4 shrink-0 text-sub" aria-hidden />}
          <span className="sr-only">{open ? "Collapse" : "Expand"} challenge panel</span>
        </button>
        <button type="button" onClick={quit} aria-label="Quit challenge" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-sub hover:bg-hover hover:text-body">
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>

      {/* Progress */}
      <div className="px-3 pt-2">
        <div
          role="progressbar" aria-label="Challenge progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}
          className="h-1.5 w-full overflow-hidden rounded-full bg-raised"
        >
          <div className="h-full rounded-full bg-[var(--k-primary-text)] motion-safe:transition-all motion-safe:duration-500" style={{ width: `${progress}%` }} />
        </div>
      </div>

      {confirmQuit && (
        <div className="m-3 mb-0 rounded-lg border border-subtle bg-raised p-2.5 text-[12px]">
          <p className="text-body">Quit this challenge? Your blocks stay on the canvas.</p>
          <div className="mt-2 flex gap-2">
            <button type="button" className={`${btnGhost} flex-1`} onClick={() => setConfirmQuit(false)}>Keep going</button>
            <button type="button" className={`${btnGhost} flex-1`} onClick={onQuit}>Quit</button>
          </div>
        </div>
      )}

      {open && (
        <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto px-3 pb-3 pt-2 text-[13px]">
          {allDone ? (
            <div className="rounded-xl border border-subtle bg-raised p-3">
              <p className="flex items-center gap-2 font-bold text-success-c">
                <Check className="h-4 w-4" aria-hidden /> You built it yourself
              </p>
              <p className="mt-1 text-sub">Every requirement is met. Upload it to the board and watch it run.</p>
              {guide?.observe?.length ? (
                <ul className="mt-2 list-disc space-y-0.5 pl-4 text-sub">{guide.observe.map((o) => <li key={o}>{o}</li>)}</ul>
              ) : null}
              <div className="mt-3 flex flex-col gap-2">
                {saved
                  ? <>
                    <p className="flex items-start gap-2 text-[12px] text-success-c"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />Saved. This project now shows "Challenge done" in the examples.</p>
                    <button type="button" className={btnPrimary} onClick={onQuit}>Close challenge</button>
                  </>
                  : <button type="button" className={btnPrimary} onClick={finish}>I'm done</button>}
                <button type="button" className={btnGhost} onClick={() => onSwitchMode("explore")}>Explore the reference solution</button>
                <button type="button" className={btnGhost} onClick={() => onSwitchMode("guided")}>Try guided mode</button>
              </div>
            </div>
          ) : (
            <>
              <p className="leading-relaxed text-body">{goal}</p>
              {parts.length > 0 && (
                <>
                  <h3 className="mt-3 text-[11px] font-semibold uppercase tracking-wide text-sub">Parts</h3>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-sub">{parts.map((p) => <li key={p}>{p}</li>)}</ul>
                </>
              )}
              <h3 className="mb-1 mt-3 text-[11px] font-semibold uppercase tracking-wide text-sub">Wiring</h3>
              <SignalWiring tutorial={tutorial} />
            </>
          )}

          {GROUPS.map((g) => {
            const items = reqs.filter((r) => r.group === g.id);
            if (!items.length) return null;
            const n = items.filter((r) => r.done).length;
            return (
              <div key={g.id} className="mt-3">
                <h3 className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-sub">
                  <span>{g.title}</span><span>{n}/{items.length}</span>
                </h3>
                <ul className="mt-1 space-y-1">
                  {items.map((r) => {
                    const focused = focusId === r.id;
                    return (
                      <li
                        key={r.id}
                        ref={(el) => { if (el) itemRefs.current.set(r.id, el); else itemRefs.current.delete(r.id); }}
                        tabIndex={focused ? -1 : undefined}
                        className={`rounded-lg px-2 py-1.5 outline-none ${focused ? "border border-[var(--k-focus)] bg-raised" : "border border-transparent"}`}
                      >
                        <div className="flex items-start gap-2">
                          {r.done
                            ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-success-c" aria-hidden />
                            : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-sub" aria-hidden />}
                          <span className={r.done ? "text-sub" : "text-body"}>
                            <span className="sr-only">{r.done ? "Done: " : "To do: "}</span>
                            {r.label}
                          </span>
                        </div>
                        {r.detail && (focused || r.done) && (
                          <p className={`ml-6 mt-0.5 text-[12px] leading-snug ${r.done ? "text-sub" : "text-warning-c"}`}>{r.detail}</p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}

          {!allDone && (
            <>
              {hintsShown > 0 && (
                <div className="mt-3 space-y-1.5">
                  {written.slice(0, hintsShown).map((h, i) => (
                    <p key={i} className="flex gap-2 rounded-lg bg-raised p-2 text-[12px] leading-snug text-body">
                      <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning-c" aria-hidden />
                      <span><span className="sr-only">Hint {i + 1}: </span>{h}</span>
                    </p>
                  ))}
                  {!written.length && hintsShown > 0 && autoHint && (
                    <p className="flex gap-2 rounded-lg bg-raised p-2 text-[12px] leading-snug text-body">
                      <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning-c" aria-hidden />
                      <span><span className="sr-only">Hint: </span>{autoHint}</span>
                    </p>
                  )}
                </div>
              )}
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  className={`${btnGhost} flex-1`}
                  disabled={written.length > 0 && hintsShown >= written.length}
                  onClick={() => setHintsShown((n) => (written.length ? Math.min(n + 1, written.length) : 1))}
                >
                  <Lightbulb className="h-4 w-4" aria-hidden />
                  {written.length
                    ? hintsShown >= written.length ? "No more hints" : `Hint${hintsShown ? ` ${hintsShown + 1}/${written.length}` : ""}`
                    : "Hint"}
                </button>
                <button type="button" className={`${btnPrimary} flex-1`} onClick={checkBuild}>
                  <Search className="h-4 w-4" aria-hidden /> Check my build
                </button>
              </div>
              <button type="button" className={`${btn} mt-1 w-full text-sub hover:text-body`} onClick={() => onSwitchMode("guided")}>
                Stuck? Switch to guided mode
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
