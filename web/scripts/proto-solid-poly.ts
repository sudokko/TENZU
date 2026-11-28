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

/* 見る向き。SX＝奥行き 1 が画面の横へ進む向き（1＝右・-1＝左）、SZ＝縦へ進む向き（1＝上から見下ろす・-1＝下から見上げる）。
   既定は右・上（奥行きが右上 45°）。発展 Vol.3 だけ問題ごとに切り替える（specPrims の先頭の "V-1,1 " など） */
let SX = 1, SZ = 1;
const VIEW: V = [1, -1, 1];            // 視点の向き（右・手前・上から見る）
const proj = (p: V): [number, number] => [p[0] + SX * p[1], p[2] + SZ * p[1]];
function setView(sx: number, sz: number) { SX = sx; SZ = sz; VIEW[0] = sx; VIEW[2] = sz; }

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
  { label: "左上を おくまで 切りとる", n: 0, prims: carve([0, 0, 3, 3, 3, 6]) },
  { label: "右上を おくまで 切りとる", n: 0, prims: carve([3, 0, 3, 6, 3, 6]) },
  { label: "てまえの上を よこいっぱいに 切りとる", n: 0, prims: carve([0, 0, 3, 6, 2, 6]) },
  { label: "上の まん中に みぞ", n: 0, prims: carve([2, 0, 4, 4, 3, 6]) },
  { label: "右の面に よこのみぞ", n: 0, prims: carve([4, 0, 2, 6, 3, 4]) },
  { label: "正面の まん中に たてのみぞ", n: 0, prims: carve([2, 0, 0, 4, 1, 6]) },
  { label: "左てまえ上の かどを 切りとる", n: 0, prims: carve([0, 0, 4, 2, 1, 6]) },
  { label: "右てまえ上の かどを 切りとる", n: 0, prims: carve([4, 0, 4, 6, 1, 6]) },
  { label: "てまえ上の ふちの まん中を 切りとる", n: 0, prims: carve([2, 0, 4, 4, 1, 6]) },
  { label: "正面から おくへ ぬける 大きな まど", n: 0, prims: carve([1, 0, 1, 5, 3, 5]) },
  { label: "かいだんの かたちに 切りとる", n: 0, prims: carve([2, 0, 4, 6, 3, 6], [4, 0, 2, 6, 3, 4]) },
  { label: "てまえ上の かどを 2か所 切りとる", n: 0, prims: carve([0, 0, 4, 2, 1, 6], [4, 0, 4, 6, 1, 6]) },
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

/* ---- 応用 Vol.1「角柱」----
   底の多角形（頂点は整数）を、奥行き(y)・高さ(z)・左右(x) のどれかへ押し出す。
   頂点が整数なら線の端は必ず点に乗る。寸法で決まるのは「裏の辺が手前の辺に重ならないか」
   「面が真横から見えてつぶれないか」「裏の頂点が手前の線に乗らないか」の 3 つ。 */
type P2 = [number, number];
const POLY: Record<string, { ranges: [number, number][]; ok?: (v: number[]) => boolean; pts: (v: number[]) => P2[] }> = {
  // 二等辺三角形: 幅 w（偶数）・高さ h
  tri: { ranges: [[2, 6], [2, 6]], ok: (v) => v[0] % 2 === 0, pts: ([w, h]) => [[0, 0], [w, 0], [w / 2, h]] },
  // 直角三角形（直角が左下／右下）
  rtriL: { ranges: [[2, 6], [2, 6]], pts: ([w, h]) => [[0, 0], [w, 0], [0, h]] },
  rtriR: { ranges: [[2, 6], [2, 6]], pts: ([w, h]) => [[0, 0], [w, 0], [w, h]] },
  // 五角形（家の形）: 幅 w（偶数）・壁 a・屋根 b
  pent: { ranges: [[2, 6], [1, 4], [1, 4]], ok: (v) => v[0] % 2 === 0, pts: ([w, a, b]) => [[0, 0], [w, 0], [w, a], [w / 2, a + b], [0, a]] },
  // 六角形: 幅 w・高さ h（偶数）・上下の辺の引っこみ c
  hex: { ranges: [[3, 8], [2, 6], [1, 3]], ok: (v) => v[1] % 2 === 0 && v[0] > 2 * v[2], pts: ([w, h, c]) => [[c, 0], [w - c, 0], [w, h / 2], [w - c, h], [c, h], [0, h / 2]] },
  // 八角形: 幅 w・高さ h・かどの落とし c（横）e（縦）
  oct: { ranges: [[3, 8], [3, 8], [1, 3], [1, 3]], ok: (v) => v[0] > 2 * v[2] && v[1] > 2 * v[3], pts: ([w, h, c, e]) => [[c, 0], [w - c, 0], [w, e], [w, h - e], [w - c, h], [c, h], [0, h - e], [0, e]] },
};
/* axis: y＝正面に底が見える（奥へ押し出す）／z＝底を床に置く（上へ）／x＝底が横を向く（右へ）。
   名前の末尾 t は底の縦横を入れ替える */
function prismOf(axis: string, poly: P2[], len: number): Prim {
  const at = (p: P2, t: number): V => axis === "y" ? [p[0], t, p[1]] : axis === "z" ? [p[0], p[1], t] : [t, p[0], p[1]];
  const n = poly.length;
  return prim([...poly.map((p) => at(p, 0)), ...poly.map((p) => at(p, len))],
    [poly.map((_, i) => i), poly.map((_, i) => n + i), ...poly.map((_, i) => [i, (i + 1) % n, n + ((i + 1) % n), n + i])]);
}
/* 底を「紙の上でどう見えるか」で決める。床に置いた底（z）は右上へずれて見え、横を向いた底（x）は上へずれて見えるので、
   見せたい形から逆算して立体の座標に直す。正面の底（y）はそのまま */
function seen(axis: string, pp: P2[], len: number): Prim {
  const pts = pp.map(([px, py]): P2 => axis === "z" ? [px - SX * SZ * py, SZ * py] : axis === "x" ? [SX * px, py - SZ * SX * px] : [px, py]);
  return prismOf(axis, pts, len);
}
/* 錐と錐台。底も頂点の足も「紙の上で見える位置」で書く。
   "pz|底|頂点の足|高さ"＝立てた錐（高さが負なら逆さ）／"py|底|頂点の足|奥行き"＝底を正面に向けた錐
   "fz|底|頂点の足|高さ|n/m"＝錐台（上の面は、底を頂点の足へ n/m だけ寄せた形。省くと 1/2） */
function coneSpec(sp: string): Prim {
  const [kind, ps, as, ln, ratio] = sp.split("|");
  const axis = kind[1], len = Number(ln);
  const conv = ([px, py]: P2): P2 => axis === "z" ? [px - SX * SZ * py, SZ * py] : axis === "x" ? [SX * px, py - SZ * SX * px] : [px, py];
  const at = (p: P2, t: number): V => axis === "y" ? [p[0], t, p[1]] : axis === "z" ? [p[0], p[1], t] : [t, p[0], p[1]];
  const pp = ps.split(";").map((t) => t.split(",").map(Number) as P2);
  const A = as.split(",").map(Number) as P2;
  const n = pp.length;
  if (kind[0] === "p") {
    return prim([...pp.map((p) => at(conv(p), 0)), at(conv(A), len)],
      [pp.map((_, i) => i), ...pp.map((_, i) => [i, (i + 1) % n, n])]);
  }
  const [rn, rm] = (ratio ?? "1/2").split("/").map(Number);
  const top = pp.map(([x, y]): P2 => [A[0] + ((x - A[0]) * (rm - rn)) / rm, A[1] + ((y - A[1]) * (rm - rn)) / rm]);
  return prim([...pp.map((p) => at(conv(p), 0)), ...top.map((p) => at(conv(p), len))],
    [pp.map((_, i) => i), pp.map((_, i) => n + i), ...pp.map((_, i) => [i, (i + 1) % n, n + ((i + 1) % n), n + i])]);
}
/* ---- 応用 Vol.3「ななめに切り取る」: 箱を平面で切った凸の立体 ----
   面（半空間）の一覧から頂点と面を作る。頂点＝3 枚の面の交点のうち、すべての面の内側にあるもの。
   面＝その平面に乗る頂点を、重心のまわりの角度で並べたもの。
   切る平面は 3 点で指定し、箱のまん中がある側を残す。点を箱の辺の上の整数の位置に取れば、
   頂点はすべて整数になり、線の端は点に乗る。 */
type Plane = { n: V; c: number };
function hullFromPlanes(planes: Plane[]): Prim {
  const eps = 1e-7;
  const det3 = (a: V, b: V, c: V) => dot(a, cross(b, c));
  const verts: V[] = [];
  for (let i = 0; i < planes.length; i++) for (let j = i + 1; j < planes.length; j++) for (let k = j + 1; k < planes.length; k++) {
    const A = planes[i], B = planes[j], C = planes[k];
    const d = det3(A.n, B.n, C.n);
    if (Math.abs(d) < 1e-9) continue;
    // クラメルの公式: x = (c1 (n2×n3) + c2 (n3×n1) + c3 (n1×n2)) / det
    const p = mul(add(add(mul(cross(B.n, C.n), A.c), mul(cross(C.n, A.n), B.c)), mul(cross(A.n, B.n), C.c)), 1 / d);
    if (planes.some((pl) => dot(pl.n, p) > pl.c + eps)) continue;
    const r: V = [Math.round(p[0] * 1e6) / 1e6, Math.round(p[1] * 1e6) / 1e6, Math.round(p[2] * 1e6) / 1e6];
    if (!verts.some((v) => Math.hypot(v[0] - r[0], v[1] - r[1], v[2] - r[2]) < 1e-6)) verts.push(r);
  }
  const faces: number[][] = [];
  const seenFace = new Set<string>();
  for (const pl of planes) {
    const on = verts.map((v, i) => ({ v, i })).filter(({ v }) => Math.abs(dot(pl.n, v) - pl.c) < 1e-6);
    if (on.length < 3) continue;
    const key = on.map((o) => o.i).sort((a, b) => a - b).join(",");
    if (seenFace.has(key)) continue;
    seenFace.add(key);
    const cen = mul(on.reduce((s, o) => add(s, o.v), [0, 0, 0] as V), 1 / on.length);
    const u = norm(sub(on[0].v, cen)), w = cross(pl.n, u);
    on.sort((a, b) => {
      const da = sub(a.v, cen), db = sub(b.v, cen);
      return Math.atan2(dot(da, w), dot(da, u)) - Math.atan2(dot(db, w), dot(db, u));
    });
    faces.push(on.map((o) => o.i));
  }
  return prim(verts, faces);
}
/* 指定: "c|W,D,H|切り方;切り方…"
   切り方 k:sx,sy,sz:a,b,c ＝ 角 (sx·W, sy·D, sz·H)（s は 0 か 1）を、x・y・z の向きに a・b・c だけ入った点で切る
          e:軸:s1,s2:a,b   ＝ 軸に沿った辺（残りの 2 軸の端を s1,s2 で選ぶ）を、残りの 2 軸の向きに a・b だけ入った線で切る
          p:x,y,z/x,y,z/x,y,z ＝ 3 点を通る平面で切る */
function cutSpec(sp: string): Prim {
  const [, dims, cuts] = sp.split("|");
  const [W, D, H] = dims.split(",").map(Number);
  const L = [W, D, H];
  const planes: Plane[] = [
    { n: [-1, 0, 0], c: 0 }, { n: [1, 0, 0], c: W },
    { n: [0, -1, 0], c: 0 }, { n: [0, 1, 0], c: D },
    { n: [0, 0, -1], c: 0 }, { n: [0, 0, 1], c: H },
  ];
  const center: V = [W / 2, D / 2, H / 2];
  const addPlane = (p: V, q: V, r: V) => {
    let n = norm(cross(sub(q, p), sub(r, p)));
    let c = dot(n, p);
    if (dot(n, center) > c) { n = mul(n, -1); c = -c; }
    planes.push({ n, c });
  };
  for (const cut of (cuts ?? "").split(";").filter(Boolean)) {
    const [kind, a1, a2, a3] = cut.split(":");
    if (kind === "k") {
      const s = a1.split(",").map(Number), d = a2.split(",").map(Number);
      const corner = s.map((si, i) => si * L[i]) as V;
      const pts = [0, 1, 2].map((i) => {
        const p = [...corner] as V;
        p[i] += s[i] ? -d[i] : d[i];
        return p;
      });
      addPlane(pts[0], pts[1], pts[2]);
    } else if (kind === "e") {
      const ax = "xyz".indexOf(a1), s = a2.split(",").map(Number), d = a3.split(",").map(Number);
      const others = [0, 1, 2].filter((i) => i !== ax);
      const base = [0, 0, 0] as V;
      others.forEach((o, k) => { base[o] = s[k] * L[o]; });
      const p0 = [...base] as V, p1 = [...base] as V;
      p0[others[0]] += s[0] ? -d[0] : d[0];
      p1[others[1]] += s[1] ? -d[1] : d[1];
      const p2 = [...p0] as V;
      p2[ax] = L[ax];
      addPlane(p0, p1, p2);
    } else if (kind === "p") {
      const pts = a1.split("/").map((t) => t.split(",").map(Number) as V);
      addPlane(pts[0], pts[1], pts[2]);
    }
  }
  return hullFromPlanes(planes);
}

function prismSpec(sp: string): Prim {
  if (sp.startsWith("c|")) return cutSpec(sp);
  if (/^[pf][xyz][|]/.test(sp)) return coneSpec(sp);   // 例: "hex:y:4,4,1:2"（型:軸:底の寸法:押し出す長さ）
  if (sp.includes("|")) {                // 例: "z|1,0;3,0;4,1;3,2;1,2;0,1|4"（軸|紙の上で見える底の形|長さ）
    const [ax, ps, ln] = sp.split("|");
    return seen(ax, ps.split(";").map((t) => t.split(",").map(Number) as P2), Number(ln));
  }
  const [name, axis, vs, len] = sp.split(":");
  const t = name.endsWith("T"), base = t ? name.slice(0, -1) : name;
  let pts = POLY[base].pts(vs.split(",").map(Number));
  if (t) pts = pts.map(([a, b]) => [b, a] as P2);
  return prismOf(axis, pts, Number(len));
}
/* 1 つの凸の立体を調べる。null＝使えない寸法 */
function prismStats(q: Prim) {
  if (q.planes.some((pl) => Math.abs(dot(pl.n, VIEW)) < 1e-9)) return null;          // 面が真横から見える
  const pv = q.verts.map(proj);
  for (let i = 0; i < pv.length; i++) for (let j = i + 1; j < pv.length; j++)
    if (Math.hypot(pv[i][0] - pv[j][0], pv[i][1] - pv[j][1]) < 1e-9) return null;      // 裏の頂点が手前の頂点に重なる
  const segs = trace([q]);
  if (lastOverlap > 1e-6) return null;
  let on = 0;                                                                         // 頂点が、つながっていない線の途中に乗る
  for (const p of pv) for (const s of segs) {
    const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1];
    if (Math.abs((p[0] - s.a[0]) * dy - (p[1] - s.a[1]) * dx) > 1e-9) continue;
    const t = ((p[0] - s.a[0]) * dx + (p[1] - s.a[1]) * dy) / (dx * dx + dy * dy);
    if (t > 1e-6 && t < 1 - 1e-6) on++;
  }
  const xs = segs.flatMap((s) => [s.a[0], s.b[0]]), ys = segs.flatMap((s) => [s.a[1], s.b[1]]);
  const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
  const D = segs.filter((s) => s.style === "dashed"), S = segs.filter((s) => s.style === "solid");
  let cr = 0;
  for (const d of D) for (const t of segs) {
    if (t === d) continue;
    const dx = d.b[0] - d.a[0], dy = d.b[1] - d.a[1], ex = t.b[0] - t.a[0], ey = t.b[1] - t.a[1];
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9) continue;
    const p = ((t.a[0] - d.a[0]) * ey - (t.a[1] - d.a[1]) * ex) / den, r = ((t.a[0] - d.a[0]) * dy - (t.a[1] - d.a[1]) * dx) / den;
    if (p > 1e-6 && p < 1 - 1e-6 && r > 1e-6 && r < 1 - 1e-6) cr += t.style === "dashed" ? 0.5 : 1;
  }
  return { segs, w, h, solid: S.length, dashed: D.length, cr, on };
}
function psearch(args: string[]) {
  const maxSide = 8;
  for (const a of args) {                       // 例: "hex:y" "tri:z" "octt:x"
    const [name, axis] = a.split(":");
    const t = name.endsWith("T"), T = POLY[t ? name.slice(0, -1) : name];
    const rows: string[] = [];
    const rec = (i: number, v: number[]) => {
      if (i < T.ranges.length) { for (let x = T.ranges[i][0]; x <= T.ranges[i][1]; x++) rec(i + 1, [...v, x]); return; }
      if (T.ok && !T.ok(v)) return;
      for (let len = 1; len <= 6; len++) {
        const sp = `${name}:${axis}:${v.join(",")}:${len}`;
        const st = prismStats(prismSpec(sp));
        if (!st || st.w > maxSide || st.h > maxSide || st.w < 5 || st.h < 5) continue;
        rows.push(`乗り ${st.on}・横切り ${String(st.cr).padStart(2)}・点線 ${st.dashed}・実線 ${st.solid}・${st.w}×${st.h}  ${sp}`);
      }
    };
    rec(0, []);
    rows.sort();
    console.log(`${a}: ${rows.length} 通り`);
    for (const r of rows.slice(0, 10)) console.log("  " + r);
  }
}
/* 組み合わせ: 部品を " & " でつなぎ、部品ごとに "@x,y,z" でずらす。部品どうしは面で接するように置く。
   部品は prismSpec の指定のほか、"b|x0,y0,z0,x1,y1,z1"（箱）・"P|x0,y0,x1,y1,z0,h"（底が長方形の四角錐）・
   "gx|x0,x1,y0,y1,z0,h"（棟が左右の切妻）・"gy|x0,x1,y0,y1,z0,h"（棟が奥行きの切妻） */
function partSpec(sp: string): Prim {
  const [k, v] = sp.split("|");
  const n = (v ?? "").split(",").map(Number);
  if (k === "b") return box(n[0], n[1], n[2], n[3], n[4], n[5]);
  if (k === "P") return pyramid(n[0], n[1], n[2], n[3], n[4], n[5]);
  if (k === "gx") return gableX(n[0], n[1], n[2], n[3], n[4], n[5]);
  if (k === "gy") return gableY(n[0], n[1], n[2], n[3], n[4], n[5]);
  return prismSpec(sp);
}
function specPrims(spIn: string): Prim[] {
  const vm = spIn.match(/^V(-?1),(-?1) /);   // 見る向き。省くと右・上
  setView(vm ? Number(vm[1]) : 1, vm ? Number(vm[2]) : 1);
  const sp = vm ? spIn.slice(vm[0].length) : spIn;
  return sp.split(" & ").map((part) => {
    const [s, off] = part.split("@");
    const q = partSpec(s.trim());
    if (!off) return q;
    const o = off.split(",").map(Number) as V;
    return prim(q.verts.map((p) => add(p, o)), q.faces);
  });
}
/* 1 部品なら prismStats、組み合わせなら「点線が実線に重ならない」だけを見る */
function specOk(sp: string): boolean {
  const ps = specPrims(sp);
  if (ps.length === 1) return !!prismStats(ps[0]);
  trace(ps);
  return lastOverlap <= 1e-6;
}
async function ppreview(outDir: string, specsIn: string[]) {
  const solidOnly = specsIn[0] === "solid";       // 先頭に solid を付けると、見える辺だけで並べる
  const specs = solidOnly ? specsIn.slice(1) : specsIn;
  const pane = 300, cols = 4;
  const cellsSvg: string[] = [];
  specs.forEach((sp, i) => {
    const B0 = toBoardRect(trace(specPrims(sp)).filter((q) => !solidOnly || q.style === "solid"), 1);
    const B = B0;
    const da = B.edges.filter((e) => e.style === "dashed").length;
    const ps = specPrims(sp);
    const st = ps.length === 1 ? prismStats(ps[0]) : null;
    console.log(sp, st ? `乗り ${st.on}・横切り ${st.cr}・点線 ${st.dashed}・実線 ${st.solid}・${st.w}×${st.h}` : ps.length > 1 ? `組み合わせ・${specOk(sp) ? "OK" : "点線が実線に重なる"}・線 ${B.edges.length}` : "NG", `・D ${(() => { const m = computeSolidMetrics(B.edges); return (baseDifficulty(m) + 3 * (m.hiddenLines ?? 0)).toFixed(1); })()}・盤面 ${B.cols}×${B.rows}`);
    const x = (i % cols) * (pane + 20) + 10, y = Math.floor(i / cols) * (pane + 44) + 10;
    const k = pane / (Math.max(11, B.cols, B.rows) * 9.5);   // 大きい盤面は縮めて枠に収める
    cellsSvg.push(`<text x="${x}" y="${y + 18}" font-family="sans-serif" font-size="15">${i + 1}. ${sp.replace(/&/g, "&amp;")} 点線${da}</text><g transform="translate(${x + pane / 2},${y + 26 + pane / 2}) scale(${k})">${fixedPane(0, 0, 9.5, B.cols, B.rows, B.edges)}</g>`);
  });
  const W = cols * (pane + 20) + 10, H = Math.ceil(specs.length / cols) * (pane + 44) + 10;
  await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#fff"/>${cellsSvg.join("")}</svg>`)).png().toFile(path.join(outDir, "prism-preview.png"));
}

/* 応用 Vol.1「角柱」: 3 問×4 組（三角柱・五角柱・六角柱・八角柱）。全問、見えない辺を点線で出し、点線ごと写す。例題なし。
   組の中は向きを変える: 立てて かどを手前に → 立てて 面を手前に → 底を正面に、が基本。
   立てた角柱の底は、紙の上で見せたい形から逆算する（seen）。点線を出すので、底の頂点の左右位置は
   すべてずらす（そろうと、裏のたての辺が手前のたての辺に重なって点線が消える）。 */
const PRISM1: { theme: string; label: string; spec: string }[] = [
  { theme: "三角柱", label: "立てた 三角柱（かどが 手前）", spec: "z|2,0;4,2;0,2|4" },
  { theme: "三角柱", label: "三角を 正面に むけた 三角柱", spec: "tri:y:4,3:3" },
  { theme: "三角柱", label: "ねかせた 三角柱（テントの かたち）", spec: "tri:x:2,3:4" },
  { theme: "五角柱", label: "立てた 五角柱（かどが 手前）", spec: "z|2,0;4,1;3,2;1,2;0,1|4" },
  { theme: "五角柱", label: "立てた 五角柱（面が 手前）", spec: "z|1,0;3,0;4,1;2,2;0,1|4" },
  { theme: "五角柱", label: "五角形を 正面に むけた 五角柱（いえの かたち）", spec: "pent:y:4,2,1:3" },
  { theme: "六角柱", label: "立てた 六角柱（かどが 手前）", spec: "z|0,1;4,0;7,1;6,2;3,3;1,2|4" },
  { theme: "六角柱", label: "立てた 六角柱（面が 手前）", spec: "z|1,0;3,0;5,1;4,2;2,2;0,1|4" },
  { theme: "六角柱", label: "六角形を 正面に むけた 六角柱", spec: "hex:y:4,4,1:3" },
  { theme: "八角柱", label: "立てた 八角柱", spec: "z|2,0;4,0;6,1;7,2;5,3;3,3;1,2;0,1|6" },
  { theme: "八角柱", label: "ひらたい 八角柱", spec: "z|2,0;4,0;6,1;7,2;5,3;3,3;1,2;0,1|1" },
  { theme: "八角柱", label: "八角形を 正面に むけた 八角柱", spec: "oct:y:6,6,2,1:3" },
];
/* 応用 Vol.2「角錐」: 3 問×4 組（三角錐・四角錐・五角錐と六角錐・上を切った錐）。全問点線つき・例題なし。
   組の中は、面を手前 → かどを手前 → 逆さ、で変える。ねかせた錐（底が正面・頂点が奥）は読めないので使わない。
   錐台の上の面は、底を頂点の足へ半分だけ寄せた形。底の頂点と頂点の足の座標の偶奇をそろえると、上の面も点に乗る。
   四角の底は、まん中に頂点を置くと偶奇が合わない。頂点の足を奥の辺のまん中に置く。 */
const PYRAMID1: typeof PRISM1 = [
  { theme: "三角錐", label: "三角錐（面が 手前）", spec: "pz|0,0;4,0;3,2|2,1|4" },
  { theme: "三角錐", label: "三角錐（かどが 手前）", spec: "pz|2,0;5,2;0,2|2,1|4" },
  { theme: "三角錐", label: "さかさの 三角錐", spec: "pz|0,0;4,0;3,2|2,1|-4" },
  { theme: "四角錐", label: "四角錐（面が 手前）", spec: "pz|0,0;4,0;6,2;2,2|3,1|4" },
  { theme: "四角錐", label: "四角錐（かどが 手前）", spec: "pz|2,0;6,1;4,2;0,1|3,1|4" },
  { theme: "四角錐", label: "さかさの 四角錐", spec: "pz|0,0;4,0;6,2;2,2|3,1|-4" },
  { theme: "五角錐・六角錐", label: "五角錐", spec: "pz|2,0;4,1;3,2;1,2;0,1|2,1|4" },
  { theme: "五角錐・六角錐", label: "六角錐", spec: "pz|2,0;4,0;6,1;4,2;2,2;0,1|3,1|4" },
  { theme: "五角錐・六角錐", label: "さかさの 六角錐", spec: "pz|2,0;4,0;6,1;4,2;2,2;0,1|3,1|-4" },
  { theme: "上を 切った 錐", label: "上を 切った 四角錐", spec: "fz|0,0;6,0;8,2;2,2|4,2|3" },
  { theme: "上を 切った 錐", label: "上を 切った 五角錐", spec: "fz|4,0;8,2;6,4;2,4;0,2|4,2|4" },
  { theme: "上を 切った 錐", label: "さかさの 上を 切った 六角錐", spec: "fz|2,0;6,0;8,2;6,4;2,4;0,2|4,2|-4" },
];
/* 応用 Vol.3「ななめに切り取る」: 立方体（正面 6×6・奥行き 3）を平面で切る。3 問×4 組。全問点線つき・例題なし。
   組 1 は見える角、組 2 は見える辺、組 3 は見えない角と辺（点線の形が変わる）、組 4 は大きく切る・2 か所。
   切り込みは奥行き方向 1〜2、幅と高さ方向 2 前後。奥行きと同じ 3 にすると、裏の辺が手前の辺に重なる。
   右おく上の角は、切り口がほぼ真横を向いて読めないので使わない。 */
const CUT1: typeof PRISM1 = [
  { theme: "角を 1つ おとす", label: "右てまえ上の 角を おとす", spec: "c|6,3,6|k:1,0,1:2,1,2" },
  { theme: "角を 1つ おとす", label: "左てまえ上の 角を おとす", spec: "c|6,3,6|k:0,0,1:2,1,2" },
  { theme: "角を 1つ おとす", label: "右てまえ下の 角を おとす", spec: "c|6,3,6|k:1,0,0:2,1,2" },
  { theme: "辺を おとす", label: "てまえ上の 辺を おとす", spec: "c|6,3,6|e:x:0,1:1,2" },
  { theme: "辺を おとす", label: "右上の 辺を おとす", spec: "c|6,3,6|e:y:1,1:2,2" },
  { theme: "辺を おとす", label: "右てまえの たての 辺を おとす", spec: "c|6,3,6|e:z:1,0:2,1" },
  { theme: "見えない ところを おとす", label: "見えない 角を おとす", spec: "c|6,3,6|k:0,1,0:2,1,2" },
  { theme: "見えない ところを おとす", label: "おく下の 辺を おとす", spec: "c|6,3,6|e:x:1,0:1,2" },
  { theme: "見えない ところを おとす", label: "左おくの たての 辺を おとす", spec: "c|6,3,6|e:z:0,1:2,1" },
  { theme: "大きく・2か所", label: "坂の かたちに 切る", spec: "c|6,3,6|e:x:0,1:2,6" },
  { theme: "大きく・2か所", label: "上の 角を 2つ おとす", spec: "c|6,3,6|k:1,0,1:2,1,2;k:0,0,1:2,1,2" },
  { theme: "大きく・2か所", label: "見える 角と 見えない 角を おとす", spec: "c|6,3,6|k:1,0,1:2,1,2;k:0,1,0:2,1,2" },
];
/* 発展 Vol.1「組み合わせ」: 箱・柱・錐を面で接して組む。3 問×4 組。写すだけ・点線なし（計画書どおり。
   出っぱりのある形は隠れ辺が入り組むので出さない）。
   部品の面が同じ平面に並ぶと、そこの線は消える（台の上の六角柱は、台を一回り大きくする）。
   面を手前にした三角柱＋三角錐は、点線を消すと六角形にしか見えないので使わない。
   坂（直角三角形の柱）を箱と同じ正面にそろえると、境目の線が消えて 1 つの柱に見える。坂は一段奥か手前へずらす。 */
const HEXP = "2,0;4,0;6,1;4,2;2,2;0,1";
const COMBO1: typeof PRISM1 = [
  { theme: "柱に 錐を のせる", label: "四角柱に 四角錐", spec: "b|0,0,0,4,2,6 & P|0,0,4,2,6,3" },
  { theme: "柱に 錐を のせる", label: "五角柱に 五角錐", spec: "z|2,0;4,1;3,2;1,2;0,1|5 & pz|2,0;4,1;3,2;1,2;0,1|2,1|3@0,0,5" },
  { theme: "柱に 錐を のせる", label: "六角柱に 六角錐（えんぴつ）", spec: `z|${HEXP}|6 & pz|${HEXP}|3,1|3@0,0,6` },
  { theme: "箱に 三角柱を つける", label: "箱の 上に 三角柱（やね）", spec: "b|0,0,0,6,3,3 & gy|1,5,0,3,3,3" },
  { theme: "箱に 三角柱を つける", label: "箱の 横に 坂", spec: "b|0,0,0,3,3,4 & rtriL:y:4,4:2@3,1,0" },
  { theme: "箱に 三角柱を つける", label: "箱の 前に 坂", spec: "b|0,0,0,4,3,3 & rtriR:x:2,3:2@1,-2,0" },
  { theme: "箱に 錐を のせる", label: "箱の 上に 四角錐", spec: "b|0,0,0,6,2,3 & P|0,0,6,2,3,3" },
  { theme: "箱に 錐を のせる", label: "箱の 上に 四角錐を 2つ", spec: "b|0,0,0,8,2,2 & P|0,0,4,2,2,3 & P|4,0,8,2,2,3" },
  { theme: "箱に 錐を のせる", label: "高い 柱と ひくい 柱に 四角錐", spec: "b|0,0,0,6,2,4 & P|0,0,6,2,4,3 & b|6,0,0,8,2,2 & P|6,0,8,2,2,2" },
  { theme: "3つ いじょう", label: "台の 上に 箱と 四角錐", spec: "b|0,0,0,6,4,2 & b|1,1,2,5,3,5 & P|1,1,5,3,5,3" },
  { theme: "3つ いじょう", label: "台の 上に 六角柱と 六角錐", spec: `b|-1,-1,0,5,3,1 & z|${HEXP}|5@0,0,1 & pz|${HEXP}|3,1|3@0,0,6` },
  { theme: "3つ いじょう", label: "とがった 柱の 横に 箱", spec: "b|0,0,0,4,2,6 & P|0,0,4,2,6,3 & b|4,0,0,8,2,2" },
];
/* 発展 Vol.2「建物」: 3 問×4 組（家／家に足す／塔と門／大きい建物）。写すだけ・点線なし。
   屋根は棟が奥行き方向の切妻（gy）か四角錐。棟が左右に走る切妻（gx）は、箱の上がななめに削れただけに見えるので使わない。
   屋根の傾きは 3/2（幅 4・高さ 3）か 1/2。えんとつは屋根に刺さず、壁の横に立てる（刺さった部分の線が出ない）。
   「台の上に箱と四角錐」は発展 Vol.1 とかぶるので使わない。
   家と塔は、塔を家の左手前に置く。右手前に置くと、右上へのびる屋根の奥を塔が隠す。 */
const HOUSE = "b|0,0,0,4,4,3 & gy|0,4,0,4,3,3";
const BUILD1: typeof PRISM1 = [
  { theme: "家", label: "切妻やねの 家", spec: HOUSE },
  { theme: "家", label: "四角錐の やねの 家", spec: "b|0,0,0,4,2,3 & P|0,0,4,2,3,2" },
  { theme: "家", label: "かたむいた やねの 家", spec: "b|0,0,0,6,4,3 & rtriR:x:4,2:6@0,0,3" },
  { theme: "家に 足す", label: "えんとつの ある 家", spec: `${HOUSE} & b|4,1,0,5,2,6` },
  { theme: "家に 足す", label: "ものおきの ある 家", spec: `${HOUSE} & b|4,0,0,6,4,2` },
  { theme: "家に 足す", label: "げんかんの ある 家", spec: `${HOUSE} & b|0,-2,0,4,0,2 & gy|0,4,-2,0,2,1` },
  { theme: "塔と 門", label: "とんがり やねの 塔", spec: "b|0,0,0,4,2,7 & P|0,0,4,2,7,3" },
  { theme: "塔と 門", label: "門", spec: "b|0,0,0,1,2,4 & b|5,0,0,6,2,4 & b|0,0,4,6,2,5" },
  { theme: "塔と 門", label: "ふたつの 塔と はし", spec: "b|0,0,0,4,2,6 & P|0,0,4,2,6,2 & b|4,0,3,6,2,4 & b|6,0,0,10,2,6 & P|6,0,10,2,6,2" },
  { theme: "大きい 建物", label: "家と 塔", spec: `${HOUSE} & b|-4,0,0,0,2,7 & P|-4,0,0,2,7,3` },
  { theme: "大きい 建物", label: "門の ある 館と 塔", spec: "b|0,0,0,1,4,2 & b|3,0,0,4,4,2 & b|0,0,2,4,4,3 & gy|0,4,0,4,3,1 & b|4,1,2,5,3,3 & b|5,1,0,9,3,7 & P|5,1,9,3,7,3" },
  { theme: "大きい 建物", label: "だんだんの 塔", spec: "b|0,0,0,8,4,2 & b|1,1,2,7,3,4 & b|2,1,4,6,3,6 & P|2,1,6,3,6,2" },
];
/* 発展 Vol.3「向きを変えて見る」: 3 問×4 組。写すだけ・点線なし。
   見る向きは 2 つに絞る: 左から（奥行きが左上・"V-1,1 "）と、下から見上げる（奥行きが右下・"V1,-1 "）。組の中で向きを混ぜない。
   形は前の巻の重いほう（積み木 8 こ・えんぴつ・角を 3 つ落とした立方体・建物）を使う。
   発展の 3 巻目なので、D は建物の巻（中央 44.5）より上に置く（オーナー「発展にしては楽すぎる。難易度も他と比べてバランスを」）。
   同じ形を巻の中で 2 回使わない。 */
const VIEW1: typeof PRISM1 = [
  { theme: "左から 見る", label: "6こ ならべて、おくの 左と右の 上に 1こずつ", spec: "V-1,1 b|0,0,0,6,2,2 & b|0,1,2,2,2,4 & b|4,1,2,6,2,4" },
  { theme: "左から 見る", label: "えんぴつ", spec: `V-1,1 z|${HEXP}|6 & pz|${HEXP}|3,1|3@0,0,6` },
  { theme: "左から 見る", label: "角を 3つ おとした 立方体", spec: "V-1,1 c|6,3,6|k:0,0,1:2,1,2;k:1,0,1:2,1,2;k:0,0,0:2,1,2" },
  { theme: "左から 見る 建物", label: "だんだんの 塔", spec: "V-1,1 b|0,0,0,8,4,2 & b|1,1,2,7,3,4 & b|2,1,4,6,3,6 & P|2,1,6,3,6,2" },
  { theme: "左から 見る 建物", label: "家と 塔", spec: `V-1,1 ${HOUSE} & b|4,0,0,8,2,7 & P|4,0,8,2,7,3` },
  { theme: "左から 見る 建物", label: "門の ある 館と 塔", spec: "V-1,1 b|0,0,0,1,4,2 & b|3,0,0,4,4,2 & b|0,0,2,4,4,3 & gy|0,4,0,4,3,1 & b|4,1,2,5,3,3 & b|5,1,0,9,3,7 & P|5,1,9,3,7,3" },
  { theme: "下から 見上げる", label: "やねの ある 門", spec: "V1,-1 b|0,0,0,1,2,4 & b|5,0,0,6,2,4 & b|0,0,4,6,2,5 & P|0,0,6,2,5,2" },
  { theme: "下から 見上げる", label: "下の 角を 3つ おとした 立方体", spec: "V1,-1 c|6,3,6|k:1,0,0:2,1,2;k:0,0,0:2,1,2;k:1,1,0:2,1,2" },
  { theme: "下から 見上げる", label: "テーブル", spec: "V1,-1 b|0,0,3,6,4,4 & b|0,0,0,1,1,3 & b|5,0,0,6,1,3 & b|0,3,0,1,4,3 & b|5,3,0,6,4,3" },
  { theme: "下から 見上げる 建物", label: "げんかんの ある 家", spec: `V1,-1 ${HOUSE} & b|0,-2,0,4,0,2 & gy|0,4,-2,0,2,1` },
  { theme: "下から 見上げる 建物", label: "ふたつの 塔と はし", spec: "V1,-1 b|0,0,0,4,2,6 & P|0,0,4,2,6,2 & b|4,0,3,6,2,4 & b|6,0,0,10,2,6 & P|6,0,10,2,6,2" },
  { theme: "下から 見上げる 建物", label: "台の 上に 六角柱と 六角錐", spec: `V1,-1 b|-1,-1,0,5,3,1 & z|${HEXP}|4@0,0,1 & pz|${HEXP}|3,1|3@0,0,5` },
];
/* 発展 Vol.4「総合」: ここまでの形（積み木・切った立方体・柱・錐・建物）を 1 つの図にまとめる。3 問×4 組。写すだけ・点線なし。
   向きは組ごとにそろえる: 右上から 2 組・左から 1 組・下から見上げる 1 組。同じ形は巻の中で 2 回使わない。
   D は発展 Vol.3（中央 47.9）より上に置き、組の中は D の低い順。盤面は 15 マスまで（点の間隔 7.4mm）。
   奥行きを 4 から 3 に、屋根の高さを 3 から 1 に詰めて盤面を収める。四角錐の底の幅は偶数にする（奇数だと頂点が点の間に落ちる）。 */
const TABLE = "b|0,0,3,6,4,4 & b|0,0,0,1,1,3 & b|5,0,0,6,1,3 & b|0,3,0,1,4,3 & b|5,3,0,6,4,3";
const SOGO1: typeof PRISM1 = [
  { theme: "形を 組む", label: "だんだんの 上に 四角錐", spec: "b|0,0,0,8,3,2 & b|1,0,2,7,3,4 & b|2,0,4,6,3,6 & P|2,0,6,2,6,2" },
  { theme: "形を 組む", label: "角を 5つ おとした 立方体", spec: "c|6,4,6|k:1,0,1:2,1,2;k:0,0,1:2,1,2;k:1,1,1:2,1,2;k:0,1,1:2,1,2;k:1,0,0:2,1,2" },
  { theme: "形を 組む", label: "テーブルの 上に えんぴつ", spec: `${TABLE} & z|${HEXP}|4@1,1,4 & pz|${HEXP}|3,1|2@1,1,8` },
  { theme: "建物", label: "門の おくに 家", spec: "b|0,0,0,1,1,4 & b|5,0,0,6,1,4 & b|0,0,4,6,1,5 & b|1,2,0,5,5,3 & gy|1,5,2,5,3,3" },
  { theme: "建物", label: "だんだんの 塔の 前に 門", spec: "b|0,2,0,8,5,2 & b|1,3,2,7,5,4 & b|2,3,4,6,5,6 & P|2,3,6,5,6,2 & b|2,0,0,3,2,3 & b|5,0,0,6,2,3 & b|2,0,3,6,2,4" },
  { theme: "建物", label: "家 ふたつと えんとつ（まちなみ）", spec: "b|0,0,0,4,3,3 & gy|0,4,0,3,3,3 & b|4,0,0,8,3,2 & gy|4,8,0,3,2,1 & b|-1,1,0,0,2,6" },
  { theme: "左から 見る", label: "かいだんの 上に 家", spec: "V-1,1 b|0,0,0,8,4,2 & b|2,0,2,8,4,4 & b|4,0,4,8,4,6 & gy|4,8,0,4,6,1" },
  { theme: "左から 見る", label: "門の 上に 家", spec: "V-1,1 b|0,0,0,2,3,3 & b|4,0,0,6,3,3 & b|0,0,3,6,3,4 & b|1,0,4,5,3,6 & gy|1,5,0,3,6,3" },
  { theme: "左から 見る", label: "台の 上に 家と 塔", spec: "V-1,1 b|0,0,0,9,3,1 & b|1,0,1,5,3,4 & gy|1,5,0,3,4,3 & b|5,0,1,9,2,6 & P|5,0,9,2,6,2" },
  { theme: "下から 見上げる", label: "やねの ある 大きい 門", spec: "V1,-1 b|0,0,0,2,2,6 & b|6,0,0,8,2,6 & b|0,0,6,8,2,7 & b|2,0,3,6,2,4 & P|0,0,8,2,7,2" },
  { theme: "下から 見上げる", label: "テーブルの 上に 塔", spec: "V1,-1 b|0,0,4,8,4,5 & b|0,0,0,1,1,4 & b|7,0,0,8,1,4 & b|0,3,0,1,4,4 & b|7,3,0,8,4,4 & b|2,1,5,6,3,7 & P|2,1,6,3,7,2" },
  { theme: "下から 見上げる", label: "はしの 上に 家", spec: "V1,-1 b|0,1,0,1,3,3 & b|7,1,0,8,3,3 & b|0,0,3,8,4,4 & b|2,0,4,6,4,6 & gy|2,6,0,4,6,3" },
];
async function polyVolume(outDir: string, LIST: typeof PRISM1, prefix: string, hidden = true) {
  const items = LIST.map((q) => {
    const st = hidden ? specOk(q.spec) : true;   // 点線を出さない巻では、点線の重なりは見ない
    const B = toBoardRect(trace(specPrims(q.spec)).filter((s) => hidden || s.style === "solid"), 1);
    // 線の端が、つながっていない見える線の途中に乗る数（0 でなければ読みにくい）
    const pts = B.edges.flatMap((e) => [e.a, e.b]);
    let on = 0;
    const seenPt = new Set<string>();
    for (const p of pts) {
      const key = `${p.c},${p.r}`;
      if (seenPt.has(key)) continue;
      seenPt.add(key);
      for (const e of B.edges) {
        const dx = e.b.c - e.a.c, dy = e.b.r - e.a.r;
        if (Math.abs((p.c - e.a.c) * dy - (p.r - e.a.r) * dx) > 1e-9) continue;
        const t = ((p.c - e.a.c) * dx + (p.r - e.a.r) * dy) / (dx * dx + dy * dy);
        if (t > 1e-6 && t < 1 - 1e-6) on++;
      }
    }
    return { ...q, B, on, ok: !!st };
  });
  const step = Math.min(13, 104 / (Math.max(...items.flatMap((q) => [q.B.cols, q.B.rows])) - 1));
  console.log(`点の間隔 ${step.toFixed(1)}mm`);
  const tw = 380, th = Math.round(tw * A4.h / A4.w);
  const bufs: Buffer[] = [], data: unknown[] = [];
  for (let i = 0; i < items.length; i++) {
    const q = items[i];
    const m = computeSolidMetrics(q.B.edges);
    console.log(`${String(i + 1).padStart(2)} [${q.theme}] ${q.label}: 実線 ${q.B.edges.length - (m.hiddenLines ?? 0)}・点線 ${m.hiddenLines ?? 0}・D ${(baseDifficulty(m) + 3 * (m.hiddenLines ?? 0)).toFixed(1)}${q.ok ? "" : "・NG（約束に反する寸法）"}・盤面 ${q.B.cols}×${q.B.rows}${q.on ? `・線の途中に乗る端 ${q.on}` : ""}`);
    const buf = await sharp(Buffer.from(copyPage(i + 1, items.length, q.B, q.B.edges, hidden ? `${q.theme}。点線は、うしろに かくれて 見えない 辺` : q.theme, step))).png().toBuffer();
    await fs.writeFile(path.join(outDir, `${prefix}-${String(i + 1).padStart(2, "0")}.png`), buf);
    bufs.push(await sharp(buf).resize({ width: tw }).png().toBuffer());
    data.push({ no: i + 1, theme: q.theme, label: q.label, spec: q.spec, grid: { type: "solid", cols: q.B.cols, rows: q.B.rows }, solidEdges: q.B.edges });
  }
  for (const [name, idx] of [["a", [0, 1, 2, 3, 4, 5]], ["b", [6, 7, 8, 9, 10, 11]]] as const) {
    await sharp({ create: { width: 3 * (tw + 8) + 8, height: 2 * (th + 8) + 8, channels: 3, background: "#cfcac0" } })
      .composite(idx.map((p, i) => ({ input: bufs[p], left: 8 + (i % 3) * (tw + 8), top: 8 + Math.floor(i / 3) * (th + 8) })))
      .png().toFile(path.join(outDir, `${prefix}-overview-${name}.png`));
  }
  await fs.writeFile(path.join(outDir, `${prefix}-problems.json`), JSON.stringify(data, null, 2) + "\n");
}

/* 切り方の寸法の総当たり: 指定の中の A〜F を 1〜6 で埋め、約束（重ならない・つぶれない・頂点が線の途中に乗らない）を満たすものを列挙 */
function csearch(tpls: string[]) {
  for (const tpl of tpls) {
    const letters = [...new Set(tpl.match(/[A-F]/g) ?? [])];
    const rows: string[] = [];
    const rec = (i: number, sp: string) => {
      if (i === letters.length) {
        let st: ReturnType<typeof prismStats> = null;
        try { st = prismStats(prismSpec(sp)); } catch { return; }
        if (!st || st.on) return;
        rows.push(`点線 ${st.dashed}・横切り ${String(st.cr).padStart(3)}・実線 ${String(st.solid).padStart(2)}  ${sp}`);
        return;
      }
      for (let v = 1; v <= 6; v++) rec(i + 1, sp.split(letters[i]).join(String(v)));
    };
    rec(0, tpl);
    console.log(`${tpl}: ${rows.length} 通り`);
    for (const r of rows.slice(0, 40)) console.log("  " + r);
  }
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
  if (only.includes("prism")) { await polyVolume(outDir, PRISM1, "prism1"); return; }
  if (only.includes("sogo")) { await polyVolume(outDir, SOGO1, "sogo1", false); return; }
  if (only.includes("view")) { await polyVolume(outDir, VIEW1, "view1", false); return; }
  if (only.includes("build")) { await polyVolume(outDir, BUILD1, "build1", false); return; }
  if (only.includes("combo")) { await polyVolume(outDir, COMBO1, "combo1", false); return; }
  if (only.includes("cut")) { await polyVolume(outDir, CUT1, "cut1"); return; }
  if (only.includes("pyramid")) { await polyVolume(outDir, PYRAMID1, "pyramid1"); return; }
  if (only[0] === "csearch") { csearch(only.slice(1)); return; }
  if (only[0] === "psearch") { psearch(only.slice(1)); return; }
  if (only[0] === "ppreview") { await ppreview(outDir, only.slice(1)); return; }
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
