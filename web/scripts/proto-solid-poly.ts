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
   既定は右・上（奥行きが右上 45°）。問題ごとに切り替えられる（specPrims の先頭の "V-1,1 " など）。今の 9 巻は全部、既定の向き */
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

/* A・B＝線の両端の立体の座標、Ao・Bo＝その端が部品の頂点か（false＝ほかの線や面で切られた点）、
   srcs＝この線になった立体の辺（同じ直線に乗る辺は同じ名前）。lint が「別の物の辺が重なる」を見分けるのに使う */
type Seg2 = { a: [number, number]; b: [number, number]; style: "solid" | "dashed"; A?: V; B?: V; Ao?: boolean; Bo?: boolean; srcs?: string[] };
/* 立体の直線の名前: 向き（符号をそろえる）と、原点にいちばん近い点 */
function lineKey(p: V, q: V): string {
  let u = norm(sub(q, p));
  const s = Math.abs(u[0]) > 1e-9 ? Math.sign(u[0]) : Math.abs(u[1]) > 1e-9 ? Math.sign(u[1]) : Math.sign(u[2]);
  u = mul(u, s);
  const c = sub(p, mul(u, dot(p, u)));
  return [...u, ...c].map((x) => Math.round(x * 1e5) / 1e5 + 0).join(",");
}

function trace(prims: Prim[], joints = false): Seg2[] {
  const E: { a: V; b: V }[] = prims.flatMap((q) => q.edges.map(([i, j]) => ({ a: q.verts[i], b: q.verts[j] })));
  const pieces: Seg2[] = [];
  for (const e of E) {
    const d = sub(e.b, e.a);
    const src = lineKey(e.a, e.b);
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
      const P0 = add(e.a, mul(d, ts[i])), P1 = add(e.a, mul(d, ts[i + 1]));
      pieces.push({
        a: proj(P0), b: proj(P1),
        style: isHidden(prims, m) ? "dashed" : "solid",
        A: P0, B: P1, Ao: ts[i] < 1e-9, Bo: ts[i + 1] > 1 - 1e-9, srcs: [src],
      });
    }
  }
  return mergeLines(pieces);
}

/* 同一直線上の線分をまとめる。実線と点線が重なれば実線を残す。
   重なって消えた点線の長さを lastOverlap に残す（0 でなければ、裏の辺が手前の辺に重なる寸法） */
let lastOverlap = 0;
function mergeLines(pieces: Seg2[]): Seg2[] {
  type Pc = { p: number; q: number; A?: V; B?: V; Ao?: boolean; Bo?: boolean; src?: string };
  type Line = { dir: [number, number]; base: [number, number]; solid: [number, number][]; dashed: [number, number][]; pcs: { solid: Pc[]; dashed: Pc[] } };
  const lines = new Map<string, Line>();
  const R = (x: number) => Math.round(x * 1e6) / 1e6;
  for (const s of pieces) {
    let dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1];
    const l = Math.hypot(dx, dy); dx /= l; dy /= l;
    if (dx < -1e-9 || (Math.abs(dx) < 1e-9 && dy < 0)) { dx = -dx; dy = -dy; }
    const off = s.a[0] * dy - s.a[1] * dx;
    const key = `${R(dx)},${R(dy)},${R(off)}`;
    if (!lines.has(key)) lines.set(key, { dir: [dx, dy], base: [off * dy, -off * dx], solid: [], dashed: [], pcs: { solid: [], dashed: [] } });
    const L = lines.get(key)!;
    const p = s.a[0] * dx + s.a[1] * dy, q = s.b[0] * dx + s.b[1] * dy;
    L[s.style].push([Math.min(p, q), Math.max(p, q)]);
    L.pcs[s.style].push(p <= q
      ? { p, q, A: s.A, B: s.B, Ao: s.Ao, Bo: s.Bo, src: s.srcs?.[0] }
      : { p: q, q: p, A: s.B, B: s.A, Ao: s.Bo, Bo: s.Ao, src: s.srcs?.[0] });
  }
  /* まとめた線の端の立体の座標。端で始まる（終わる）部品の辺があればその頂点、なければ覆う辺の途中を内分する */
  const end3 = (pcs: Pc[], t: number, start: boolean): { X?: V; o: boolean } => {
    const hit = pcs.find((c) => Math.abs((start ? c.p : c.q) - t) < 1e-7);
    if (hit) return start ? { X: hit.A, o: !!hit.Ao } : { X: hit.B, o: !!hit.Bo };
    const cov = pcs.find((c) => c.p <= t + 1e-7 && c.q >= t - 1e-7 && c.q - c.p > 1e-9);
    if (!cov || !cov.A || !cov.B) return { o: false };
    return { X: add(cov.A, mul(sub(cov.B, cov.A), (t - cov.p) / (cov.q - cov.p))), o: false };
  };
  const meta = (pcs: Pc[], a: number, b: number) => {
    const s = end3(pcs, a, true), e = end3(pcs, b, false);
    const srcs = [...new Set(pcs.filter((c) => c.p < b - 1e-7 && c.q > a + 1e-7 && c.src).map((c) => c.src!))];
    return { A: s.X, B: e.X, Ao: s.o, Bo: e.o, srcs };
  };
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
    for (const [a, b] of S) out.push({ a: at(a), b: at(b), style: "solid", ...meta(L.pcs.solid, a, b) });
    for (const [a, b] of Dv) out.push({ a: at(a), b: at(b), style: "dashed", ...meta(L.pcs.dashed, a, b) });
  }
  return out;
}

/* 図の検査。巻を出す前と寸法の総当たり（xsearch）で必ず通す。描く線（点線を出さない巻は実線だけ）について見る:
   1. 線の端が点に乗らない（斜めの輪郭がほかの線を横切ると、かくれて切れた線の端が点の間に落ちる）
   2. 別の立体の辺が、紙の上で一直線につながる・重なる（箱の辺と屋根の棟が 1 本になる、錐の辺が箱の奥の辺に重なる）
   3. ほぼ重なる: 開きが LINT.angle 度未満の 2 本が近い／平行な 2 本が LINT.parallel マスより近い
   4. 線の端が、つながっていない線から LINT.point マス以内にある
   5. 別の物の角が紙の上で重なる・角がほかの線の上に落ちる（うしろの線がかくれて切れた端＝T 字は除く）
   返り値は見つかった問題。空なら合格 */
const LINT = { angle: 10, near: 0.5, parallel: 0.35, point: 0.25 };
function lint(all: Seg2[], hidden: boolean): string[] {
  type P = [number, number];
  const segs = all.filter((s) => hidden || s.style === "solid");
  const out: string[] = [];
  const isInt = (x: number) => Math.abs(x - Math.round(x)) < 1e-6;
  const off = segs.filter((s) => ![s.a[0], s.a[1], s.b[0], s.b[1]].every(isInt)).length;
  if (off) out.push(`端が点に乗らない ${off}本`);
  const subP = (p: P, q: P): P => [p[0] - q[0], p[1] - q[1]];
  const crs = (p: P, q: P) => p[0] * q[1] - p[1] * q[0];
  const dt = (p: P, q: P) => p[0] * q[0] + p[1] * q[1];
  const len = (p: P) => Math.hypot(p[0], p[1]);
  const ptSeg = (p: P, s: Seg2) => {             // 点から線分への距離と、線分の上の位置 t（0..1）
    const d = subP(s.b, s.a);
    const t = Math.max(0, Math.min(1, dt(subP(p, s.a), d) / dt(d, d)));
    return { dist: len(subP(p, [s.a[0] + d[0] * t, s.a[1] + d[1] * t])), t };
  };
  const segDist = (s: Seg2, u: Seg2) => {
    const d1 = subP(s.b, s.a), d2 = subP(u.b, u.a), den = crs(d1, d2);
    if (Math.abs(den) > 1e-12) {
      const w = subP(u.a, s.a), t = crs(w, d2) / den, v = crs(w, d1) / den;
      if (t >= -1e-9 && t <= 1 + 1e-9 && v >= -1e-9 && v <= 1 + 1e-9) return 0;
    }
    return Math.min(ptSeg(s.a, u).dist, ptSeg(s.b, u).dist, ptSeg(u.a, s).dist, ptSeg(u.b, s).dist);
  };
  const same3 = (X?: V, Y?: V) => !!X && !!Y && Math.hypot(...sub(X, Y)) < 1e-5;
  const at3 = (s: Seg2, t: number): V | undefined => (s.A && s.B ? add(s.A, mul(sub(s.B, s.A), t)) : undefined);
  const fx = (x: number) => String(Math.round(x * 100) / 100);
  const nm = (s: Seg2) => `(${s.a.map(fx).join(",")})-(${s.b.map(fx).join(",")})`;
  const flags = new Set<string>();
  for (const s of segs) if ((s.srcs?.length ?? 0) > 1) flags.add(`別の辺が一直線 ${nm(s)}`);
  for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) {
    const s = segs[i], u = segs[j];
    const d1 = subP(s.b, s.a), d2 = subP(u.b, u.a);
    const ang = (Math.asin(Math.min(1, Math.abs(crs(d1, d2)) / (len(d1) * len(d2)))) * 180) / Math.PI;
    if (ang < 1e-3) {
      const gap = Math.abs(crs(d1, subP(u.a, s.a))) / len(d1);
      const e: P = [d1[0] / len(d1), d1[1] / len(d1)];
      const ps = [dt(s.a, e), dt(s.b, e)].sort((x, y) => x - y), pu = [dt(u.a, e), dt(u.b, e)].sort((x, y) => x - y);
      const ov = Math.min(ps[1], pu[1]) - Math.max(ps[0], pu[0]);   // 向きにそった重なり（負＝離れている）
      if (gap < 1e-6) {
        if (ov > -1e-6 && new Set([...(s.srcs ?? []), ...(u.srcs ?? [])]).size > 1) flags.add(`別の辺が一直線 ${nm(s)} ${nm(u)}`);
      } else if (gap < LINT.parallel && ov > 1e-6) flags.add(`平行で近すぎる ${gap.toFixed(2)}マス ${nm(s)} ${nm(u)}`);
    } else if (ang < LINT.angle && segDist(s, u) < LINT.near) flags.add(`ほぼ重なる ${ang.toFixed(1)}° ${nm(s)} ${nm(u)}`);
  }
  const ends = new Map<string, { p: P; X?: V; o: boolean; s: Seg2 }[]>();
  for (const s of segs) for (const [p, X, o] of [[s.a, s.A, s.Ao], [s.b, s.B, s.Bo]] as [P, V | undefined, boolean | undefined][]) {
    const k = `${Math.round(p[0] * 1e5)},${Math.round(p[1] * 1e5)}`;
    if (!ends.has(k)) ends.set(k, []);
    ends.get(k)!.push({ p, X, o: !!o, s });
  }
  for (const list of ends.values()) {
    const p = list[0].p, at = `(${p.map(fx).join(",")})`;
    const mine = (u: Seg2) => list.some((e) => e.s === u);
    for (const u of segs) {
      if (mine(u)) continue;
      const { dist } = ptSeg(p, u);
      if (dist > 1e-6 && dist < LINT.point) flags.add(`端が線のすぐそば ${dist.toFixed(2)}マス ${at} ${nm(u)}`);
    }
    const Xs: V[] = [];
    for (const e of list) if (e.X && !Xs.some((Y) => same3(Y, e.X))) Xs.push(e.X);
    const thru = segs.filter((u) => !mine(u)).map((u) => ({ u, ...ptSeg(p, u) })).filter((h) => h.dist < 1e-6 && h.t > 1e-6 && h.t < 1 - 1e-6);
    if (Xs.length > 1) { flags.add(`別の角が重なる ${at}`); continue; }
    if (thru.length > 1) { flags.add(`線の交わる点に端がある ${at}`); continue; }
    if (thru.length === 1 && Xs.length === 1) {
      const Y = at3(thru[0].u, thru[0].t), X = Xs[0];
      if (!Y || same3(X, Y)) continue;                  // 立体の上でもつながっている（T 字の継ぎ目）
      const behind = dot(sub(Y, X), VIEW) > 0;          // 端が、通る線よりうしろにある
      const vertex = list.some((e) => e.o && same3(e.X, X));
      if (!behind || vertex) flags.add(`角がほかの線の上に落ちる ${at}`);
    }
  }
  out.push(...flags);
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
   立方体 1 個＝正面 2×2・奥行き 1（マス目 i,j,k に置く）。積み木の大きさは全問そろえる（1 問目の 1 個も同じ大きさ）。 */
const cube = (i: number, j: number, k: number) => box(2 * i, j, 2 * k, 2 * i + 2, j + 1, 2 * k + 2);
const CUBES1: { label: string; n: number; prims: Prim[]; hidden?: boolean }[] = [
  { label: "立方体", n: 1, prims: [cube(0, 0, 0)] },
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
/* 基礎 Vol.3「立方体 9〜12 個」: もっと積む。3 問×4 組（山とかいだん／トンネルと門／かべ／作品）。基礎はブロックだけの巻にする。
   組の中は D の低い順。盤面が 15 マスをこえる形（十字の上の高い塔など）は使わない */
const CUBES3: typeof CUBES1 = [
  { label: "4こ 2れつの 上に 4こ", n: 12, prims: cells(...floor(4, 2), [1, 0, 1], [2, 0, 1], [1, 1, 1], [2, 1, 1]) },
  { label: "おくへ 上がる かいだん", n: 12, prims: cells([0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 1, 1], [1, 1, 1], [0, 2, 0], [1, 2, 0], [0, 2, 1], [1, 2, 1], [0, 2, 2], [1, 2, 2]) },
  { label: "5・3・1 の 山", n: 9, prims: cells([0, 0, 0], [1, 0, 0], [2, 0, 0], [3, 0, 0], [4, 0, 0], [1, 0, 1], [2, 0, 1], [3, 0, 1], [2, 0, 2]) },
  { label: "おくへ ぬける トンネル", n: 12, prims: cells([0, 0, 0], [0, 1, 0], [3, 0, 0], [3, 1, 0], ...floor(4, 2, 1)) },
  { label: "門の 上に 塔", n: 9, prims: cells([0, 0, 0], [0, 0, 1], [2, 0, 0], [2, 0, 1], [0, 0, 2], [1, 0, 2], [2, 0, 2], [1, 0, 3], [1, 0, 4]) },
  { label: "3 本の 柱の 門", n: 11, prims: cells([0, 0, 0], [0, 0, 1], [2, 0, 0], [2, 0, 1], [4, 0, 0], [4, 0, 1], [0, 0, 2], [1, 0, 2], [2, 0, 2], [3, 0, 2], [4, 0, 2]) },
  { label: "L字の かべ", n: 10, prims: cells([0, 2, 0], [1, 2, 0], [2, 2, 0], [0, 2, 1], [1, 2, 1], [2, 2, 1], [0, 0, 0], [0, 1, 0], [0, 0, 1], [0, 1, 1]) },
  { label: "まどの ある かべ", n: 10, prims: cells([0, 0, 0], [1, 0, 0], [2, 0, 0], [3, 0, 0], [0, 0, 1], [3, 0, 1], [0, 0, 2], [1, 0, 2], [2, 0, 2], [3, 0, 2]) },
  { label: "コの字の かべ", n: 10, prims: cells([0, 2, 0], [1, 2, 0], [2, 2, 0], [0, 2, 1], [1, 2, 1], [2, 2, 1], [0, 0, 0], [0, 1, 0], [2, 0, 0], [2, 1, 0]) },
  { label: "おしろ", n: 12, prims: cells(...floor(3, 2), [0, 0, 1], [2, 0, 1], [0, 1, 1], [2, 1, 1], [0, 0, 2], [2, 0, 2]) },
  { label: "ロボット", n: 11, prims: cells([0, 0, 0], [2, 0, 0], [0, 0, 1], [1, 0, 1], [2, 0, 1], [0, 0, 2], [1, 0, 2], [2, 0, 2], [-1, 0, 2], [3, 0, 2], [1, 0, 3]) },
  { label: "いぬ", n: 9, prims: cells([0, 0, 0], [2, 0, 0], [0, 0, 1], [1, 0, 1], [2, 0, 1], [3, 0, 1], [3, 0, 2], [4, 0, 2], [0, 0, 2]) },
];
/* 応用 Vol.1「切り取る」: 大きい立方体（正面 6×6・奥行き 3）から、直方体や小さな立方体を切り取る。
   ブロックの継ぎ目がない、まっすぐな面だけの形（応用は 切り取る → ななめの面 → とがった形 と、面の種類を 1 つずつ足す）。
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
/* 発展の紙面（かきたす）: 1 問目は例題＝点線つきのお手本を点線ごと写す。2 問目からは見える辺だけを出し、
   写した図に見えない辺を点線でかきたす。点線の本数は書いておく（答え合わせの手がかり）。こたえは巻の最後にまとめる */
function addPage(no: number, total: number, B: { cols: number; rows: number }, edges: SolidEdge[], example: boolean, sub: string, step: number): string {
  const slot = 104, y1 = 42, gap = 14, y2 = y1 + slot + gap, cx = A4.w / 2;
  const hidden = edges.filter((e) => e.style === "dashed").length;
  let s = txt(18, 22, 6.2, example ? `もんだい ${no}（れいだい）` : `もんだい ${no}`, { bold: true });
  s += txt(18, 30, 4.2, example ? "点線も いっしょに うつそう。点線は、うしろに かくれて 見えない 辺。" : `うつして、見えない 辺を 点線で かきたそう。（${hidden}本）`, { fill: "#333" });
  s += txt(18, 36, 3.6, example ? `${sub}。見えない ところに でこぼこは ない、と かんがえます。` : sub, { fill: "#666" });
  s += fixedPane(cx, y1 + slot / 2, step, B.cols, B.rows, example ? edges : edges.filter((e) => e.style === "solid"));
  const ay = y1 + slot + 2;
  s += `<path d="M${cx} ${ay} L${cx} ${ay + 10} M${cx - 3} ${ay + 7} L${cx} ${ay + 10} L${cx + 3} ${ay + 7}" fill="none" stroke="#1a1a1a" stroke-width="0.6" stroke-linecap="round" stroke-linejoin="round"/>`;
  s += fixedPane(cx, y2 + slot / 2, step, B.cols, B.rows, []);
  s += txt(A4.w - 18, A4.h - 12, 2.8, `P ${no} / ${total}`, { anchor: "end", fill: "#888" });
  return pageDoc(s);
}
function addAnswerPages(list: { no: number; B: { cols: number; rows: number; edges: SolidEdge[] } }[], first: number, total: number): string[] {
  const per = 8, cell = 54, colW = 87, rowH = 63;
  const step = Math.min(6, (cell - 4) / (Math.max(...list.flatMap((q) => [q.B.cols, q.B.rows])) - 1));
  const pages: string[] = [];
  for (let p = 0; p * per < list.length; p++) {
    let s = txt(18, 22, 6.2, "こたえ", { bold: true });
    s += txt(18, 30, 4.2, "点線は、うしろに かくれて 見えない 辺。", { fill: "#333" });
    list.slice(p * per, (p + 1) * per).forEach(({ no, B }, i) => {
      const x = 22 + (i % 2) * colW, y = 38 + Math.floor(i / 2) * rowH;
      s += txt(x, y + 4, 4, `もんだい ${no}`, { bold: true });
      s += fixedPane(x + colW / 2 - 6, y + 8 + cell / 2, step, B.cols, B.rows, B.edges);
    });
    s += txt(A4.w - 18, A4.h - 12, 2.8, `P ${first + p} / ${total}`, { anchor: "end", fill: "#888" });
    pages.push(pageDoc(s));
  }
  return pages;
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

/* ---- 発展 Vol.2「角柱」----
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
/* ---- 発展 Vol.3「ななめに切り取る」: 箱を平面で切った凸の立体 ----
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
/* 隠れ辺を「かきたす」問題に使えるか（答えが 1 つに決まるか）。見えないところに でこぼこは ない、と考える前提。
   見える頂点＝手前を向いた面の頂点（図に かどとして出る）。見えない頂点は、決まった頂点 b から出る辺 (b, v) が、
   見える辺のどれかと平行で同じ長さのときだけ決まる（向かい合う辺は平行で同じ長さ＝角柱の横の辺・箱の辺・平行四辺形の底）。
   決まった頂点を足しながらくり返し、全部の頂点が決まれば 1 つに決まる。
   切った箱は、面ごとに「見える線から位置が決まるか」で見る（箱を平面で切っただけ・見えないところに切り口はない、と考える）。
   箱の面（軸に沿う面）は、見える頂点が 1 つ乗っていれば決まる。切り口は、見える辺（手前を向いた面との境目＝実線）が
   平行でなく 2 本以上乗っていれば決まる。手前を向く切り口は辺が全部見えるので必ず決まる。裏を向く切り口は、
   見える面を 2 か所以上で切っていれば決まり（例: 右おく上の角を奥行きだけ浅く切る）、1 か所だけなら決まらない
   （例: 左おくのたての辺。上の面の切りあとしか見えず、下まで切ったか角だけかがわからない）。 */
function hiddenUnique(spec: string): { verts: number; shown: number; unknown: number; openFace: number } | null {
  const ps = specPrims(spec);
  if (ps.length !== 1) return null;
  const q = ps[0];
  const front = q.planes.map((pl) => dot(pl.n, VIEW) > 1e-9);
  const frontF = q.faces.filter((_, i) => front[i]);
  const known = new Set<number>(frontF.flat());
  const shown = known.size;
  if (spec.startsWith("c|")) {
    const hasEdge = (g: number[], a: number, b: number) => g.some((v, i) => { const w = g[(i + 1) % g.length]; return (v === a && w === b) || (v === b && w === a); });
    let openFace = 0;
    q.faces.forEach((f, fi) => {
      if (front[fi]) return;
      if (q.planes[fi].n.filter((c) => Math.abs(c) > 1e-9).length === 1) { if (!f.some((v) => known.has(v))) openFace++; return; }
      const dirs: V[] = [];
      for (let i = 0; i < f.length; i++) {
        const a = f[i], b = f[(i + 1) % f.length];
        if (q.faces.some((g, gi) => gi !== fi && front[gi] && hasEdge(g, a, b))) dirs.push(sub(q.verts[b], q.verts[a]));
      }
      if (!dirs.some((d, i) => dirs.slice(i + 1).some((e) => Math.hypot(...cross(d, e)) > 1e-9))) openFace++;
    });
    return { verts: q.verts.length, shown, unknown: 0, openFace };
  }
  const visVec: V[] = [];
  for (const f of frontF) for (let i = 0; i < f.length; i++) visVec.push(sub(q.verts[f[(i + 1) % f.length]], q.verts[f[i]]));
  const same = (a: V, b: V) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 1e-9;
  for (let changed = true; changed;) {
    changed = false;
    for (let v = 0; v < q.verts.length; v++) {
      if (known.has(v)) continue;
      const ok = q.edges.some(([a, b]) => {
        const o = a === v ? b : b === v ? a : -1;
        if (o < 0 || !known.has(o)) return false;
        const d = sub(q.verts[v], q.verts[o]);
        return visVec.some((w) => same(w, d) || same(w, mul(d, -1)));
      });
      if (ok) { known.add(v); changed = true; }
    }
  }
  return { verts: q.verts.length, shown, unknown: q.verts.length - known.size, openFace: 0 };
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
  const sp = vm ? spIn.slice(vm[0].length) : spIn;
  // 部品の座標は、いつも右上から見た紙の上で決める。向きを変える巻は、同じ立体を別の向きから見る
  // （見る向きのまま底を逆算すると、どの向きでも紙の上の絵が同じになり、台の上の柱も台からはみ出す）
  setView(1, 1);
  const ps = sp.split(" & ").map((part) => {
    const [s, off] = part.split("@");
    const q = partSpec(s.trim());
    if (!off) return q;
    const o = off.split(",").map(Number) as V;
    return prim(q.verts.map((p) => add(p, o)), q.faces);
  });
  setView(vm ? Number(vm[1]) : 1, vm ? Number(vm[2]) : 1);
  return ps;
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

/* 発展 Vol.2「角柱」: 3 問×4 組（三角柱・四角柱・五角柱・六角柱。角の数が 1 つずつ増える）。1 問目は例題（点線つきを写す）。2 問目からは見える辺だけを出し、
   写して見えない辺を点線でかきたす（addPage）。角柱は、上と下の面が同じ形で横の辺が平行で同じ長さなので、底が 1 つ見えていれば答えが 1 つに決まる。
   四角柱は箱（基礎）と同じに見えないよう、底を平行四辺形か台形にする。底が平行四辺形でも、立てて面を手前に向けると箱にしか見えないので使わない。
   八角柱は点線が 7 本で重すぎ、組から外した。組の中は D の低い順。
   点の間隔は、巻でいちばん大きい盤面で決まる。盤面は 11 マスまで（たては 10 マスまで）にして、小さい形は 9〜11 マスまで大きくする。 */
const PRISM1: { theme: string; label: string; spec: string; note?: string }[] = [
  { theme: "三角柱", label: "立てた 三角柱（かどが 手前）", spec: "z|3,0;6,3;0,3|4" },
  { theme: "三角柱", label: "ねかせた 三角柱（テントの かたち）", spec: "tri:x:2,4:5" },
  { theme: "三角柱", label: "三角を 正面に むけた 三角柱", spec: "tri:y:4,3:3" },
  { theme: "四角柱", label: "かたむいた 四角柱（平行四辺形を 正面に むける）", spec: "y|0,0;4,0;5,3;1,3|2" },
  { theme: "四角柱", label: "台形を 正面に むけた 四角柱", spec: "y|0,0;6,0;4,3;2,3|2" },
  { theme: "四角柱", label: "立てた 四角柱（底は 平行四辺形）", spec: "z|3,0;7,2;4,3;0,1|4" },
  { theme: "五角柱", label: "立てた 五角柱（面が 手前）", spec: "z|1,0;7,0;8,1;4,3;0,1|4" },
  { theme: "五角柱", label: "五角形を 正面に むけた 五角柱（いえの かたち）", spec: "pent:y:4,2,1:4" },
  { theme: "五角柱", label: "立てた 五角柱（かどが 手前）", spec: "z|4,0;8,2;7,3;1,3;0,2|4" },
  { theme: "六角柱", label: "立てた 六角柱（かどが 手前）", spec: "z|2,0;4,1;5,2;3,3;1,3;0,2|4" },
  { theme: "六角柱", label: "立てた 六角柱（面が 手前）", spec: "z|1,0;4,0;6,1;5,2;3,2;0,1|4" },
  { theme: "六角柱", label: "六角形を 正面に むけた 六角柱", spec: "hex:y:4,4,1:3" },
];
/* 発展 Vol.1「角錐」: 三角錐 2 問・四角錐 3 問・五角錐と六角錐 3 問・上を切った錐 4 問。1 問目は例題（点線つきを写す）。
   2 問目からは見える辺だけを出し、写して見えない辺を点線でかきたす（addPage）。答えが 1 つに決まる形だけを使う（hiddenUnique）。
   三角錐は、4 つの頂点が全部見える向きだけ（見えない頂点は、どこにあるか決まらない）。点線は残りの 1 本で軽いので、例題と 1 問だけにする。
   底の頂点が隠れる四角錐・五角錐・錐台は、隠れた頂点が「見える辺と平行で同じ長さの辺」で決まる底にし、底の形を紙面に書く（note）。
   五角形・六角形の底を、立てた錐で隠すと、頂点から出る線が近づきすぎる（10° 未満）。五角錐は長方形に三角をつけた底、六角錐は逆さにする。
   八角錐・上を切った五角錐・上を切った三角錐は使えない（線が近づきすぎる／隠れた頂点が決まらない／点線が 1 本だけ）。
   ねかせた錐（底が正面・頂点が奥）は読めないので使わない。組の中は D の低い順。
   錐台の上の面は、底を頂点の足へ半分だけ寄せた形。底の頂点と頂点の足の座標の偶奇をそろえると、上の面も点に乗る。
   四角の底は、まん中に頂点を置くと偶奇が合わない。頂点の足を奥の辺のまん中に置く。
   点の間隔は、巻でいちばん大きい盤面で決まる（13 マスが 1 問あると全部が小さくなる）。盤面は 9〜11 マスにそろえる。
   たては 10 マスまで（11 マスだと、上の図と下の点の盤面のあいだが詰まる）。 */
const PYRAMID1: typeof PRISM1 = [
  { theme: "三角錐", label: "三角錐（面が 手前）", spec: "pz|0,0;6,0;6,3|3,0|6" },
  { theme: "三角錐", label: "三角錐（かどが 手前）", spec: "pz|3,0;7,3;0,3|4,1|6" },
  { theme: "四角錐", note: "底は 長方形", label: "さかさの 四角錐", spec: "pz|0,0;5,0;8,3;3,3|4,1|-5" },
  { theme: "四角錐", note: "底は 長方形", label: "四角錐（面が 手前）", spec: "pz|0,0;5,0;8,3;3,3|4,1|6" },
  { theme: "四角錐", note: "底は ひし形", label: "四角錐（かどが 手前）", spec: "pz|4,0;9,1;6,2;1,1|5,1|6" },
  { theme: "五角錐・六角錐", note: "底は、長方形に 三角を つけた 五角形", label: "五角錐", spec: "pz|2,0;6,0;8,2;4,2;0,1|4,1|5" },
  { theme: "五角錐・六角錐", label: "さかさの 五角錐", spec: "pz|0,2;4,0;8,2;6,3;2,3|4,2|-6" },
  { theme: "五角錐・六角錐", label: "さかさの 六角錐", spec: "pz|3,0;5,0;7,1;4,2;1,2;0,1|4,1|-6" },
  { theme: "上を 切った 錐", note: "上と 下の 面は、大きさが ちがう 長方形", label: "上を 切った 四角錐", spec: "fz|0,0;6,0;8,2;2,2|4,2|5" },
  { theme: "上を 切った 錐", note: "上と 下の 面は、大きさが ちがう 長方形", label: "さかさの 上を 切った 四角錐", spec: "fz|0,0;6,0;8,2;2,2|4,2|-6" },
  { theme: "上を 切った 錐", note: "上と 下の 面は、大きさが ちがう ひし形", label: "さかさの 上を 切った 四角錐（かどが 手前）", spec: "fz|2,0;8,2;6,4;0,2|4,2|-4" },
  { theme: "上を 切った 錐", note: "上と 下の 面は、大きさが ちがう 同じ かたち", label: "さかさの 上を 切った 六角錐", spec: "fz|2,0;6,0;8,2;6,4;2,4;0,2|4,2|-4" },
];
/* 発展 Vol.3「ななめに切り取る」: 箱を平面で切った凸の立体。4 組＝角を おとす 2 問／大きく ななめに 切る 3 問／辺を うすく おとす 3 問／2か所 おとす 4 問。
   1 問目は例題（点線つきを写す）。2 問目からは見える辺だけを出し、写して見えない辺を点線でかきたす（addPage）。
   答えが 1 つに決まるのは、どの切り口も見える線から位置が決まるとき（hiddenUnique）。手前を向く切り口は必ず決まる。
   裏を向く切り口は、見える面 2 つ以上に切りあとが出るときだけ決まる（見える面の輪郭の辺＝てまえ下・左てまえのたて・左上・おく上・右おくのたて・右下の辺と、右おく上の角）。
   左おく上の角・左おくのたての辺・左下の辺・おく下の辺は、切りあとが 1 つの面にしか出ず決まらない。右てまえ下の角・左てまえ上の角を裏向きに切ると、線が近づきすぎる。
   手前を向く切り口だけだと、点線はいつも箱の左おく下の角から出る 3 本になる（12-09 の版。オーナーに「1 パターンすぎる」と言われた）。
   組ごとに答えの形を変える: 角＝3 本（そのまま・止まる）、大きく切る＝3 本のうち 1 本がななめ（ななめが下・左・おくの面へ 1 回ずつ）、
   うすく おとす＝5 本（切った辺と平行な点線＋ななめ）、2か所＝大きく切る＋うすく おとす（5 本・問題 10 の形をオーナーが「これの延長がいい」と選んだ）。
   2か所は、裏向きの角（右おく上）や角で止まる形と組むと難しすぎる（点線 6 本・D 60.8、4 本でも D 52.8 で「難しい」）。右おく上の角だけの問題も外した。
   大きく切る辺（左てまえのたて・てまえ下・左上）と、うすく おとす辺（右おくのたて・おく上・右下）は重ねない（寸法ちがいにしない）。
   上の辺を裏向きに大きく切る（上の面がなくなる）と、見える面が 2 つだけになって平らな絵に見えるので使わない。
   組の中は D の低い順。D が並ぶとき（ウと問題 10）は、同じ切り方（右下の辺を大きく）が続かない順にする。
   角の組は線が多くて D が大きく切る組より高く出るが、点線はまっすぐ 3 本でいちばんやさしいので先に置く。 */
const CUT1: typeof PRISM1 = [
  { theme: "角を おとす", label: "右てまえ上の 角を おとす", spec: "c|6,3,6|k:1,0,1:2,1,2" },
  { theme: "角を おとす", label: "左てまえ下の 角を おとす（見えない 辺が 切り口で 止まる）", spec: "c|6,3,6|k:0,0,0:4,1,4" },
  { theme: "大きく ななめに 切る", label: "左てまえの たての 辺から、左おくの たての 辺まで 切る", spec: "c|6,3,5|e:z:0,0:2,3" },
  { theme: "大きく ななめに 切る", label: "てまえ下の 辺から、おく下の 辺まで 切る", spec: "c|6,3,6|e:x:0,0:3,2" },
  { theme: "大きく ななめに 切る", label: "左上の 辺から、左下の 辺まで 切る", spec: "c|5,3,6|e:y:0,1:2,6" },
  { theme: "辺を うすく おとす", label: "右おくの たての 辺を うすく おとす", spec: "c|6,3,5|e:z:1,1:2,1" },
  { theme: "辺を うすく おとす", label: "おく上の 辺を うすく おとす", spec: "c|7,3,4|e:x:1,1:1,2" },
  { theme: "辺を うすく おとす", label: "右下の 辺を うすく おとす", spec: "c|6,3,5|e:y:1,0:2,1" },
  { theme: "2か所 おとす", label: "右下の 辺から 左下の 辺まで 切り、右おくの たての 辺も おとす", spec: "c|6,3,6|e:y:1,0:6,3;e:z:1,1:2,1" },
  { theme: "2か所 おとす", label: "左てまえの たての 辺から 左おくの たての 辺まで 切り、右おくの たての 辺も おとす", spec: "c|7,3,5|e:z:0,0:2,3;e:z:1,1:2,1" },
  { theme: "2か所 おとす", label: "右下の 辺から 左下の 辺まで 切り、おく上の 辺も おとす", spec: "c|6,3,6|e:y:1,0:6,2;e:x:1,1:1,2" },
  { theme: "2か所 おとす", label: "左上の 辺から 左下の 辺まで 切り、右おくの たての 辺も おとす", spec: "c|6,3,6|e:y:0,1:2,6;e:z:1,1:2,1" },
];
/* 応用 Vol.2「ななめの面」: 坂とやね。3 問×4 組（坂／やね／家に足す／3 つ以上組む）。写すだけ・点線なし。組の中は D の低い順。
   錐は使わない（応用 Vol.3）。部品の面が同じ平面に並ぶと、そこの線は消える。
   屋根は棟が奥行き方向の切妻（gy）か片流れ。棟が左右に走る切妻（gx）は、箱の上がななめに削れただけに見えるので使わない。
   屋根の傾きは 3/2（幅 4・高さ 3）か 1/2。えんとつは屋根に刺さず、壁の横に立てる（刺さった部分の線が出ない）。
   左がわの坂を 45° にしない（右上から見ると面が真横を向いて、1 本の線につぶれる）。左がわの坂は、面が裏を向いて三角だけが見える。
   上にのせる箱の左はしを、下の箱の左はしから「上の箱の高さ」と同じだけずらさない（奥行きの辺が一直線になる。車の客室）。
   すべり台の階段を 2 段にすると、階段のかどが坂の線に乗るので 1 段にする。 */
const HOUSE = "b|0,0,0,4,4,3 & gy|0,4,0,4,3,3";
const SLOPE1: typeof PRISM1 = [
  { theme: "坂", label: "箱の 横に 坂", spec: "b|0,0,0,3,3,4 & rtriL:y:4,4:2@3,1,0" },
  { theme: "坂", label: "箱の 前に 坂", spec: "b|0,0,0,4,3,3 & rtriR:x:3,3:3@1,-3,0" },
  { theme: "坂", label: "すべり台", spec: "b|0,0,0,2,2,4 & rtriL:y:6,4:2@2,0,0 & b|-1,0,0,0,2,2" },
  { theme: "やね", label: "テント", spec: "gy|0,4,0,4,0,3" },
  { theme: "やね", label: "かたむいた やねの 家", spec: "b|0,0,0,6,4,3 & rtriR:x:4,2:6@0,0,3" },
  { theme: "やね", label: "切妻やねの 家", spec: HOUSE },
  { theme: "家に 足す", label: "ものおきの ある 家", spec: `${HOUSE} & b|4,0,0,6,4,2` },
  { theme: "家に 足す", label: "えんとつの ある 家", spec: `${HOUSE} & b|4,1,0,5,2,6` },
  { theme: "家に 足す", label: "げんかんの ある 家", spec: `${HOUSE} & b|0,-2,0,4,0,2 & gy|0,4,-2,0,2,1` },
  { theme: "3つ いじょう 組む", label: "車", spec: "b|0,0,0,8,3,2 & b|3,0,2,6,3,4 & rtriL:y:2,2:3@6,0,2 & rtriR:y:1,2:3@2,0,2" },
  { theme: "3つ いじょう 組む", label: "船", spec: "rtriR:y:1,2:3@-1,0,0 & b|0,0,0,5,3,2 & rtriL:y:2,2:3@5,0,0 & b|1,0,2,3,3,4" },
  { theme: "3つ いじょう 組む", label: "ノコギリやねの 工場", spec: "b|0,0,0,8,3,2 & rtriR:y:4,2:3@0,0,2 & rtriR:y:4,2:3@4,0,2" },
];
/* 応用 Vol.3「とがった形」: 錐を使った形。3 問×4 組（柱に錐／箱に錐／錐を組み合わせる／大きい建物）。写すだけ・点線なし。組の中は D の低い順。
   見えない辺をかきたす発展 Vol.1（角錐）の前に、錐を組んだ形で とがった頂点に慣れる。1 つだけの錐（四角錐だけ など）は発展に回す。
   面を手前にした三角柱＋三角錐は、点線を消すと六角形にしか見えないので使わない。三角柱は かどを手前にする。
   錐の頂点を、柱や箱の手前のたての辺の真上（紙の上で）に置かない（錐の辺と柱の辺が 1 本の線になる。ロケットの箱は幅 4・奥行き 2）。
   四角錐の高さは、底の幅の半分・奥行きの半分と同じにしない（横の面が真横から見えて、錐の辺が箱の辺と一直線になる）。
   台の上の六角柱は、台を一回り大きくする。家と塔は、塔を家の左に置き、塔の奥のたての辺が屋根の頂点や斜めの線の途中に落ちない寸法にする。
   箱＋四角錐は 1 問（とんがりやねの塔）だけにする（寸法ちがいが続く）。 */
const HEXP = "2,0;4,0;6,1;4,2;2,2;0,1";
const POINT1: typeof PRISM1 = [
  { theme: "柱に 錐を のせる", label: "三角柱に 三角錐", spec: "z|2,0;5,3;0,2|5 & pz|2,0;5,3;0,2|3,2|3@0,0,5" },
  { theme: "柱に 錐を のせる", label: "五角柱に 五角錐", spec: "z|2,0;4,1;3,2;1,2;0,1|4 & pz|2,0;4,1;3,2;1,2;0,1|1,1|4@0,0,4" },
  { theme: "柱に 錐を のせる", label: "六角柱に 六角錐（えんぴつ）", spec: `z|${HEXP}|6 & pz|${HEXP}|3,1|3@0,0,6` },
  { theme: "箱に 錐を のせる", label: "とんがり やねの 塔", spec: "b|0,0,0,4,2,7 & P|0,0,4,2,7,3" },
  { theme: "箱に 錐を のせる", label: "やねの ある 門", spec: "b|0,0,0,1,2,4 & b|5,0,0,6,2,4 & b|0,0,4,6,2,5 & P|0,0,6,2,5,4" },
  { theme: "箱に 錐を のせる", label: "ロケット", spec: "b|0,0,0,4,2,6 & P|0,0,4,2,6,3 & rtriR:y:1,2:2@-1,0,0 & rtriL:y:1,2:2@4,0,0" },
  { theme: "錐を 組み合わせる", label: "四角錐を 上下に 2つ（ダイヤ）", spec: "P|0,0,4,2,0,4 & P|0,0,4,2,0,-4" },
  { theme: "錐を 組み合わせる", label: "箱の 上と 下に 四角錐", spec: "b|0,0,0,4,2,3 & P|0,0,4,2,3,4 & P|0,0,4,2,0,-4" },
  { theme: "錐を 組み合わせる", label: "台の 上に 六角柱と 六角錐", spec: `b|-1,-1,0,5,3,1 & z|${HEXP}|5@0,0,1 & pz|${HEXP}|3,1|3@0,0,6` },
  { theme: "大きい 建物", label: "まん中に 塔の ある 学校", spec: "b|0,0,0,10,2,3 & b|3,0,3,7,2,6 & P|3,0,7,2,6,3" },
  { theme: "大きい 建物", label: "家と 塔", spec: "b|0,0,0,4,4,3 & gy|0,4,0,4,3,1 & b|-4,0,0,0,2,7 & P|-4,0,0,2,7,4" },
  { theme: "大きい 建物", label: "だんだんの 塔", spec: "b|0,0,0,8,4,2 & b|1,1,2,7,3,4 & b|2,1,4,6,3,6 & P|2,1,6,3,6,3" },
];
async function polyVolume(outDir: string, LIST: typeof PRISM1, prefix: string, hidden = true) {
  const items = LIST.map((q) => {
    const u = hidden ? hiddenUnique(q.spec) : null;   // かきたす巻は、答えが 1 つに決まる形だけ
    const st = hidden ? specOk(q.spec) && !!u && !u.unknown && !u.openFace : true;   // 点線を出さない巻では、点線の重なりは見ない
    const segs = trace(specPrims(q.spec));
    const issues = lint(segs, hidden);             // 端が点に乗るか・別の物の辺が重ならないか・ほぼ重ならないか
    const B = toBoardRect(segs.filter((s) => hidden || s.style === "solid"), 1);
    return { ...q, B, issues, ok: !!st };
  });
  const bad = items.filter((q) => !q.ok || q.issues.length).length;
  const step = Math.min(13, 104 / (Math.max(...items.flatMap((q) => [q.B.cols, q.B.rows])) - 1));
  console.log(`点の間隔 ${step.toFixed(1)}mm`);
  const tw = 380, th = Math.round(tw * A4.h / A4.w);
  const bufs: Buffer[] = [], data: unknown[] = [];
  for (let i = 0; i < items.length; i++) {
    const q = items[i];
    const m = computeSolidMetrics(q.B.edges);
    console.log(`${String(i + 1).padStart(2)} [${q.theme}] ${q.label}: 実線 ${q.B.edges.length - (m.hiddenLines ?? 0)}・点線 ${m.hiddenLines ?? 0}・D ${(baseDifficulty(m) + 3 * (m.hiddenLines ?? 0)).toFixed(1)}${q.ok ? "" : hidden ? "・NG（寸法か、答えが 1 つに決まらない）" : "・NG（約束に反する寸法）"}・盤面 ${q.B.cols}×${q.B.rows}${Math.max(q.B.cols, q.B.rows) > 15 ? "・NG（盤面が 15 マスをこえる）" : ""}`);
    for (const s of q.issues) console.log(`     NG ${s}`);
    const sub = q.note ? `${q.theme}。${q.note}` : q.theme;
    const nAns = hidden ? Math.ceil((items.length - 1) / 8) : 0;
    const buf = await sharp(Buffer.from(hidden ? addPage(i + 1, items.length + nAns, q.B, q.B.edges, i === 0, sub, step) : copyPage(i + 1, items.length, q.B, q.B.edges, q.theme, step))).png().toBuffer();
    await fs.writeFile(path.join(outDir, `${prefix}-${String(i + 1).padStart(2, "0")}.png`), buf);
    bufs.push(await sharp(buf).resize({ width: tw }).png().toBuffer());
    data.push({ no: i + 1, theme: q.theme, label: q.label, spec: q.spec, ...(hidden ? { example: i === 0, note: q.note } : {}), grid: { type: "solid", cols: q.B.cols, rows: q.B.rows }, solidEdges: q.B.edges });
  }
  if (hidden) {
    const ans = addAnswerPages(items.slice(1).map((q, k) => ({ no: k + 2, B: q.B })), items.length + 1, items.length + Math.ceil((items.length - 1) / 8));
    for (let k = 0; k < ans.length; k++) await sharp(Buffer.from(ans[k])).png().toFile(path.join(outDir, `${prefix}-answer-${k + 1}.png`));
  }
  for (const [name, idx] of [["a", [0, 1, 2, 3, 4, 5]], ["b", [6, 7, 8, 9, 10, 11]]] as const) {
    await sharp({ create: { width: 3 * (tw + 8) + 8, height: 2 * (th + 8) + 8, channels: 3, background: "#cfcac0" } })
      .composite(idx.map((p, i) => ({ input: bufs[p], left: 8 + (i % 3) * (tw + 8), top: 8 + Math.floor(i / 3) * (th + 8) })))
      .png().toFile(path.join(outDir, `${prefix}-overview-${name}.png`));
  }
  await fs.writeFile(path.join(outDir, `${prefix}-problems.json`), JSON.stringify(data, null, 2) + "\n");
  console.log(bad ? `検査 NG ${bad} 問` : "検査 すべて合格");
}

/* 全巻の通し: 9 巻を段階の順に 1 枚へ並べる（1 段＝1 巻・12 問）。図は全巻で同じ縮尺にし、大きさも比べられるようにする。
   各巻の *-problems.json を読むので、巻を出し直してから実行する。出力は tour.png */
const CURRICULUM: { stage: string; name: string; prefix: string; hidden?: boolean }[] = [
  { stage: "基礎 Vol.1", name: "立方体 1〜4 個", prefix: "cubes1" },
  { stage: "基礎 Vol.2", name: "立方体 5〜8 個", prefix: "cubes2" },
  { stage: "基礎 Vol.3", name: "立方体 9〜12 個", prefix: "cubes3" },
  { stage: "応用 Vol.1", name: "切り取る", prefix: "carve1" },
  { stage: "応用 Vol.2", name: "ななめの面", prefix: "slope1" },
  { stage: "応用 Vol.3", name: "とがった形", prefix: "point1" },
  { stage: "発展 Vol.1", name: "角錐", prefix: "pyramid1", hidden: true },
  { stage: "発展 Vol.2", name: "角柱", prefix: "prism1", hidden: true },
  { stage: "発展 Vol.3", name: "ななめに切り取る", prefix: "cut1", hidden: true },
];
async function tour(outDir: string) {
  const cell = 132, gap = 10, capH = 20, headH = 30, padX = 16, stageGap = 26;
  const unit = (cell - 10) / 15;                       // 1 マス。15 マスの盤面がセルに収まる
  const med = (a: number[]) => { const b = [...a].sort((p, q) => p - q); return b.length % 2 ? b[(b.length - 1) / 2] : (b[b.length / 2 - 1] + b[b.length / 2]) / 2; };
  const W = padX * 2 + 12 * cell + 11 * gap;
  const parts: string[] = [];
  let y = 14, prevStage = "";
  for (const v of CURRICULUM) {
    const stage = v.stage.slice(0, 2);
    if (prevStage && stage !== prevStage) {
      parts.push(`<line x1="${padX}" y1="${y + stageGap / 2 - 6}" x2="${W - padX}" y2="${y + stageGap / 2 - 6}" stroke="#9a9488" stroke-width="2"/>`);
      y += stageGap;
    }
    prevStage = stage;
    const data = JSON.parse(await fs.readFile(path.join(outDir, `${v.prefix}-problems.json`), "utf8")) as { no: number; grid: { cols: number; rows: number }; solidEdges: SolidEdge[] }[];
    const Ds = data.map((q) => { const m = computeSolidMetrics(q.solidEdges); return baseDifficulty(m) + 3 * (m.hiddenLines ?? 0); });
    const head = `${v.stage}　${v.name}（${v.hidden ? "見えない辺を点線でかきたす・1 問目は例題・図はこたえ" : "写すだけ・点線なし"}）　D 中央 ${med(Ds).toFixed(1)}・${Math.min(...Ds).toFixed(1)}〜${Math.max(...Ds).toFixed(1)}`;
    console.log(head);
    parts.push(txt(padX, y + 21, 19, head, { bold: true }));
    y += headH;
    data.forEach((q, i) => {
      const x = padX + i * (cell + gap), cx = x + cell / 2, cy = y + cell / 2;
      const x0 = cx - ((q.grid.cols - 1) * unit) / 2, y0 = cy - ((q.grid.rows - 1) * unit) / 2;
      let s = `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" fill="#faf8f3" stroke="#e2ddd2"/>`;
      for (let r = 0; r < q.grid.rows; r++) for (let c = 0; c < q.grid.cols; c++) s += `<circle cx="${(x0 + c * unit).toFixed(1)}" cy="${(y0 + r * unit).toFixed(1)}" r="0.8" fill="#b8b2a6"/>`;
      for (const e of q.solidEdges) s += `<line x1="${(x0 + e.a.c * unit).toFixed(1)}" y1="${(y0 + e.a.r * unit).toFixed(1)}" x2="${(x0 + e.b.c * unit).toFixed(1)}" y2="${(y0 + e.b.r * unit).toFixed(1)}" stroke="#222" stroke-width="1.5" stroke-linecap="round"${e.style === "dashed" ? ' stroke-dasharray="3 2.4"' : ""}/>`;
      parts.push(s, txt(x + 4, y + cell + 15, 13, `${q.no}　D ${Ds[i].toFixed(1)}`, { fill: "#555" }));
    });
    y += cell + capH + 10;
  }
  const H = y + 6;
  await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#fff"/>${parts.join("")}</svg>`)).png().toFile(path.join(outDir, "tour.png"));
}

/* 組み合わせの寸法の総当たり: 指定の中の A〜F を埋めて、lint（と点線の巻では点線の重なり）を通るものを D の低い順に並べる。
   範囲は "A=-2..4" のように後ろに書く（省くと 1..6）。先頭に solid を付けると、点線を出さない巻の検査で見る。
   例: npx tsx scripts/proto-solid-poly.ts xsearch solid "b|0,0,0,6,3,A & gy|1,5,0,3,A,B" B=1..3 */
function xsearch(args: string[]) {
  const solidOnly = args[0] === "solid";
  const ranges: Record<string, [number, number]> = {};
  const tpls: string[] = [];
  for (const a of solidOnly ? args.slice(1) : args) {
    const m = a.match(/^([A-F])=(-?\d+)\.\.(-?\d+)$/);
    if (m) ranges[m[1]] = [Number(m[2]), Number(m[3])]; else tpls.push(a);
  }
  for (const tpl of tpls) {
    const letters = [...new Set(tpl.match(/[A-F]/g) ?? [])];
    const rows: { D: number; line: string }[] = [];
    const rec = (i: number, sp: string) => {
      if (i === letters.length) {
        let segs: Seg2[];
        try {
          const ps = specPrims(sp);
          if (ps.some((q) => q.planes.some((pl) => pl.n.some((x) => !Number.isFinite(x))))) return;
          segs = trace(ps);
        } catch { return; }
        if (!segs.length || (!solidOnly && lastOverlap > 1e-6)) return;
        if (lint(segs, !solidOnly).length) return;
        const B = toBoardRect(segs.filter((s) => !solidOnly || s.style === "solid"), 1);
        if (Math.max(B.cols, B.rows) > 15) return;
        const m = computeSolidMetrics(B.edges);
        const D = baseDifficulty(m) + 3 * (m.hiddenLines ?? 0);
        rows.push({ D, line: `D ${D.toFixed(1)}・線 ${B.edges.length}・盤面 ${B.cols}×${B.rows}  ${sp}` });
        return;
      }
      const [lo, hi] = ranges[letters[i]] ?? [1, 6];
      for (let v = lo; v <= hi; v++) rec(i + 1, sp.split(letters[i]).join(String(v)));
    };
    rec(0, tpl);
    rows.sort((p, q) => p.D - q.D);
    console.log(`${tpl}: ${rows.length} 通り`);
    for (const r of rows.slice(0, 40)) console.log("  " + r.line);
  }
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
  if (only.includes("cubes3")) { await cubes(outDir, CUBES3, "cubes3"); return; }
  if (only.includes("prism")) { await polyVolume(outDir, PRISM1, "prism1"); return; }
  if (only.includes("tour")) { await tour(outDir); return; }
  if (only.includes("slope")) { await polyVolume(outDir, SLOPE1, "slope1", false); return; }
  if (only.includes("point")) { await polyVolume(outDir, POINT1, "point1", false); return; }
  if (only.includes("cut")) { await polyVolume(outDir, CUT1, "cut1"); return; }
  if (only.includes("pyramid")) { await polyVolume(outDir, PYRAMID1, "pyramid1"); return; }
  if (only[0] === "csearch") { csearch(only.slice(1)); return; }
  if (only[0] === "xsearch") { xsearch(only.slice(1)); return; }
  if (only[0] === "xlint") {                       // 指定ごとに検査の結果を出す（先頭に solid で点線なしの巻の検査）
    const solidOnly = only[1] === "solid";
    for (const sp of only.slice(solidOnly ? 2 : 1)) {
      const segs = trace(specPrims(sp));
      const B = toBoardRect(segs.filter((s) => !solidOnly || s.style === "solid"), 1);
      const m = computeSolidMetrics(B.edges);
      const issues = lint(segs, !solidOnly);
      console.log(`${sp}\n  D ${(baseDifficulty(m) + 3 * (m.hiddenLines ?? 0)).toFixed(1)}・線 ${B.edges.length}・盤面 ${B.cols}×${B.rows}${!solidOnly && lastOverlap > 1e-6 ? "・点線が実線に重なる" : ""}`);
      for (const s of issues) console.log(`  NG ${s}`);
    }
    return;
  }
  if (only[0] === "ucheck") {                      // 隠れ辺が 1 つに決まるか。引数なしなら発展 3 巻の全問、あれば指定ごと
    const lists: [string, typeof PRISM1][] = only.length > 1 ? [["指定", only.slice(1).map((sp) => ({ theme: "", label: sp, spec: sp }))]] : [["角錐", PYRAMID1], ["角柱", PRISM1], ["ななめに切り取る", CUT1]];
    for (const [name, L] of lists) {
      console.log(`== ${name}`);
      L.forEach((q, i) => {
        const u = hiddenUnique(q.spec);
        const segs = trace(specPrims(q.spec));
        const B = toBoardRect(segs, 1);
        const m = computeSolidMetrics(B.edges);
        const issues = lint(segs, true);
        console.log(`${String(i + 1).padStart(2)} ${u && u.unknown === 0 && !u.openFace && !issues.length && specOk(q.spec) ? "OK" : "NG"} ${q.label}: 頂点 ${u?.verts}（見える ${u?.shown}・決まらない ${u?.unknown}${u?.openFace ? `・位置が決まらない面 ${u.openFace}` : ""}）・点線 ${m.hiddenLines}・D ${(baseDifficulty(m) + 3 * (m.hiddenLines ?? 0)).toFixed(1)}・盤面 ${B.cols}×${B.rows}${issues.length ? "・検査 NG " + issues.join("／") : ""}${specOk(q.spec) ? "" : "・寸法 NG"}`);
      });
    }
    return;
  }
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
