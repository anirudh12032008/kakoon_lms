import type { Node, Edge } from "@xyflow/react";
import type { Tutorial } from "../lib/tutorials";
import type { TutorialGuide, TutorialMode } from "../lib/guide";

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

/** Challenge mode: goal and parts, a live requirement checklist, progressive hints. (Stub, being built.) */
export function ChallengePanel({ tutorial, onQuit }: ChallengePanelProps) {
  return (
    <div className="fixed bottom-20 right-4 z-50 rounded-md border border-subtle bg-panel p-4 text-sm text-body">
      Challenge: {tutorial.title} <button type="button" onClick={onQuit}>Quit</button>
    </div>
  );
}
