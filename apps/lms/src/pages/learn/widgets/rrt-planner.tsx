import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { Choice, Frame, Readouts, Slider } from "./kit";

/**
 * a14's 2D RRT (and RRT-Connect) for a disc robot, with Python's own random generator so seed 1
 * on the lesson world reproduces the lesson's printed result. Used in a14.
 */

export type P = [number, number];
export type Obs = { kind: "circle"; x: number; y: number; r: number } | { kind: "rect"; x: number; y: number; w: number; h: number };

/** CPython's random.Random(seed): MT19937 seeded by init_by_array([seed]); random() and uniform() as in CPython. */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export function pyRandom(seed: number) {
  const mt = new Uint32Array(624);
  let idx = 624;
  mt[0] = 19650218;
  for (let j = 1; j < 624; j++) mt[j] = (Math.imul(1812433253, mt[j - 1] ^ (mt[j - 1] >>> 30)) + j) >>> 0;
  const key = [seed >>> 0];
  let i = 1, j = 0;
  for (let k = 624; k > 0; k--) {
    mt[i] = ((mt[i] ^ Math.imul(mt[i - 1] ^ (mt[i - 1] >>> 30), 1664525)) + key[j] + j) >>> 0;
    i++; j++;
    if (i >= 624) { mt[0] = mt[623]; i = 1; }
    if (j >= key.length) j = 0;
  }
  for (let k = 623; k > 0; k--) {
    mt[i] = ((mt[i] ^ Math.imul(mt[i - 1] ^ (mt[i - 1] >>> 30), 1566083941)) - i) >>> 0;
    i++;
    if (i >= 624) { mt[0] = mt[623]; i = 1; }
  }
  mt[0] = 0x80000000;
  const next = () => {
    if (idx >= 624) {
      for (let k = 0; k < 624; k++) {
        const y = (mt[k] & 0x80000000) | (mt[(k + 1) % 624] & 0x7fffffff);
        mt[k] = mt[(k + 397) % 624] ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0);
      }
      idx = 0;
    }
    let y = mt[idx++];
    y ^= y >>> 11; y ^= (y << 7) & 0x9d2c5680; y ^= (y << 15) & 0xefc60000; y ^= y >>> 18;
    return y >>> 0;
  };
  const random = () => ((next() >>> 5) * 67108864 + (next() >>> 6)) / 9007199254740992;
  return { random, uniform: (a: number, b: number) => a + (b - a) * random() };
}

const dist = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const BOUNDS: [number, number] = [0, 10];
const ROBOT_R = 0.2;
// eslint-disable-next-line react-refresh/only-export-components -- constants exported for the self-check
export const START: P = [1, 1], GOAL: P = [9, 9];

/** Point is free if it clears every obstacle by more than the robot radius (strict, as in the lesson). */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export function free(p: P, obs: Obs[]) {
  return obs.every((o) => {
    if (o.kind === "circle") return dist(p, [o.x, o.y]) > o.r + ROBOT_R;
    const dx = Math.max(o.x - p[0], 0, p[0] - (o.x + o.w)), dy = Math.max(o.y - p[1], 0, p[1] - (o.y + o.h));
    return Math.hypot(dx, dy) > ROBOT_R;
  });
}

// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export function edgeFree(a: P, b: P, obs: Obs[], res = 0.05) {
  const n = Math.max(1, Math.floor(dist(a, b) / res));
  for (let i = 0; i <= n; i++) if (!free([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n], obs)) return false;
  return true;
}

function steer(a: P, b: P, step: number): P {
  const d = dist(a, b);
  return d <= step ? b : [a[0] + ((b[0] - a[0]) * step) / d, a[1] + ((b[1] - a[1]) * step) / d];
}

interface Tree { nodes: P[]; parent: number[] }
const nearest = (t: Tree, q: P) => {
  let bi = 0, bd = Infinity;
  t.nodes.forEach((n, i) => { const d = dist(n, q); if (d < bd) { bd = d; bi = i; } });
  return bi;
};
const branch = (t: Tree, i: number) => { const out: P[] = []; for (let k = i; k >= 0; k = t.parent[k]) out.push(t.nodes[k]); return out; };

export interface Plan { edges: { tree: 0 | 1; a: P; b: P }[]; path: P[] | null; nodes: number; iters: number }

/** RRT exactly as the lesson's Python (same draw order, same goal test), or RRT-Connect as its pseudocode. */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export function plan(obs: Obs[], algo: "rrt" | "connect", step: number, goalBias: number, seed: number, iters = 5000): Plan {
  const rng = pyRandom(seed);
  const edges: Plan["edges"] = [];
  const add = (t: Tree, q: P, par: number, id: 0 | 1) => { t.nodes.push(q); t.parent.push(par); edges.push({ tree: id, a: t.nodes[par], b: q }); };
  if (algo === "rrt") {
    const t: Tree = { nodes: [START], parent: [-1] };
    for (let it = 0; it < iters; it++) {
      const sample: P = rng.random() < goalBias ? GOAL : [rng.uniform(...BOUNDS), rng.uniform(...BOUNDS)];
      const near = nearest(t, sample), q = steer(t.nodes[near], sample, step);
      if (!edgeFree(t.nodes[near], q, obs)) continue;
      add(t, q, near, 0);
      if (dist(q, GOAL) < step && edgeFree(q, GOAL, obs)) {
        add(t, GOAL, t.nodes.length - 1, 0);
        return { edges, path: branch(t, t.nodes.length - 1).reverse(), nodes: t.nodes.length, iters: it + 1 };
      }
    }
    return { edges, path: null, nodes: t.nodes.length, iters };
  }
  const trees: [Tree, Tree] = [{ nodes: [START], parent: [-1] }, { nodes: [GOAL], parent: [-1] }];
  let a: 0 | 1 = 0;
  const total = () => trees[0].nodes.length + trees[1].nodes.length;
  for (let it = 0; it < iters; it++) {
    const ta = trees[a], b = (1 - a) as 0 | 1, tb = trees[b];
    const sample: P = [rng.uniform(...BOUNDS), rng.uniform(...BOUNDS)];
    const near = nearest(ta, sample), q = steer(ta.nodes[near], sample, step);
    if (edgeFree(ta.nodes[near], q, obs)) {
      add(ta, q, near, a);
      for (;;) { // CONNECT: step tb towards q until reached or blocked
        const nb = nearest(tb, q), r = steer(tb.nodes[nb], q, step);
        if (!edgeFree(tb.nodes[nb], r, obs)) break;
        add(tb, r, nb, b);
        if (r === q) {
          const pa = branch(ta, ta.nodes.length - 1).reverse(), pb = branch(tb, tb.nodes.length - 1).slice(1);
          const path = [...pa, ...pb];
          return { edges, path: a === 0 ? path : path.reverse(), nodes: total(), iters: it + 1 };
        }
      }
    }
    a = b;
  }
  return { edges, path: null, nodes: total(), iters };
}

/** Random shortcutting, as in the lesson's exercise, on its own random stream so the tree is unaffected. */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export function shortcut(path: P[], obs: Obs[], seed: number, tries = 200): P[] {
  const rng = pyRandom(seed + 1000);
  let p = path.slice();
  for (let k = 0; k < tries && p.length > 2; k++) {
    let i = Math.floor(rng.random() * p.length), j = Math.floor(rng.random() * p.length);
    if (i > j) [i, j] = [j, i];
    if (j - i > 1 && edgeFree(p[i], p[j], obs)) p = [...p.slice(0, i + 1), ...p.slice(j)];
  }
  return p;
}

// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for the self-check
export const pathLength = (p: P[]) => p.slice(1).reduce((s, q, i) => s + dist(p[i], q), 0);

// eslint-disable-next-line react-refresh/only-export-components -- presets exported for the self-check
export const WORLDS: { label: string; obs: Obs[] }[] = [
  { label: "Lesson (three discs)", obs: [{ kind: "circle", x: 5, y: 5, r: 1.5 }, { kind: "circle", x: 3, y: 7.5, r: 1 }, { kind: "circle", x: 7.5, y: 2.5, r: 1 }] },
  { label: "Narrow passage (gap 0.5)", obs: [{ kind: "rect", x: 0, y: 4.5, w: 4.75, h: 1 }, { kind: "rect", x: 5.25, y: 4.5, w: 4.75, h: 1 }] },
  { label: "Wide gap (2.0)", obs: [{ kind: "rect", x: 0, y: 4.5, w: 4, h: 1 }, { kind: "rect", x: 6, y: 4.5, w: 4, h: 1 }] },
  { label: "Walls (zigzag)", obs: [{ kind: "rect", x: 0, y: 3, w: 7, h: 0.6 }, { kind: "rect", x: 3, y: 6.4, w: 7, h: 0.6 }] },
  { label: "Empty", obs: [] },
];

const S = 40; // px per metre in the drawing
const X = (v: number) => v * S, Y = (v: number) => (10 - v) * S;
const num = (s: string, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number(s) || 0));

export default function RrtPlanner() {
  const [obs, setObs] = useState<Obs[]>(WORLDS[0].obs);
  const [algo, setAlgo] = useState<"rrt" | "connect">("rrt");
  const [step, setStep] = useState(0.5);
  const [bias, setBias] = useState(0.05);
  const [seed, setSeed] = useState(1);
  const [smooth, setSmooth] = useState(false);
  const [shown, setShown] = useState(Infinity);
  const [running, setRunning] = useState(false);
  const [draft, setDraft] = useState<[P, P] | null>(null);
  const svg = useRef<SVGSVGElement>(null);

  const ends = free(START, obs) && free(GOAL, obs);
  const res = useMemo(() => (ends ? plan(obs, algo, step, bias, seed) : null), [obs, algo, step, bias, seed, ends]);
  const total = res?.edges.length ?? 0;
  const n = Math.min(shown, total), done = n >= total;
  const sm = useMemo(() => (res?.path ? shortcut(res.path, obs, seed) : null), [res, obs, seed]);

  useEffect(() => {
    if (!running) return;
    const chunk = Math.max(1, Math.ceil(total / 80));
    const id = setInterval(() => setShown((s) => {
      if (s + chunk >= total) { setRunning(false); return Infinity; }
      return s + chunk;
    }), 40);
    return () => clearInterval(id);
  }, [running, total]);

  const reset = () => { setRunning(false); setShown(Infinity); };
  const setO = (o: Obs[]) => { setObs(o); reset(); };
  const edit = (i: number, patch: Partial<Obs>) => setO(obs.map((o, k) => (k === i ? ({ ...o, ...patch } as Obs) : o)));

  const toWorld = (e: PointerEvent): P => {
    const r = svg.current!.getBoundingClientRect();
    return [Math.round(((e.clientX - r.left) / r.width) * 100) / 10, Math.round((10 - ((e.clientY - r.top) / r.height) * 10) * 10) / 10];
  };
  const finishDraft = () => {
    if (draft) {
      const [a, b] = draft, w = Math.abs(a[0] - b[0]), h = Math.abs(a[1] - b[1]);
      if (w >= 0.2 && h >= 0.2 && obs.length < 8) setO([...obs, { kind: "rect", x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w, h }]);
    }
    setDraft(null);
  };

  const straight = dist(START, GOAL);
  const len = res?.path ? pathLength(res.path) : 0;
  const inputCls = "min-h-9 w-full rounded-md border border-subtle bg-raised px-1 font-mono text-[13px] text-body";
  const treeCol = ["var(--k-primary-text)", "var(--k-success)"];

  return (
    <Frame title="RRT and RRT-Connect in 2D"
      note="With the lesson world, RRT, step 0.5, goal bias 0.05 and seed 1 you get the lesson's printout: 61 nodes, 28 waypoints, length 13.22. Try the narrow passage, then switch to RRT-Connect and compare the node counts; tick shortcutting to see how much of the zigzag is waste.">
      <div className="flex flex-wrap gap-2">
        {WORLDS.map((w) => (
          <button key={w.label} type="button" onClick={() => setO(w.obs)}
            className="min-h-9 rounded-md border border-subtle px-3 text-[13px] font-semibold text-body hover:bg-hover">{w.label}</button>
        ))}
      </div>
      <Choice label="Planner" value={algo} onChange={(v) => { setAlgo(v); reset(); }}
        options={[{ value: "rrt", label: "RRT" }, { value: "connect", label: "RRT-Connect" }]} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Slider label="Step" value={step} min={0.1} max={2} step={0.05} onChange={(v) => { setStep(v); reset(); }} format={(v) => v.toFixed(2)} />
        {algo === "rrt"
          ? <Slider label="Goal bias" value={bias} min={0} max={0.5} step={0.01} onChange={(v) => { setBias(v); reset(); }} format={(v) => v.toFixed(2)} />
          : <p className="text-[12px] text-sub">Goal bias is not used: RRT-Connect samples uniformly and grows a second tree from the goal instead.</p>}
        <Slider label="Seed" value={seed} min={0} max={50} onChange={(v) => { setSeed(v); reset(); }} />
      </div>

      <figure>
        <svg ref={svg} viewBox="0 0 400 400" className="mx-auto w-full max-w-[440px] touch-none select-none rounded border border-subtle bg-raised text-sub"
          role="img" aria-label={`Planning world 10 by 10 with ${obs.length} obstacles. ${!res ? "Start or goal is inside an obstacle." : res.path ? `Path found with ${res.path.length} waypoints, length ${len.toFixed(2)}.` : "No path found within 5000 iterations."}`}
          onPointerDown={(e) => { const p = toWorld(e); (e.target as Element).setPointerCapture?.(e.pointerId); setDraft([p, p]); }}
          onPointerMove={(e) => { if (draft) setDraft([draft[0], toWorld(e)]); }}
          onPointerUp={finishDraft} onPointerCancel={() => setDraft(null)}>
          {obs.map((o, i) => o.kind === "circle"
            ? <g key={i}><circle cx={X(o.x)} cy={Y(o.y)} r={(o.r + ROBOT_R) * S} fill="none" stroke="currentColor" strokeDasharray="3 3" />
                <circle cx={X(o.x)} cy={Y(o.y)} r={o.r * S} fill="var(--k-border-strong)" /></g>
            : <g key={i}><rect x={X(o.x) - ROBOT_R * S} y={Y(o.y + o.h) - ROBOT_R * S} width={(o.w + 2 * ROBOT_R) * S} height={(o.h + 2 * ROBOT_R) * S} rx={ROBOT_R * S} fill="none" stroke="currentColor" strokeDasharray="3 3" />
                <rect x={X(o.x)} y={Y(o.y + o.h)} width={o.w * S} height={o.h * S} fill="var(--k-border-strong)" /></g>)}
          {draft && <rect x={X(Math.min(draft[0][0], draft[1][0]))} y={Y(Math.max(draft[0][1], draft[1][1]))} width={Math.abs(draft[0][0] - draft[1][0]) * S} height={Math.abs(draft[0][1] - draft[1][1]) * S} fill="none" stroke="var(--k-warning)" strokeWidth={2} />}
          {res?.edges.slice(0, n).map((e, i) => (
            <line key={i} x1={X(e.a[0])} y1={Y(e.a[1])} x2={X(e.b[0])} y2={Y(e.b[1])} stroke={treeCol[e.tree]} strokeWidth={1.2} strokeDasharray={e.tree ? "3 2" : undefined} />
          ))}
          {done && res?.path && <polyline points={res.path.map((p) => `${X(p[0])},${Y(p[1])}`).join(" ")} fill="none" stroke="var(--k-warning)" strokeWidth={3} />}
          {done && smooth && sm && <polyline points={sm.map((p) => `${X(p[0])},${Y(p[1])}`).join(" ")} fill="none" stroke="var(--k-error)" strokeWidth={3} strokeDasharray="8 4" />}
          {([[START, "S"], [GOAL, "G"]] as const).map(([p, l]) => (
            <g key={l}><circle cx={X(p[0])} cy={Y(p[1])} r={ROBOT_R * S} fill="var(--k-primary-text)" />
              <text x={X(p[0])} y={Y(p[1]) + 4} textAnchor="middle" fontSize="11" fontWeight="bold" fill="var(--k-base-100)">{l}</text></g>
          ))}
        </svg>
        <figcaption className="mt-1 text-center text-[12px] text-sub">
          Grey: obstacles; dashed outline: obstacle grown by the robot radius 0.2. Solid thin lines: start tree{algo === "connect" ? "; dashed thin: goal tree" : ""}. Thick: path{smooth ? "; thick dashed: after shortcutting" : ""}. Drag on the map to draw a box.
        </figcaption>
      </figure>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-sm btn-primary" disabled={!res} onClick={() => { if (running) setRunning(false); else { setShown(done ? 0 : n); setRunning(true); } }}>{running ? "Pause" : "Grow tree"}</button>
        <button type="button" className="btn btn-sm" onClick={reset}>Show result</button>
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" className="checkbox checkbox-sm" checked={smooth} onChange={(e) => setSmooth(e.target.checked)} /> Shortcut smoothing (200 tries)
        </label>
      </div>

      {!res
        ? <p role="alert" className="text-[13px] text-error-c">The start (1, 1) or goal (9, 9) is inside an obstacle (with the robot radius). Move or remove that obstacle.</p>
        : <Readouts items={[
            { label: "Tree nodes", value: String(done ? res.nodes : n + (algo === "rrt" ? 1 : 2)) },
            { label: "Iterations", value: done ? `${res.iters}` : "growing" },
            { label: "Path waypoints", value: done && res.path ? String(res.path.length) : done ? "no path" : "-", tone: done && !res.path ? "bad" : undefined },
            { label: `Path length (straight ${straight.toFixed(2)})`, value: done && res.path ? `${len.toFixed(2)} (+${((len / straight - 1) * 100).toFixed(0)}%)` : "-" },
            { label: "After shortcutting", value: done && smooth && sm ? `${pathLength(sm).toFixed(2)}, ${sm.length} waypoints` : "-" },
          ]} />}

      <div className="space-y-2">
        <p className="text-[12px] text-sub">Obstacles (x, y is the lower-left corner for a box, the centre for a disc; metres)</p>
        {obs.map((o, i) => (
          <div key={i} className="grid grid-cols-[repeat(4,minmax(0,1fr))_auto] items-end gap-1">
            <label className="text-[11px] text-sub">x<input className={inputCls} type="number" step={0.1} min={0} max={10} value={o.x} onChange={(e) => edit(i, { x: num(e.target.value, 0, 10) })} /></label>
            <label className="text-[11px] text-sub">y<input className={inputCls} type="number" step={0.1} min={0} max={10} value={o.y} onChange={(e) => edit(i, { y: num(e.target.value, 0, 10) })} /></label>
            {o.kind === "rect" ? <>
              <label className="text-[11px] text-sub">width<input className={inputCls} type="number" step={0.1} min={0.1} max={10} value={o.w} onChange={(e) => edit(i, { w: num(e.target.value, 0.1, 10) })} /></label>
              <label className="text-[11px] text-sub">height<input className={inputCls} type="number" step={0.1} min={0.1} max={10} value={o.h} onChange={(e) => edit(i, { h: num(e.target.value, 0.1, 10) })} /></label>
            </> : <>
              <label className="text-[11px] text-sub">radius<input className={inputCls} type="number" step={0.1} min={0.1} max={5} value={o.r} onChange={(e) => edit(i, { r: num(e.target.value, 0.1, 5) })} /></label>
              <span />
            </>}
            <button type="button" onClick={() => setO(obs.filter((_, k) => k !== i))} aria-label={`Remove obstacle ${i + 1}`}
              className="min-h-9 rounded-md border border-subtle px-2 text-[12px] text-sub hover:bg-hover">Remove</button>
          </div>
        ))}
        {obs.length < 8 && (
          <button type="button" onClick={() => setO([...obs, { kind: "rect", x: 4.5, y: 4.5, w: 1, h: 1 }])}
            className="min-h-9 rounded-md border border-subtle px-3 text-[13px] font-semibold text-body hover:bg-hover">Add box</button>
        )}
      </div>
    </Frame>
  );
}
