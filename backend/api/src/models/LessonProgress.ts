import { Schema, model, type InferSchemaType } from "mongoose";

/**
 * One completed Learn lesson for one user. Lesson ids come from the frontend
 * study plan (e.g. "b1-first-program"); rows are only ever added, never removed.
 */
const lessonProgressSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: "User", required: true },
  lessonId: { type: String, required: true },
  completedAt: { type: Date, default: Date.now },
});

// A lesson is completed once per user. Also serves every "by user" query.
lessonProgressSchema.index({ user: 1, lessonId: 1 }, { unique: true });

export type LessonProgressType = InferSchemaType<typeof lessonProgressSchema>;
export const LessonProgress = model("LessonProgress", lessonProgressSchema);
