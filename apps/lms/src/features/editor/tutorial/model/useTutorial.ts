import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import type { Node, Edge } from "@xyflow/react";
import { builtinTutorials, generateStepsFromFlow, type Tutorial } from "@/features/editor/tutorial/lib/tutorials";
import { guideFor, type TutorialMode } from "@/features/editor/tutorial/lib/guide";
import { useBoardStore, type BoardId } from "@/entities/board";
import { useModal } from "@/shared/context/ModalContext";
import type { NodeCanvasRef } from "@/widgets/node-canvas/ui/NodeCanvas";
import type { RefObject } from "react";

interface UseTutorialOptions {
  canvasRef: RefObject<NodeCanvasRef | null>;
  addLog: (msg: string) => void;
  isLoadingDraft: boolean;
}

/** Guided mode goes intro, steps, finish. Challenge and explore stay in "steps". */
export type TutorialPhase = "intro" | "steps" | "finish";

export interface TutorialSession {
  tutorial: Tutorial;
  mode: TutorialMode;
  phase: TutorialPhase;
  step: number;
  /** Changes on every fresh start, so panels reset when the same tutorial is started again. */
  run?: number;
}

/** Tutorial ids finished per mode (explore has nothing to finish). */
export interface TutorialCompletion {
  guided: string[];
  challenge: string[];
}

// Versioned keys. The v1 keys (kokoon-*) are read once, migrated and removed.
const SESSION_KEY = "codelab-tutorial-session-v2";
const COMPLETED_KEY = "codelab-tutorial-completed-v2";
const OLD_ACTIVE_KEY = "kokoon-active-tutorial";
const OLD_STEP_KEY = "kokoon-current-step-index";
const OLD_COMPLETED_KEY = "kokoon-completed-tutorials";

interface StoredSession {
  v: 2;
  id: string;
  mode: TutorialMode;
  phase: TutorialPhase;
  step: number;
  /** Full snapshot, only for custom or imported tutorials (built-ins re-resolve per board). */
  custom?: Tutorial;
}

const MODES: TutorialMode[] = ["guided", "challenge", "explore"];
const PHASES: TutorialPhase[] = ["intro", "steps", "finish"];

function readJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
}

function isTutorial(t: unknown): t is Tutorial {
  const o = t as Tutorial | null;
  return !!o && typeof o.id === "string" && typeof o.title === "string" && Array.isArray(o.nodes) && Array.isArray(o.edges);
}

/** Guided mode needs steps: imported tutorials may come without any. */
function withSteps(t: Tutorial): Tutorial {
  if (Array.isArray(t.steps) && t.steps.length > 0) return t;
  return { ...t, steps: generateStepsFromFlow(t.nodes, t.edges) };
}

function resolveTutorial(id: string, boardId: BoardId, custom?: Tutorial): Tutorial | null {
  const builtin = builtinTutorials(boardId).find((t) => t.id === id);
  if (builtin) return builtin;
  return isTutorial(custom) ? withSteps(custom) : null;
}

function isBuiltin(id: string, boardId: BoardId) {
  return builtinTutorials(boardId).some((t) => t.id === id);
}

function loadSession(): TutorialSession | null {
  const boardId = useBoardStore.getState().boardId;
  const stored = readJson(SESSION_KEY) as StoredSession | null;
  if (stored && stored.v === 2 && typeof stored.id === "string") {
    const tutorial = resolveTutorial(stored.id, boardId, stored.custom);
    if (!tutorial) return null;
    const mode = MODES.includes(stored.mode) ? stored.mode : "guided";
    const phase = mode === "guided" && PHASES.includes(stored.phase) ? stored.phase : "steps";
    const step = Math.max(0, Math.min(Number(stored.step) || 0, tutorial.steps.length - 1));
    return { tutorial, mode, phase, step };
  }
  // v1: a guided tutorial object plus a step index.
  const old = readJson(OLD_ACTIVE_KEY);
  if (isTutorial(old)) {
    const tutorial = resolveTutorial(old.id, boardId, old);
    if (!tutorial) return null;
    const raw = parseInt(localStorage.getItem(OLD_STEP_KEY) ?? "0", 10) || 0;
    const finished = raw >= tutorial.steps.length;
    return { tutorial, mode: "guided", phase: finished ? "finish" : "steps", step: Math.min(raw, Math.max(0, tutorial.steps.length - 1)) };
  }
  return null;
}

function loadCompletion(): TutorialCompletion {
  const stored = readJson(COMPLETED_KEY) as Partial<TutorialCompletion> | null;
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  const result: TutorialCompletion = { guided: list(stored?.guided), challenge: list(stored?.challenge) };
  // v1 stored one list: those were guided runs.
  const old = list(readJson(OLD_COMPLETED_KEY));
  if (old.length) result.guided = Array.from(new Set([...result.guided, ...old]));
  return result;
}

/** The canvas holds only blocks of this example (as loaded by explore). */
function onlyExampleBlocks(current: Node[], tutorial: Tutorial) {
  return current.every((n) => tutorial.nodes.some((d) => d.id === n.id));
}

/** Rough minutes for a guided build: the guide's figure, else about a minute a step. */
export function estimateMinutes(tutorial: Tutorial, guideMinutes?: number): number {
  if (guideMinutes && guideMinutes > 0) return guideMinutes;
  const steps = tutorial.steps?.length || generateStepsFromFlow(tutorial.nodes, tutorial.edges).length;
  return Math.max(3, steps);
}

const MODE_LABEL: Record<TutorialMode, string> = { guided: "guided build", challenge: "challenge", explore: "walkthrough" };

export function useTutorial({ canvasRef, addLog, isLoadingDraft }: UseTutorialOptions) {
  const { confirm } = useModal();
  const [showTutorialsCatalog, setShowTutorialsCatalog] = useState(false);
  const [session, setSession] = useState<TutorialSession | null>(loadSession);
  const [completed, setCompleted] = useState<TutorialCompletion>(loadCompletion);
  const [activeFlowNodes, setActiveFlowNodes] = useState<Node[]>([]);
  const [activeFlowEdges, setActiveFlowEdges] = useState<Edge[]>([]);

  const sessionRef = useRef(session);
  useEffect(() => { sessionRef.current = session; }, [session]);

  // Drop the v1 keys once their data has been read into the new shape.
  useEffect(() => {
    const merged = loadCompletion(); // read before the v1 list goes
    writeJson(COMPLETED_KEY, merged);
    try {
      localStorage.removeItem(OLD_ACTIVE_KEY);
      localStorage.removeItem(OLD_STEP_KEY);
      localStorage.removeItem(OLD_COMPLETED_KEY);
    } catch { /* storage blocked */ }
  }, []);

  // Persist mode, phase and step so a refresh resumes where the student was.
  useEffect(() => {
    if (!session) {
      try { localStorage.removeItem(SESSION_KEY); } catch { /* storage blocked */ }
      return;
    }
    const { tutorial, mode, phase, step } = session;
    const stored: StoredSession = { v: 2, id: tutorial.id, mode, phase, step };
    if (!isBuiltin(tutorial.id, useBoardStore.getState().boardId)) stored.custom = tutorial;
    writeJson(SESSION_KEY, stored);
  }, [session]);

  const markCompleted = useCallback((mode: "guided" | "challenge", id: string) => {
    setCompleted((prev) => {
      if (prev[mode].includes(id)) return prev;
      const next = { ...prev, [mode]: [...prev[mode], id] };
      writeJson(COMPLETED_KEY, next);
      return next;
    });
  }, []);

  // A built-in example carries board-specific pins. When the board is switched,
  // swap in that board's version of the active tutorial, and of the canvas if
  // it still holds the untouched example.
  const boardId = useBoardStore((s) => s.boardId);
  const prevBoardRef = useRef(boardId);
  useEffect(() => {
    const prev = prevBoardRef.current;
    prevBoardRef.current = boardId;
    if (prev === boardId) return;
    setSession((s) => {
      if (!s) return s;
      const next = builtinTutorials(boardId).find((t) => t.id === s.tutorial.id);
      return next ? { ...s, tutorial: next, step: Math.min(s.step, Math.max(0, next.steps.length - 1)) } : s;
    });
    const ws = canvasRef.current?.getWorkspace();
    if (!ws || ws.nodes.length === 0) return;
    // Untouched = same nodes with the previous board's values. Matching ids alone
    // would overwrite an edited (or just loaded) project built from an example.
    const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
    const loaded = builtinTutorials(prev).find((t) =>
      t.nodes.length === ws.nodes.length && t.nodes.every((n) => {
        const live = ws.nodes.find((l) => l.id === n.id);
        return !!live && Object.entries(n.data ?? {}).every(([k, v]) => same(live.data?.[k], v));
      })
    );
    const next = loaded && builtinTutorials(boardId).find((t) => t.id === loaded.id);
    if (next) canvasRef.current?.setWorkspace({ nodes: next.nodes, edges: next.edges });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on board change
  }, [boardId]);

  /**
   * Start a tutorial in a mode. Guided and challenge start from an empty canvas,
   * explore loads the finished project. Asks before replacing the student's own blocks.
   * Resolves false when the student cancels.
   */
  const startTutorial = useCallback(async (picked: Tutorial, mode: TutorialMode): Promise<boolean> => {
    const tutorial = withSteps(picked);
    const current = canvasRef.current?.getWorkspace().nodes ?? [];
    // Loading the walkthrough over this same project loses nothing; anything else asks first.
    const harmless = mode === "explore" && onlyExampleBlocks(current, tutorial);
    if (current.length > 0 && !harmless) {
      const what = mode === "explore" ? "replaces the blocks on your canvas with the finished project" : "clears the blocks on your canvas";
      if (!(await confirm(`Start the ${MODE_LABEL[mode]} of "${tutorial.title}"? This ${what}.`))) return false;
    }
    canvasRef.current?.setWorkspace(mode === "explore"
      ? { nodes: tutorial.nodes, edges: tutorial.edges }
      : { nodes: [], edges: [] });
    setSession({ tutorial, mode, phase: mode === "guided" ? "intro" : "steps", step: 0, run: Date.now() });
    setShowTutorialsCatalog(false);
    addLog(mode === "guided" ? `Guided build: "${tutorial.title}"`
      : mode === "challenge" ? `Challenge started: "${tutorial.title}"`
      : `Walkthrough loaded: "${tutorial.title}"`);
    return true;
  }, [canvasRef, confirm, addLog]);

  /** Restart the active tutorial in another mode. */
  const switchMode = useCallback((mode: TutorialMode) => {
    const s = sessionRef.current;
    if (s) void startTutorial(s.tutorial, mode);
  }, [startTutorial]);

  // "Open this project in the editor" on a Learn page: walk through the finished
  // project once the saved draft has loaded. Wins over a resumed session.
  useEffect(() => {
    if (isLoadingDraft) return;
    const id = sessionStorage.getItem("codelab-open-demo");
    if (!id) return;
    sessionStorage.removeItem("codelab-open-demo");
    const demo = builtinTutorials(useBoardStore.getState().boardId).find((t) => t.id === id);
    if (demo) void startTutorial(demo, "explore");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once when the draft has loaded
  }, [isLoadingDraft]);

  const beginSteps = useCallback(() => {
    setSession((s) => (s ? { ...s, phase: "steps", step: 0 } : s));
  }, []);

  const nextStep = useCallback(() => {
    const s = sessionRef.current;
    if (!s || s.phase !== "steps") return;
    const next: TutorialSession = s.step < s.tutorial.steps.length - 1 ? { ...s, step: s.step + 1 } : { ...s, phase: "finish" };
    sessionRef.current = next; // two auto-completions in one tick must not skip a step
    setSession(next);
    // A guided build counts as done once the finish screen is reached, whichever button follows.
    if (next.phase === "finish" && next.mode === "guided") {
      markCompleted("guided", next.tutorial.id);
      addLog(`Guided build complete: "${next.tutorial.title}"`);
    }
  }, [markCompleted, addLog]);

  const prevStep = useCallback(() => {
    setSession((s) => {
      if (!s) return s;
      if (s.phase === "finish") return { ...s, phase: "steps", step: Math.max(0, s.tutorial.steps.length - 1) };
      if (s.phase === "steps" && s.step > 0) return { ...s, step: s.step - 1 };
      if (s.phase === "steps" && s.mode === "guided") return { ...s, phase: "intro" };
      return s;
    });
  }, []);

  /** Close the tutorial and keep whatever is on the canvas. */
  const endTutorial = useCallback(() => setSession(null), []);

  const backToExamples = useCallback(() => {
    setSession(null);
    setShowTutorialsCatalog(true);
  }, []);

  const completeChallenge = useCallback(() => {
    const s = sessionRef.current;
    if (!s) return;
    markCompleted("challenge", s.tutorial.id);
    addLog(`Challenge complete: "${s.tutorial.title}"`);
  }, [markCompleted, addLog]);

  const guide = useMemo(() => (session ? guideFor(session.tutorial.id) : undefined), [session]);

  return {
    showTutorialsCatalog, setShowTutorialsCatalog,
    session,
    guide,
    completed,
    activeFlowNodes, setActiveFlowNodes,
    activeFlowEdges, setActiveFlowEdges,
    startTutorial,
    switchMode,
    beginSteps,
    nextStep,
    prevStep,
    endTutorial,
    backToExamples,
    completeChallenge,
  };
}
