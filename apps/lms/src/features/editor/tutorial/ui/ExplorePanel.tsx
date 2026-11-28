import type { Node, Edge } from "@xyflow/react";
import type { Tutorial } from "../lib/tutorials";
import type { TutorialGuide, TutorialMode } from "../lib/guide";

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

/** Explore mode: walk the finished project block by block in program order. (Stub, being built.) */
export function ExplorePanel({ tutorial, onQuit }: ExplorePanelProps) {
  return (
    <div className="fixed bottom-20 right-4 z-50 rounded-md border border-subtle bg-panel p-4 text-sm text-body">
      Explore: {tutorial.title} <button type="button" onClick={onQuit}>Quit</button>
    </div>
  );
}
