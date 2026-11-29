import { Fragment } from "react";

/** Inline marks: **bold** and `code`. */
export function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((part, i) =>
        part.startsWith("**") ? <strong key={i} className="font-semibold text-body">{part.slice(2, -2)}</strong>
        : part.startsWith("`") ? <code key={i} className="rounded bg-hover px-1 py-0.5 font-mono text-[0.9em] text-body">{part.slice(1, -1)}</code>
        : <Fragment key={i}>{part}</Fragment>
      )}
    </>
  );
}
