import { Fragment, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { CURRICULUM, type Block, type Lesson, type ModuleContent } from "../model/curriculum";

// Same chunks the lesson page loads, so nothing is downloaded twice.
const CONTENT = import.meta.glob<{ default: ModuleContent }>("../content/*.ts");

interface Entry { id: string; title: string; where: string; head: string; body: string }

const plain = (s: string) => s.replace(/\*\*|`/g, "");

function blockText(b: Block): string[] {
  switch (b.t) {
    case "deep": return [b.title, ...b.blocks.flatMap(blockText)];
    case "p": case "h": case "note": return [b.text];
    case "list": return b.items;
    case "formula": case "diagram": return [b.text, b.caption ?? ""];
    case "table": return [...b.head, ...b.rows.flat(), b.caption ?? ""];
    case "snippet": return [b.code, b.caption ?? ""];
    default: return [];
  }
}

function lessonText(l: Lesson): string {
  const practice = l.practice ? [l.practice.task, ...("steps" in l.practice ? l.practice.steps : [])] : [];
  return plain([...l.outcomes, ...l.blocks.flatMap(blockText), ...(l.mistakes ?? []), ...l.quiz.flatMap((q) => [q.q, ...q.options, q.why]), ...practice]
    .filter(Boolean).join(" ").replace(/\s+/g, " "));
}

let index: Promise<Entry[]> | null = null;
function loadIndex(): Promise<Entry[]> {
  index ??= Promise.all(Object.values(CONTENT).map((load) => load().then((m) => m.default))).then((mods) => {
    const text = new Map(mods.flatMap((m) => Object.values(m)).map((l) => [l.id, lessonText(l)]));
    return CURRICULUM.flatMap((tier) => tier.modules.flatMap((mod) => (mod.lessons ?? []).map((l) => ({
      id: l.id,
      title: l.title,
      where: `${tier.title.split(":")[0]} · ${mod.title}`,
      head: `${mod.title} ${mod.track ?? ""} ${mod.topics.join(" ")}`.toLowerCase(),
      body: text.get(l.id) ?? "",
    }))));
  }).catch((e) => { index = null; throw e; });
  return index;
}

interface Hit { entry: Entry; score: number; snippet: string }

function search(entries: Entry[], query: string): Hit[] {
  const tokens = query.toLowerCase().split(/\s+/).filter((t) => t.length > 1);
  if (!tokens.length) return [];
  const hits: Hit[] = [];
  for (const e of entries) {
    const title = e.title.toLowerCase();
    const body = e.body.toLowerCase();
    let score = 0;
    for (const t of tokens) {
      const s = title.includes(t) ? 100 : e.head.includes(t) ? 20 : body.includes(t) ? 1 + Math.min(body.split(t).length - 2, 9) : 0;
      if (!s) { score = 0; break; } // every word must appear somewhere
      score += s;
    }
    if (!score) continue;
    const at = body.indexOf(tokens.find((t) => body.includes(t)) ?? "\0");
    const snippet = at < 0 ? "" : `${at > 60 ? "..." : ""}${e.body.slice(Math.max(0, at - 60), at + 100).trim()}${at + 100 < e.body.length ? "..." : ""}`;
    hits.push({ entry: e, score, snippet });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, 20);
}

function Highlight({ text, query }: { text: string; query: string }) {
  const tokens = query.toLowerCase().split(/\s+/).filter((t) => t.length > 1).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!tokens.length) return <>{text}</>;
  const re = new RegExp(`(${tokens.join("|")})`, "gi");
  return <>{text.split(re).map((p, i) => i % 2 ? <mark key={i} className="rounded-sm bg-primary-tint text-body">{p}</mark> : <Fragment key={i}>{p}</Fragment>)}</>;
}

export function LessonSearch() {
  const id = useId();
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 200);
    return () => clearTimeout(t);
  }, [query]);

  const prepare = () => {
    if (entries) return;
    setFailed(false);
    loadIndex().then(setEntries, () => setFailed(true));
  };

  const hits = entries && debounced ? search(entries, debounced) : [];
  const status = !debounced ? ""
    : failed ? "Search could not load the lessons. Check your connection and try again."
    : !entries ? "Loading lessons for search..."
    : hits.length ? `${hits.length === 20 ? "Top 20" : hits.length} ${hits.length === 1 ? "lesson matches" : "lessons match"}.`
    : `No lessons match "${debounced}". Try fewer or different words.`;

  // Up and down arrows move between the box and the results; Tab works as usual.
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") { setQuery(""); box.current?.querySelector("input")?.focus(); return; }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const stops = [...(box.current?.querySelectorAll<HTMLElement>("input, a") ?? [])];
    const at = stops.indexOf(document.activeElement as HTMLElement);
    const next = stops[at + (e.key === "ArrowDown" ? 1 : -1)];
    if (next) { e.preventDefault(); next.focus(); }
  };

  return (
    <div ref={box} role="search" aria-label="Lessons" onKeyDown={onKey} className="mt-8">
      <label htmlFor={id} className="text-sm font-semibold text-body">Search lessons</label>
      <div className="relative mt-2">
        <Search className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-sub" aria-hidden="true" />
        <input id={id} type="search" value={query} autoComplete="off" placeholder="Titles, topics or any word in a lesson"
          aria-describedby={`${id}-status`} onFocus={prepare} onChange={(e) => { prepare(); setQuery(e.target.value); }}
          className="input min-h-11 w-full border-subtle bg-panel pl-9 text-[15px] text-body placeholder:text-hint" />
      </div>
      <p id={`${id}-status`} role="status" aria-live="polite" className="mt-2 min-h-5 text-[13px] text-sub">{status}</p>
      {hits.length > 0 && (
        <ul aria-label="Matching lessons" className="mt-1 max-h-[28rem] divide-y divide-[var(--k-border)] overflow-y-auto rounded-lg border border-subtle bg-panel">
          {hits.map((h) => (
            <li key={h.entry.id}>
              <Link to={`/learn/${h.entry.id}`} className="block min-h-11 px-4 py-3 hover:bg-hover focus-visible:bg-raised">
                <span className="block text-[12px] font-semibold text-sub">{h.entry.where}</span>
                <span className="mt-0.5 block font-medium text-body"><Highlight text={h.entry.title} query={debounced} /></span>
                {h.snippet && <span className="mt-1 block break-words text-[13px] leading-relaxed text-sub"><Highlight text={h.snippet} query={debounced} /></span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
