import type { Node } from "@xyflow/react";
import { TUTORIAL_GUIDES } from "./tutorialGuides";

/**
 * Teaching notes for a built-in project, shared by the three tutorial modes:
 *  - guided:    step by step, with the "why" for each step (TutorialHelper)
 *  - challenge: goal and parts only, a live checklist and hints (ChallengePanel)
 *  - explore:   the finished project, walked block by block (ExplorePanel)
 * Projects without a guide still work in every mode with generated text.
 */
export type TutorialMode = "guided" | "challenge" | "explore";

export interface TutorialGuide {
  /** One sentence: what the student will have built at the end. */
  goal: string;
  /** Ideas this project teaches, short phrases ("analog thresholds"). */
  concepts: string[];
  /** Physical parts, with values where they matter ("LDR and 10 kΩ resistor"). */
  parts: string[];
  /** Power and ground wiring the pin table does not show. Signal pins come from the board's wiring table. */
  wiring?: string;
  /**
   * Why each block is there and what it does, keyed by node id (e.g. "street_2")
   * or, as a fallback, by block type (e.g. "ldr_sensor"). Two or three sentences.
   */
  blockNotes: Record<string, string>;
  /** What the student should see when the program runs. */
  observe: string[];
  /** Extension tasks for after the build, easiest first. */
  tryNext: string[];
  /** Challenge mode hints, from a gentle nudge to nearly the answer. */
  hints: string[];
  /** Related study plan lesson id (/learn/<id>). */
  lesson?: string;
  /** Rough minutes for the guided build. */
  minutes?: number;
}

export function guideFor(tutorialId: string): TutorialGuide | undefined {
  return TUTORIAL_GUIDES[tutorialId];
}

/** The note for one block: its own id first, then its type. */
export function blockNote(guide: TutorialGuide | undefined, node: Pick<Node, "id" | "type">): string | undefined {
  if (!guide) return undefined;
  return guide.blockNotes[node.id] ?? (node.type ? guide.blockNotes[node.type] : undefined);
}
