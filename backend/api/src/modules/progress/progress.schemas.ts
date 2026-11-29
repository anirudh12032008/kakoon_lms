import { z } from "zod";

/** Lesson ids are slugs from the frontend study plan, e.g. "b1-first-program". */
export const LESSON_ID_RE = /^[a-z0-9-]{3,80}$/;
export const MAX_LESSON_IDS = 300;
export const MAX_CLASS_SIZE = 500;

export const saveProgressSchema = z.object({
  lessonIds: z
    .array(z.string().regex(LESSON_ID_RE, "Invalid lesson id"))
    .max(MAX_LESSON_IDS)
    // The same id twice in one request is one completion.
    .transform((ids) => Array.from(new Set(ids))),
});

interface StudentRow {
  _id: unknown;
  name: string;
  email: string;
}

interface ProgressRow {
  user: unknown;
  lessonId: string;
  completedAt?: Date | null;
}

export interface ClassRow {
  id: string;
  name: string;
  email: string;
  completed: string[];
  lastActive: Date | null;
}

/** Joins students with their completions. Students with none still get a row. */
export function buildClassRows(students: StudentRow[], progress: ProgressRow[]): ClassRow[] {
  const rows = new Map<string, ClassRow>(
    students.map((s) => [
      String(s._id),
      { id: String(s._id), name: s.name, email: s.email, completed: [], lastActive: null },
    ])
  );
  for (const p of progress) {
    const row = rows.get(String(p.user));
    if (!row) continue;
    row.completed.push(p.lessonId);
    if (p.completedAt && (!row.lastActive || p.completedAt > row.lastActive)) row.lastActive = p.completedAt;
  }
  return Array.from(rows.values());
}
