/**
 * Spaced review scheduling (Leitner boxes). Pure: no imports, no clock of its own.
 * Days are local calendar days ("2026-11-29"), so "tomorrow" starts at local midnight
 * however late the answer was given. Never use toISOString here: that is UTC.
 */

/** Days until a card in box 1..5 comes back. */
export const INTERVALS = [1, 2, 4, 8, 16];
export const MAX_BOX = INTERVALS.length;

export function localDay(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return localDay(new Date(y, m - 1, d + n)); // Date normalises month and year rollover
}

export const isDue = (due: string, now: Date) => due <= localDay(now);

/** Whole days from now until `due` (0 or less means due). */
export function daysUntil(due: string, now: Date): number {
  const [y, m, d] = due.split("-").map(Number);
  return Math.round((new Date(y, m - 1, d).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000);
}

export interface Card { box: number; due: string }

/**
 * Next box and due day after an answer. `prev` is undefined for a question never seen.
 * - Wrong: back to box 1, returns tomorrow.
 * - Right, new or due: up one box (a new card counts as box 1, so it lands in box 2).
 * - Right, not yet due: unchanged, so re-clicking a quiz cannot push a card up early.
 */
export function schedule(prev: Card | undefined, correct: boolean, now: Date): Card {
  const today = localDay(now);
  if (!correct) return { box: 1, due: addDays(today, INTERVALS[0]) };
  if (prev && !isDue(prev.due, now)) return prev;
  const box = Math.min(MAX_BOX, (prev?.box ?? 1) + 1);
  return { box, due: addDays(today, INTERVALS[box - 1]) };
}
