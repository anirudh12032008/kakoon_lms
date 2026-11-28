import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";

/**
 * A student's own notes per lesson, kept in this browser only.
 * localStorage key "codelab-lesson-notes", shape { byUser: { [userId]: { [lessonId]: text } } },
 * keyed by user id like useLearnProgress because lab PCs are shared.
 */

// Private windows, blocked site data or a full quota make localStorage throw: notes then live for the session only.
const safeStorage: StateStorage = {
  getItem: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  setItem: (k, v) => { try { localStorage.setItem(k, v); } catch { /* not saved */ } },
  removeItem: (k) => { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

interface LessonNotes {
  byUser: Record<string, Record<string, string>>;
  setNote: (userId: string, lessonId: string, text: string) => void;
}

export const useLessonNotes = create<LessonNotes>()(
  persist(
    (set) => ({
      byUser: {},
      setNote: (userId, lessonId, text) =>
        set((s) => {
          const mine = { ...s.byUser[userId] };
          if (text.trim()) mine[lessonId] = text;
          else delete mine[lessonId];
          return { byUser: { ...s.byUser, [userId]: mine } };
        }),
    }),
    { name: "codelab-lesson-notes", storage: createJSONStorage(() => safeStorage) }
  )
);
