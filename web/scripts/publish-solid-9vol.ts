/** npx tsx scripts/publish-solid-9vol.ts
 * 立体模写の 9 巻（試作 docs/drafts/solid-curriculum/*-problems.json）を、本番の巻として公開する。
 * 基礎＝Lv.3・応用＝Lv.4・発展＝Lv.5 の Vol.1〜3（サイトのレベル名が 基礎編・応用編・発展編）。
 * 旧 4 巻（solid-lv3-vol1・solid-lv4-vol1・solid-lv5-vol1・solid-lv5-vol2）は中身を置き換える
 * （開店から 2026-12-10 まで立体の巻の購入は 0。GA4 の purchase の itemId で確認）。
 * candidates も同じ 12 問（採用済み・同じ順）に置き換え、atelier から公開し直しても同じ巻が出るようにする。
 * 発展は見えない辺をかきたす巻：1 問目が例題（solidMode=example）、2 問目から solidMode=add（点線がこたえ）。 */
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
  { sku: "solid-lv5-vol1", prefix: "pyramid1" }, // 発展 Vol.1 角錐（かきたす）
  { sku: "solid-lv5-vol2", prefix: "prism1" },   // 発展 Vol.2 角柱（かきたす）
  { sku: "solid-lv5-vol3", prefix: "cut1" },     // 発展 Vol.3 ななめに切り取る（かきたす）
];
type ProtoProblem = {
  no: number; label: string; theme?: string; note?: string; example?: boolean;
  grid: { type: "solid"; cols: number; rows: number }; solidEdges: SolidEdge[];
};
const CREATED = "2026-12-09";

async function main() {
for (const { sku, prefix } of VOLUMES) {
  const proto = JSON.parse(await fs.readFile(path.join(SRC, `${prefix}-problems.json`), "utf8")) as ProtoProblem[];
  if (proto.length !== 12) throw new Error(`${prefix}: ${proto.length} 問`);
  const addVol = proto.some((q) => q.example !== undefined);
  const problems: Problem[] = proto.map((q, i) => ({
    id: `${sku}-p${String(i + 1).padStart(2, "0")}`,
    grid: q.grid,
    edges: [],
    solidEdges: q.solidEdges,
    ...(addVol && {
      solidMode: q.example ? "example" as const : "add" as const,
      solidNote: q.note ? `${q.theme}。${q.note}` : q.theme,
    }),
    metrics: undefined as unknown as Problem["metrics"], // writePublished（migrateSet）が辺から引き直す
    provenance: { source: "blank", createdAt: CREATED, label: q.label },
    gen: { kind: "manual" },
  }));
  if (addVol && (problems[0].solidMode !== "example" || problems.slice(1).some((p) => p.solidMode !== "add")))
    throw new Error(`${prefix}: 例題は 1 問目だけ`);
  const errs = await writePublished({ schemaVersion: 1, sku, task: "solid", answerMode: "none", problems, publishedAt: CREATED });
  if (errs.length) throw new Error(`${sku}: ${errs.join(" / ")}`);
  const published = JSON.parse(await fs.readFile(path.join(process.cwd(), "app/products/problems/published", `${sku}.json`), "utf8")) as { problems: Problem[] };
  const candidates: Candidate[] = published.problems.map((p, i) => ({ ...p, status: "adopted", order: i + 1 }));
  await writeCandidates({ schemaVersion: 1, sku, task: "solid", candidates, seedCursor: 0 });
  const Ds = published.problems.map((p) => p.difficulty?.value ?? 0);
  console.log(`${sku} ← ${prefix}: 12 問・D ${Math.min(...Ds)}〜${Math.max(...Ds)}${addVol ? "・かきたす" : ""}`);
}
}
main().catch((e) => { console.error(e); process.exit(1); });
