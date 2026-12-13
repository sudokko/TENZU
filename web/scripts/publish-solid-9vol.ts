/** npx tsx scripts/publish-solid-9vol.ts
 * 立体模写の 9 巻（試作 docs/drafts/solid-curriculum/*-problems.json）を、本番の巻として公開する。
 * 基礎＝Lv.3・応用＝Lv.4・発展＝Lv.5 の Vol.1〜3（サイトのレベル名が 基礎編・応用編・発展編）。
 * 旧 4 巻（solid-lv3-vol1・solid-lv4-vol1・solid-lv5-vol1・solid-lv5-vol2）は中身を置き換える
 * （開店から 2026-12-10 まで立体の巻の購入は 0。GA4 の purchase の itemId で確認）。
 * candidates も同じ 12 問（採用済み・同じ順）に置き換え、atelier から公開し直しても同じ巻が出るようにする。
 * 発展は、角錐・角柱・ななめに切り取る（試作 pyramid1・prism1・cut1 の 36 問）を混ぜ、3 巻とも
 * 点線つきのお手本を点線ごと写す形（solidMode=trace）にする（2026-12-13）。例題・こたえのページは置かない。
 * 基礎の 3 巻は、写したあと積み木の数をかぞえる問いをつける（solidMode=count・solidCount＝個数・こたえは巻の最後）。 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { writeCandidates, writePublished } from "../app/api/atelier/io";
import type { Candidate, Problem, SolidEdge } from "../app/products/problems/schema";

const SRC = path.join(process.cwd(), "..", "docs", "drafts", "solid-curriculum");
const VOLUMES: { sku: string; prefix: string }[] = [
  { sku: "solid-lv3-vol1", prefix: "cubes1" },   // 基礎 Vol.1 立方体 1〜4 こ
  { sku: "solid-lv3-vol2", prefix: "cubes2" },   // 基礎 Vol.2 立方体 5〜8 こ
  { sku: "solid-lv3-vol3", prefix: "cubes3" },   // 基礎 Vol.3 立方体 9〜12 こ
  { sku: "solid-lv4-vol1", prefix: "carve1" },   // 応用 Vol.1 切り取る
  { sku: "solid-lv4-vol2", prefix: "slope1" },   // 応用 Vol.2 ななめの面
  { sku: "solid-lv4-vol3", prefix: "point1" },   // 応用 Vol.3 とがった形
];
/* 発展の 3 巻。p＝pyramid1・r＝prism1・c＝cut1 の問題番号。36 問を点線の本数 → D の順に並べて 12 問ずつに分けた。 */
const ADVANCED: { sku: string; picks: string[] }[] = [
  { sku: "solid-lv5-vol1", picks: ["r1", "p1", "p2", "p3", "p7", "p8", "c3", "p4", "c4", "c5", "r2", "r3"] },   // 点線 1〜3 本
  { sku: "solid-lv5-vol2", picks: ["c1", "c2", "r4", "r7", "r5", "r8", "p6", "p9", "p10", "r6", "p5", "p11"] }, // 点線 3 本
  { sku: "solid-lv5-vol3", picks: ["c6", "c7", "c8", "c9", "c10", "c11", "c12", "r9", "r10", "r11", "p12", "r12"] }, // 点線 5 本
];
const POOL: Record<string, string> = { p: "pyramid1", r: "prism1", c: "cut1" };
type ProtoProblem = {
  no: number; label: string; cubes?: number; theme?: string; note?: string; example?: boolean;
  grid: { type: "solid"; cols: number; rows: number }; solidEdges: SolidEdge[];
};
const CREATED = "2026-12-09";

async function main() {
for (const { sku, prefix } of VOLUMES) {
  const proto = JSON.parse(await fs.readFile(path.join(SRC, `${prefix}-problems.json`), "utf8")) as ProtoProblem[];
  if (proto.length !== 12) throw new Error(`${prefix}: ${proto.length} 問`);
  const problems: Problem[] = proto.map((q, i) => ({
    id: `${sku}-p${String(i + 1).padStart(2, "0")}`,
    grid: q.grid,
    edges: [],
    solidEdges: q.solidEdges,
    // 基礎（積み木）は、写したあと積み木の数をかぞえる。個数は試作の cubes（見えない積み木もふくむ）
    ...(prefix.startsWith("cubes") && q.cubes && { solidMode: "count" as const, solidCount: q.cubes }),
    metrics: undefined as unknown as Problem["metrics"], // writePublished（migrateSet）が辺から引き直す
    provenance: { source: "blank", createdAt: CREATED, label: q.label },
    gen: { kind: "manual" },
  }));
  const errs = await writePublished({ schemaVersion: 1, sku, task: "solid", answerMode: "none", problems, publishedAt: CREATED });
  if (errs.length) throw new Error(`${sku}: ${errs.join(" / ")}`);
  const published = JSON.parse(await fs.readFile(path.join(process.cwd(), "app/products/problems/published", `${sku}.json`), "utf8")) as { problems: Problem[] };
  const candidates: Candidate[] = published.problems.map((p, i) => ({ ...p, status: "adopted", order: i + 1 }));
  await writeCandidates({ schemaVersion: 1, sku, task: "solid", candidates, seedCursor: 0 });
  const Ds = published.problems.map((p) => p.difficulty?.value ?? 0);
  console.log(`${sku} ← ${prefix}: 12 問・D ${Math.min(...Ds)}〜${Math.max(...Ds)}`);
}
  for (const { sku, picks } of ADVANCED) {
    const items: (ProtoProblem & { spec: string })[] = [];
    for (const pk of picks) {
      const src = JSON.parse(await fs.readFile(path.join(SRC, `${POOL[pk[0]]}-problems.json`), "utf8")) as (ProtoProblem & { spec: string })[];
      items.push(src[Number(pk.slice(1)) - 1]);
    }
    if (items.length !== 12) throw new Error(`${sku}: ${items.length} 問`);
    const draft: Problem[] = items.map((q, i) => ({
      id: `${sku}-p${String(i + 1).padStart(2, "0")}`,
      grid: q.grid, edges: [], solidEdges: q.solidEdges, solidMode: "trace",
      metrics: undefined as unknown as Problem["metrics"],
      provenance: { source: "blank", createdAt: "2026-12-13", label: q.label },
      gen: { kind: "manual" },
    }));
    // いったん書いて D を出し、点線の本数 → D の順に並べ直して書き直す
    const set = { schemaVersion: 1 as const, sku, task: "solid", answerMode: "none" as const, problems: draft, publishedAt: "2026-12-13" };
    let errs = await writePublished(set);
    if (errs.length) throw new Error(`${sku}: ${errs.join(" / ")}`);
    const file = path.join(process.cwd(), "app/products/problems/published", `${sku}.json`);
    const first = JSON.parse(await fs.readFile(file, "utf8")) as { problems: Problem[] };
    const nd = (p: Problem) => (p.solidEdges ?? []).filter((e) => e.style === "dashed").length;
    const sorted = [...first.problems].sort((a, b) => nd(a) - nd(b) || (a.difficulty?.value ?? 0) - (b.difficulty?.value ?? 0))
      .map((p, i) => ({ ...p, id: `${sku}-p${String(i + 1).padStart(2, "0")}` }));
    errs = await writePublished({ ...set, problems: sorted });
    if (errs.length) throw new Error(`${sku}: ${errs.join(" / ")}`);
    const pub = JSON.parse(await fs.readFile(file, "utf8")) as { problems: Problem[] };
    await writeCandidates({ schemaVersion: 1, sku, task: "solid", candidates: pub.problems.map((p, i) => ({ ...p, status: "adopted", order: i + 1 })), seedCursor: 0 });
    console.log(`${sku}: ` + pub.problems.map((p) => `${p.provenance && "label" in p.provenance ? p.provenance.label : ""}[${nd(p)}]`).join(" / "));
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
