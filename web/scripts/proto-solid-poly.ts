/* 立体の試作: 斜めの面（切妻・錐）をふくむ凸多面体の合成 → 斜投影 → 隠線（2026-11-14）
   （npx tsx scripts/proto-solid-poly.ts [--out <dir>]）

   gen/solid.ts はボクセル（箱の組み合わせ）しか扱えない。ここでは凸多面体の部品
   （箱・切妻・錐）を面どうしで接するように置き、合成した立体の稜線を出す。
   - 稜線の候補＝全部品の辺。画面上の交点と他部品の面との交点で細かく切る
   - 折れ目の判定＝辺のまわりを小さく一周して、立体の内外の並びが「ちょうど半分」
     でなければ折れ目（平らにつながる接合線・立体の内側の線を落とす）
   - 隠線の判定＝中点から視線方向 (1,-1,1) へ進んで、どれかの部品の内部を通れば隠れる
   - 同じ画面線分に実線と点線が重なれば実線を残す
   ideas/2026-11-14-solid-8vol-curriculum.md の試作 P2。本番の生成器には未接続。 */
import { promises as fs } from "fs";
import path from "path";
import sharp from "sharp";
import type { SolidEdge } from "../app/products/problems/schema";
import { computeSolidMetrics } from "../app/products/problems/gen/metrics";
import { baseDifficulty } from "../app/products/problems/gen/difficulty";
import { solidPaneSvgString } from "../app/maker-solid/solid-print";
import { PRINT_INK, dotRadius, edgeWidth } from "../app/products/print";

type V = [number, number, number];
type Prim = { verts: V[]; faces: number[][]; planes: { n: V; c: number }[]; edges: [number, number][] };

const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V): V => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };

function prim(verts: V[], faces: number[][]): Prim {
  const cen = mul(verts.reduce((s, v) => add(s, v), [0, 0, 0] as V), 1 / verts.length);
  const planes = faces.map((f) => {
    let n = norm(cross(sub(verts[f[1]], verts[f[0]]), sub(verts[f[2]], verts[f[0]])));
    let c = dot(n, verts[f[0]]);
    if (dot(n, cen) > c) { n = mul(n, -1); c = -c; }
    return { n, c };
  });
  const seen = new Set<string>();
  const edges: [number, number][] = [];
  for (const f of faces) for (let i = 0; i < f.length; i++) {
    const a = f[i], b = f[(i + 1) % f.length];
    const k = a < b ? `${a}-${b}` : `${b}-${a}`;
    if (!seen.has(k)) { seen.add(k); edges.push([a, b]); }
  }
  return { verts, faces, planes, edges };
}

/* 部品。座標系は gen/solid.ts と同じ: x=右・y=奥・z=上 */
const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => prim(
  [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]],
  [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]],
);
/* 切妻（棟が奥行き方向）: 底面 x0..x1 × y0..y1 の上に、棟の高さ h */
const gableY = (x0: number, x1: number, y0: number, y1: number, z0: number, h: number, ax = (x0 + x1) / 2) => prim(
  [[x0, y0, z0], [x1, y0, z0], [ax, y0, z0 + h], [x0, y1, z0], [x1, y1, z0], [ax, y1, z0 + h]],
  [[0, 1, 2], [3, 4, 5], [0, 1, 4, 3], [1, 2, 5, 4], [2, 0, 3, 5]],
);
/* 切妻（棟が左右方向） */
const gableX = (x0: number, x1: number, y0: number, y1: number, z0: number, h: number, ay = (y0 + y1) / 2) => prim(
  [[x0, y0, z0], [x0, y1, z0], [x0, ay, z0 + h], [x1, y0, z0], [x1, y1, z0], [x1, ay, z0 + h]],
  [[0, 1, 2], [3, 4, 5], [0, 1, 4, 3], [1, 2, 5, 4], [2, 0, 3, 5]],
);
const pyramid = (x0: number, y0: number, x1: number, y1: number, z0: number, h: number) => prim(
  [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [(x0 + x1) / 2, (y0 + y1) / 2, z0 + h]],
  [[0, 1, 2, 3], [0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]],
);

const VIEW: V = [1, -1, 1];            // 視点の向き（右・手前・上から見る）
const proj = (p: V): [number, number] => [p[0] + p[1], p[2] + p[1]];

function inUnion(prims: Prim[], p: V): boolean {
  return prims.some((q) => q.planes.every((pl) => dot(pl.n, p) <= pl.c + 1e-9));
}

/* 中点 m から視線方向へ進んで、どれかの部品の内部（開集合）を通るか */
function isHidden(prims: Prim[], m: V): boolean {
  for (const q of prims) {
    let t0 = 1e-7, t1 = Infinity;
    for (const pl of q.planes) {
      const a = dot(pl.n, VIEW), b = pl.c - 1e-7 - dot(pl.n, m); // a·t < b
      if (Math.abs(a) < 1e-12) { if (b <= 0) { t1 = -1; break; } continue; }
      if (a > 0) t1 = Math.min(t1, b / a); else t0 = Math.max(t0, b / a);
    }
    if (t1 - t0 > 1e-6) return true;
  }
  return false;
}

/* 辺の方向 u のまわりを一周して、合成立体の折れ目かどうかを見る */
/* joints=true のときは、平らにつながる継ぎ目も線として残す（立方体を単位に積んだ形の継ぎ目） */
function isCrease(prims: Prim[], m: V, u: V, joints = false): boolean {
  const t: V = Math.abs(u[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const v = norm(cross(u, t)), w = cross(u, v);
  const N = 720, eps = 1e-3;
  const ins: boolean[] = [];
  for (let i = 0; i < N; i++) {
    const th = ((i + 0.37) / N) * Math.PI * 2;
    ins.push(inUnion(prims, add(m, add(mul(v, eps * Math.cos(th)), mul(w, eps * Math.sin(th))))));
  }
  let trans = 0, inside = 0;
  for (let i = 0; i < N; i++) { if (ins[i] !== ins[(i + 1) % N]) trans++; if (ins[i]) inside++; }
  if (trans === 0) return false;
  if (joints) return true;
  if (trans === 2 && Math.abs(inside - N / 2) <= 3) return false;
  return true;
}

type Seg2 = { a: [number, number]; b: [number, number]; style: "solid" | "dashed" };

function trace(prims: Prim[], joints = false): Seg2[] {
  const E: { a: V; b: V }[] = prims.flatMap((q) => q.edges.map(([i, j]) => ({ a: q.verts[i], b: q.verts[j] })));
  const pieces: Seg2[] = [];
  for (const e of E) {
    const d = sub(e.b, e.a);
    const [ax, ay] = proj(e.a), [bx, by] = proj(e.b);
    const dx = bx - ax, dy = by - ay;
    if (Math.hypot(dx, dy) < 1e-9) continue; // 視線に沿う辺は点になる
    const ts = [0, 1];
    for (const o of E) {
      if (o === e) continue;
      const [cx, cy] = proj(o.a), [ex, ey] = proj(o.b);
      const ox = ex - cx, oy = ey - cy;
      const den = dx * oy - dy * ox;
      if (Math.abs(den) > 1e-9) {
        const t = ((cx - ax) * oy - (cy - ay) * ox) / den;
        const s = ((cx - ax) * dy - (cy - ay) * dx) / den;
        if (t > 1e-9 && t < 1 - 1e-9 && s > -1e-9 && s < 1 + 1e-9) ts.push(t);
      } else {
        for (const [px, py] of [[cx, cy], [ex, ey]]) {
          if (Math.abs((px - ax) * dy - (py - ay) * dx) > 1e-9) continue;
          const t = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy);
          if (t > 1e-9 && t < 1 - 1e-9) ts.push(t);
        }
      }
    }
    for (const q of prims) for (const pl of q.planes) {
      const den = dot(pl.n, d);
      if (Math.abs(den) < 1e-12) continue;
      const t = (pl.c - dot(pl.n, e.a)) / den;
      if (t > 1e-9 && t < 1 - 1e-9) ts.push(t);
    }
    ts.sort((p, q) => p - q);
    const u = norm(d);
    for (let i = 0; i + 1 < ts.length; i++) {
      if (ts[i + 1] - ts[i] < 1e-9) continue;
      const m = add(e.a, mul(d, (ts[i] + ts[i + 1]) / 2));
      if (!isCrease(prims, m, u, joints)) continue;
      pieces.push({
        a: proj(add(e.a, mul(d, ts[i]))), b: proj(add(e.a, mul(d, ts[i + 1]))),
        style: isHidden(prims, m) ? "dashed" : "solid",
      });
    }
  }
  return mergeLines(pieces);
}

/* 同一直線上の線分をまとめる。実線と点線が重なれば実線を残す。
   重なって消えた点線の長さを lastOverlap に残す（0 でなければ、裏の辺が手前の辺に重なる寸法） */
let lastOverlap = 0;
function mergeLines(pieces: Seg2[]): Seg2[] {
  type Line = { dir: [number, number]; base: [number, number]; solid: [number, number][]; dashed: [number, number][] };
  const lines = new Map<string, Line>();
  const R = (x: number) => Math.round(x * 1e6) / 1e6;
  for (const s of pieces) {
    let dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1];
    const l = Math.hypot(dx, dy); dx /= l; dy /= l;
    if (dx < -1e-9 || (Math.abs(dx) < 1e-9 && dy < 0)) { dx = -dx; dy = -dy; }
    const off = s.a[0] * dy - s.a[1] * dx;
    const key = `${R(dx)},${R(dy)},${R(off)}`;
    if (!lines.has(key)) lines.set(key, { dir: [dx, dy], base: [off * dy, -off * dx], solid: [], dashed: [] });
    const L = lines.get(key)!;
    const p = s.a[0] * dx + s.a[1] * dy, q = s.b[0] * dx + s.b[1] * dy;
    L[s.style].push([Math.min(p, q), Math.max(p, q)]);
  }
  const union = (iv: [number, number][]) => {
    const out: [number, number][] = [];
    for (const [a, b] of [...iv].sort((p, q) => p[0] - q[0])) {
      if (out.length && a <= out[out.length - 1][1] + 1e-7) out[out.length - 1][1] = Math.max(out[out.length - 1][1], b);
      else out.push([a, b]);
    }
    return out;
  };
  const out: Seg2[] = [];
  lastOverlap = 0;
  for (const L of lines.values()) {
    const S = union(L.solid);
    let Dv = union(L.dashed);
    for (const [sa, sb] of S) {
      Dv = Dv.flatMap(([a, b]): [number, number][] => {
        if (sb <= a + 1e-7 || sa >= b - 1e-7) return [[a, b]];
        const r: [number, number][] = [];
        if (sa > a + 1e-7) r.push([a, sa]);
        if (sb < b - 1e-7) r.push([sb, b]);
        return r;
      });
    }
    lastOverlap += union(L.dashed).reduce((n, [a, b]) => n + b - a, 0) - Dv.reduce((n, [a, b]) => n + b - a, 0);
    const at = (t: number): [number, number] => [R(L.base[0] + L.dir[0] * t), R(L.base[1] + L.dir[1] * t)];
    for (const [a, b] of S) out.push({ a: at(a), b: at(b), style: "solid" });
    for (const [a, b] of Dv) out.push({ a: at(a), b: at(b), style: "dashed" });
  }
  return out;
}

function toBoard(segs: Seg2[], pad = 1, fixed?: number) {
  const xs = segs.flatMap((s) => [s.a[0], s.b[0]]), ys = segs.flatMap((s) => [s.a[1], s.b[1]]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const side = fixed ?? Math.max(maxX - minX, maxY - minY) + 1 + pad * 2;
  const offC = Math.floor((side - 1 - (maxX - minX)) / 2), offR = Math.floor((side - 1 - (maxY - minY)) / 2);
  const edges: SolidEdge[] = segs.map((s) => ({
    a: { c: offC + s.a[0] - minX, r: offR + maxY - s.a[1] },
    b: { c: offC + s.b[0] - minX, r: offR + maxY - s.b[1] },
    style: s.style,
  }));
  const offGrid = edges.filter((e) => [e.a.c, e.a.r, e.b.c, e.b.r].some((v) => Math.abs(v - Math.round(v)) > 1e-6));
  const map = (sc: number, su: number) => ({ c: offC + sc - minX, r: offR + maxY - su });
  return { cols: side, rows: side, edges, offGrid, map };
}

function svg(cols: number, rows: number, edges: SolidEdge[], title: string): { svg: string; w: number; h: number } {
  const cell = 34, pad = 28, top = 34;
  const w = (cols - 1) * cell + pad * 2, h = (rows - 1) * cell + pad * 2 + top;
  const X = (c: number) => pad + c * cell, Y = (r: number) => top + pad + r * cell;
  const dots: string[] = [];
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) dots.push(`<circle cx="${X(c)}" cy="${Y(r)}" r="2.4" fill="#b9b3a8"/>`);
  const ln = (e: SolidEdge) => `<line x1="${X(e.a.c)}" y1="${Y(e.a.r)}" x2="${X(e.b.c)}" y2="${Y(e.b.r)}" stroke="#222" stroke-width="${e.style === "solid" ? 3 : 2}" stroke-linecap="round"${e.style === "dashed" ? ' stroke-dasharray="7 6"' : ""}/>`;
  const body = [...edges.filter((e) => e.style === "dashed"), ...edges.filter((e) => e.style === "solid")].map(ln).join("");
  return {
    w, h,
    svg: `<g><text x="${pad}" y="24" font-size="17" font-family="sans-serif" fill="#333">${title}</text>${dots.join("")}${body}</g>`,
  };
}

/* ---- 試作の形 ---- */
const MODELS: Record<string, { label: string; prims: Prim[] }> = {
  castle: {
    label: "門のある館と、とんがり屋根の塔",
    prims: [
      box(0, 0, 0, 1, 4, 2), box(3, 0, 0, 4, 4, 2), box(0, 0, 2, 4, 4, 3), // 館（門がぬける）
      gableY(0, 4, 0, 4, 3, 1),                                             // 館の切妻屋根
      box(4, 1, 2, 5, 3, 3),                                                // わたり廊下（張り出し）
      box(5, 1, 0, 9, 3, 7),                                                // 塔
      pyramid(5, 1, 9, 3, 7, 3),                                            // 塔の屋根（四角錐）
    ],
  },
};

/* ---- 紙面の試作（1 枚で 2 段: ①うつす → ②見えない辺を点線でかきたす）----
   各組の 1 問目は例題（お手本に点線あり・点線ごと写す）。2・3 問目はお手本に点線を出さず、
   写したあと自分の図へ点線を足す。答えは解答ページにまとめる。 */
/* 基礎 Vol.1「はこをかく」: 3 問×4 組。各組の 1 問目が例題。
   箱の寸法の約束: 奥行き d は幅 w・高さ h と同じにしない（裏の辺が手前の辺に重なるため）。 */
type Item = { label: string; prims: Prim[] };
function TEMPLATES_BUILD(name: string, v: number[]): Prim[] { return TEMPLATES[name].build(v); }
const VOL1 = (): { theme: string; hint?: boolean; items: Item[] }[] => [
  { theme: "はこ", items: [
    { label: "立方体", prims: [box(0, 0, 0, 4, 2, 4)] },
    { label: "よこ長のはこ", prims: [box(0, 0, 0, 5, 2, 3)] },
    { label: "おく長のはこ", prims: [box(0, 0, 0, 2, 4, 3)] },
  ] },
  { theme: "裏の角だけ", items: [
    { label: "高いはこの右に、ひくいはこ", prims: [box(0, 0, 0, 3, 2, 5), box(3, 0, 0, 6, 2, 3)] },
    { label: "ひくいはこのうしろに、高いはこ", prims: [box(0, 0, 0, 4, 2, 2), box(0, 2, 0, 4, 3, 5)] },
    { label: "左おくのかどへ、3だん", prims: [box(0, 0, 0, 5, 3, 1), box(0, 1, 1, 3, 3, 3), box(0, 2, 3, 2, 3, 4)] },
  ] },
  { theme: "右のはこのうしろ", hint: true, items: [
    { label: "ひくいはこの右に、高いはこ", prims: TEMPLATES_BUILD("tallR", [2, 3, 2, 3, 4]) },
    { label: "高いはこの右てまえに、うすいはこ", prims: TEMPLATES_BUILD("side", [2, 3, 5, 2, 1, 4]) },
    { label: "ひらたいはこの上の右おくに、ひくいはこ", prims: TEMPLATES_BUILD("topBR", [4, 4, 1, 3, 3, 1]) },
  ] },
  { theme: "てまえのはこのうしろ", hint: true, items: [
    { label: "高いはこの前に、ひくいはこ", prims: TEMPLATES_BUILD("frontR", [4, 1, 5, 3, 1, 4]) },
    { label: "はこの上の右てまえに、小さいはこ", prims: TEMPLATES_BUILD("topFR", [4, 3, 3, 2, 1, 2]) },
    { label: "ひらたいはこの上の左てまえに、ひくいはこ", prims: TEMPLATES_BUILD("topFL", [4, 4, 1, 3, 3, 1]) },
  ] },
];
const FONT = "'Yu Gothic','Meiryo','Hiragino Sans',sans-serif";
const A4 = { w: 210, h: 297 }, PXMM = 6;
const pageDoc = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${A4.w} ${A4.h}" width="${A4.w * PXMM}" height="${A4.h * PXMM}"><rect width="${A4.w}" height="${A4.h}" fill="#fff"/>${body}</svg>`;
const txt = (x: number, y: number, size: number, t: string, o: { anchor?: string; fill?: string; bold?: boolean } = {}) =>
  `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${size}" text-anchor="${o.anchor ?? "start"}" fill="${o.fill ?? "#1a1a1a"}"${o.bold ? ' font-weight="700"' : ""}>${t}</text>`;

function problemPage(no: number, total: number, B: ReturnType<typeof toBoard>, example: boolean, given: SolidEdge[] = []): string {
  const pane = 104, x = (A4.w - pane) / 2, y1 = 36, gap = 16, y2 = y1 + pane + gap;
  const hidden = B.edges.filter((e) => e.style === "dashed").length;
  const shown = example ? B.edges : [...B.edges.filter((e) => e.style === "solid"), ...given];
  let s = "";
  s += txt(18, 22, 6.2, example ? "れいだい" : `もんだい ${no}`, { bold: true });
  s += txt(18, 30, 4.2, example ? "点線も いっしょに うつそう。点線は、うしろに かくれて 見えない 辺です。" : given.length ? "① 点線も いっしょに うつそう。" : "① うつそう。", { fill: "#333" });
  s += solidPaneSvgString(x, y1, pane, pane, B.cols, B.rows, shown, true, 1);
  const ax = A4.w / 2, ay = y1 + pane + 3;
  s += `<path d="M${ax} ${ay} L${ax} ${ay + 10} M${ax - 3} ${ay + 7} L${ax} ${ay + 10} L${ax + 3} ${ay + 7}" fill="none" stroke="#1a1a1a" stroke-width="0.6" stroke-linecap="round" stroke-linejoin="round"/>`;
  s += solidPaneSvgString(x, y2, pane, pane, B.cols, B.rows, [], false, 1);
  if (!example) s += txt(18, y2 + pane + 9, 4.2, given.length
    ? `② 見えない 辺は、あと ${hidden - given.length}本 あります。じぶんで かいた 図に、点線で かきたそう。`
    : `② じぶんで かいた 図に、見えない 辺を 点線で かきたそう。（${hidden}本）`, { fill: "#333" });
  s += txt(A4.w - 18, A4.h - 12, 2.8, `P ${no} / ${total}`, { anchor: "end", fill: "#888" });
  return pageDoc(s);
}

function answerPage(list: { no: number; B: ReturnType<typeof toBoard> }[]): string {
  const pane = 52, colW = 88;
  let s = txt(18, 22, 6.2, "こたえ", { bold: true });
  s += txt(18, 30, 4.2, "見えない ところに でこぼこは ない、と かんがえます。", { fill: "#333" });
  list.forEach(({ no, B }, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = 22 + col * colW, y = 38 + row * 62;
    s += txt(x, y + 4, 4, `もんだい ${no}`, { bold: true });
    s += solidPaneSvgString(x + 4, y + 6, pane, pane, B.cols, B.rows, B.edges, true, 1);
  });
  return pageDoc(s);
}

async function sheets(outDir: string) {
  const all = VOL1().flatMap((g, gi) => g.items.map((it, ii) => ({ ...it, theme: g.theme, example: ii === 0, no: gi * 3 + ii + 1, ...(() => {
    const B = toBoard(trace(it.prims), 1, 9); const overlap = lastOverlap;
    // 裏の角（全体を包む箱の、左おく下の角）から出る点線。組 3・4 ではお手本に先に描いておく
    const vs = it.prims.flatMap((q) => q.verts);
    const maxY = Math.max(...vs.map((v) => v[1])), minX = Math.min(...vs.map((v) => v[0])), minZ = Math.min(...vs.map((v) => v[2]));
    const k = B.map(minX + maxY, minZ + maxY);
    const at = (p: { c: number; r: number }) => Math.abs(p.c - k.c) < 1e-6 && Math.abs(p.r - k.r) < 1e-6;
    const given = g.hint && ii > 0 ? B.edges.filter((e) => e.style === "dashed" && (at(e.a) || at(e.b))) : [];
    return { B, overlap, given };
  })() })));
  for (const q of all) {
    const so = q.B.edges.filter((e) => e.style === "solid").length, da = q.B.edges.length - so;
    const m = computeSolidMetrics(q.B.edges.filter((e) => e.style === "solid"));
    const xs = q.B.edges.flatMap((e) => [e.a.c, e.b.c, e.a.r, e.b.r]);
    const out = Math.min(...xs) < 0 || Math.max(...xs) > 8;
    console.log(`${String(q.no).padStart(2)} ${q.example ? "例" : "  "} [${q.theme}] ${q.label}: 実線 ${so}・点線 ${da}・D(実線) ${baseDifficulty(m).toFixed(1)}・うち先に描く ${q.given.length}・格子外 ${q.B.offGrid.length}${out ? "・盤面はみ出し" : ""}${q.overlap > 1e-6 ? `・点線が実線に重なる ${q.overlap.toFixed(1)}` : ""}`);
  }
  const total = all.length + 1;
  const pages = [...all.map((q) => problemPage(q.no, total, q.B, q.example, q.given)), answerPage(all.filter((q) => !q.example))];
  const bufs: Buffer[] = [];
  const tw = 380, th = Math.round(tw * A4.h / A4.w);
  for (let i = 0; i < pages.length; i++) {
    const buf = await sharp(Buffer.from(pages[i])).png().toBuffer();
    const name = i < all.length ? `vol1-${String(i + 1).padStart(2, "0")}` : "vol1-answer";
    await fs.writeFile(path.join(outDir, `${name}.png`), buf);
    bufs.push(await sharp(buf).resize({ width: tw }).png().toBuffer());
  }
  const mk = async (idx: number[], cols: number, file: string) => {
    const rows = Math.ceil(idx.length / cols);
    await sharp({ create: { width: cols * (tw + 8) + 8, height: rows * (th + 8) + 8, channels: 3, background: "#cfcac0" } })
      .composite(idx.map((p, i) => ({ input: bufs[p], left: 8 + (i % cols) * (tw + 8), top: 8 + Math.floor(i / cols) * (th + 8) })))
      .png().toFile(path.join(outDir, file));
  };
  await mk([0, 1, 2, 3, 4, 5], 3, "vol1-overview-a.png");
  await mk([6, 7, 8, 9, 10, 11], 3, "vol1-overview-b.png");
  await fs.writeFile(path.join(outDir, "vol1-problems.json"), JSON.stringify(all.map((q) => ({
    no: q.no, theme: q.theme, label: q.label, example: q.example,
    grid: { type: "solid", cols: q.B.cols, rows: q.B.rows }, solidEdges: q.B.edges,
  })), null, 2) + "\n");
  console.log(`  → ${outDir}`);
}

/* 寸法の総当たり: 型ごとに、点線が実線に重ならず・端点が点に乗り・9×9 に収まる寸法を列挙する */
const TEMPLATES: Record<string, { ranges: [number, number][]; ok: (v: number[]) => boolean; build: (v: number[]) => Prim[] }> = {
  // 大きいはこの右に小さいはこ（前そろえ）: wa da ha wb db hb
  side: { ranges: [[2, 4], [2, 4], [3, 6], [2, 3], [1, 3], [1, 5]], ok: (v) => v[4] < v[1] && v[5] < v[2],
    build: ([wa, da, ha, wb, db, hb]) => [box(0, 0, 0, wa, da, ha), box(wa, 0, 0, wa + wb, db, hb)] },
  // 高いはこの前に小さいはこ（右そろえ）: W db hb wa da ha
  frontR: { ranges: [[4, 6], [1, 3], [3, 6], [2, 3], [1, 3], [1, 5]], ok: (v) => v[3] < v[0] && v[5] < v[2],
    build: ([W, db, hb, wa, da, ha]) => [box(W - wa, 0, 0, W, da, ha), box(0, da, 0, W, da + db, hb)] },
  // 左のはこの右に、おくそろえで小さいはこ: wa da ha wb db hb
  sideBack: { ranges: [[2, 4], [2, 4], [2, 6], [2, 3], [1, 3], [1, 6]], ok: (v) => v[4] < v[1] && v[5] <= v[2],
    build: ([wa, da, ha, wb, db, hb]) => [box(0, 0, 0, wa, da, ha), box(wa, da - db, 0, wa + wb, da, hb)] },
  // 高くてひろいはこの前に、ひくくてせまいはこ（左そろえ）: W db hb wa da ha
  frontL: { ranges: [[4, 6], [1, 3], [3, 6], [2, 4], [1, 3], [1, 5]], ok: (v) => v[3] < v[0] && v[5] < v[2],
    build: ([W, db, hb, wa, da, ha]) => [box(0, 0, 0, wa, da, ha), box(0, da, 0, W, da + db, hb)] },
  // はこの上の左おくに小さいはこ: W D H wt dt ht
  topBL: { ranges: [[4, 6], [2, 4], [1, 4], [1, 4], [1, 3], [1, 5]], ok: (v) => v[3] < v[0] && v[4] < v[1],
    build: ([W, D, H, wt, dt, ht]) => [box(0, 0, 0, W, D, H), box(0, D - dt, H, wt, D, H + ht)] },
  // 左おくのかどへ 3 だん: W D H w2 d2 h2 w3 h3（3 だんめの奥行きは 1）
  steps3: { ranges: [[5, 6], [3, 4], [1, 2], [3, 4], [2, 3], [1, 2], [1, 2], [1, 3]], ok: (v) => v[3] < v[0] && v[4] < v[1] && v[6] < v[3] && v[4] > 1,
    build: ([W, D, H, w2, d2, h2, w3, h3]) => [box(0, 0, 0, W, D, H), box(0, D - d2, H, w2, D, H + h2), box(0, D - 1, H + h2, w3, D, H + h2 + h3)] },
  // はこの上の右おくに小さいはこ: W D H wt dt ht
  topBR: { ranges: [[4, 6], [2, 4], [1, 4], [1, 4], [1, 3], [1, 5]], ok: (v) => v[3] < v[0] && v[4] < v[1],
    build: ([W, D, H, wt, dt, ht]) => [box(0, 0, 0, W, D, H), box(W - wt, D - dt, H, W, D, H + ht)] },
  // はこの上の右てまえに小さいはこ: W D H wt dt ht
  topFR: { ranges: [[4, 6], [2, 4], [1, 4], [1, 4], [1, 3], [1, 5]], ok: (v) => v[3] < v[0] && v[4] < v[1],
    build: ([W, D, H, wt, dt, ht]) => [box(0, 0, 0, W, D, H), box(W - wt, 0, H, W, dt, H + ht)] },
  // ひくいはこの右に高いはこ（おくゆき同じ）: wa d ha wb hb
  tallR: { ranges: [[2, 4], [1, 3], [1, 5], [2, 4], [2, 6]], ok: (v) => v[2] < v[4],
    build: ([wa, d, ha, wb, hb]) => [box(0, 0, 0, wa, d, ha), box(wa, 0, 0, wa + wb, d, hb)] },
  // 高いはこの前に小さいはこ（まん中）: W db hb wa da ha（左のあき 1）
  frontC: { ranges: [[5, 6], [1, 3], [3, 6], [2, 3], [1, 3], [1, 5]], ok: (v) => v[3] + 1 < v[0] && v[5] < v[2],
    build: ([W, db, hb, wa, da, ha]) => [box(1, 0, 0, 1 + wa, da, ha), box(0, da, 0, W, da + db, hb)] },
  // はこの上の左てまえに小さいはこ: W D H wt dt ht
  topFL: { ranges: [[4, 6], [2, 4], [1, 4], [2, 3], [1, 3], [1, 4]], ok: (v) => v[3] < v[0] && v[4] < v[1],
    build: ([W, D, H, wt, dt, ht]) => [box(0, 0, 0, W, D, H), box(0, 0, H, wt, dt, H + ht)] },
};
function search(name: string) {
  const T = TEMPLATES[name];
  const rows: string[] = [];
  const rec = (i: number, v: number[]) => {
    if (i === T.ranges.length) {
      if (!T.ok(v)) return;
      const segs = trace(T.build(v));
      if (lastOverlap > 1e-6) return;
      const xs = segs.flatMap((q) => [q.a[0], q.b[0]]), ys = segs.flatMap((q) => [q.a[1], q.b[1]]);
      const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
      if (w > 8 || h > 8 || w < 5 || h < 5) return;
      if ([...xs, ...ys].some((t) => Math.abs(t - Math.round(t)) > 1e-6)) return;
      const D = segs.filter((q) => q.style === "dashed"), S = segs.filter((q) => q.style === "solid");
      const da = D.length;
      // 点線が実線を横切る回数（端点で触れるだけのものは数えない）
      let cr = 0;
      for (const d of D) for (const t of S) {
        const dx = d.b[0] - d.a[0], dy = d.b[1] - d.a[1], ex = t.b[0] - t.a[0], ey = t.b[1] - t.a[1];
        const den = dx * ey - dy * ex;
        if (Math.abs(den) < 1e-9) continue;
        const p = ((t.a[0] - d.a[0]) * ey - (t.a[1] - d.a[1]) * ex) / den, q = ((t.a[0] - d.a[0]) * dy - (t.a[1] - d.a[1]) * dx) / den;
        if (p > 1e-6 && p < 1 - 1e-6 && q > 1e-6 && q < 1 - 1e-6) cr++;
      }
      rows.push(`${da} 点線・横切り ${String(cr).padStart(2)}・実線 ${segs.length - da}・${w}×${h}  ${name}:${v.join(",")}`);
    } else for (let x = T.ranges[i][0]; x <= T.ranges[i][1]; x++) rec(i + 1, [...v, x]);
  };
  rec(0, []);
  rows.sort();
  console.log(`${name}: ${rows.length} 通り`);
  for (const r of rows.slice(0, 8)) console.log("  " + r);
}

/* 候補の見くらべ: 「型:寸法」を並べて、点線つきの図を 1 枚にする */
async function preview(outDir: string, specs: string[]) {
  const pane = 300, cols = 4;
  const cells: string[] = [];
  specs.forEach((sp, i) => {
    const [name, vs] = sp.split(":");
    const B = toBoard(trace(TEMPLATES[name].build(vs.split(",").map(Number))), 1, 9);
    const da = B.edges.filter((e) => e.style === "dashed").length;
    const x = (i % cols) * (pane + 20) + 10, y = Math.floor(i / cols) * (pane + 44) + 10;
    cells.push(`<text x="${x}" y="${y + 18}" font-family="sans-serif" font-size="15">${i + 1}. ${sp} 点線${da}</text>` + solidPaneSvgString(x, y + 26, pane, pane, B.cols, B.rows, B.edges, true, 1));
  });
  const W = cols * (pane + 20) + 10, H = Math.ceil(specs.length / cols) * (pane + 44) + 10;
  await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#fff"/>${cells.join("")}</svg>`)).png().toFile(path.join(outDir, "preview.png"));
}

/* ---- 基礎 Vol.1「立方体 1〜4 個」: 写すだけ・継ぎ目あり ----
   立方体 1 個＝正面 2×2・奥行き 1（マス目 i,j,k に置く）。1 問目だけ大きい立方体を点線つきで出す。 */
const cube = (i: number, j: number, k: number) => box(2 * i, j, 2 * k, 2 * i + 2, j + 1, 2 * k + 2);
const CUBES1: { label: string; n: number; prims: Prim[]; hidden?: boolean }[] = [
  { label: "立方体", n: 1, prims: [box(0, 0, 0, 4, 2, 4)] },
  { label: "よこに 2こ", n: 2, prims: [cube(0, 0, 0), cube(1, 0, 0)] },
  { label: "うえに 2こ", n: 2, prims: [cube(0, 0, 0), cube(0, 0, 1)] },
  { label: "おくに 2こ", n: 2, prims: [cube(0, 0, 0), cube(0, 1, 0)] },
  { label: "よこに 3こ", n: 3, prims: [cube(0, 0, 0), cube(1, 0, 0), cube(2, 0, 0)] },
  { label: "うえに 3こ", n: 3, prims: [cube(0, 0, 0), cube(0, 0, 1), cube(0, 0, 2)] },
  { label: "よこ 2こと、右の上に 1こ", n: 3, prims: [cube(0, 0, 0), cube(1, 0, 0), cube(1, 0, 1)] },
  { label: "よこ 2こと、左のてまえに 1こ", n: 3, prims: [cube(0, 1, 0), cube(1, 1, 0), cube(0, 0, 0)] },
  { label: "よこ 2こと、右のおくに 1こ", n: 3, prims: [cube(0, 0, 0), cube(1, 0, 0), cube(1, 1, 0)] },
  { label: "2こずつ 2だん", n: 4, prims: [cube(0, 0, 0), cube(1, 0, 0), cube(0, 0, 1), cube(1, 0, 1)] },
  { label: "よこ 3こと、まん中の上に 1こ", n: 4, prims: [cube(0, 0, 0), cube(1, 0, 0), cube(2, 0, 0), cube(1, 0, 1)] },
  { label: "かどに 3こと、その上に 1こ", n: 4, prims: [cube(0, 1, 0), cube(1, 1, 0), cube(0, 0, 0), cube(0, 1, 1)] },
];
/* 盤面を図に合わせて切り出す: 図の上下左右に同じ数（m）の点を残す＝図が必ず盤面のまん中に来る。
   盤面を巻で固定すると、図の幅と盤面の幅の偶奇が合わない問題で図が半マスぶん片側へ寄る。 */
const cells = (...c: [number, number, number][]) => c.map(([i, j, k]) => cube(i, j, k));
const floor = (w: number, d: number, k = 0): [number, number, number][] => { const o: [number, number, number][] = []; for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) o.push([i, j, k]); return o; };
/* 基礎 Vol.2「立方体 5〜8 個」: 二段・三段・奥にも積む。見えない立方体をふくむ形がある */
const CUBES2: typeof CUBES1 = [
  { label: "門のかたち", n: 5, prims: cells([0, 0, 0], [0, 0, 1], [1, 0, 1], [2, 0, 1], [2, 0, 0]) },
  { label: "2だんの かいだん", n: 5, prims: cells([0, 0, 0], [1, 0, 0], [2, 0, 0], [1, 0, 1], [2, 0, 1]) },
  { label: "4こ ならべて、左おくの上に 1こ", n: 5, prims: cells(...floor(2, 2), [0, 1, 1]) },
  { label: "T字に 4こと、まん中の上に 1こ", n: 5, prims: cells([0, 1, 0], [1, 1, 0], [2, 1, 0], [1, 0, 0], [1, 1, 1]) },
  { label: "3だんの かいだん", n: 6, prims: cells([0, 0, 0], [1, 0, 0], [2, 0, 0], [1, 0, 1], [2, 0, 1], [2, 0, 2]) },
  { label: "4こ ならべて、おくの上に 2こ", n: 6, prims: cells(...floor(2, 2), [0, 1, 1], [1, 1, 1]) },
  { label: "かどに 3こを、2だん", n: 6, prims: cells([0, 1, 0], [1, 1, 0], [0, 0, 0], [0, 1, 1], [1, 1, 1], [0, 0, 1]) },
  { label: "8この 立方体から、右てまえの上を 1こ とる", n: 7, prims: cells(...floor(2, 2), [0, 0, 1], [0, 1, 1], [1, 1, 1]) },
  { label: "6こ ならべて、おくの まん中の上に 1こ", n: 7, prims: cells(...floor(3, 2), [1, 1, 1]) },
  { label: "高い 門のかたち", n: 7, prims: cells([0, 0, 0], [0, 0, 1], [0, 0, 2], [1, 0, 2], [2, 0, 2], [2, 0, 1], [2, 0, 0]) },
  { label: "8この 大きい立方体", n: 8, prims: cells(...floor(2, 2), ...floor(2, 2, 1)) },
  { label: "6こ ならべて、おくの 左と右の上に 1こずつ", n: 8, prims: cells(...floor(3, 2), [0, 1, 1], [2, 1, 1]) },
];
/* 基礎 Vol.3「切り取る」: 大きい立方体（正面 6×6・奥行き 3）から、直方体や小さな立方体を切り取る。
   残った形を箱の集まりで表す（箱から箱を引くと、最大 6 個の箱に分かれる）。継ぎ目は描かない。 */
type B6 = [number, number, number, number, number, number]; // x0 y0 z0 x1 y1 z1
function boxMinus(a: B6, c: B6): B6[] {
  const lo = [0, 1, 2].map((i) => Math.max(a[i], c[i])), hi = [0, 1, 2].map((i) => Math.min(a[i + 3], c[i + 3]));
  if (lo.some((v, i) => v >= hi[i])) return [a];
  const out: B6[] = [];
  let cur: B6 = [...a] as B6;
  for (let i = 0; i < 3; i++) {
    if (cur[i] < lo[i]) { const p = [...cur] as B6; p[i + 3] = lo[i]; out.push(p); cur[i] = lo[i]; }
    if (cur[i + 3] > hi[i]) { const p = [...cur] as B6; p[i] = hi[i]; out.push(p); cur[i + 3] = hi[i]; }
  }
  return out;
}
const carve = (...cuts: B6[]): Prim[] => {
  let parts: B6[] = [[0, 0, 0, 6, 3, 6]];
  for (const c of cuts) parts = parts.flatMap((p) => boxMinus(p, c));
  return parts.map((p) => box(...p));
};
const CARVE1: typeof CUBES1 = [
  { label: "右上を おくまで 切りとる", n: 0, prims: carve([3, 0, 3, 6, 3, 6]) },
  { label: "左上を おくまで 切りとる", n: 0, prims: carve([0, 0, 3, 3, 3, 6]) },
  { label: "てまえの上を よこいっぱいに 切りとる", n: 0, prims: carve([0, 0, 3, 6, 2, 6]) },
  { label: "上の まん中に みぞ", n: 0, prims: carve([2, 0, 4, 4, 3, 6]) },
  { label: "正面の まん中に たてのみぞ", n: 0, prims: carve([2, 0, 0, 4, 1, 6]) },
  { label: "右の面に よこのみぞ", n: 0, prims: carve([4, 0, 2, 6, 3, 4]) },
  { label: "右てまえ上の かどを 切りとる", n: 0, prims: carve([4, 0, 4, 6, 1, 6]) },
  { label: "左てまえ上の かどを 切りとる", n: 0, prims: carve([0, 0, 4, 2, 1, 6]) },
  { label: "てまえ上の ふちの まん中を 切りとる", n: 0, prims: carve([2, 0, 4, 4, 1, 6]) },
  { label: "てまえ上の かどを 2か所 切りとる", n: 0, prims: carve([0, 0, 4, 2, 1, 6], [4, 0, 4, 6, 1, 6]) },
  { label: "正面から おくへ ぬける 大きな まど", n: 0, prims: carve([1, 0, 1, 5, 3, 5]) },
  { label: "かいだんの かたちに 切りとる", n: 0, prims: carve([2, 0, 4, 6, 3, 6], [4, 0, 2, 6, 3, 4]) },
];
function toBoardRect(segs: Seg2[], m: number) {
  const xs = segs.flatMap((q) => [q.a[0], q.b[0]]), ys = segs.flatMap((q) => [q.a[1], q.b[1]]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const edges: SolidEdge[] = segs.map((q) => ({
    a: { c: m + q.a[0] - minX, r: m + maxY - q.a[1] }, b: { c: m + q.b[0] - minX, r: m + maxY - q.b[1] }, style: q.style,
  }));
  return { cols: maxX - minX + 1 + 2 * m, rows: maxY - minY + 1 + 2 * m, edges };
}
/* 点の間隔 step（mm）を指定して盤面を描く。巻の中で間隔をそろえるため、枠に合わせて伸縮させない */
function fixedPane(cx: number, cy: number, step: number, cols: number, rows: number, edges: SolidEdge[]): string {
  const x0 = cx - ((cols - 1) * step) / 2, y0 = cy - ((rows - 1) * step) / 2;
  const X = (c: number) => x0 + c * step, Y = (r: number) => y0 + r * step;
  const lw = edgeWidth(104), dr = dotRadius(104, 1);
  let s = "";
  for (const e of edges) s += `<line x1="${X(e.a.c)}" y1="${Y(e.a.r)}" x2="${X(e.b.c)}" y2="${Y(e.b.r)}" stroke="${PRINT_INK}" stroke-width="${lw}" stroke-linecap="round"${e.style === "dashed" ? ` stroke-dasharray="${(step * 0.55).toFixed(2)} ${(step * 0.4).toFixed(2)}"` : ""}/>`;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) s += `<circle cx="${X(c)}" cy="${Y(r)}" r="${dr}" fill="${PRINT_INK}"/>`;
  return s;
}
function copyPage(no: number, total: number, B: { cols: number; rows: number }, edges: SolidEdge[], sub: string, step: number): string {
  const slot = 104, y1 = 36, gap = 16, y2 = y1 + slot + gap, cx = A4.w / 2;
  let s = txt(18, 22, 6.2, `もんだい ${no}`, { bold: true });
  s += txt(18, 30, 4.2, `うつそう。（${sub}）`, { fill: "#333" });
  s += fixedPane(cx, y1 + slot / 2, step, B.cols, B.rows, edges);
  const ay = y1 + slot + 3;
  s += `<path d="M${cx} ${ay} L${cx} ${ay + 10} M${cx - 3} ${ay + 7} L${cx} ${ay + 10} L${cx + 3} ${ay + 7}" fill="none" stroke="#1a1a1a" stroke-width="0.6" stroke-linecap="round" stroke-linejoin="round"/>`;
  s += fixedPane(cx, y2 + slot / 2, step, B.cols, B.rows, []);
  s += txt(A4.w - 18, A4.h - 12, 2.8, `P ${no} / ${total}`, { anchor: "end", fill: "#888" });
  return pageDoc(s);
}
async function cubes(outDir: string, CUBES1x: typeof CUBES1, prefix: string, joints = true, sub?: string) {
  const bufs: Buffer[] = [];
  const tw = 380, th = Math.round(tw * A4.h / A4.w);
  const data: unknown[] = [];
  const boards = CUBES1x.map((q) => toBoardRect(trace(q.prims, joints), 1));
  const step = Math.min(13, 104 / (Math.max(...boards.flatMap((b) => [b.cols, b.rows])) - 1));
  console.log(`点の間隔 ${step.toFixed(1)}mm`);
  for (let i = 0; i < CUBES1x.length; i++) {
    const q = CUBES1x[i];
    const B = boards[i];
    const edges = q.hidden ? B.edges : B.edges.filter((e) => e.style === "solid");
    const m = computeSolidMetrics(edges);
    const xs = edges.flatMap((e) => [e.a.c, e.b.c, e.a.r, e.b.r]);
    console.log(`${String(i + 1).padStart(2)} ${q.label}: 線 ${edges.length}（点線 ${edges.filter((e) => e.style === "dashed").length}）・D ${(baseDifficulty(m) + 3 * (m.hiddenLines ?? 0)).toFixed(1)}・盤面 ${B.cols}×${B.rows}`);
    const buf = await sharp(Buffer.from(copyPage(i + 1, CUBES1x.length, B, edges, sub ?? `立方体 ${q.n}こ`, step))).png().toBuffer();
    await fs.writeFile(path.join(outDir, `${prefix}-${String(i + 1).padStart(2, "0")}.png`), buf);
    bufs.push(await sharp(buf).resize({ width: tw }).png().toBuffer());
    data.push({ no: i + 1, label: q.label, cubes: q.n, grid: { type: "solid", cols: B.cols, rows: B.rows }, solidEdges: edges });
  }
  for (const [name, idx] of [["a", [0, 1, 2, 3, 4, 5]], ["b", [6, 7, 8, 9, 10, 11]]] as const) {
    await sharp({ create: { width: 3 * (tw + 8) + 8, height: 2 * (th + 8) + 8, channels: 3, background: "#cfcac0" } })
      .composite(idx.map((p, i) => ({ input: bufs[p], left: 8 + (i % 3) * (tw + 8), top: 8 + Math.floor(i / 3) * (th + 8) })))
      .png().toFile(path.join(outDir, `${prefix}-overview-${name}.png`));
  }
  await fs.writeFile(path.join(outDir, `${prefix}-problems.json`), JSON.stringify(data, null, 2) + "\n");
}

async function main() {
  const args = process.argv.slice(2);
  const oi = args.indexOf("--out");
  const outDir = oi >= 0 ? args[oi + 1] : path.join(process.cwd(), "..", "docs", "drafts", "solid-curriculum");
  const only = args.filter((a, i) => !a.startsWith("--") && (oi < 0 || i !== oi + 1));
  await fs.mkdir(outDir, { recursive: true });
  if (only.includes("sheets")) { await sheets(outDir); return; }
  if (only.includes("cubes")) { await cubes(outDir, CUBES1, "cubes1"); return; }
  if (only.includes("carve")) { await cubes(outDir, CARVE1, "carve1", false, "立方体から 切りとった かたち"); return; }
  if (only.includes("cubes2")) { await cubes(outDir, CUBES2, "cubes2"); return; }
  if (only[0] === "preview") { await preview(outDir, only.slice(1)); return; }
  if (only[0] === "search") { for (const n of only.slice(1)) search(n); return; }
  for (const [name, M] of Object.entries(MODELS)) {
    if (only.length && !only.includes(name)) continue;
    const segs = trace(M.prims);
    const B = toBoard(segs);
    const report = (edges: SolidEdge[]) => {
      const m = computeSolidMetrics(edges);
      return { m, D: baseDifficulty(m) + 3 * (m.hiddenLines ?? 0) };
    };
    const full = report(B.edges);
    const vis = B.edges.filter((e) => e.style === "solid");
    const visR = report(vis);
    console.log(`${name}: 盤面 ${B.cols}×${B.rows}・線 ${full.m.lines}（点線 ${full.m.hiddenLines}）・D ${full.D.toFixed(1)}／見える辺だけ 線 ${visR.m.lines}・D ${visR.D.toFixed(1)}・格子外の端点 ${B.offGrid.length}`);
    for (const e of B.offGrid) console.log("  格子外:", JSON.stringify(e));
    const p1 = svg(B.cols, B.rows, vis, `見える辺だけ（線 ${visR.m.lines}・D ${visR.D.toFixed(1)}）`);
    const p2 = svg(B.cols, B.rows, B.edges, `隠れ辺あり（線 ${full.m.lines}・点線 ${full.m.hiddenLines}・D ${full.D.toFixed(1)}）`);
    const W = p1.w + p2.w, H = Math.max(p1.h, p2.h);
    const doc = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#fff"/>${p1.svg}<g transform="translate(${p1.w},0)">${p2.svg}</g></svg>`;
    await sharp(Buffer.from(doc)).png().toFile(path.join(outDir, `proto-${name}.png`));
    await fs.writeFile(path.join(outDir, `proto-${name}.json`), JSON.stringify({
      label: M.label, grid: { type: "solid", cols: B.cols, rows: B.rows }, solidEdges: B.edges,
      metrics: full.m, D: Math.round(full.D * 10) / 10,
    }, null, 2) + "\n");
    console.log(`  → ${path.join(outDir, `proto-${name}.png`)}`);
  }
}
main();
