import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import { schedule } from "./leitner";

/**
 * Every quiz question a student has answered, for spaced review and module tests.
 * localStorage key "codelab-quiz-history", shape
 *   { byUser: { [userId]: { q: { [lessonId:index]: Entry }, tests: { [moduleId]: bestPercent } } } }
 * keyed by user id like useLearnProgress because lab PCs are shared. Short field names
 * and a per-user cap keep the key small with a whole class on one browser.
 */
export interface Entry {
  /** Hash of the question text. A mismatch means the question was edited: the entry is stale. */
  h: string;
  /** Leitner box, 1 to 5. */
  b: number;
  /** Local day it is due again, "YYYY-MM-DD". */
  d: string;
  /** 1 when the very first try was right. */
  f: 0 | 1;
  /** Number of attempts. */
  n: number;
  /** Last answered, ms since epoch. */
  t: number;
}

export interface UserHistory { q: Record<string, Entry>; tests: Record<string, number> }

// A little over the whole course (169 lessons of 4 to 6 questions), so nothing current is dropped.
const MAX_ENTRIES = 1200;

export const qid = (lessonId: string, index: number) => `${lessonId}:${index}`;

export function qHash(text: string): string {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h.toString(36);
}

/** Ids due on `today` (a local day string), longest overdue first. */
export function dueIds(mine: UserHistory | undefined, today: string): string[] {
  return Object.entries(mine?.q ?? {}).filter(([, e]) => e.d <= today).sort((a, b) => a[1].d.localeCompare(b[1].d) || a[1].t - b[1].t).map(([id]) => id);
}

// Private windows, blocked site data or a full quota make localStorage throw: history then lives for the session only.
const safeStorage: StateStorage = {
  getItem: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  setItem: (k, v) => { try { localStorage.setItem(k, v); } catch { /* not saved */ } },
  removeItem: (k) => { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const validEntry = (e: unknown): e is Entry =>
  isObj(e) && typeof e.h === "string" && typeof e.d === "string" && typeof e.b === "number" && typeof e.n === "number" && typeof e.t === "number";

/** Keep only well-formed data from storage; anything else is dropped rather than trusted. */
function sanitize(persisted: unknown): Record<string, UserHistory> {
  const byUser = isObj(persisted) && isObj(persisted.byUser) ? persisted.byUser : {};
  return Object.fromEntries(Object.entries(byUser).filter(([, u]) => isObj(u)).map(([id, u]) => {
    const { q, tests } = u as Record<string, unknown>;
    return [id, {
      q: Object.fromEntries(Object.entries(isObj(q) ? q : {}).filter(([, e]) => validEntry(e))) as Record<string, Entry>,
      tests: Object.fromEntries(Object.entries(isObj(tests) ? tests : {}).filter(([, v]) => typeof v === "number")) as Record<string, number>,
    }];
  }));
}

interface QuizHistory {
  byUser: Record<string, UserHistory>;
  /**
   * Record one answer. `counts` is false for a second or later pick at the same question
   * in one sitting: it adds an attempt but does not move the card.
   */
  answer: (userId: string, id: string, hash: string, correct: boolean, counts?: boolean) => void;
  /** Keep the best module test score (percent). */
  setBest: (userId: string, moduleId: string, percent: number) => void;
  /** Drop entries whose question no longer exists or was rewritten. */
  prune: (userId: string, ids: string[]) => void;
}

export const useQuizHistory = create<QuizHistory>()(
  persist(
    (set) => ({
      byUser: {},
      answer: (userId, id, hash, correct, counts = true) =>
        set((s) => {
          const mine = s.byUser[userId] ?? { q: {}, tests: {} };
          const old = mine.q[id]?.h === hash ? mine.q[id] : undefined;
          if (!old && !counts) return s;
          const now = new Date();
          const card = counts ? schedule(old && { box: old.b, due: old.d }, correct, now) : { box: old!.b, due: old!.d };
          let q = { ...mine.q, [id]: { h: hash, b: card.box, d: card.due, f: old ? old.f : correct ? 1 : 0, n: (old?.n ?? 0) + 1, t: now.getTime() } as Entry };
          const ids = Object.keys(q);
          if (ids.length > MAX_ENTRIES) {
            q = Object.fromEntries(ids.sort((a, b) => q[b].t - q[a].t).slice(0, MAX_ENTRIES).map((k) => [k, q[k]]));
          }
          return { byUser: { ...s.byUser, [userId]: { ...mine, q } } };
        }),
      setBest: (userId, moduleId, percent) =>
        set((s) => {
          const mine = s.byUser[userId] ?? { q: {}, tests: {} };
          if ((mine.tests[moduleId] ?? -1) >= percent) return s;
          return { byUser: { ...s.byUser, [userId]: { ...mine, tests: { ...mine.tests, [moduleId]: percent } } } };
        }),
      prune: (userId, ids) =>
        set((s) => {
          const mine = s.byUser[userId];
          if (!mine || !ids.some((id) => id in mine.q)) return s;
          const q = { ...mine.q };
          for (const id of ids) delete q[id];
          return { byUser: { ...s.byUser, [userId]: { ...mine, q } } };
        }),
    }),
    {
      name: "codelab-quiz-history",
      storage: createJSONStorage(() => safeStorage),
      partialize: (s) => ({ byUser: s.byUser }),
      merge: (persisted, current) => ({ ...current, byUser: sanitize(persisted) }),
    }
  )
);
