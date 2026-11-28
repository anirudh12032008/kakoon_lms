import { useState, useMemo, useRef, useEffect } from "react";
import { Search, ChevronDown, Check, ArrowLeft, Upload, X, Footprints, Trophy, Compass, Clock, ListOrdered, RotateCcw } from "lucide-react";
import { type Tutorial, builtinTutorials, generateStepsFromFlow } from "@/features/editor/tutorial/lib/tutorials";
import { guideFor, type TutorialMode } from "@/features/editor/tutorial/lib/guide";
import { estimateMinutes, type TutorialCompletion } from "@/features/editor/tutorial/model/useTutorial";
import { NODE_CATEGORIES } from "@/entities/node/model";
import { useBoardStore } from "@/entities/board";

interface TutorialsDashboardProps {
  onBack: () => void;
  onSelectTutorial: (tutorial: Tutorial, mode: TutorialMode) => void;
  completed: TutorialCompletion;
  /** The tutorial in progress, if any: its card shows Resume. */
  activeSession?: { tutorialId: string; mode: TutorialMode } | null;
  /** Close the dashboard and carry on with the tutorial in progress. */
  onResume?: () => void;
}

const NODE_DEFS = NODE_CATEGORIES.flatMap((c) => c.nodes);
const labelOf = (type: string) => NODE_DEFS.find((n) => n.type === type)?.label ?? type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
const colorOf = (type?: string) => NODE_DEFS.find((n) => n.type === type)?.color ?? "var(--k-primary)";

const MODES: { mode: TutorialMode; label: string; line: string; Icon: typeof Footprints }[] = [
  { mode: "guided", label: "Guided", line: "Step by step, with the why behind each block", Icon: Footprints },
  { mode: "challenge", label: "Challenge", line: "Goal and parts only. Build it yourself; a checklist checks your work", Icon: Trophy },
  { mode: "explore", label: "Explore", line: "Open the finished project and walk through it block by block", Icon: Compass },
];
const MODE_NAME: Record<TutorialMode, string> = { guided: "Guided", challenge: "Challenge", explore: "Explore" };

// Preview block size in flow units: about the size the real blocks draw at.
const PW = 170, PH = 64;

const DIFFICULTY_CLASS: Record<Tutorial["difficulty"], string> = {
  Easy: "border-success-tint bg-success-tint text-success-c",
  Medium: "border-[color-mix(in_srgb,var(--k-warning)_35%,transparent)] bg-warning-tint text-warning-c",
  Hard: "border-error-tint bg-error-tint text-error-c",
};

const CUSTOM_KEY = "Kokoon-custom-tutorials";

export function TutorialsDashboard({
  onBack,
  onSelectTutorial,
  completed,
  activeSession,
  onResume,
}: TutorialsDashboardProps) {
  const [search, setSearch] = useState("");
  const [selectedDifficulty, setSelectedDifficulty] = useState<"All" | "Easy" | "Medium" | "Hard">("All");
  const [selectedComponent, setSelectedComponent] = useState<string>("All");
  const [activeModalTutorial, setActiveModalTutorial] = useState<Tutorial | null>(null);
  const [customList, setCustomList] = useState<Tutorial[]>([]);
  const [importMessage, setImportMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Escape closes the examples (the start dialog handles its own Escape first).
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (activeModalTutorial) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onBack(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeModalTutorial, onBack]);
  useEffect(() => { rootRef.current?.focus(); }, []);

  const boardId = useBoardStore((s) => s.boardId);
  const tutorials = useMemo(() => {
    let custom: Tutorial[] = [];
    try {
      const stored = localStorage.getItem(CUSTOM_KEY);
      if (stored) custom = JSON.parse(stored) as Tutorial[];
    } catch { /* corrupted saved examples: show the built-in ones */ }
    const seen = new Set<string>();
    return [...builtinTutorials(boardId), ...custom, ...customList].filter((t) => {
      if (!t || seen.has(t.id)) return false;
      seen.add(t.id);
      return true;
    });
  }, [customList, boardId]);

  const handleImportTutorial = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ""; // the same file can be picked again
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const json = JSON.parse(e.target?.result as string);
        if (!json.title || !Array.isArray(json.nodes) || !Array.isArray(json.edges)) {
          setImportMessage({ ok: false, text: "That file is not an example export: it needs a title, nodes and edges." });
          return;
        }
        const newTutorial: Tutorial = {
          id: json.id || `custom_${Date.now()}`,
          title: json.title,
          description: json.description || "Imported example project.",
          difficulty: ["Easy", "Medium", "Hard"].includes(json.difficulty) ? json.difficulty : "Easy",
          board: json.board || "Custom",
          components: Array.isArray(json.components) ? json.components : [],
          nodes: json.nodes,
          edges: json.edges,
          steps: Array.isArray(json.steps) && json.steps.length ? json.steps : generateStepsFromFlow(json.nodes, json.edges),
        };
        const stored = localStorage.getItem(CUSTOM_KEY);
        const existing: Tutorial[] = stored ? JSON.parse(stored) : [];
        const updated = [...existing.filter((t) => t.id !== newTutorial.id), newTutorial];
        localStorage.setItem(CUSTOM_KEY, JSON.stringify(updated));
        setCustomList(updated);
        setImportMessage({ ok: true, text: `Imported "${newTutorial.title}".` });
      } catch {
        setImportMessage({ ok: false, text: "Could not read that file. Pick a .json example export." });
      }
    };
    reader.readAsText(file);
  };

  const filteredTutorials = useMemo(() => {
    const q = search.toLowerCase();
    return tutorials.filter((t) => {
      const matchSearch = t.title.toLowerCase().includes(q) || t.description.toLowerCase().includes(q);
      const matchDifficulty = selectedDifficulty === "All" || t.difficulty === selectedDifficulty;
      const matchComponent = selectedComponent === "All" || t.components.includes(selectedComponent);
      return matchSearch && matchDifficulty && matchComponent;
    });
  }, [tutorials, search, selectedDifficulty, selectedComponent]);

  const allComponents = useMemo(() => {
    const set = new Set<string>();
    tutorials.forEach((t) => t.components?.forEach((c) => set.add(c)));
    return Array.from(set).sort((a, b) => labelOf(a).localeCompare(labelOf(b)));
  }, [tutorials]);

  return (
    <div ref={rootRef} tabIndex={-1} className="h-full w-full overflow-y-auto bg-page p-6 font-sans text-body outline-none md:p-8">
      <input type="file" ref={fileInputRef} onChange={handleImportTutorial} accept=".json" className="hidden" aria-hidden="true" tabIndex={-1} />

      {/* Header */}
      <div className="mb-6 flex items-center justify-between gap-4">
        <button type="button" onClick={onBack}
          className="flex min-h-[44px] items-center gap-2 rounded-md border border-subtle bg-panel px-4 text-[13px] font-semibold text-sub transition-colors hover:bg-hover hover:text-body">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Close examples
        </button>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => fileInputRef.current?.click()}
            className="flex min-h-[44px] items-center gap-2 rounded-md border border-dashed border-strong bg-panel px-4 text-[13px] font-semibold text-sub transition-colors hover:bg-hover hover:text-body">
            <Upload className="h-4 w-4 text-primary-c" aria-hidden="true" />
            Import example
          </button>
          <button type="button" onClick={onBack} aria-label="Close examples"
            className="flex h-11 w-11 items-center justify-center rounded-md border border-subtle bg-panel text-sub transition-colors hover:bg-hover hover:text-body">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {importMessage && (
        <p role="status" className={`mb-6 flex items-center justify-between gap-3 rounded-md border px-4 py-2 text-[13px] ${importMessage.ok ? "border-success-tint bg-success-tint text-success-c" : "border-error-tint bg-error-tint text-error-c"}`}>
          {importMessage.text}
          <button type="button" onClick={() => setImportMessage(null)} aria-label="Dismiss" className="flex h-11 w-11 items-center justify-center rounded-md hover:bg-hover">
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </p>
      )}

      {/* Title */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight text-body">Project Examples</h1>
        <p className="mt-1 text-[13px] text-sub">
          Build one step by step, take it on as a challenge, or explore the finished project.
        </p>
      </div>

      {/* Filters */}
      <div className="mb-6 flex flex-col justify-between gap-4 border-b border-subtle pb-6 md:flex-row md:items-center">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <label htmlFor="tut-component" className="sr-only">Filter by part</label>
            <select id="tut-component" value={selectedComponent} onChange={(e) => setSelectedComponent(e.target.value)}
              className="min-h-[44px] cursor-pointer appearance-none rounded-md border border-strong bg-panel py-2 pl-4 pr-10 text-[13px] font-medium text-body focus:outline-2 focus:outline-[var(--k-focus)]">
              <option value="All">All parts</option>
              {allComponents.map((c) => <option key={c} value={c}>{labelOf(c)}</option>)}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sub" aria-hidden="true" />
          </div>
          <div className="relative min-w-[200px] md:min-w-[260px]">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sub" aria-hidden="true" />
            <input type="search" placeholder="Search examples" aria-label="Search examples" value={search} onChange={(e) => setSearch(e.target.value)}
              className="min-h-[44px] w-full rounded-md border border-strong bg-panel py-2 pl-9 pr-4 text-[13px] font-medium text-body placeholder:text-hint focus:outline-2 focus:outline-[var(--k-focus)]" />
          </div>
        </div>
        <div role="group" aria-label="Difficulty" className="flex items-center gap-1 self-start rounded-md border border-subtle bg-panel p-1 md:self-auto">
          {(["All", "Easy", "Medium", "Hard"] as const).map((diff) => (
            <button key={diff} type="button" onClick={() => setSelectedDifficulty(diff)} aria-pressed={selectedDifficulty === diff}
              className={`min-h-[44px] rounded px-3 text-[13px] font-medium transition-colors ${
                selectedDifficulty === diff ? "bg-raised text-body shadow-sm ring-1 ring-[var(--k-border)]" : "text-sub hover:text-body"
              }`}>
              {diff}
            </button>
          ))}
        </div>
      </div>

      {/* Count */}
      <div className="mb-4 flex items-center gap-2.5">
        <h2 className="text-sm font-semibold text-body">
          {selectedDifficulty === "All" ? "All examples" : `${selectedDifficulty} examples`}
        </h2>
        <span className="rounded-full bg-raised px-2 py-0.5 text-xs font-medium text-sub">{filteredTutorials.length}</span>
      </div>

      {/* Grid */}
      {filteredTutorials.length === 0 ? (
        <div className="rounded-lg border border-dashed border-subtle py-20 text-center">
          <p className="text-sm text-sub">No examples match your filters.</p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredTutorials.map((tutorial) => {
            const guide = guideFor(tutorial.id);
            const stepCount = tutorial.steps?.length || generateStepsFromFlow(tutorial.nodes, tutorial.edges).length;
            const minutes = estimateMinutes(tutorial, guide?.minutes);
            const concepts = (guide?.concepts?.length ? guide.concepts : tutorial.components.map(labelOf)).slice(0, 3);
            const doneGuided = completed.guided.includes(tutorial.id);
            const doneChallenge = completed.challenge.includes(tutorial.id);
            const resuming = activeSession?.tutorialId === tutorial.id;
            return (
              <li key={tutorial.id}>
                <button type="button" onClick={() => setActiveModalTutorial(tutorial)}
                  className="group flex h-full w-full flex-col overflow-hidden rounded-lg border border-subtle bg-panel text-left shadow-sm transition-colors hover:border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--k-focus)]">
                  <div className="relative flex h-36 w-full items-center justify-center overflow-hidden border-b border-subtle bg-page p-3">
                    <div className="absolute inset-0 opacity-60 [background-image:radial-gradient(var(--k-border)_1px,transparent_1px)] [background-size:12px_12px]" aria-hidden="true" />
                    <MiniFlowPreview tutorial={tutorial} />
                    {resuming && (
                      <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-brand-gradient px-2 py-0.5 text-[11px] font-semibold text-on-primary">
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />Resume {MODE_NAME[activeSession!.mode].toLowerCase()}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col gap-2 p-4">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold ${DIFFICULTY_CLASS[tutorial.difficulty] ?? DIFFICULTY_CLASS.Easy}`}>
                        {tutorial.difficulty}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[12px] text-sub"><Clock className="h-3 w-3" aria-hidden="true" />{minutes} min</span>
                      <span className="inline-flex items-center gap-1 text-[12px] text-sub"><ListOrdered className="h-3 w-3" aria-hidden="true" />{stepCount} steps</span>
                    </div>
                    <h3 className="line-clamp-2 text-sm font-bold leading-snug text-body">{tutorial.title}</h3>
                    <p className="line-clamp-3 text-[12px] leading-relaxed text-sub">{tutorial.description}</p>
                    {concepts.length > 0 && (
                      <ul className="mt-auto flex flex-wrap gap-1 pt-1" aria-label="Concepts">
                        {concepts.map((c) => (
                          <li key={c} className="rounded-full border border-subtle bg-raised px-2 py-0.5 text-[11px] text-sub">{c}</li>
                        ))}
                      </ul>
                    )}
                    {(doneGuided || doneChallenge) && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {doneGuided && <Badge icon={<Footprints className="h-3 w-3" aria-hidden="true" />} label="Guided done" />}
                        {doneChallenge && <Badge icon={<Trophy className="h-3 w-3" aria-hidden="true" />} label="Challenge done" />}
                      </div>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {activeModalTutorial && (
        <StartModal
          tutorial={activeModalTutorial}
          completed={completed}
          resumeMode={activeSession?.tutorialId === activeModalTutorial.id ? activeSession.mode : undefined}
          onResume={onResume}
          onClose={() => setActiveModalTutorial(null)}
          onPick={(mode) => { onSelectTutorial(activeModalTutorial, mode); setActiveModalTutorial(null); }}
        />
      )}
    </div>
  );
}

function Badge({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-success-tint bg-success-tint px-2 py-0.5 text-[11px] font-semibold text-success-c">
      {icon}{label}
    </span>
  );
}

function StartModal({ tutorial, completed, resumeMode, onResume, onClose, onPick }: {
  tutorial: Tutorial;
  completed: TutorialCompletion;
  resumeMode?: TutorialMode;
  onResume?: () => void;
  onClose: () => void;
  onPick: (mode: TutorialMode) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    return () => { if (before && document.contains(before)) before.focus(); };
  }, []);
  const guide = guideFor(tutorial.id);
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4" style={{ background: "color-mix(in srgb, var(--k-base-100) 70%, transparent)" }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="tut-start-title" aria-describedby="tut-start-desc"
        onKeyDown={(e) => {
          if (e.key === "Escape") { e.stopPropagation(); onClose(); }
          if (e.key === "Tab" && ref.current) {
            const f = Array.from(ref.current.querySelectorAll<HTMLElement>("button:not([disabled])"));
            const first = f[0], last = f[f.length - 1];
            if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
          }
        }}
        className="relative w-full max-w-md overflow-hidden rounded-lg border border-subtle bg-panel p-6 text-body shadow-2xl">
        <button type="button" onClick={onClose} aria-label="Close"
          className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-md text-sub hover:bg-hover hover:text-body">
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
        <h2 id="tut-start-title" className="pr-10 text-lg font-bold leading-snug text-body">{tutorial.title}</h2>
        <p id="tut-start-desc" className="mt-1.5 text-[13px] leading-relaxed text-sub">{guide?.goal ?? tutorial.description}</p>

        {resumeMode && onResume && (
          <button type="button" data-autofocus onClick={onResume}
            className="mt-5 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-brand-gradient px-4 text-[13px] font-semibold text-on-primary hover:opacity-90">
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Resume {MODE_NAME[resumeMode].toLowerCase()}
          </button>
        )}

        <p className="mt-5 text-[12px] font-semibold uppercase tracking-wide text-sub">{resumeMode ? "Or start over" : "How do you want to learn it?"}</p>
        <ul className="mt-2 space-y-2">
          {MODES.map(({ mode, label, line, Icon }, i) => {
            const done = mode !== "explore" && completed[mode].includes(tutorial.id);
            return (
              <li key={mode}>
                <button type="button" onClick={() => onPick(mode)} {...(!resumeMode && i === 0 ? { "data-autofocus": true } : {})}
                  className="flex min-h-[56px] w-full items-center gap-3 rounded-md border border-subtle bg-raised px-3 py-2.5 text-left transition-colors hover:border-[var(--k-primary)] hover:bg-primary-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--k-focus)]">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary-tint text-primary-c">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-[14px] font-semibold text-body">
                      {label}
                      {done && <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-success-c"><Check className="h-3 w-3" aria-hidden="true" />Done</span>}
                    </span>
                    <span className="block text-[12px] leading-snug text-sub">{line}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function MiniFlowPreview({ tutorial }: { tutorial: Tutorial }) {
  const { nodes, edges } = tutorial;
  if (!nodes || nodes.length === 0) return null;
  const xs = nodes.map((n) => n.position.x);
  const ys = nodes.map((n) => n.position.y);
  const minX = Math.min(...xs) - 30;
  const maxX = Math.max(...xs) + PW + 30;
  const minY = Math.min(...ys) - 30;
  const maxY = Math.max(...ys) + PH + 30;

  return (
    <svg viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`} preserveAspectRatio="xMidYMid meet"
      className="relative h-full w-full select-none pointer-events-none" aria-hidden="true">
      {edges?.map((edge) => {
        const src = nodes.find((n) => n.id === edge.source);
        const tgt = nodes.find((n) => n.id === edge.target);
        if (!src || !tgt) return null;
        const side = edge.sourceHandle === "body" || edge.sourceHandle === "true" || edge.sourceHandle === "false";
        const x1 = side ? (edge.sourceHandle === "false" ? src.position.x : src.position.x + PW) : src.position.x + PW / 2;
        const y1 = side ? src.position.y + PH / 2 : src.position.y + PH;
        const x2 = tgt.position.x + PW / 2, y2 = tgt.position.y;
        const dy = Math.max(30, Math.abs(y2 - y1) * 0.5);
        return (
          <path key={edge.id} d={`M ${x1} ${y1} C ${x1} ${y1 + dy}, ${x2} ${y2 - dy}, ${x2} ${y2}`}
            fill="none" style={{ stroke: "var(--k-border-strong)" }} strokeWidth="5" />
        );
      })}
      {nodes.map((node) => (
        <g key={node.id}>
          <rect x={node.position.x} y={node.position.y} width={PW} height={PH} rx="12"
            style={{ fill: "var(--k-base-200)", stroke: colorOf(node.type) }} strokeWidth="6" />
          <text x={node.position.x + PW / 2} y={node.position.y + PH / 2 + 9} textAnchor="middle"
            style={{ fill: "var(--k-text)" }} fontSize="26" fontWeight="600" fontFamily="system-ui, sans-serif">
            {(() => { const l = labelOf(String(node.type || "")); return l.length > 11 ? `${l.slice(0, 10)}.` : l; })()}
          </text>
        </g>
      ))}
    </svg>
  );
}
