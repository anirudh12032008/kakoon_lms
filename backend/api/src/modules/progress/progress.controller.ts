import type { Request, Response } from "express";
import { LessonProgress } from "../../models/LessonProgress";
import { User } from "../../models/User";
import { asyncHandler } from "../../utils/asyncHandler";
import { buildClassRows, MAX_CLASS_SIZE } from "./progress.schemas";

async function lessonsFor(userId: string) {
  const rows = await LessonProgress.find({ user: userId })
    .select("lessonId completedAt -_id")
    .sort({ completedAt: 1 })
    .lean();
  return rows.map((r) => ({ lessonId: r.lessonId, completedAt: r.completedAt }));
}

/** The current user's completed lessons. */
export const myProgress = asyncHandler(async (req: Request, res: Response) => {
  res.json({ lessons: await lessonsFor(req.user!.sub) });
});

/** Record completions for the current user (idempotent, never deletes). */
export const saveMyProgress = asyncHandler(async (req: Request, res: Response) => {
  const { lessonIds } = req.body as { lessonIds: string[] };
  const user = req.user!.sub;

  if (lessonIds.length > 0) {
    const completedAt = new Date();
    try {
      await LessonProgress.bulkWrite(
        lessonIds.map((lessonId) => ({
          updateOne: {
            filter: { user, lessonId },
            // Only on insert: an already recorded completion keeps its first date.
            update: { $setOnInsert: { completedAt } },
            upsert: true,
          },
        })),
        { ordered: false }
      );
    } catch (err) {
      // Two tabs upserting the same lesson at once: the unique index rejects one
      // of them, and the row exists either way. Anything else is a real failure.
      if ((err as { code?: number })?.code !== 11000) throw err;
    }
  }

  res.json({ lessons: await lessonsFor(user) });
});

/** Admin: every student with the lessons they have completed. */
export const classProgress = asyncHandler(async (_req: Request, res: Response) => {
  const students = await User.find({ role: "student" })
    .select("name email")
    .sort({ name: 1 })
    .limit(MAX_CLASS_SIZE)
    .lean();

  // ponytail: loads every completion row for the class (500 students x ~170
  // lessons at most) and groups in memory; move to an aggregation if it grows.
  const progress = await LessonProgress.find({ user: { $in: students.map((s) => s._id) } })
    .select("user lessonId completedAt -_id")
    .lean();

  res.json({ students: buildClassRows(students, progress) });
});
