# 点図形（点描写）初級編・216問 入稿前データ

最新の採用確認用は[出版改訂版の案内](publication-revision/README.md)。正式QR・期限なし特典・奥付・訂正した201ばん・A+素材を揃えている。表紙はオーナー制作とし、Codex案は不採用。以下は過去の制作・比較記録。


## 2026-10-18 全体改訂版

- [改訂本文PDF](revision-2026-10-18/interior.pdf)では、問題図版・点・矢印と解答図を黒40％に統一。3ページ目の目次の次に、購入者向けWEB特典・商品一覧・点図形メーカーを案内する1ページを追加した。
- 従来の末尾白紙を追加ページに置き換え、本文は106ページのまま。B5・白黒・白い紙の印刷条件に変更はなく、現行のKDP印刷費区分も変わらない。更新版のプリフライトと目視確認は[改訂フォルダ](revision-2026-10-18/README.md)を参照。
- TENZU特典ページのURLとQRは仮表示のため、実際に公開する前に専用URLへ差し替える。KDPへのアップロードと校正刷りの確認は未実施。

## 2026-10-16 実本確認後の改訂レビュー

- [線40％・30％・20％の比較](revision-2026-10-16/line-density-40-30-20.pdf)・[画像](revision-2026-10-16/line-density-40-30-20.png)：黒55％でも裏面の線が透けるとの実本確認を受け、本書13ページ・25番を同じ大きさで3回掲載。見本の図形線だけを黒40％／30％／20％にし、点・矢印・文字・線幅は保持。B5・100％で印刷し、表の見やすさと裏の透けを比較する。採用・本文全体への反映は未実施。`web/`で`npx tsx scripts/export-kdp-book.ts --line-density-40-30-20 --out ../docs/drafts/kdp/first-patterns-216/revision-2026-10-16`を実行して再生成できる。
- [B案の語りかけ改訂版](revision-2026-10-16/tenzu-intro-b-revised.pdf)・[画像](revision-2026-10-16/tenzu-intro-b-revised.png)：冒頭ページの親向けの口調に合わせ、「もう一度やってみたい」から購入者特典、次の一枚、点図形メーカーへつなぐ。B5・1ページ。商品一覧とメーカーのQRは実際のURL、特典URLとQRは仮表示。本文全体への挿入は未実施。`web/`で`npx tsx scripts/export-kdp-book.ts --tenzu-intro-b-revised --out ../docs/drafts/kdp/first-patterns-216/revision-2026-10-16`を実行して再生成できる。
- TENZU紹介ページの改訂3案：[A・間違えた一問を繰り返す](revision-2026-10-16/tenzu-intro-a.pdf)、[B・本とWEBをつなぐ](revision-2026-10-16/tenzu-intro-b.pdf)、[C・上達を見つける](revision-2026-10-16/tenzu-intro-c.pdf)。各B5・1ページ。「本をお持ちの方へ」を撤去し、購入者限定の無償提供、間違えたページの再印刷と見比べ、難しい問題を探せる商品一覧、自作できる点図形メーカーを記載。商品一覧とメーカーのQRはそれぞれ実際のURLを指し、特典URLとQRだけ仮表示。2026年12月31日までの無償提供案で、本文全体への挿入は未実施。`web/`で`npx tsx scripts/export-kdp-book.ts --tenzu-intro-alternatives --out ../docs/drafts/kdp/first-patterns-216/revision-2026-10-16`を実行して再生成できる。
- [初稿の見本](revision-2026-10-16/tenzu-intro-page-2.pdf)は改訂前の比較用。「本をお持ちの方へ」という見出しを含むため採用しない。
- [冒頭の改訂見本](revision-2026-10-16/opening-revised.pdf)：対象の子ども、練習する3つの力、収録内容の順に説明。書き出し元へ反映済み。今回の出力は1ページの見本で、従来の入稿PDFは未更新。
- [線の濃度比較・B5の1枚](revision-2026-10-16/line-density-comparison.pdf)：本書13ページ・25番を同じ大きさで3回掲載。図形の線だけを黒濃度88％（現行）／70％／55％に変更し、点・矢印・文字・線幅は保持。印刷の自動濃度補正と節約印刷を切り、実際のサイズ（100％）で比較する。家庭のコピーによる評価は一次比較で、採用後はKDPの校正刷りでも確認する。
- [検証記録](revision-2026-10-16/verification.json)：各1ページ、B5、フォント埋め込み、文字の安全域、3段の線の形状・線幅一致、点と矢印の濃度保持を確認。PNGで目視確認済み。キャンペーンの記載と本全体への濃度変更は未反映。
- 再生成：`web/` で `npx tsx scripts/export-kdp-book.ts --review-samples --out ../docs/drafts/kdp/first-patterns-216/revision-2026-10-16`。濃度の採用判断後に本文全体を再生成・再検査する。方針は [設計書 §5](../../../../product/kdp-paperback.md#5-実本確認後の改訂2026-10-16) を参照。

## 従来の入稿データ

入稿前確認用の第1冊。9課題・18巻・216問、B5・本文白黒・白い紙・塗り足しなし・106ページ。本文は課題の種類ごとにまとめ、同じ課題の中でLv順に進める。各設問の通し番号の横に、その課題・Lv内の進み具合（1／12〜12／12）を示す。Lvの切り替えには巻末の声かけと、次ページの「前のレベル → 次のレベル」の見出し（採用案B）を使う。Lv.3の最後にも「レベル３はここまで、おつかれさま＾＾がんばったね！」を入れた。2ページに進め方、3ページに1ページの目次を置く。課題のやり方は大人向けと子ども向けに分け、各レベルに問題の掲載ページ範囲を記載。設問本文に漢字と盤面サイズを載せない。読者向け紙面に難易度Dを載せない。

- 本文の入稿候補: [本文PDF](interior.pdf)。106ページの検査済み。
- 表紙の入稿候補: [見開き表紙PDF](cover-kdp.pdf)。左から裏・背・表。採用した[表表紙](cover-source/front-approved-reference.png)（誤植修正版）と[裏表紙](cover-source/back-approved-reference.png)を使用。[一覧画像](cover-kdp-preview.png)と[表紙の機械検査・画質上の留保](cover-kdp-preflight.md)を確認する。
- KDPにアップロードするファイルは `interior.pdf` と `cover-kdp.pdf` の2つ。表紙の元画像は表143dpi・裏147dpiで、埋め込み時に300dpiへ補間した。**元画像の細部が増えたわけではない**ため、KDPプレビューと校正刷りで文字・点線を確認する。[裏表紙の確定仕様](back-cover-brief.md)も参照。
- [見開き配置見本](cover-assembled-proof.pdf)・[その画像](cover-assembled-proof-preview.png)は、採用画像の配置と背幅を確認するためのもの。表143dpi・裏147dpiの元画像を使っており、**入稿用ではない**。[組み立てスクリプト](../../../../web/scripts/assemble-kdp-cover.py)は通常実行時に300dpi未満の素材を拒否する。
- 既存の[cover.pdf](cover.pdf)は以前のベクターB案で、今回採用した画像ではない。**KDPにアップロードしない。** [3案の一覧画像](cover-options.png)、[A](cover-a.pdf)・[B](cover.pdf)・[C](cover-c.pdf) は比較資料として残す。[画像生成時の比較案](cover-concepts/README.md)も入稿用ではない。
- 検査: [機械検査](preflight.md)、[目視記録](visual-review.md)、[公式値と未確認事項](kdp-sources.md)。表紙についての検査結果は旧3案に対するもので、今回採用した表裏の画像には適用できない。
- 全ページ一覧: [1〜40](contact-001-040.png)、[41〜80](contact-041-080.png)、[81〜106](contact-081-106.png)
- 主要ページ: [使い方](detail-001.png)、[進め方](detail-002.png)、[1ページの目次](detail-003.png)、[9課題の書き方見本](intro-contact.png)、[3問ページ](detail-018.png)、[立体](detail-081.png)、[答え](detail-093.png)、[巻末のWEB版案内とQR](detail-105.png)
- [全9か所のLv切り替え一覧](level-transition-contact.png)。[Lv.3終了ページの声かけ9か所](level3-completion-contact.png)も一覧で確認できる。各説明ページのLv表記に設問ページの範囲を併記。
- 課題説明だけを抜き出した[9ページのPDF](task-explanations.pdf)。本文のp.4・17・26・35・44・53・62・71・80を元のページ番号のまま収録。
- [表紙Bの表面見本](cover-front-preview.png)・[裏表見本](cover-preview.png)、[各ページ画像](pages/)と `detail-*.png`（確認用。入稿しない）
- 現在のたす・Lv.2の[1ページ見本画像](layout-sample-018.png)・[PDF](layout-sample-018.pdf)。[旧p.14画像](layout-sample-014.png)・[PDF](layout-sample-014.pdf)は比較資料。入稿には `interior.pdf` を使う。
- [商品ページの下書き](listing.md)、[出典とページ対応](manifest.json)、[設計書](../../../../product/kdp-paperback.md)

## 紙面の検討見本（入稿しない）

[案Bの改訂見本PDF](intro-design-b-revised.pdf)・[画像](intro-design-b-revised.png)を全9課題の本文に反映済み。黒帯の表題、「れいだい」と左右の「しつもん／かいとう」、全幅の親向け説明、各レベルの問題ページ範囲、「この課題のめあて」を掲載。各課題ページは本文のページ画像を参照。

[解説ページの案A](intro-design-a.pdf)は親向けの説明と3つのレベルを上段に、[案B](intro-design-b.pdf)は子ども向けの説明と解答例を上段に置いた比較見本。[2案の比較画像](intro-design-comparison.png)と[検査結果](intro-design-preflight.md)を参照。両案とも「ねらい」はレベルの説明の下。本文への採用は未確定。`web/` で `npx tsx scripts/export-kdp-book.ts --intro-alternatives` を実行すると再生成できる。

[うつすの旧解説サンプル](intro-copy-aim-sample.pdf)は「ねらい」を置いた初期案。現在の見本では見出しを「めあて」に変更している。

## 過去の部分改定見本（入稿しない）

案A・Bの比較時の[案A PDF](level-transition-spread-a.pdf)・[画像](level-transition-spread-a.png)、[案B PDF](level-transition-spread-b.pdf)・[画像](level-transition-spread-b.png)は検討記録。採用案Bの実装済み紙面は `interior.pdf` を参照。

[4ページの旧見本PDF](revision-sample.pdf)と[旧見本画像の一覧](revision-sample-contact.png)は、p.62の「とりのぞく（分解）」とp.105のWEB版案内の検討記録。現行の `interior.pdf` には両方反映済み。添付QRの取り込み元は [qr-products-source.png](qr-products-source.png)（リンク先 `https://tenzu.jp/products`）。現行本文では同じQRをベクターの升目で描く。

以前の丸い目印を使ったレベル切り替えは[旧案の拡大画像](revision-level-preview.png)に残す。

`three-per-page-preview.pdf` は比較用見本。2面構成の設問では矢印の両側に余白を取り、答えを載せる設問には参照ページを付けた。解説9ページには実問題の書く線を灰色の点線で示す。3面構成のかさねは図の大きさを優先する。前の156問版は [比較用の旧稿](../first-patterns-156/README.md) として残す。

## 再現方法

リポジトリの `web/` で依存をインストール済みの状態から実行する。フォントとライセンスはリポジトリ内に保持する。

```powershell
npx tsx scripts/export-kdp-book.ts
python scripts/export-kdp-explanations.py
python scripts/preflight-kdp-book.py --render
npx tsx scripts/export-kdp-book.ts --layout-sample
```

検査スクリプトにはpypdf・pdfplumber・Pillowが必要。画像化にはPopplerの`pdftoppm`を使う。書き出しを更新したらプリフライトと全ページ画像を再生成し、目視記録も更新する。

KDPでの印刷設定はペーパーバック／日本語／左から右に読む／黒インク・白い紙／182×257mm／本文の塗り足しなし。表紙は塗り足しを含む1枚PDF。バーコードはKDPで自動付与。採用した表の画像は1024×1536px、裏は1055×1490pxで、どちらもB5全面では300dpi未満。高解像度の元データが手に入れば再書き出しを推奨する。販売価格は税込1,650円（KDP入力は税抜1,500円）に確定。Amazonの商品ページ整備・スポンサープロダクト広告・収支確認の手順は[入稿・販売ガイド](submission-2026-10-10/00-start-here.html#price)を参照。登録内容の未確定事項は入力シートに記載。コミット・push・KDPへのアップロードは行っていない。
