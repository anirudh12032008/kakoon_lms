import { useEffect, useId, useRef, useState } from "react";
import { useLessonNotes } from "../model/notes";

/** Notes textarea at the end of a lesson. Autosaves half a second after typing stops. Key it by lesson id. */
export function LessonNotes({ userId, lessonId }: { userId: string; lessonId: string }) {
  const id = useId();
  const setNote = useLessonNotes((s) => s.setNote);
  const [text, setText] = useState(() => useLessonNotes.getState().byUser[userId]?.[lessonId] ?? "");
  const [status, setStatus] = useState<"idle" | "typing" | "saved">("idle");
  const pending = useRef<string | null>(null);

  const flush = () => {
    if (pending.current === null) return;
    setNote(userId, lessonId, pending.current);
    pending.current = null;
    setStatus("saved");
  };

  useEffect(() => {
    if (status !== "typing") return;
    const t = setTimeout(flush, 500);
    return () => clearTimeout(t);
  });

  // Leaving the lesson mid-sentence still saves.
  useEffect(() => () => {
    if (pending.current !== null) useLessonNotes.getState().setNote(userId, lessonId, pending.current);
  }, [userId, lessonId]);

  return (
    <section className="mt-10 border-t border-subtle pt-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-semibold text-body"><label htmlFor={id}>My notes</label></h2>
        <p role="status" aria-live="polite" className="text-[13px] font-semibold text-sub">
          {status === "typing" ? "Saving..." : status === "saved" ? "Saved" : ""}
        </p>
      </div>
      <p id={`${id}-hint`} className="mt-1 text-[13px] text-sub">Your notes, saved in this browser.</p>
      <textarea id={id} aria-describedby={`${id}-hint`} value={text} rows={5}
        onChange={(e) => { setText(e.target.value); pending.current = e.target.value; setStatus("typing"); }}
        onBlur={flush}
        className="textarea mt-3 w-full border-subtle bg-panel text-[15px] leading-relaxed text-body" />
    </section>
  );
}
