"use client";

/* =========================================================================
   TOP の導入と9種類の問題で共有する SVG 実演。
   実演の構図は products/maker-figs.tsx
   （実物紙面準拠の凡例）に合わせる:
     - copy/solid/fill/mirror/translate/rotate = 2 ペイン（みほん → かく）
     - overlay/decompose/fold                  = 3 ペイン（A ＋/− B ＝ かく）
   タスク定義は catalog GROUPS を参照、
   実演の形は本ファイルの SPEC が単一ソース（装飾用の簡略図）。
   ========================================================================= */

import { useMemo } from "react";
import { useLineDrawing } from "./lineDrawing";


const INK = "#1A1F2A";
const TEAL = "#2C6E7F";
const MUTED = "#767D89";
const AXIS = "#9AA0AA";

type Pt = [number, number];
type Poly = { pts: Pt[]; closed?: boolean };
type Sep = "arrow" | "mirror" | "rotate" | "shift" | "fold" | "plus" | "minus" | "eq";
type Pane = {
  statics?: Poly[]; // 墨＝印刷済みの線（お手本・欠け図・重ね相手）
  draws?: Poly[];   // teal＝描き上げアニメ（配列順に描く）
  star?: Pt;        // ★＝対応の起点マーカー（回転・移動）
  target?: Pt;      // ◎＝うつす先マーカー（移動）
  joins?: Pt[];     // ○＝つなぐ端点（欠け補完）
  label?: string;
};
type Spec = { g: number; s: number; panes: Pane[]; seps: Sep[] };

/* ---- 形の座標（c=列, r=行）と変換 ---- */
const flip = (g: number, p: Pt[]): Pt[] => p.map(([c, r]) => [g - 1 - c, r]);
const rotCW = (g: number, p: Pt[]): Pt[] => p.map(([c, r]) => [g - 1 - r, c]);
const shift = (p: Pt[], dc: number, dr: number): Pt[] => p.map(([c, r]) => [c + dc, r + dr]);

/* 5×5（2 ペイン系）: ヨット・はこ・リボン・旗・かいだん・三角 */
const MAST: Pt[] = [[2, 0], [2, 3]];
const SAIL: Pt[] = [[2, 0], [4, 2], [2, 2]];
const HULL: Pt[] = [[0, 3], [4, 3], [3, 4], [1, 4]];
const BOX_F: Pt[] = [[0, 1], [2, 1], [2, 4], [0, 4]];
const BOX_T: Pt[] = [[0, 1], [1, 0], [3, 0], [2, 1]];
const BOX_S: Pt[] = [[2, 1], [3, 0], [3, 3], [2, 4]];
const RIB_L: Pt[] = [[0, 0], [2, 2], [0, 4]];
const RIB_R: Pt[] = [[4, 0], [4, 4], [2, 2]];
const RIB_GAP: Pt[] = [[2, 2], [4, 4], [4, 0]]; // 右上の辺 (4,0)-(2,2) だけが欠けた状態
const POLE: Pt[] = [[1, 0], [1, 4]];
const FLAG: Pt[] = [[1, 0], [3, 2], [1, 2]];
const STAIR: Pt[] = [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2], [3, 2], [3, 3], [0, 3]];
const TRI: Pt[] = [[0, 0], [3, 0], [0, 3]];
/* 4×4（3 ペイン系・maker-figs と同型）: 重ね・いえ−やね・おりたたむと家 */
const OV_A: Pt[] = [[0, 0], [2, 0], [2, 2], [0, 2]];
const OV_B: Pt[] = [[1, 1], [3, 1], [1, 3]];
const HOUSE: Pt[] = [[0, 1], [1, 0], [2, 0], [3, 1], [3, 3], [0, 3]];
const ROOF: Pt[] = [[0, 1], [1, 0], [2, 0], [3, 1]];
const WALL: Pt[] = [[3, 1], [3, 3], [0, 3], [0, 1]];
const SLANT: Pt[] = [[3, 1], [2, 0], [0, 1]]; // 右に傾いた屋根（折り返す前）
const F_WALL: Pt[] = [[0, 1], [3, 1], [3, 3], [0, 3]];

/* タスク slug → 実演スペック */
const SPEC: Record<string, Spec> = {
  copy: {
    g: 5, s: 32,
    panes: [
      { statics: [{ pts: MAST, closed: false }, { pts: SAIL }, { pts: HULL }], label: "みほん" },
      { draws: [{ pts: MAST, closed: false }, { pts: SAIL, closed: false }, { pts: HULL }], label: "かく" },
    ],
    seps: ["arrow"],
  },
  solid: {
    g: 5, s: 32,
    panes: [
      { statics: [{ pts: BOX_F }, { pts: BOX_T }, { pts: BOX_S }], label: "みほん" },
      { draws: [{ pts: BOX_F }, { pts: BOX_T, closed: false }, { pts: BOX_S.slice(1), closed: false }], label: "かく" },
    ],
    seps: ["arrow"],
  },
  fill: {
    g: 5, s: 32,
    panes: [
      { statics: [{ pts: RIB_L }, { pts: RIB_R }], label: "みほん" },
      {
        statics: [{ pts: RIB_L }, { pts: RIB_GAP, closed: false }],
        draws: [{ pts: [[4, 0], [2, 2]], closed: false }],
        joins: [[4, 0], [2, 2]],
        label: "かく",
      },
    ],
    seps: ["arrow"],
  },
  mirror: {
    g: 5, s: 32,
    panes: [
      { statics: [{ pts: POLE, closed: false }, { pts: FLAG }], label: "みほん" },
      { draws: [{ pts: flip(5, POLE), closed: false }, { pts: flip(5, FLAG), closed: false }], label: "かく" },
    ],
    seps: ["mirror"],
  },
  translate: {
    g: 5, s: 32,
    panes: [
      { statics: [{ pts: STAIR }], star: [0, 0], label: "みほん" },
      { draws: [{ pts: shift(STAIR, 1, 1) }], target: [1, 1], label: "かく" },
    ],
    seps: ["shift"],
  },
  rotate: {
    g: 5, s: 32,
    panes: [
      { statics: [{ pts: TRI }], star: [0, 0], label: "みほん" },
      { draws: [{ pts: rotCW(5, TRI) }], star: [4, 0], label: "かく" },
    ],
    seps: ["rotate"],
  },
  overlay: {
    g: 4, s: 24,
    panes: [
      { statics: [{ pts: OV_A }] },
      { statics: [{ pts: OV_B }] },
      { draws: [{ pts: OV_A }, { pts: OV_B }], label: "かく" },
    ],
    seps: ["plus", "eq"],
  },
  decompose: {
    g: 4, s: 24,
    panes: [
      { statics: [{ pts: HOUSE }] },
      { statics: [{ pts: ROOF, closed: false }] },
      { draws: [{ pts: WALL, closed: false }], label: "かく" },
    ],
    seps: ["minus", "eq"],
  },
  fold: {
    g: 4, s: 24,
    panes: [
      { statics: [{ pts: SLANT, closed: false }] },
      { statics: [{ pts: F_WALL }] },
      { statics: [{ pts: F_WALL }], draws: [{ pts: flip(4, SLANT), closed: false }], label: "かく" },
    ],
    seps: ["fold", "eq"],
  },
};

/* ---- 描画（各ペインの原点ローカル座標。格子点 = (c*s, r*s)） ---- */
function DotGrid({ g, s }: { g: number; s: number }) {
  const dots: React.ReactNode[] = [];
  for (let r = 0; r < g; r++)
    for (let c = 0; c < g; c++)
      dots.push(<circle key={`${r}-${c}`} cx={c * s} cy={r * s} r={1.6} fill={INK} opacity={0.16} />);
  return <>{dots}</>;
}

const polyD = (pts: Pt[], s: number, closed: boolean) =>
  "M" + pts.map(([c, r]) => `${c * s} ${r * s}`).join(" L") + (closed ? " Z" : "");

function StaticPoly({ poly, s }: { poly: Poly; s: number }) {
  return (
    <path d={polyD(poly.pts, s, poly.closed !== false)} fill="none" stroke={INK}
      strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" opacity={0.9} />
  );
}

/* かく側は Poly を線分（点から点への 1 本）に分解し、1 path = 1 本で描く。
   閉ポリゴンは末尾に閉じ辺を足す。順序＝ pts 順（＝子どもが描く順）。 */
const toSegs = (polys: Poly[]): [Pt, Pt][] => {
  const segs: [Pt, Pt][] = [];
  for (const { pts, closed } of polys) {
    for (let i = 0; i < pts.length - 1; i++) segs.push([pts[i], pts[i + 1]]);
    if (closed !== false) segs.push([pts[pts.length - 1], pts[0]]);
  }
  return segs;
};

/* ★（起点）・◎（うつす先）マーカー。maker-figs と同意匠。 */
function starPts(x: number, y: number, r: number) {
  const a: string[] = [];
  for (let i = 0; i < 10; i++) {
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.42;
    a.push(`${(x + rr * Math.cos(ang)).toFixed(1)},${(y + rr * Math.sin(ang)).toFixed(1)}`);
  }
  return a.join(" ");
}
function Star({ x, y }: { x: number; y: number }) {
  return (
    <>
      <circle cx={x} cy={y} r={9} fill={TEAL} opacity={0.12} />
      <polygon points={starPts(x, y, 6)} fill={TEAL} />
    </>
  );
}
function Target({ x, y }: { x: number; y: number }) {
  return (
    <>
      <circle cx={x} cy={y} r={8} fill={TEAL} opacity={0.1} />
      <circle cx={x} cy={y} r={5} fill="none" stroke={TEAL} strokeWidth={2} />
      <circle cx={x} cy={y} r={1.6} fill={TEAL} />
    </>
  );
}

/* ペイン間の記号（→・鏡の線・90°回転・ずらす・折り返し・＋−＝） */
function SepMark({ sep, x, y, y0, W }: { sep: Sep; x: number; y: number; y0: number; W: number }) {
  if (sep === "arrow")
    return (
      <g stroke={MUTED} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={0.55}>
        <path d={`M${x - 11} ${y} H${x + 11}`} />
        <path d={`M${x + 5} ${y - 6} L${x + 11} ${y} L${x + 5} ${y + 6}`} />
      </g>
    );
  if (sep === "mirror")
    return (
      <line x1={x} y1={y0 - 8} x2={x} y2={y0 + W + 8} stroke={AXIS} strokeWidth={1.6}
        strokeDasharray="5 5" strokeLinecap="round" />
    );
  if (sep === "rotate")
    return (
      <g>
        <text x={x} y={y - 18} textAnchor="middle" fontSize={11} fill={MUTED}>90°</text>
        <g transform={`translate(${x},${y + 4})`} stroke={MUTED} fill="none" strokeWidth={2}
          strokeLinecap="round" strokeLinejoin="round">
          <path d="M-10 -3 A 10 10 0 1 1 -3 10" />
          <path d="M-7 8 L-3 10 L-1 6" />
        </g>
      </g>
    );
  if (sep === "shift")
    return (
      <g>
        <text x={x} y={y - 16} textAnchor="middle" fontSize={11} fill={MUTED}>ずらす</text>
        <g transform={`translate(${x},${y + 6}) rotate(45)`} stroke={MUTED} strokeWidth={2} fill="none"
          strokeLinecap="round" strokeLinejoin="round">
          <path d="M-10 0 H10" />
          <path d="M4 -6 L10 0 L4 6" />
        </g>
      </g>
    );
  if (sep === "fold")
    return (
      <g>
        <line x1={x} y1={y0 - 6} x2={x} y2={y0 + W + 6} stroke={AXIS} strokeWidth={1.2}
          strokeDasharray="4 4" strokeLinecap="round" />
        <g fill="none" stroke={MUTED} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <path d={`M${x - 9} ${y + 4} A 9 9 0 0 1 ${x + 9} ${y + 4}`} />
          <path d={`M${x + 9} ${y + 4} l -4 -3 m 4 3 l -1 5`} />
        </g>
      </g>
    );
  const s7 = 7;
  const d = sep === "plus" ? `M${x - s7} ${y} H${x + s7} M${x} ${y - s7} V${y + s7}`
    : sep === "minus" ? `M${x - s7} ${y} H${x + s7}`
      : `M${x - s7} ${y - 3.5} H${x + s7} M${x - s7} ${y + 3.5} H${x + s7}`;
  return <path d={d} stroke={INK} strokeWidth={2.4} strokeLinecap="round" />;
}

const VB_W = 340;
const VB_H = 172;
const MX = 16;

function Tracing({ draws, spec }: { draws: Poly[]; spec: Spec }) {
  // 星の起点、重ねる2図形の順など、種類ごとの描き順を保つ。
  const strokes = useMemo(() => toSegs(draws), [draws]);
  const ref = useLineDrawing(strokes, spec.g);
  return (
    <g ref={ref} fill="none" stroke={TEAL} strokeWidth={2.6} strokeLinecap="round">
      {strokes.map(([a,b], i) => (
        <path key={i} className="cs-seg" pathLength={100}
          d={`M${a[0] * spec.s} ${a[1] * spec.s} L${b[0] * spec.s} ${b[1] * spec.s}`} />
      ))}
    </g>
  );
}

function TaskDemo({ slug }: { slug: string }) {
  const spec = SPEC[slug] ?? SPEC.copy;
  const W = (spec.g - 1) * spec.s;
  const n = spec.panes.length;
  const gap = (VB_W - 2 * MX - n * W) / (n - 1);
  const y0 = n === 2 ? 16 : 40;
  return (
    <svg key={slug} viewBox={`0 0 ${VB_W} ${VB_H}`} className="cstudio-svg" role="img"
      aria-label="お手本の形を、点格子に 1 本ずつ描き上げる実演アニメーション">
      {spec.panes.map((pane, pi) => (
        <g key={pi} transform={`translate(${MX + pi * (W + gap)},${y0})`}>
          <DotGrid g={spec.g} s={spec.s} />
          {pane.statics?.map((p, i) => <StaticPoly key={`s${i}`} poly={p} s={spec.s} />)}
          {pane.draws && <Tracing draws={pane.draws} spec={spec} />}
          {pane.joins?.map(([c, r], i) => (
            <circle key={`j${i}`} cx={c * spec.s} cy={r * spec.s} r={3.2}
              fill="none" stroke={TEAL} strokeWidth={1.6} />
          ))}
          {pane.star && <Star x={pane.star[0] * spec.s} y={pane.star[1] * spec.s} />}
          {pane.target && <Target x={pane.target[0] * spec.s} y={pane.target[1] * spec.s} />}
          {pane.label && (
            <text x={W / 2} y={W + 22} textAnchor="middle" fontSize={11} fill={MUTED}>{pane.label}</text>
          )}
        </g>
      ))}
      {spec.seps.map((sep, si) => (
        <SepMark key={si} sep={sep} x={MX + (si + 1) * (W + gap) - gap / 2} y={y0 + W / 2} y0={y0} W={W} />
      ))}
    </svg>
  );
}

/* 採用モックのビルドが TaskDemo を独自に export するため、公開画面では別名を使う。 */
export { TaskDemo as ProblemDemo };
