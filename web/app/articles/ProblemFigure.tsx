import { publishedSet } from "../products/problems/published";

/** 公開中の巻から 1 問の見本を描く（正方格子と立体の点格子）。隠れ辺は点線。 */
export default function ProblemFigure({ sku, id }: { sku: string; id: string }) {
  const p = publishedSet(sku)?.problems.find((q) => q.id === id);
  if (!p) return null;
  const solid = p.grid.type === "solid";
  const cols = p.grid.type === "solid" ? p.grid.cols : p.grid.n;
  const rows = p.grid.type === "solid" ? p.grid.rows : p.grid.n;
  const step = 80 / (Math.max(cols, rows) - 1);
  const x = (c: number) => (100 - step * (cols - 1)) / 2 + step * c;
  const y = (r: number) => (100 - step * (rows - 1)) / 2 + step * r;
  const seg = (c1: number, r1: number, c2: number, r2: number) => `M${x(c1)} ${y(r1)}L${x(c2)} ${y(r2)}`;
  const line = solid
    ? (p.solidEdges ?? []).filter((e) => e.style !== "dashed").map((e) => seg(e.a.c, e.a.r, e.b.c, e.b.r)).join("")
    : p.edges.map(([a, b]) => seg(a[0], a[1], b[0], b[1])).join("");
  const dashed = (p.solidEdges ?? []).filter((e) => e.style === "dashed").map((e) => seg(e.a.c, e.a.r, e.b.c, e.b.r)).join("");
  const r = cols > 5 ? 1.3 : cols > 3 ? 2.6 : 3.2;
  return (
    <svg className="problem-figure" viewBox="0 0 100 100" aria-hidden="true">
      <path d={line} fill="none" stroke="var(--navy)" strokeWidth={solid ? 2.4 : 3} strokeLinecap="round" strokeLinejoin="round" />
      {dashed ? <path d={dashed} fill="none" stroke="var(--navy)" strokeWidth={2} strokeDasharray="4 3.4" strokeLinecap="round" /> : null}
      {Array.from({ length: cols * rows }, (_, i) => (
        <circle key={i} cx={x(i % cols)} cy={y(Math.floor(i / cols))} r={r} fill="var(--fg)" opacity={cols > 5 ? 0.55 : 1} />
      ))}
    </svg>
  );
}
