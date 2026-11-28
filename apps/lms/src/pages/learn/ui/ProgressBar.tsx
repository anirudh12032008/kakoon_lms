/** Thin progress bar: lessons done out of total. */
export function ProgressBar({ done, total, label, className = "" }: { done: number; total: number; label: string; className?: string }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}
      aria-valuetext={`${done} of ${total} lessons done`} className={`h-1.5 overflow-hidden rounded-full bg-hover ${className}`}>
      <div className="h-full rounded-full bg-brand-gradient transition-[width]" style={{ width: `${pct}%` }} />
    </div>
  );
}
