/* =========================================================================
   立体模写メーカー専用の PDF / プレビュー ヘルパ（横長 矩形格子＋点線＝隠れ線）
   products/print.ts（次元非依存プリミティブ・SSOT）を import 流用する。
   盤面は横長の矩形（cols×rows）。点間隔は縦横で等しく保ち（セル＝正方形）、
   斜め線が歪まないようにする。ペインは正方形でないため、gridFor/paneSize は
   使わず、矩形ペイン用のレイアウト計算（solidGridFor / solidPaneH）を持つ。
   production の MakerApp / print.ts には一切手を入れない（回帰リスクゼロ）。
   ========================================================================= */
import {
  PAPER, KGAP, KPAD, CELL_PAD, PRINT_INK, NAME_BAND_MM, nameBandSvgString,
  dotRadius, edgeWidth, gridGeometry,
  type PaperKey, type PairLayout,
} from "../products/print";
import { AXIS_INK } from "../maker/core/geometry";
// 300dpi 焼き込み・ロゴ読み込みは全メーカー共通実装（maker/core/page-svg）を流用。
// MakerSolidApp が "./solid-print" 経由で参照しているため re-export で入口を維持する。
import { PX_PER_MM, svgToPng, loadLogo, type LogoInfo } from "../maker/core/page-svg";

export { PX_PER_MM, svgToPng, loadLogo, type LogoInfo };

export type LineStyle = "solid" | "dashed";          // 見える辺 / 隠れ辺
export type SPoint = { c: number; r: number };
export type SEdge = { a: SPoint; b: SPoint; style: LineStyle };

// 点線パターン。step（点間隔）に比例させ、ペイン寸法が変わっても密度を一定に。
function dashFor(step: number) {
  return `${(step * 0.55).toFixed(2)} ${(step * 0.4).toFixed(2)}`;
}

// 格子の縦横比（点の並びのアスペクト）。横長 → ar > 1。
export function gridAspect(cols: number, rows: number) {
  return (cols - 1) / Math.max(1, rows - 1);
}

// 矩形ペインの「高さ」最大値。pw = ph * ar。ペア（みほん＋うつす）が cell に収まる ph。
function solidPaneH(cellW: number, cellH: number, pair: PairLayout, ar: number): number {
  if (pair === "horizontal") {
    // 横並び: 幅 = 2pw + gap = ph(2·ar + KGAP), 高さ = ph(1 + KPAD)
    return Math.min(cellW / (2 * ar + KGAP), cellH / (1 + KPAD));
  }
  // 上下: 幅 = pw = ph·ar, 高さ = 2ph + gap + 2pad = ph(2 + KGAP + 2·KPAD)
  return Math.min(cellW / ar, cellH / (2 + KGAP + 2 * KPAD));
}

// count 個のペアを W×H(mm) に詰める cols×rows を、ペイン高さ最大で総当たり探索。
export function solidGridFor(
  count: number, pair: PairLayout, W: number, H: number, margin: number, ar: number,
): { cols: number; rows: number } {
  const usableW = W - margin * 2;
  const usableH = H - margin * 2;
  let best = { cols: 1, rows: count, score: -1 };
  for (let cols = 1; cols <= count; cols++) {
    const rows = Math.ceil(count / cols);
    const ph = solidPaneH(usableW / cols, usableH / rows, pair, ar);
    const blanks = cols * rows - count;
    const score = ph * (1 - 0.04 * (blanks / count));
    if (score > best.score) best = { cols, rows, score };
  }
  return { cols: best.cols, rows: best.rows };
}

// 1ペイン（矩形盤面）を mm 座標の SVG 断片で描く。点間隔は縦横で等しく中央寄せ。
// showDots=false（背景の点をとる）で格子ドットを省く。frame=true でかくマス側に薄い矩形枠を添える
// （枠は AXIS_INK の細い実線＝隠れ辺の点線＝PRINT_INK 破線とは色・線種で区別）。
export function solidPaneSvgString(
  x: number, y: number, paneW: number, paneH: number,
  cols: number, rows: number, edges: SEdge[], showLines: boolean, dotScale: number,
  showDots: boolean = true, frame: boolean = false, fixedStep?: number,
): string {
  const geo = gridGeometry(x, y, paneW, paneH, cols, rows);
  // fixedStep: 巻の中で点の間隔をそろえるとき（いちばん大きい盤面の間隔で、小さい盤面もペインの中央に置く）
  const step = fixedStep ?? geo.step;
  const gw = step * (cols - 1), gh = step * (rows - 1);
  const ox = x + (paneW - gw) / 2, oy = y + (paneH - gh) / 2;
  const P = (c: number, r: number) => ({ x: ox + c * step, y: oy + r * step });
  const paneMin = Math.min(paneW, paneH);
  const dotR = dotRadius(paneMin, dotScale);
  const lineW = edgeWidth(paneMin);
  let s = "";
  if (showLines) {
    for (const e of edges) {
      const a = P(e.a.c, e.a.r), b = P(e.b.c, e.b.r);
      const dash = e.style === "dashed" ? ` stroke-dasharray="${dashFor(step)}"` : "";
      s += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${PRINT_INK}" stroke-width="${lineW}" stroke-linecap="round" stroke-linejoin="round"${dash}/>`;
    }
  }
  if (showDots) {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const p = P(c, r);
        s += `<circle cx="${p.x}" cy="${p.y}" r="${dotR}" fill="${PRINT_INK}"/>`;
      }
    }
  }
  // 発展の「見えない かど」の印（白抜きの ○）。点の上に重ねて、どの点かが読めるよう点より大きく描く。
  if (frame) {
    // 格子の外周に少し余白を足した矩形枠（点を消した書き込み欄の目印）。
    const fx = ox - step * 0.5, fy = oy - step * 0.5;
    const fw = gw + step, fh = gh + step;
    const sw = Math.max(0.25, lineW * 0.55);
    s += `<rect x="${fx}" y="${fy}" width="${fw}" height="${fh}" fill="none" stroke="${AXIS_INK}" stroke-width="${sw}"/>`;
  }
  return s;
}

/* no・mode・count は基礎と発展が使う。mode 未設定＝応用（見出しなし）。
   trace＝発展。点線つきのお手本を点線ごと写す（見出しに番号と「点線も点線のまま」の指示を出す）
   count＝基礎。写したあと積み木の数をかぞえる（見出しに答えを書く（　）。こたえは巻の最後） */
export type SolidPageProblem = {
  cols: number; rows: number; edges: SEdge[];
  no?: number; mode?: "trace" | "count"; count?: number;
};
export type SolidUnit = { cols: number; rows: number };

/* 巻の中で点の間隔をそろえるための基準の盤面（巻でいちばん広い横・縦）。 */
export function solidUnitOf(problems: { cols: number; rows: number }[]): SolidUnit | undefined {
  if (!problems.length) return undefined;
  return { cols: Math.max(...problems.map((p) => p.cols)), rows: Math.max(...problems.map((p) => p.rows)) };
}

const JP_FONT = "'Hiragino Sans','Yu Gothic','Meiryo',sans-serif";
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
// 文字の幅（em）の見積もり。全角 1・半角 0.55。セルに収まる大きさを決めるのに使う。
const emWidth = (t: string) => [...t].reduce((w, c) => w + (c.charCodeAt(0) < 0x2000 ? 0.55 : 1), 0);
function fitText(x: number, y: number, t: string, size: number, maxW: number, fill: string, bold = false): string {
  const fs = Math.min(size, maxW / Math.max(1, emWidth(t)));
  return `<text x="${x}" y="${y}" font-family="${JP_FONT}" font-size="${fs.toFixed(2)}"${bold ? ' font-weight="bold"' : ""} fill="${fill}">${esc(t)}</text>`;
}

/* 発展の問題の上に置く 2 行（問題番号と指示・点線の意味）。 */
export function solidCaption(p: SolidPageProblem): [string, string] | null {
  if (!p.mode) return null;
  const no = p.no ? `もんだい ${p.no}` : "もんだい";
  if (p.mode === "count") return [`${no}　うつしたら、つみきが なんこ あるか かぞえよう。`, "見えない ところにも つみきが あるかも。うかんで いる つみきは ないよ。"];
  return [`${no}　点線も 点線の まま うつそう。`, "点線は、うしろに かくれて 見えない 辺。"];
}
const CAP_FS = 3.4, NOTE_FS = 2.9;
const CAPTION_H = CAP_FS * 1.35 + NOTE_FS * 1.35 + 1.2;
// 積み木の数を書く欄（書き込む点の欄の下・大きめの枠と「こ」）。幅＝「こたえ」15＋枠 24＋「こ」8
const ANSWER_BOX_W = 24, ANSWER_BOX_H = 12, ANSWER_H = ANSWER_BOX_H + 4, ANSWER_ROW_W = 15 + ANSWER_BOX_W + 8;
function answerBoxSvg(x: number, y: number): string {
  let s = fitText(x, y + ANSWER_BOX_H * 0.68, "こたえ", 4, 20, "#222222", true);
  const bx = x + 15;
  s += `<rect x="${bx}" y="${y}" width="${ANSWER_BOX_W}" height="${ANSWER_BOX_H}" rx="1.5" fill="none" stroke="${PRINT_INK}" stroke-width="0.4"/>`;
  s += fitText(bx + ANSWER_BOX_W + 2, y + ANSWER_BOX_H * 0.75, "こ", 6, 10, "#222222", true);
  return s;
}

export function buildSolidPageSvg(opts: {
  paper: typeof PAPER[PaperKey];
  problems: SolidPageProblem[];
  pageNo: number;
  pageCount: number;
  marginMm: number;
  problemsPerPage: number;
  pairLayout: PairLayout;
  nameField: boolean;
  dotScale: number;
  logo: LogoInfo | null;
  noDots?: boolean; // true=背景の点をとる（かくマス側に薄い矩形枠を添える）
  unit?: SolidUnit; // 巻の基準の盤面。渡すと巻の全ページで点の間隔とペインの大きさがそろう
}): string {
  const { paper, problems, pageNo, pageCount, marginMm, problemsPerPage, pairLayout, nameField, dotScale, logo } = opts;
  const showDots = !opts.noDots;
  const W = paper.w, H = paper.h;
  const footerH = 12;
  const nameH = nameField ? NAME_BAND_MM : 0;
  // セル割りは、このページで最も横長な図形のアスペクトに合わせる（幅広図形も収まるよう）。
  const pageAr = opts.unit ? gridAspect(opts.unit.cols, opts.unit.rows)
    : problems.reduce((m, p) => Math.max(m, gridAspect(p.cols, p.rows)), 0.1);
  // 見出しは上、答えの欄は下にとる（capH＝上下を合わせた、図に使えない高さ）
  const topH = problems.some((p) => p.mode) ? CAPTION_H : 0;
  const capH = topH + (problems.some((p) => p.mode === "count") ? ANSWER_H : 0);
  const { cols: gcols, rows: grows } = solidGridFor(problemsPerPage, pairLayout, W, H - footerH - nameH, marginMm, pageAr);
  const cellW = (W - marginMm * 2) / gcols;
  const cellH = (H - marginMm * 2 - footerH - nameH) / grows;

  let body = "";
  if (nameField) body += nameBandSvgString(W, marginMm);
  problems.forEach((p, idx) => {
    const u = opts.unit ?? p;
    const ar = gridAspect(u.cols, u.rows);
    const pad = Math.min(cellW, cellH) * CELL_PAD;
    const ph = solidPaneH(cellW - pad * 2, cellH - pad * 2 - capH, pairLayout, ar);
    const pw = ph * ar;
    const step = opts.unit ? gridGeometry(0, 0, pw, ph, u.cols, u.rows).step : undefined;
    const gap = ph * KGAP;
    const aSize = gap * 0.9;
    const hd = aSize * 0.3;
    const col = idx % gcols;
    const row = Math.floor(idx / gcols);
    const cx = marginMm + col * cellW;
    const cy0 = marginMm + nameH + row * cellH;
    const cap = solidCaption(p);
    if (cap) {
      const tx = marginMm + col * cellW + pad, tw = cellW - pad * 2;
      body += fitText(tx, cy0 + pad + CAP_FS, cap[0], CAP_FS, tw, "#222222", true);
      if (cap[1]) body += fitText(tx, cy0 + pad + CAP_FS * 1.35 + NOTE_FS, cap[1], NOTE_FS, tw, "#666666");
    }
    const cy = cy0 + topH;
    if (pairLayout === "horizontal") {
      const pairW = pw * 2 + gap;
      const sx = cx + (cellW - pairW) / 2;
      const sy = cy + (cellH - capH - ph) / 2;
      body += solidPaneSvgString(sx, sy, pw, ph, p.cols, p.rows, p.edges, true, dotScale, showDots, false, step);
      body += solidPaneSvgString(sx + pw + gap, sy, pw, ph, p.cols, p.rows, [], false, dotScale, showDots, opts.noDots, step);
      body += `<path d="M0 0 L${aSize} 0 M${aSize - hd} ${-hd} L${aSize} 0 L${aSize - hd} ${hd}" transform="translate(${sx + pw + (gap - aSize) / 2},${sy + ph / 2})" fill="none" stroke="${PRINT_INK}" stroke-width="${Math.max(0.35, aSize * 0.04)}" stroke-linejoin="round" stroke-linecap="round"/>`;
      if (p.mode === "count") body += answerBoxSvg(sx + pw + gap + (pw - ANSWER_ROW_W) / 2, sy + ph + 3);
    } else {
      const pairH = ph * 2 + gap;
      const sx = cx + (cellW - pw) / 2;
      const sy = cy + (cellH - capH - pairH) / 2;
      body += solidPaneSvgString(sx, sy, pw, ph, p.cols, p.rows, p.edges, true, dotScale, showDots, false, step);
      body += solidPaneSvgString(sx, sy + ph + gap, pw, ph, p.cols, p.rows, [], false, dotScale, showDots, opts.noDots, step);
      body += `<path d="M0 0 L0 ${aSize} M${-hd} ${aSize - hd} L0 ${aSize} L${hd} ${aSize - hd}" transform="translate(${sx + pw / 2},${sy + ph + (gap - aSize) / 2})" fill="none" stroke="${PRINT_INK}" stroke-width="${Math.max(0.35, aSize * 0.04)}" stroke-linejoin="round" stroke-linecap="round"/>`;
      if (p.mode === "count") body += answerBoxSvg(sx + (pw - ANSWER_ROW_W) / 2, sy + pairH + 3);
    }
  });

  return pageSvgDoc(W, H, body + footerSvg(W, H, marginMm, logo, pageNo, pageCount));
}

// フッター: ロゴ（左）＋ ページ番号（右）
function footerSvg(W: number, H: number, marginMm: number, logo: LogoInfo | null, pageNo: number, pageCount: number): string {
  const fy = H - marginMm - 6.5;
  let footer = "";
  if (logo) {
    const lw = 6.5 * (logo.w / logo.h);
    footer += `<image href="${logo.url}" x="${marginMm}" y="${fy}" width="${lw}" height="6.5"/>`;
  }
  footer += `<text x="${W - marginMm}" y="${fy + 5}" text-anchor="end" font-family="${JP_FONT}" font-size="2.8" fill="#888888" letter-spacing="0.3">P ${pageNo} / ${pageCount}</text>`;
  return footer;
}
function pageSvgDoc(W: number, H: number, inner: string): string {
  const pxW = Math.round(W * PX_PER_MM);
  const pxH = Math.round(H * PX_PER_MM);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${pxW}" height="${pxH}"><rect width="${W}" height="${H}" fill="#FFFFFF"/>${inner}</svg>`;
}

/* ===================== 基礎のこたえ（巻の最後にまとめる） =====================
   積み木の数をかぞえる問題（mode="count"）のお手本と個数を 1 枚に 8 問（たて 2×4・よこ 4×2）。
   図の点の間隔は巻の中でそろえる（unit）。 */
const ANSWERS_PER_PAGE = 8;
export function solidAnswerProblems(problems: SolidPageProblem[]): SolidPageProblem[] {
  return problems.filter((p) => p.mode === "count" && p.count !== undefined);
}
export function solidAnswerPageCount(problems: SolidPageProblem[]): number {
  return Math.ceil(solidAnswerProblems(problems).length / ANSWERS_PER_PAGE);
}
export function buildSolidAnswerPageSvg(opts: {
  paper: typeof PAPER[PaperKey];
  problems: SolidPageProblem[];   // 巻の全問（個数のある問題だけを拾う）
  answerPage: number;             // こたえの何枚目か（1 から）
  pageNo: number;
  pageCount: number;
  marginMm: number;
  dotScale: number;
  logo: LogoInfo | null;
  unit?: SolidUnit;
}): string {
  const { paper, marginMm, dotScale, logo } = opts;
  const W = paper.w, H = paper.h;
  const list = solidAnswerProblems(opts.problems).slice((opts.answerPage - 1) * ANSWERS_PER_PAGE, opts.answerPage * ANSWERS_PER_PAGE);
  const cols = paper.landscape ? 4 : 2, rows = paper.landscape ? 2 : 4;
  const headH = 14, footerH = 12, labelH = 6;
  const cellW = (W - marginMm * 2) / cols, cellH = (H - marginMm * 2 - headH - footerH) / rows;
  const u = opts.unit ?? solidUnitOf(list) ?? { cols: 2, rows: 2 };
  const ar = gridAspect(u.cols, u.rows);
  const pad = Math.min(cellW, cellH) * CELL_PAD;
  const ph = Math.min((cellW - pad * 2) / ar, cellH - pad * 2 - labelH), pw = ph * ar;
  const step = gridGeometry(0, 0, pw, ph, u.cols, u.rows).step;
  let body = fitText(marginMm, marginMm + 6, "こたえ", 6, W - marginMm * 2, "#222222", true);
  body += fitText(marginMm, marginMm + 11.5, "つみきの かず（見えない つみきも かぞえる）", 3.4, W - marginMm * 2, "#444444");
  list.forEach((p, i) => {
    const x = marginMm + (i % cols) * cellW, y = marginMm + headH + Math.floor(i / cols) * cellH;
    body += fitText(x + pad, y + pad + 4, `${p.no ? `もんだい ${p.no}` : "もんだい"}　${p.count}こ`, 4, cellW - pad * 2, "#222222", true);
    body += solidPaneSvgString(x + (cellW - pw) / 2, y + pad + labelH, pw, ph, p.cols, p.rows, p.edges, true, dotScale, true, false, step);
  });
  return pageSvgDoc(W, H, body + footerSvg(W, H, marginMm, logo, opts.pageNo, opts.pageCount));
}
