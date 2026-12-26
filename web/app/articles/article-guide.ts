/* =========================================================================
   記事から「実際の問題」と本へ送る案内の設定
   - 本の帯（ArticleBookBand）… 全記事のヘッダー直下
   - 問題を選ぶ枠（ProblemPick）… 「結論（要点）」の直後
   - 画面下の帯（ProblemBar）… 枠を読み過ぎてから本文の終わりまで
   行き先は商品ページの #preview（その巻の 12 問を全部見られる場所）。
   ========================================================================= */

/** 見せる 1 問（id）と、その巻の特徴を短く言う文。巻名・年齢・問題は商品データから引く。 */
export type Pick = { sku: string; problemId: string; note: string };

const COPY: Pick[] = [
  { sku: "copy-lv1-vol1", problemId: "copy-lv1-vol1-s1-24", note: "3×3・たてよこの線だけ" },
  { sku: "copy-lv2-vol1", problemId: "copy-lv2-vol1-s1-22", note: "3×3・ななめの線が入る" },
  { sku: "copy-lv3-vol1", problemId: "copy-lv3-vol1-s1-02", note: "4×4・線が増えて交わる" },
];

const SOLID: Pick[] = [
  { sku: "solid-lv3-vol1", problemId: "solid-lv3-vol1-p01", note: "立方体1〜4こを積んだ形" },
  { sku: "solid-lv4-vol1", problemId: "solid-lv4-vol1-p01", note: "箱を切り取った形" },
  { sku: "solid-lv5-vol1", problemId: "solid-lv5-vol1-p01", note: "見えない辺も点線で写す" },
];

/** 立体の見取り図が主題の記事は、模写ではなく立体の巻へ送る。 */
const SOLID_ARTICLES = new Set(["how-to-draw-isometric", "grade-4-math-stuck"]);

/** 商品への導線を持たせない記事（印刷方法・利用条件・お店の紹介）。本の帯だけ出す。 */
const NO_PICK = new Set([
  "convenience-store-print",
  "faq-commercial-use",
  "faq-teacher-license",
  "tenzu-concept",
]);

export function picksFor(slug: string): Pick[] | null {
  if (NO_PICK.has(slug)) return null;
  return SOLID_ARTICLES.has(slug) ? SOLID : COPY;
}
