// 記事の本文挿絵を、手描き水彩の場面画から「点と線の図解」へ置き換えるための書き出しスクリプト。
// 既存の比較図（point-drawing-guide/01-compare-three-tasks.webp）と同じ色・線・フォントで、
// 1536×1024（3:2・Illustration の landscape）の WebP を書き出す。
//
//   node scripts/export-article-diagrams.mjs            # 全部
//   node scripts/export-article-diagrams.mjs three-elements gradual   # 名前の一部で絞る
//
// 文字は IBM Plex Sans JP（scripts/kdp/fonts）。fontconfig にこのフォルダだけを読ませる。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.resolve(HERE, "..");
const FONT_DIR = path.join(HERE, "kdp", "fonts").replace(/\\/g, "/");
const fcDir = fs.mkdtempSync(path.join(os.tmpdir(), "tenzu-fc-"));
const fcConf = path.join(fcDir, "fonts.conf");
fs.writeFileSync(
  fcConf,
  `<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig><dir>${FONT_DIR}</dir><alias><family>serif</family><prefer><family>IBM Plex Sans JP</family></prefer></alias><alias><family>sans-serif</family><prefer><family>IBM Plex Sans JP</family></prefer></alias><alias><family>monospace</family><prefer><family>IBM Plex Sans JP</family></prefer></alias><cachedir>${fcDir.replace(/\\/g, "/")}/cache</cachedir></fontconfig>`,
);
process.env.FONTCONFIG_FILE = fcConf;
const sharp = (await import("sharp")).default;

/* ---------- 色・寸法 ---------- */
const W = 1536;
const H = 1024;
const INK = "#1b202c";
const SUB = "#787d87";
const TEAL = "#316670";
const TEAL_SOFT = "#e4eeee";
const LINE = "#c9c7c3";
const PAPER = "#f4f2ec";
const WOOD = "#eee7d8";
const FONT = "IBM Plex Sans JP";

/* ---------- 部品 ---------- */
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const T = (x, y, s, o = {}) =>
  `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${o.size ?? 56}" font-weight="${o.w ?? 400}" fill="${o.fill ?? INK}" text-anchor="${o.a ?? "middle"}">${esc(s)}</text>`;
const B = (x, y, s, o = {}) => T(x, y, s, { w: 700, ...o });
const rect = (x, y, w, h, o = {}) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.rx ?? 20}" fill="${o.fill ?? "#fff"}" stroke="${o.stroke ?? LINE}" stroke-width="${o.sw ?? 3}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ""}/>`;
const card = (x, y, w, h, o = {}) => rect(x, y, w, h, o);
const seg = (x1, y1, x2, y2, o = {}) =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${o.c ?? INK}" stroke-width="${o.w ?? 8}" stroke-linecap="round"${o.dash ? ` stroke-dasharray="${o.dash}"` : ""}/>`;
const poly = (pts, o = {}) =>
  `<polygon points="${pts.map((p) => p.join(",")).join(" ")}" fill="${o.fill ?? "none"}" stroke="${o.c ?? INK}" stroke-width="${o.w ?? 6}" stroke-linejoin="round"${o.dash ? ` stroke-dasharray="${o.dash}"` : ""}/>`;
const pline = (pts, o = {}) =>
  `<polyline points="${pts.map((p) => p.join(",")).join(" ")}" fill="none" stroke="${o.c ?? INK}" stroke-width="${o.w ?? 6}" stroke-linejoin="round" stroke-linecap="round"${o.dash ? ` stroke-dasharray="${o.dash}"` : ""}/>`;
const circle = (cx, cy, r, o = {}) =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${o.fill ?? "none"}" stroke="${o.c ?? "none"}" stroke-width="${o.w ?? 0}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ""}/>`;
const DASH = "2 16"; // 既存図の「次に引く線」と同じ、丸い点の破線

// 開いた矢じり（既存図の「→」に合わせた灰色の矢印）
function arrow(x1, y1, x2, y2, o = {}) {
  const c = o.c ?? SUB;
  const w = o.w ?? 6;
  const hl = o.head ?? 24;
  const a = Math.atan2(y2 - y1, x2 - x1);
  const h1 = [x2 - hl * Math.cos(a - 0.6), y2 - hl * Math.sin(a - 0.6)];
  const h2 = [x2 - hl * Math.cos(a + 0.6), y2 - hl * Math.sin(a + 0.6)];
  let s = seg(x1, y1, x2, y2, { c, w, dash: o.dash });
  s += pline([h1, [x2, y2], h2], { c, w });
  if (o.both) {
    const b1 = [x1 + hl * Math.cos(a - 0.6), y1 + hl * Math.sin(a - 0.6)];
    const b2 = [x1 + hl * Math.cos(a + 0.6), y1 + hl * Math.sin(a + 0.6)];
    s += pline([b1, [x1, y1], b2], { c, w });
  }
  return s;
}

// 点の盤面。lines は [c1,r1,c2,r2]（盤面の列・行）
function board(x, y, cols, rows, s, o = {}) {
  const r = o.r ?? Math.max(4, Math.min(11, s * 0.085));
  const lw = o.lw ?? Math.max(4, Math.min(9, s * 0.07));
  const P = (c, rr) => [x + c * s, y + rr * s];
  let out = "";
  for (const [c1, r1, c2, r2] of o.lines ?? []) {
    const [a, b] = [P(c1, r1), P(c2, r2)];
    out += seg(a[0], a[1], b[0], b[1], { w: lw, c: o.lineColor ?? INK });
  }
  for (const [c1, r1, c2, r2] of o.next ?? []) {
    const [a, b] = [P(c1, r1), P(c2, r2)];
    out += seg(a[0], a[1], b[0], b[1], { w: lw * 0.75, c: TEAL, dash: `2 ${Math.round(lw * 2)}` });
  }
  for (let rr = 0; rr < rows; rr++)
    for (let c = 0; c < cols; c++) out += circle(...P(c, rr), r, { fill: o.dotColor ?? INK });
  return out;
}

// 紙（白い長方形・薄い影）
const sheet = (x, y, w, h, o = {}) =>
  `<rect x="${x + 6}" y="${y + 8}" width="${w}" height="${h}" rx="6" fill="#e9e7e1"/>` +
  rect(x, y, w, h, { rx: 6, stroke: o.stroke ?? LINE, sw: o.sw ?? 3 });

// 鉛筆（中心・角度）
function pencil(cx, cy, deg, len = 230) {
  const w = 26;
  const body = len - 46;
  return `<g transform="translate(${cx},${cy}) rotate(${deg})">
    <rect x="${-len / 2}" y="${-w / 2}" width="${body}" height="${w}" fill="${WOOD}" stroke="${INK}" stroke-width="4"/>
    <rect x="${-len / 2}" y="${-w / 2}" width="22" height="${w}" fill="${TEAL_SOFT}" stroke="${INK}" stroke-width="4"/>
    <polygon points="${-len / 2 + body},${-w / 2} ${len / 2},0 ${-len / 2 + body},${w / 2}" fill="#fff" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <polygon points="${len / 2 - 14},-4 ${len / 2},0 ${len / 2 - 14},4" fill="${INK}"/>
  </g>`;
}

// 等角の箱。B0 = 手前の下の角。W 右上へ・D 左上へ・Hh 上へ（単位 s）
function isoPts(cx, cy, s, Wn, Dn, Hn) {
  const r = [0.866 * s, -0.5 * s];
  const l = [-0.866 * s, -0.5 * s];
  const u = [0, -s];
  const b0 = [cx - (Wn - Dn) * 0.433 * s, cy + (Hn * s + (Wn + Dn) * 0.5 * s) / 2];
  const add = (p, v, k) => [p[0] + v[0] * k, p[1] + v[1] * k];
  const B0 = b0;
  const BW = add(B0, r, Wn);
  const BD = add(B0, l, Dn);
  const T0 = add(B0, u, Hn);
  const TW = add(T0, r, Wn);
  const TD = add(T0, l, Dn);
  const TWD = add(TW, l, Dn);
  return { r, l, u, B0, BW, BD, T0, TW, TD, TWD };
}
function isoBox(cx, cy, s, Wn, Dn, Hn, o = {}) {
  const p = isoPts(cx, cy, s, Wn, Dn, Hn);
  let out = "";
  if (o.shade) {
    out += poly([p.T0, p.TW, p.TWD, p.TD], { fill: PAPER, w: 0, c: "none" });
    out += poly([p.B0, p.BW, p.TW, p.T0], { fill: "#e2dccd", w: 0, c: "none" });
    out += poly([p.B0, p.BD, p.TD, p.T0], { fill: WOOD, w: 0, c: "none" });
  }
  const lw = o.lw ?? 7;
  const E = [
    [p.B0, p.BW], [p.B0, p.BD], [p.BW, p.TW], [p.BD, p.TD],
    [p.T0, p.TW], [p.T0, p.TD], [p.TW, p.TWD], [p.TD, p.TWD],
  ];
  for (const [a, b] of E) out += seg(a[0], a[1], b[0], b[1], { w: lw });
  // 手前の縦の辺（強調）
  out += seg(p.B0[0], p.B0[1], p.T0[0], p.T0[1], { w: o.hiEdge ? lw + 5 : lw, c: o.hiEdge ? TEAL : INK });
  return { svg: out, p };
}

// 積み木の家（2×2 の積み木＋三角の屋根）。cx=中心・bottom=下端・u=積み木1個の辺
function blockHouse(cx, bottom, u, o = {}) {
  const x0 = cx - u;
  let out = "";
  const fills = [WOOD, PAPER, PAPER, WOOD];
  let k = 0;
  for (let rr = 0; rr < 2; rr++)
    for (let c = 0; c < 2; c++)
      out += `<rect x="${x0 + c * u}" y="${bottom - (rr + 1) * u}" width="${u}" height="${u}" fill="${o.ghost ? "none" : fills[k++]}" stroke="${o.ghost ? SUB : INK}" stroke-width="${o.ghost ? 4 : 6}"${o.ghost ? ` stroke-dasharray="10 10"` : ""}/>`;
  out += poly(
    [[x0, bottom - 2 * u], [cx, bottom - 3 * u], [x0 + 2 * u, bottom - 2 * u]],
    o.ghost ? { c: SUB, w: 4, dash: "10 10" } : { fill: TEAL_SOFT, w: 6 },
  );
  return out;
}

const pill = (cx, cy, w, h, s, o = {}) =>
  rect(cx - w / 2, cy - h / 2, w, h, { rx: h / 2, fill: o.fill ?? TEAL, stroke: o.stroke ?? o.fill ?? TEAL, sw: o.sw ?? 3, dash: o.dash }) +
  T(cx, cy + (o.size ?? 44) * 0.36, s, { size: o.size ?? 44, w: o.weight ?? 700, fill: o.color ?? "#fff" });

const numBadge = (cx, cy, n) => circle(cx, cy, 30, { fill: TEAL }) + T(cx, cy + 12, n, { size: 34, w: 700, fill: "#fff" });

/* ---------- レイアウト ---------- */
const CY = 72;
const CH = 880;
const X2 = [56, 824];
const W2 = 656;
const X3 = [56, 560, 1064]; // 幅 416・間 88（矢印を置く）
const W3 = 416;
const cx3 = (i) => X3[i] + W3 / 2;
const cx2 = (i) => X2[i] + W2 / 2;
const titleY = CY + 108;

function frame(inner, w = W, h = H) {
  return `<svg xmlns="http://www.w3.org/2000/svg" xml:lang="ja" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs><pattern id="bgdot" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="12" cy="12" r="1.6" fill="#dadada"/></pattern></defs>
  <rect width="${w}" height="${h}" fill="#fff"/><rect width="${w}" height="${h}" fill="url(#bgdot)"/>
  ${inner}</svg>`;
}
const cards3 = () => [0, 1, 2].map((i) => card(X3[i], CY, W3, CH)).join("");
const arrows3 = (y = 520) =>
  arrow(X3[0] + W3 + 18, y, X3[1] - 18, y) + arrow(X3[1] + W3 + 18, y, X3[2] - 18, y);
const cards2 = () => [0, 1].map((i) => card(X2[i], CY, W2, CH)).join("");

/* ---------- 図 ---------- */
const FIGS = {
  // 家庭 Q&A 01：積み木と、紙に描いた形を見比べる
  "family-shape-spatial-qa/01-shapes-at-home-diagram": () => {
    let s = cards2();
    s += B(cx2(0), titleY, "積み木");
    s += B(cx2(1), titleY, "紙に描く");
    s += blockHouse(cx2(0), 760, 150);
    s += board(cx2(1) - 240, 340, 5, 4, 120, {
      lines: [[1, 1, 2, 0], [2, 0, 3, 1], [1, 1, 3, 1], [1, 1, 1, 3], [3, 1, 3, 3], [1, 3, 3, 3], [2, 1, 2, 3], [1, 2, 3, 2]],
    });
    s += arrow(X2[0] + W2 + 16, 540, X2[1] - 16, 540, { both: true, head: 20 });
    s += T(cx2(0), 870, "形を手でつくる", { size: 46, fill: SUB });
    s += T(cx2(1), 870, "見て、同じ形を描く", { size: 46, fill: SUB });
    return s;
  },

  // 遊び・ことば・紙（家庭 Q&A 02 と 空間認識 02 で共用）
  "spatial-recognition/02-three-lanes-diagram": () => {
    let s = cards3();
    s += B(cx3(0), titleY, "遊び");
    s += B(cx3(1), titleY, "ことば");
    s += B(cx3(2), titleY, "紙");
    // 遊び：四角い積み木と、回す三角
    s += `<rect x="${cx3(0) - 170}" y="480" width="150" height="150" fill="${WOOD}" stroke="${INK}" stroke-width="6"/>`;
    s += poly([[cx3(0) + 10, 630], [cx3(0) + 90, 490], [cx3(0) + 170, 630]], { fill: TEAL_SOFT });
    s += `<path d="M ${cx3(0) + 20} 440 A 90 90 0 0 1 ${cx3(0) + 160} 440" fill="none" stroke="${TEAL}" stroke-width="6" stroke-linecap="round"/>`;
    s += pline([[cx3(0) + 140, 420], [cx3(0) + 160, 440], [cx3(0) + 172, 414]], { c: TEAL, w: 6 });
    s += T(cx3(0), 800, "形を手で動かす", { size: 46, fill: SUB });
    // ことば：3×3 の棚と「上から2段め、右はし」
    const gx = cx3(1) - 150;
    for (let rr = 0; rr < 3; rr++)
      for (let c = 0; c < 3; c++)
        s += `<rect x="${gx + c * 100}" y="${300 + rr * 100}" width="100" height="100" fill="${rr === 1 && c === 2 ? TEAL_SOFT : "#fff"}" stroke="${rr === 1 && c === 2 ? TEAL : INK}" stroke-width="${rr === 1 && c === 2 ? 7 : 4}"/>`;
    s += T(cx3(1), 700, "「上から2段め、", { size: 46 });
    s += T(cx3(1), 762, "右はし」", { size: 46 });
    s += T(cx3(1), 860, "場所をことばで", { size: 46, fill: SUB });
    // 紙：点の盤面に描きかけ
    s += board(cx3(2) - 150, 330, 4, 4, 100, { lines: [[0, 0, 3, 0], [3, 0, 3, 3], [0, 0, 3, 3]], next: [[0, 3, 3, 3]] });
    s += pencil(cx3(2) + 110, 700, -35, 200);
    s += T(cx3(2), 860, "数分だけ写す", { size: 46, fill: SUB });
    return s;
  },

  // 家庭 Q&A 03：遠い見本と、手元の見本
  "family-shape-spatial-qa/03-near-model-diagram": () => {
    let s = cards2();
    s += B(cx2(0), titleY, "黒板を写す");
    s += B(cx2(1), titleY, "手元の見本を写す");
    // 左：黒板（上）と手元の紙（下）、長い行き来
    const L = cx2(0);
    s += rect(L - 200, 250, 400, 190, { rx: 10, fill: "#eef1ef", stroke: INK, sw: 6 });
    s += poly([[L - 80, 400], [L, 290], [L + 80, 400]], { w: 6 });
    s += sheet(L - 110, 700, 220, 150);
    s += board(L - 60, 740, 3, 2, 60, { r: 6, lines: [[0, 1, 1, 0]] });
    s += arrow(L - 150, 470, L - 150, 680, { both: true, c: TEAL });
    s += T(L - 110, 590, "行き来が大きい", { size: 46, a: "start", fill: TEAL, w: 700 });
    // 右：見本カードと紙を並べる、短い行き来
    const R = cx2(1);
    s += sheet(R - 260, 380, 210, 260);
    s += T(R - 155, 430, "みほん", { size: 34, fill: SUB });
    s += board(R - 215, 480, 3, 3, 60, { r: 6, lw: 6, lines: [[0, 2, 1, 0], [1, 0, 2, 2], [0, 2, 2, 2]] });
    s += sheet(R + 50, 380, 210, 260);
    s += T(R + 155, 430, "かく", { size: 34, fill: SUB });
    s += board(R + 95, 480, 3, 3, 60, { r: 6, lw: 6, lines: [[0, 2, 1, 0]], next: [[1, 0, 2, 2]] });
    s += arrow(R - 40, 510, R + 40, 510, { both: true, c: TEAL, head: 18 });
    s += T(R, 760, "行き来が小さい", { size: 46, fill: TEAL, w: 700 });
    return s;
  },

  // 小4 01：小4の図形で増える「関係を見る」場面
  "grade-4-math-stuck/01-new-in-grade4-diagram": () => {
    let s = cards3();
    s += B(cx3(0), titleY, "辺と辺");
    s += B(cx3(1), titleY, "向きが変わる");
    s += B(cx3(2), titleY, "見えない奥");
    // 平行・垂直
    const a = cx3(0);
    s += seg(a - 160, 440, a + 160, 440) + seg(a - 160, 580, a + 160, 580) + seg(a - 60, 340, a - 60, 680);
    s += pline([[a - 60, 414], [a - 34, 414], [a - 34, 440]], { c: TEAL, w: 5 });
    s += pline([[a - 60, 554], [a - 34, 554], [a - 34, 580]], { c: TEAL, w: 5 });
    s += T(a, 800, "平行？ 垂直？", { size: 46, fill: SUB });
    // 向きを変えた平行四辺形
    const b = cx3(1);
    const base = [[-130, 70], [90, 70], [150, -70], [-70, -70]];
    const rot = (p, deg) => {
      const t = (deg * Math.PI) / 180;
      return [b + p[0] * Math.cos(t) - p[1] * Math.sin(t), 510 + p[0] * Math.sin(t) + p[1] * Math.cos(t)];
    };
    s += poly(base.map((p) => rot(p, 0)), { c: SUB, w: 4, dash: "10 12" });
    s += poly(base.map((p) => rot(p, -32)), { w: 7 });
    s += T(b, 800, "同じ性質はある？", { size: 46, fill: SUB });
    // 直方体のかくれた辺
    const c = cx3(2);
    const f = [c - 150, 470, c + 70, 690]; // 前の面
    const d = [90, -80];
    s += poly([[f[0], f[1]], [f[2], f[1]], [f[2], f[3]], [f[0], f[3]]], { w: 7 });
    s += pline([[f[0], f[1]], [f[0] + d[0], f[1] + d[1]], [f[2] + d[0], f[1] + d[1]], [f[2] + d[0], f[3] + d[1]], [f[2], f[3]]], { w: 7 });
    s += seg(f[2], f[1], f[2] + d[0], f[1] + d[1], { w: 7 });
    s += seg(f[0] + d[0], f[1] + d[1], f[0] + d[0], f[3] + d[1], { c: TEAL, w: 6, dash: "3 14" });
    s += seg(f[0] + d[0], f[3] + d[1], f[2] + d[0], f[3] + d[1], { c: TEAL, w: 6, dash: "3 14" });
    s += seg(f[0], f[3], f[0] + d[0], f[3] + d[1], { c: TEAL, w: 6, dash: "3 14" });
    s += T(c, 800, "かくれた辺は？", { size: 46, fill: SUB });
    return s;
  },

  // 小4 02：ことば → 実物 → 作図
  "grade-4-math-stuck/02-three-checks-diagram": () => {
    let s = cards3() + arrows3();
    ["ことば", "実物", "作図"].forEach((t, i) => {
      s += numBadge(X3[i] + 56, CY + 56, String(i + 1));
      s += B(cx3(i), titleY + 10, t);
    });
    // ことば：吹き出し
    const a = cx3(0);
    s += `<path d="M ${a - 160} 370 h 320 a 24 24 0 0 1 24 24 v 170 a 24 24 0 0 1 -24 24 h -200 l -50 50 l 6 -50 h -76 a 24 24 0 0 1 -24 -24 v -170 a 24 24 0 0 1 24 -24 z" fill="#fff" stroke="${INK}" stroke-width="5"/>`;
    s += T(a, 465, "何を探す", { size: 52 });
    s += T(a, 535, "問題？", { size: 52 });
    s += T(a, 820, "言い換えてもらう", { size: 44, fill: SUB });
    // 実物：箱と回す矢印
    const b = cx3(1);
    s += isoBox(b, 540, 80, 2, 1, 1, { shade: true, lw: 6 }).svg;
    s += `<path d="M ${b - 150} 700 A 170 60 0 0 0 ${b + 150} 700" fill="none" stroke="${TEAL}" stroke-width="6" stroke-linecap="round"/>`;
    s += pline([[b + 122, 712], [b + 150, 700], [b + 140, 672]], { c: TEAL, w: 6 });
    s += T(b, 820, "手で動かしてみる", { size: 44, fill: SUB });
    // 作図：みほん → となりへ
    const c = cx3(2);
    s += T(c - 102, 410, "みほん", { size: 34, fill: SUB });
    s += T(c + 102, 410, "うつす", { size: 34, fill: SUB });
    s += board(c - 172, 450, 3, 3, 70, { r: 7, lw: 6, lines: [[0, 0, 0, 2], [0, 2, 2, 2], [0, 0, 2, 2]] });
    s += arrow(c - 18, 520, c + 18, 520, { head: 14, w: 5 });
    s += board(c + 32, 450, 3, 3, 70, { r: 7, lw: 6, lines: [[0, 0, 0, 2], [0, 2, 2, 2]], next: [[0, 0, 2, 2]] });
    s += T(c, 820, "となりへ描く", { size: 44, fill: SUB });
    return s;
  },

  // 小4 03：宿題の続きにしない
  "grade-4-math-stuck/03-separate-time-diagram": () => {
    let s = card(56, CY, 1424, CH);
    s += B(110, 352, "続けて", { a: "start" });
    s += B(110, 692, "分けて", { a: "start" });
    s += seg(100, 510, 1436, 510, { c: LINE, w: 3 });
    // 上段：宿題の直後に「もう1枚」
    s += rect(330, 270, 300, 120, { rx: 14, fill: PAPER, stroke: INK, sw: 4 }) + T(480, 349, "宿題", { size: 52 });
    s += rect(640, 270, 300, 120, { rx: 14, fill: "#fff", stroke: SUB, sw: 4, dash: "12 10" }) + T(790, 349, "もう1枚", { size: 52, fill: SUB });
    s += T(970, 347, "追加の課題に見えやすい", { size: 40, fill: SUB, a: "start" });
    // 下段：別の時間に1問
    s += rect(330, 610, 300, 120, { rx: 14, fill: PAPER, stroke: INK, sw: 4 }) + T(480, 689, "宿題", { size: 52 });
    s += seg(660, 670, 1010, 670, { c: SUB, w: 5, dash: "2 14" });
    s += rect(1040, 610, 260, 120, { rx: 14, fill: TEAL_SOFT, stroke: TEAL, sw: 6 }) + B(1170, 689, "1問", { size: 56, fill: TEAL });
    s += T(1170, 800, "朝食のあと・夕食の前など", { size: 40, fill: TEAL });
    s += arrow(330, 890, 1420, 890, { w: 4, head: 18 });
    s += T(1420, 870, "時間", { size: 34, fill: SUB, a: "end" });
    return s;
  },

  // 選び方 01／完全ガイド 01：手ごたえで選ぶ
  "how-to-choose-and-use/01-choose-by-fit-diagram": () => {
    let s = "";
    const xs = [288, 768, 1248];
    const labels = ["すぐできる", "少し考える", "手が止まる"];
    xs.forEach((cx, i) => {
      const hi = i === 1;
      s += sheet(cx - 170, 190, 340, 440, hi ? { stroke: TEAL, sw: 7 } : {});
    });
    s += board(288 - 110, 300, 3, 3, 110, { lines: [[0, 0, 2, 0], [2, 0, 2, 2], [0, 2, 2, 2]] });
    s += board(768 - 120, 290, 4, 4, 80, { lines: [[0, 3, 1, 0], [1, 0, 3, 1], [3, 1, 2, 3], [2, 3, 0, 3]] });
    s += board(1248 - 125, 285, 6, 6, 50, {
      lines: [[0, 5, 2, 0], [2, 0, 5, 1], [5, 1, 4, 5], [4, 5, 0, 5], [0, 2, 5, 3], [1, 1, 4, 4], [3, 0, 1, 5]],
    });
    s += pill(768, 140, 220, 70, "ここから");
    labels.forEach((t, i) => (s += B(xs[i], 730, t, { fill: i === 1 ? TEAL : INK })));
    s += T(768, 860, "年齢はめやす。選ぶのは、いまの手ごたえ", { size: 44, fill: SUB });
    return s;
  },

  // 選び方 02：作るのは画面、練習は紙
  "how-to-choose-and-use/02-screen-to-paper-diagram": () => {
    let s = "";
    // ノートパソコン
    s += rect(140, 240, 480, 320, { rx: 18, fill: "#fff", stroke: INK, sw: 6 });
    s += board(230, 310, 5, 4, 75, { r: 7, lw: 6, lines: [[0, 3, 2, 0], [2, 0, 4, 3], [0, 3, 4, 3]] });
    s += poly([[90, 580], [670, 580], [630, 630], [130, 630]], { fill: PAPER, w: 5 });
    s += B(380, 760, "画面でつくる");
    s += T(380, 830, "無料の模写メーカー", { size: 44, fill: SUB });
    // 印刷
    s += T(790, 420, "印刷", { size: 44, fill: SUB });
    s += arrow(700, 460, 880, 460, { w: 6 });
    // 紙と鉛筆
    s += sheet(960, 190, 340, 440);
    s += board(1010, 300, 5, 4, 60, { r: 7, lw: 6, lines: [[0, 3, 2, 0], [2, 0, 4, 3]], next: [[0, 3, 4, 3]] });
    s += pencil(1260, 600, -40, 220);
    s += B(1130, 760, "紙で練習する");
    s += T(1130, 830, "プリント・商品の PDF", { size: 44, fill: SUB });
    return s;
  },

  // 見取り図 01：実物の辺と、紙の線
  "how-to-draw-isometric/01-box-edge-to-line-diagram": () => {
    let s = cards2();
    s += B(cx2(0), titleY, "実物の箱");
    s += B(cx2(1), titleY, "点の紙に描いた線");
    const sz = 100;
    s += isoBox(cx2(0), 520, sz, 3, 2, 1, { shade: true, hiEdge: true }).svg;
    // 右：等角の点の並び＋同じ箱
    const g = isoBox(cx2(1), 520, sz, 3, 2, 1, { hiEdge: true, lw: 7 });
    const { r, l, B0 } = g.p;
    let dots = "";
    for (let i = -6; i <= 8; i++)
      for (let j = -6; j <= 8; j++) {
        const x = B0[0] + i * r[0] + j * l[0];
        const y = B0[1] + i * r[1] + j * l[1];
        if (x > X2[1] + 50 && x < X2[1] + W2 - 50 && y > 250 && y < 800) dots += circle(x, y, 6, { fill: INK });
      }
    s += dots + g.svg;
    s += arrow(X2[0] + W2 + 16, 520, X2[1] - 16, 520, { both: true, head: 20, c: TEAL });
    s += T(cx2(0), 870, "辺を指でたどる", { size: 46, fill: SUB });
    s += T(cx2(1), 870, "どの線に当たる？", { size: 46, fill: SUB });
    return s;
  },

  // 公文 01：計算のプリントと、点描写の盤面
  "kumon-math-shape/01-two-kinds-diagram": () => {
    let s = cards2();
    s += B(cx2(0), titleY, "計算のプリント");
    s += B(cx2(1), titleY, "点描写の盤面");
    ["3 + 4 =", "12 − 5 =", "8 × 6 ="].forEach((t, i) => {
      s += T(cx2(0) - 210, 380 + i * 130, t, { size: 60, a: "start" });
      s += rect(cx2(0) + 130, 325 + i * 130, 90, 76, { rx: 8, stroke: SUB, sw: 3 });
    });
    s += T(cx2(0), 850, "数を扱う", { size: 48, fill: SUB });
    s += T(cx2(1) - 150, 340, "みほん", { size: 40, fill: SUB });
    s += T(cx2(1) + 150, 340, "うつす", { size: 40, fill: SUB });
    s += board(cx2(1) - 255, 400, 4, 4, 70, { lines: [[0, 3, 1, 0], [1, 0, 3, 2], [0, 3, 3, 2]] });
    s += arrow(cx2(1) - 25, 505, cx2(1) + 25, 505, { head: 16 });
    s += board(cx2(1) + 45, 400, 4, 4, 70, { lines: [[0, 3, 1, 0]], next: [[1, 0, 3, 2]] });
    s += T(cx2(1), 850, "向き・位置・大きさを見る", { size: 48, fill: SUB });
    return s;
  },

  // 公文 03：平日1問で、1か月約20問
  "kumon-math-shape/03-one-a-day-diagram": () => {
    let s = card(56, CY, 1424, CH);
    const days = ["月", "火", "水", "木", "金"];
    const gx = 150;
    const gy = 270;
    const c = 124;
    days.forEach((d, i) => (s += T(gx + i * c + c / 2, 230, d, { size: 44, fill: SUB })));
    for (let wk = 0; wk < 4; wk++)
      for (let i = 0; i < 5; i++) {
        const x = gx + i * c;
        const y = gy + wk * c;
        s += rect(x + 6, y + 6, c - 12, c - 12, { rx: 12, stroke: LINE, sw: 3 });
        s += board(x + 32, y + 32, 3, 3, 30, { r: 5, lw: 5, lines: [[0, 2, 2, 0]], lineColor: TEAL });
      }
    s += B(1080, 420, "平日に 1問", { size: 64 });
    s += B(1080, 580, "1か月で 約20問", { size: 76, fill: TEAL });
    s += T(1080, 730, "忙しい時期は、", { size: 44, fill: SUB });
    s += T(1080, 790, "週2〜3問からでも", { size: 44, fill: SUB });
    return s;
  },

  // 完全ガイド 02：課題の道すじと、別の枝としての立体
  "point-drawing-complete-guide/02-task-path-diagram": () => {
    let s = "";
    const names = ["模写", "欠け補完", "鏡", "移動", "回転", "かさね", "分解", "折り重ね"];
    const xs = [76, 436, 796, 1156];
    const nw = 304;
    const nh = 140;
    const ys = [120, 410];
    const pos = (k) => (k < 4 ? [xs[k], ys[0]] : [xs[7 - k], ys[1]]);
    names.forEach((n, k) => {
      const [x, y] = pos(k);
      s += rect(x, y, nw, nh, { rx: 22 });
      s += numBadge(x + 50, y + nh / 2, String(k + 1));
      s += B(x + 192, y + nh / 2 + 17, n, { size: 48 });
    });
    for (let k = 0; k < 7; k++) {
      const [x1, y1] = pos(k);
      const [x2, y2] = pos(k + 1);
      if (y1 === y2) {
        const right = x2 > x1;
        s += arrow(right ? x1 + nw + 10 : x1 - 10, y1 + nh / 2, right ? x2 - 10 : x2 + nw + 10, y2 + nh / 2, { head: 16, w: 5 });
      } else s += arrow(x1 + nw / 2, y1 + nh + 10, x2 + nw / 2, y2 - 10, { head: 16, w: 5 });
    }
    // 立体：別の枝
    s += rect(76, 690, 1384, 200, { rx: 22, stroke: TEAL, sw: 4, dash: "14 12" });
    s += isoBox(250, 790, 52, 2, 1, 1, { shade: true, lw: 5 }).svg;
    s += B(380, 810, "立体模写", { size: 56, fill: TEAL, a: "start" });
    s += T(630, 808, "平面とは別の枝。箱を見ながら早めに試せる", { size: 38, fill: SUB, a: "start" });
    return s;
  },

  // 完全ガイド 03：見本と手元を見比べる
  "point-drawing-complete-guide/03-spot-the-difference-diagram": () => {
    let s = card(56, CY, 1424, CH);
    s += T(440, 250, "みほん", { size: 52, fill: SUB });
    s += T(1096, 250, "じぶんの線", { size: 52, fill: SUB });
    s += board(260, 310, 4, 4, 120, { lines: [[0, 3, 0, 0], [0, 0, 3, 3], [0, 3, 3, 3]] });
    s += board(916, 310, 4, 4, 120, { lines: [[0, 3, 0, 0], [0, 0, 3, 2], [0, 3, 3, 3]] });
    s += arrow(680, 490, 856, 490, { both: true, head: 20 });
    s += `<ellipse cx="${916 + 360}" cy="${310 + 300}" rx="58" ry="110" fill="none" stroke="${TEAL}" stroke-width="6" stroke-dasharray="4 14" stroke-linecap="round"/>`;
    s += B(768, 830, "どこが違う？ 気づくのは子どもの役目", { size: 48, fill: TEAL });
    return s;
  },

  // 効果 01：1本の線にある、向き・位置・大きさ
  "point-drawing-effects/01-direction-position-size-diagram": () => {
    let s = card(56, CY, 1424, CH);
    const bx = 170;
    const by = 230;
    const sp = 130;
    s += board(bx, by, 5, 4, sp, { lines: [[1, 3, 3, 1]] });
    const st = [bx + sp, by + 3 * sp];
    const en = [bx + 3 * sp, by + sp];
    // 位置：始点を丸で
    s += circle(st[0], st[1], 32, { c: TEAL, w: 6 });
    // 向き：線に沿う矢印
    const along = (k) => [st[0] + k * (en[0] - st[0]) - 33, st[1] + k * (en[1] - st[1]) - 33];
    s += arrow(...along(0.12), ...along(1.0), { c: TEAL, w: 6, head: 22 });
    // 大きさ：2マスの寸法線
    const yb = by + 3 * sp + 80;
    s += seg(st[0], yb, en[0], yb, { c: TEAL, w: 5 }) + seg(st[0], yb - 18, st[0], yb + 18, { c: TEAL, w: 5 }) + seg(en[0], yb - 18, en[0], yb + 18, { c: TEAL, w: 5 });
    s += B((st[0] + en[0]) / 2, yb + 64, "2マス", { size: 44, fill: TEAL });
    // 凡例
    const lx = 880;
    [
      ["向き", "右上がりか、左上がりか"],
      ["位置", "どの点から、どの点まで"],
      ["大きさ", "何マスぶんか"],
    ].forEach(([t, d], i) => {
      const y = 330 + i * 190;
      s += B(lx, y, t, { size: 60, fill: TEAL, a: "start" });
      s += T(lx, y + 66, d, { size: 44, fill: SUB, a: "start" });
    });
    return s;
  },

  // 効果 02：難しさは一段ずつ
  "point-drawing-effects/02-step-by-step-diagram": () => {
    let s = "";
    const cs = [230, 590, 950, 1310];
    const labels = ["まっすぐ", "ななめ", "交差", "広い盤面"];
    s += board(cs[0] - 100, 380, 3, 3, 100, { lines: [[0, 0, 2, 0], [2, 0, 2, 2], [0, 2, 1, 2]] });
    s += board(cs[1] - 100, 380, 3, 3, 100, { lines: [[0, 2, 2, 0], [0, 0, 0, 2], [0, 2, 2, 2]] });
    s += board(cs[2] - 100, 380, 4, 4, 66.7, { lines: [[0, 0, 3, 3], [0, 3, 3, 0], [0, 0, 3, 0]] });
    s += board(cs[3] - 100, 380, 6, 6, 40, { lines: [[0, 5, 2, 1], [2, 1, 5, 0], [5, 0, 4, 4], [4, 4, 0, 5], [1, 1, 4, 3], [0, 2, 3, 5]] });
    for (let i = 0; i < 3; i++) s += arrow(cs[i] + 145, 480, cs[i + 1] - 145, 480, { head: 18 });
    labels.forEach((t, i) => (s += B(cs[i], 720, t)));
    s += arrow(160, 840, 1380, 840, { c: LINE, w: 4, head: 18 });
    s += T(1380, 900, "一段ずつ足す", { size: 40, fill: SUB, a: "end" });
    return s;
  },

  // 効果 03：見る手順のくり返し
  "point-drawing-effects/03-looking-cycle-diagram": () => {
    let s = "";
    const nodes = [
      [768, 190, "見本を見る"],
      [1170, 520, "始点を決める"],
      [768, 850, "1本引く"],
      [366, 520, "見本と見比べる"],
    ];
    nodes.forEach(([x, y, t]) => (s += pill(x, y, 420, 120, t, { fill: "#fff", stroke: LINE, color: INK, size: 50 })));
    s += arrow(990, 240, 1120, 440, { c: TEAL, head: 22 });
    s += arrow(1120, 600, 990, 800, { c: TEAL, head: 22 });
    s += arrow(546, 800, 416, 600, { c: TEAL, head: 22 });
    s += arrow(416, 440, 546, 240, { c: TEAL, head: 22 });
    s += T(768, 505, "1本ごとに", { size: 44, fill: SUB });
    s += T(768, 565, "見本へ戻る", { size: 44, fill: SUB });
    return s;
  },

  // 点描写とは 02：呼び名は二つ、家ですることは同じ
  "point-drawing-guide/02-two-names-one-practice-diagram": () => {
    let s = "";
    s += pill(350, 300, 340, 120, "点図形", { fill: "#fff", stroke: INK, color: INK, size: 60 });
    s += T(350, 430, "幼児教室で", { size: 44, fill: SUB });
    s += pill(350, 640, 340, 120, "点描写", { fill: "#fff", stroke: INK, color: INK, size: 60 });
    s += T(350, 770, "書店のドリルで", { size: 44, fill: SUB });
    s += arrow(540, 320, 880, 460, { head: 22 });
    s += arrow(540, 620, 880, 480, { head: 22 });
    s += sheet(960, 200, 340, 440);
    s += board(1020, 290, 4, 4, 70, { r: 7, lw: 6, lines: [[0, 3, 1, 0], [1, 0, 3, 3]], next: [[0, 3, 3, 3]] });
    s += pencil(1270, 640, -40, 220);
    s += B(1130, 780, "家ですることは同じ", { size: 56 });
    s += T(1130, 850, "プリント1枚と鉛筆", { size: 44, fill: SUB });
    return s;
  },

  // 刷り方 01：1枚刷る → 手元を見る → 1つ変える
  "print-settings-guide/01-print-look-adjust-diagram": () => {
    let s = cards3() + arrows3(460);
    const ys = 460;
    // 1枚刷る
    s += sheet(cx3(0) - 100, ys - 140, 200, 270);
    s += board(cx3(0) - 60, ys - 80, 3, 3, 60, { r: 6, lw: 5, lines: [[0, 2, 1, 0], [1, 0, 2, 2]] });
    // 手元を見る（目）
    const e = cx3(1);
    s += `<path d="M ${e - 150} ${ys} Q ${e} ${ys - 130} ${e + 150} ${ys} Q ${e} ${ys + 130} ${e - 150} ${ys} Z" fill="#fff" stroke="${INK}" stroke-width="6"/>`;
    s += circle(e, ys, 48, { fill: TEAL_SOFT, c: INK, w: 6 }) + circle(e, ys, 18, { fill: INK });
    // 1つだけ変える（つまみ）
    const k = cx3(2);
    [-90, 0, 90].forEach((dy, i) => {
      s += seg(k - 140, ys + dy, k + 140, ys + dy, { c: LINE, w: 10 });
      const kx = [k - 60, k + 70, k - 10][i];
      s += circle(kx, ys + dy, 26, i === 1 ? { fill: TEAL } : { fill: "#fff", c: SUB, w: 5 });
    });
    s += B(cx3(0), 720, "1枚刷る", { size: 54 });
    s += B(cx3(1), 720, "手元を見る", { size: 54 });
    s += B(cx3(2), 720, "1つだけ変える", { size: 54, fill: TEAL });
    s += T(cx3(0), 800, "まずは初期設定で", { size: 40, fill: SUB });
    s += T(cx3(1), 800, "どこで手が止まる？", { size: 40, fill: SUB });
    s += T(cx3(2), 800, "点の大きさなど", { size: 40, fill: SUB });
    return s;
  },

  // 刷り方 02：1問・2問・6問の紙面
  "print-settings-guide/02-one-two-six-diagram": () => {
    let s = "";
    const cs = [290, 768, 1246];
    const sw = 320;
    const sh = 452;
    const top = 150;
    const pair = (x, y, sp) =>
      board(x, y, 3, 3, sp, { r: Math.max(3, sp * 0.13), lw: Math.max(3, sp * 0.1), lines: [[0, 0, 2, 0], [2, 0, 0, 2], [0, 2, 2, 2]] }) +
      board(x + sp * 2 + sp * 1.3, y, 3, 3, sp, { r: Math.max(3, sp * 0.13) });
    cs.forEach((c) => (s += sheet(c - sw / 2, top, sw, sh)));
    // 1問
    s += pair(cs[0] - 108, top + sh / 2 - 34, 34);
    // 2問
    s += pair(cs[1] - 108, top + 120, 34) + pair(cs[1] - 108, top + 290, 34);
    // 6問（3段×2列）
    for (let rr = 0; rr < 3; rr++)
      for (let cc = 0; cc < 2; cc++) s += pair(cs[2] - 140 + cc * 148, top + 90 + rr * 130, 16);
    ["1問", "2問", "6問"].forEach((t, i) => (s += B(cs[i], 720, t, { size: 64 })));
    s += T(768, 840, "どの紙面も、みほん＋書く欄で 1問", { size: 46, fill: SUB });
    return s;
  },

  // 空間認識 01：積み木・地図・漢字
  "spatial-recognition/01-everyday-diagram": () => {
    let s = cards3();
    s += B(cx3(0), titleY, "積み木");
    s += B(cx3(1), titleY, "地図");
    s += B(cx3(2), titleY, "漢字");
    const a = cx3(0);
    s += `<rect x="${a - 130}" y="600" width="130" height="130" fill="${WOOD}" stroke="${INK}" stroke-width="6"/>`;
    s += `<rect x="${a}" y="600" width="130" height="130" fill="${PAPER}" stroke="${INK}" stroke-width="6"/>`;
    s += `<rect x="${a - 65}" y="470" width="130" height="130" fill="${PAPER}" stroke="${INK}" stroke-width="6"/>`;
    s += poly([[a - 65, 470], [a, 360], [a + 65, 470]], { fill: TEAL_SOFT });
    s += T(a, 840, "くずさず重ねる", { size: 40, fill: SUB });
    // 地図
    const b = cx3(1);
    s += rect(b - 170, 320, 340, 380, { rx: 10, fill: PAPER, stroke: INK, sw: 5 });
    [400, 520, 630].forEach((y) => (s += seg(b - 170, y, b + 170, y, { c: "#fff", w: 22 })));
    [b - 90, b + 50].forEach((x) => (s += seg(x, 320, x, 700, { c: "#fff", w: 22 })));
    s += pline([[b - 90, 680], [b - 90, 520], [b + 50, 520], [b + 50, 400]], { c: TEAL, w: 7, dash: "2 14" });
    s += circle(b + 50, 400, 20, { fill: TEAL });
    s += T(b + 50, 372 - 10, "いまここ", { size: 32, fill: TEAL, w: 700 });
    s += T(b, 840, "自分の場所を探す", { size: 40, fill: SUB });
    // 漢字
    const c = cx3(2);
    s += T(c, 660, "休", { size: 300, w: 400 });
    s += rect(c - 148, 400, 92, 300, { rx: 8, fill: "none", stroke: TEAL, sw: 5, dash: "4 12" });
    s += rect(c - 44, 400, 196, 300, { rx: 8, fill: "none", stroke: TEAL, sw: 5, dash: "4 12" });
    s += T(c, 840, "へんとつくりの位置", { size: 40, fill: SUB });
    return s;
  },

  // 空間認識 03：見本を見て、隣の盤面へ
  "spatial-recognition/03-dot-copying-diagram": () => {
    let s = card(56, CY, 1424, CH);
    s += T(420, 250, "みほん", { size: 56, fill: SUB });
    s += T(1116, 250, "うつす", { size: 56, fill: SUB });
    const lines = [[0, 2, 1, 0], [1, 0, 3, 1], [3, 1, 2, 3], [2, 3, 0, 2]];
    s += board(240, 330, 4, 4, 120, { lines });
    s += arrow(680, 510, 856, 510, { head: 22 });
    s += board(936, 330, 4, 4, 120, { lines: lines.slice(0, 2), next: [lines[2]] });
    s += T(768, 860, "点を目印に、同じ形を隣へ", { size: 46, fill: SUB });
    return s;
  },

  // 空間認識 04：時刻より、いつもの場所
  "spatial-recognition/04-usual-place-diagram": () => {
    let s = cards2();
    s += B(cx2(0), titleY, "時刻で決める");
    s += B(cx2(1), titleY, "場所で決める");
    // 時計 17:00
    const a = cx2(0);
    const cy = 450;
    s += circle(a, cy, 150, { fill: "#fff", c: INK, w: 6 });
    for (let i = 0; i < 12; i++) {
      const t = (i * Math.PI) / 6;
      s += seg(a + 125 * Math.sin(t), cy - 125 * Math.cos(t), a + 140 * Math.sin(t), cy - 140 * Math.cos(t), { w: 5 });
    }
    s += seg(a, cy, a + 70 * Math.sin((5 * Math.PI) / 6), cy - 70 * Math.cos((5 * Math.PI) / 6), { w: 9 });
    s += seg(a, cy, a, cy - 110, { w: 6 });
    s += circle(a, cy, 10, { fill: INK });
    s += pill(a, 700, 300, 76, "夕飯の支度", { fill: "#fff", stroke: SUB, color: SUB, size: 36, dash: "10 8", weight: 400 });
    s += pill(a, 800, 360, 76, "きょうだいの予定", { fill: "#fff", stroke: SUB, color: SUB, size: 36, dash: "10 8", weight: 400 });
    // 食卓の上の1枚
    const b = cx2(1);
    s += rect(b - 250, 320, 500, 380, { rx: 40, fill: WOOD, stroke: INK, sw: 5 });
    s += `<g transform="rotate(-6 ${b} 510)">${sheet(b - 100, 380, 200, 260)}${board(b - 60, 440, 3, 3, 60, { r: 6, lw: 5, lines: [[0, 2, 1, 0]] })}</g>`;
    s += pencil(b + 170, 560, -70, 190);
    s += B(b, 800, "いつもの場所に1枚", { size: 50, fill: TEAL });
    return s;
  },

  // 教え方 01：親の出番は、渡すときと見せてもらうとき
  "teaching-point-drawing/01-parent-role-diagram": () => {
    let s = card(56, CY, 1424, CH);
    s += B(100, 345, "親", { a: "start" });
    s += B(100, 665, "子ども", { a: "start" });
    s += seg(90, 500, 1446, 500, { c: LINE, w: 3, dash: "10 10" });
    s += rect(290, 270, 260, 120, { rx: 18, stroke: INK, sw: 4 }) + B(420, 349, "渡す", { size: 52 });
    s += rect(1080, 270, 370, 120, { rx: 18, stroke: INK, sw: 4 }) + B(1265, 349, "見せてもらう", { size: 52 });
    s += rect(430, 600, 820, 120, { rx: 18, fill: TEAL_SOFT, stroke: TEAL, sw: 5 }) + B(840, 679, "見る・探す・線を引く", { size: 52, fill: TEAL });
    s += arrow(440, 400, 520, 590, { head: 20 });
    s += arrow(1180, 590, 1250, 400, { head: 20 });
    s += T(840, 800, "口を出さない時間", { size: 46, fill: SUB });
    s += T(840, 860, "手が止まったら、次に渡す難しさを整える", { size: 38, fill: SUB });
    return s;
  },

  // 視覚空間 01：とらえる → 保つ → 表す
  "visuospatial-and-learning/01-see-hold-draw-diagram": () => {
    let s = cards3() + arrows3();
    s += B(cx3(0), titleY, "とらえる");
    s += B(cx3(1), titleY, "頭に保つ");
    s += B(cx3(2), titleY, "紙に表す");
    s += blockHouse(cx3(0), 680, 105);
    s += `<path d="M ${cx3(1) - 170} 520 C ${cx3(1) - 200} 330, ${cx3(1) + 200} 300, ${cx3(1) + 170} 520 C ${cx3(1) + 200} 720, ${cx3(1) - 200} 730, ${cx3(1) - 170} 520 Z" fill="#fafaf8" stroke="${SUB}" stroke-width="4" stroke-dasharray="10 12"/>`;
    s += blockHouse(cx3(1), 630, 80, { ghost: true });
    s += board(cx3(2) - 160, 380, 5, 4, 80, {
      r: 7,
      lw: 7,
      lines: [[1, 1, 2, 0], [1, 1, 3, 1], [1, 1, 1, 3], [3, 1, 3, 3], [1, 3, 3, 3], [2, 1, 2, 3]],
      next: [[2, 0, 3, 1]],
    });
    s += T(cx3(0), 820, "形を目で受け取る", { size: 42, fill: SUB });
    s += T(cx3(1), 820, "形を頭に残す", { size: 42, fill: SUB });
    s += T(cx3(2), 820, "手を動かして描く", { size: 42, fill: SUB });
    return s;
  },

  // 視覚空間 02：立方体を描く途中の段階
  "visuospatial-and-learning/02-cube-stages-diagram": () => {
    let s = cards3() + arrows3();
    const d = [80, -80];
    // 1：正面の四角だけ
    const a = cx3(0);
    s += poly([[a - 100, 410], [a + 100, 410], [a + 100, 610], [a - 100, 610]], { w: 7 });
    // 2：奥行きの線がずれる
    const b = cx3(1) - 40;
    s += poly([[b - 100, 420], [b + 100, 420], [b + 100, 620], [b - 100, 620]], { w: 7 });
    s += seg(b - 100, 420, b - 40, 320, { w: 7 });
    s += seg(b + 100, 420, b + 180, 345, { w: 7 });
    s += seg(b + 100, 620, b + 165, 575, { w: 7 });
    s += seg(b - 40, 320, b + 180, 345, { w: 7 });
    s += seg(b + 180, 345, b + 170, 520, { w: 7 });
    s += circle(b + 172, 560, 40, { c: TEAL, w: 5, dash: "3 12" });
    // 3：面がつながる
    const c = cx3(2) - 40;
    const f = [c - 100, 420, c + 100, 620];
    s += poly([[f[0], f[1]], [f[2], f[1]], [f[2], f[3]], [f[0], f[3]]], { w: 7 });
    s += pline([[f[0], f[1]], [f[0] + d[0], f[1] + d[1]], [f[2] + d[0], f[1] + d[1]], [f[2] + d[0], f[3] + d[1]], [f[2], f[3]]], { w: 7 });
    s += seg(f[2], f[1], f[2] + d[0], f[1] + d[1], { w: 7 });
    s += B(cx3(0), 760, "正面の四角", { size: 50 });
    s += B(cx3(1), 760, "奥行きがずれる", { size: 50 });
    s += B(cx3(2), 760, "面がつながる", { size: 50 });
    return s;
  },

  // 図形が苦手 01：一段やさしい1枚へ戻る
  "weak-at-shapes/01-step-back-diagram": () => {
    let s = "";
    s += board(220, 330, 6, 6, 56, {
      lineColor: SUB,
      dotColor: SUB,
      lines: [[0, 5, 2, 0], [2, 0, 5, 1], [5, 1, 4, 5], [4, 5, 0, 5], [0, 2, 5, 3], [1, 1, 4, 4], [3, 0, 1, 5], [0, 0, 5, 5]],
    });
    s += B(360, 720, "いまの問題", { fill: SUB });
    s += T(760, 430, "一段やさしく", { size: 46, fill: SUB });
    s += arrow(580, 480, 940, 480, { head: 24 });
    s += pill(1180, 230, 220, 70, "ここから");
    s += board(1040, 340, 3, 3, 140, { lines: [[0, 0, 2, 0], [0, 0, 0, 2]] });
    s += B(1180, 720, "3×3・まっすぐ2〜3本", { size: 52, fill: TEAL });
    s += T(768, 860, "見るのは正解数より、自分から1本目を引けるか", { size: 42, fill: SUB });
    return s;
  },
};

/* ---------- オンサイトメッセージのサムネイル（410×512・表示は 84〜102px 幅） ----------
   文字は入れない（縮小で読めない）。点・線を太くし、1 枚に 1 つの形だけ置く。
   書き出し先は public/assets/onsite/ */
const OW = 410;
const OH = 512;
const tb = (x, y, cols, rows, s, o = {}) => board(x, y, cols, rows, s, { r: 9, lw: 11, ...o });
const smallBadge = (cx, cy, n) => circle(cx, cy, 20, { fill: TEAL }) + T(cx, cy + 9, n, { size: 26, w: 700, fill: "#fff" });
const ONSITE = {
  // はじめる位置に迷ったら（レベル選びガイド）: 階段の線と、はじめの点
  "guide-nudge-diagram": () =>
    card(8, 58, 394, 396, { rx: 12 }) +
    board(61, 112, 4, 4, 96, {
      r: 13,
      lw: 14,
      lines: [[0, 3, 1, 3], [1, 3, 1, 2], [1, 2, 2, 2], [2, 2, 2, 1], [2, 1, 3, 1], [3, 1, 3, 0]],
    }) +
    circle(61, 400, 30, { c: TEAL, w: 9 }),
  // 練習は紙で: 画面の問題 → 紙に印刷して鉛筆で
  "maker-hint-diagram": () =>
    rect(70, 34, 270, 190, { rx: 14, stroke: INK, sw: 8 }) +
    seg(205, 224, 205, 248, { w: 8 }) + seg(160, 250, 250, 250, { w: 8 }) +
    tb(155, 79, 3, 3, 50, { r: 7, lw: 8, lines: [[0, 0, 0, 2], [0, 2, 2, 2], [0, 0, 2, 2]] }) +
    arrow(205, 268, 205, 316, { w: 8, head: 22 }) +
    sheet(95, 330, 220, 160) +
    tb(155, 360, 3, 3, 50, { r: 8, lw: 10, lines: [[0, 0, 0, 2], [0, 2, 2, 2], [0, 0, 2, 2]] }) +
    pencil(338, 412, 135, 150),
  // カートに入っている巻: 重ねた紙のいちばん上に問題
  "cart-keep-diagram": () =>
    sheet(130, 80, 240, 300) + sheet(100, 110, 240, 300) + sheet(70, 140, 240, 300) +
    tb(120, 220, 3, 3, 70, { r: 10, lw: 12, lines: [[0, 1, 1, 0], [1, 0, 2, 1], [0, 1, 0, 2], [2, 1, 2, 2], [0, 2, 2, 2]] }),
  // 春の 7 枚: はじめやすい順に並んだ紙
  "spring-lp-2027-diagram": () =>
    [
      [30, 40, [[0, 0, 0, 2], [0, 2, 2, 2]]],
      [215, 40, [[0, 2, 1, 0], [1, 0, 2, 2], [0, 2, 2, 2]]],
      [30, 272, [[0, 1, 1, 0], [1, 0, 2, 1], [0, 1, 0, 2], [2, 1, 2, 2], [0, 2, 2, 2]]],
      [215, 272, [[1, 0, 2, 1], [2, 1, 1, 2], [1, 2, 0, 1], [0, 1, 1, 0], [1, 0, 1, 2], [0, 1, 2, 1]]],
    ]
      .map(([x, y, lines], i) => sheet(x, y, 165, 200) + tb(x + 33, y + 52, 3, 3, 50, { r: 8, lw: 9, lines }) + smallBadge(x + 6, y + 6, i + 1))
      .join(""),
};

const filters = process.argv.slice(2);
const pick = (o) => Object.keys(o).filter((n) => !filters.length || filters.some((f) => n.includes(f)));
const jobs = [
  ...pick(FIGS).map((n) => [n, path.join(WEB, "public", "assets", "articles", `${n}.webp`), frame(FIGS[n]())]),
  ...pick(ONSITE).map((n) => [n, path.join(WEB, "public", "assets", "onsite", `${n}.webp`), frame(ONSITE[n](), OW, OH)]),
];
for (const [name, out, svg] of jobs) {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await sharp(Buffer.from(svg)).webp({ quality: 88 }).toFile(out);
  const kb = Math.round(fs.statSync(out).size / 1024);
  console.log(`${name}.webp  ${kb}KB`);
}
