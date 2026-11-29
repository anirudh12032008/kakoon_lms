import { useState } from "react";
import { Choice, Frame, Readouts, Slider } from "./kit";

export interface Cam { fx: number; fy: number; cx: number; cy: number; k1: number; k2: number }

/** Pinhole projection with OpenCV radial distortion (k1, k2) applied to normalised coordinates before K. */
// eslint-disable-next-line react-refresh/only-export-components -- pure maths exported for a self-check
export function project(c: Cam, X: number, Y: number, Z: number) {
  const x = X / Z, y = Y / Z;
  const r2 = x * x + y * y;
  const k = 1 + c.k1 * r2 + c.k2 * r2 * r2;
  const xd = x * k, yd = y * k;
  return { x, y, r2, k, xd, yd, u: c.fx * xd + c.cx, v: c.fy * yd + c.cy, u0: c.fx * x + c.cx, v0: c.fy * y + c.cy };
}

/** Where an undistorted pixel (u, v) lands once the lens distortion is applied. */
function distortPixel(c: Cam, u: number, v: number): [number, number] {
  const p = project(c, (u - c.cx) / c.fx, (v - c.cy) / c.fy, 1);
  return [p.u, p.v];
}

const SIZES = { vga: [640, 480], hd: [1280, 720], qvga: [320, 240] } as const;
type Size = keyof typeof SIZES;

/** Pinhole camera with K and radial distortion: a point projected step by step, and a distorted grid. Used in a12. */
export default function PinholeCamera() {
  const [size, setSize] = useState<Size>("vga");
  const [fx, setFx] = useState(600);
  const [fy, setFy] = useState(600);
  const [cx, setCx] = useState(320);
  const [cy, setCy] = useState(240);
  const [k1, setK1] = useState(0);
  const [k2, setK2] = useState(0);
  const [X, setX] = useState(0.2);
  const [Y, setY] = useState(-0.1);
  const [Z, setZ] = useState(2);
  const [Wd, Ht] = SIZES[size];
  const cam = { fx, fy, cx, cy, k1, k2 };
  const p = project(cam, X, Y, Z);
  const inside = p.u >= 0 && p.u < Wd && p.v >= 0 && p.v < Ht;
  // r·(1 + k1 r² + k2 r⁴) must keep growing out to the image corner, or the model folds the image over.
  const corner = Math.max(...[[0, 0], [Wd, 0], [0, Ht], [Wd, Ht]].map(([u, v]) => ((u - cx) / fx) ** 2 + ((v - cy) / fy) ** 2));
  const folds = 1 + 3 * k1 * corner + 5 * k2 * corner * corner <= 0;
  const lines: string[] = [];
  const NG = 8, NS = 60;
  for (let i = 0; i <= NG; i++) {
    const vline: string[] = [], hline: string[] = [];
    for (let j = 0; j <= NS; j++) {
      const [a, b] = distortPixel(cam, (Wd * i) / NG, (Ht * j) / NS);
      vline.push(`${a.toFixed(1)},${b.toFixed(1)}`);
      const [c2, d2] = distortPixel(cam, (Wd * j) / NS, (Ht * i) / NG);
      hline.push(`${c2.toFixed(1)},${d2.toFixed(1)}`);
    }
    lines.push(vline.join(" "), hline.join(" "));
  }
  const kind = k1 < 0 ? "barrel" : k1 > 0 ? "pincushion" : k2 !== 0 ? "k2 only" : "none";
  const n = (v: number, d = 4) => (+v.toFixed(d)).toString();
  const sw = Wd / 320;
  return (
    <Frame title="Pinhole camera and lens distortion"
      note="The defaults are the lesson's 640 × 480 camera (fx = fy = 600, cx = 320, cy = 240) and the ball at (0.2, -0.1, 2.0) m, which lands at (380, 210). Make k1 negative for barrel or positive for pincushion and watch the grid and the point move.">
      <Choice label="Image size" value={size} onChange={(s) => { setSize(s); setCx(SIZES[s][0] / 2); setCy(SIZES[s][1] / 2); }}
        options={[{ value: "qvga", label: "320 × 240" }, { value: "vga", label: "640 × 480" }, { value: "hd", label: "1280 × 720" }]} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Slider label="fx (px)" value={fx} min={200} max={1500} step={5} onChange={setFx} />
        <Slider label="fy (px)" value={fy} min={200} max={1500} step={5} onChange={setFy} />
        <Slider label="cx (px)" value={cx} min={0} max={Wd} step={1} onChange={setCx} />
        <Slider label="cy (px)" value={cy} min={0} max={Ht} step={1} onChange={setCy} />
        <Slider label="k1" value={k1} min={-0.5} max={0.5} step={0.01} onChange={setK1} format={(v) => v.toFixed(2)} />
        <Slider label="k2" value={k2} min={-0.2} max={0.2} step={0.01} onChange={setK2} format={(v) => v.toFixed(2)} />
        <Slider label="X (m, right)" value={X} min={-1} max={1} step={0.01} onChange={setX} format={(v) => v.toFixed(2)} />
        <Slider label="Y (m, down)" value={Y} min={-1} max={1} step={0.01} onChange={setY} format={(v) => v.toFixed(2)} />
        <Slider label="Z (m, depth)" value={Z} min={0.2} max={5} step={0.05} onChange={setZ} format={(v) => v.toFixed(2)} />
      </div>
      <pre className="overflow-x-auto rounded-md border border-subtle bg-raised p-3 font-mono text-[12px] leading-5">{[
        `x = X/Z = ${n(X)} / ${n(Z)} = ${n(p.x)}`,
        `y = Y/Z = ${n(Y)} / ${n(Z)} = ${n(p.y)}`,
        `r² = x² + y² = ${n(p.r2)}`,
        `factor = 1 + k1 r² + k2 r⁴ = ${n(p.k)}`,
        `x_d = ${n(p.xd)}   y_d = ${n(p.yd)}`,
        `u = fx · x_d + cx = ${fx} × ${n(p.xd)} + ${cx} = ${n(p.u, 1)}`,
        `v = fy · y_d + cy = ${fy} × ${n(p.yd)} + ${cy} = ${n(p.v, 1)}`,
      ].join("\n")}</pre>
      <Readouts items={[
        { label: "Pixel (u, v)", value: `(${p.u.toFixed(1)}, ${p.v.toFixed(1)})` },
        { label: "Without distortion", value: `(${p.u0.toFixed(1)}, ${p.v0.toFixed(1)})` },
        { label: "Inside image", value: inside ? "yes" : "no", tone: inside ? "ok" : "bad" },
        { label: "Distortion", value: folds ? `${kind}, folds at corners` : kind, tone: folds ? "bad" : undefined },
      ]} />
      <figure>
        <svg viewBox={`${-Wd * 0.1} ${-Ht * 0.1} ${Wd * 1.2} ${Ht * 1.2}`} className="w-full text-sub" role="img"
          aria-label={`Image plane ${Wd} by ${Ht} pixels with a grid showing ${kind} distortion; the point projects to pixel ${p.u.toFixed(0)}, ${p.v.toFixed(0)}${inside ? "" : ", outside the image"}`}>
          <rect x={0} y={0} width={Wd} height={Ht} fill="none" stroke="currentColor" strokeWidth={sw * 1.5} />
          {lines.map((pts, i) => <polyline key={i} points={pts} fill="none" stroke="var(--k-primary-text)" strokeWidth={sw} />)}
          <line x1={cx - 6 * sw} x2={cx + 6 * sw} y1={cy} y2={cy} stroke="currentColor" strokeWidth={sw} />
          <line x1={cx} x2={cx} y1={cy - 6 * sw} y2={cy + 6 * sw} stroke="currentColor" strokeWidth={sw} />
          <circle cx={p.u0} cy={p.v0} r={5 * sw} fill="none" stroke="currentColor" strokeWidth={sw * 1.5} />
          <rect x={p.u - 4 * sw} y={p.v - 4 * sw} width={8 * sw} height={8 * sw} fill="var(--k-error)" />
        </svg>
        <figcaption className="mt-1 text-[12px] text-sub">Grid: straight image lines after distortion. Cross: principal point. Hollow circle: ideal pinhole pixel. Filled square: distorted pixel.</figcaption>
      </figure>
    </Frame>
  );
}
