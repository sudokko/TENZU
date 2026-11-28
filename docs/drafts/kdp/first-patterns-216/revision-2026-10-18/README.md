# 2026-10-18 全体改訂版

実本での確認を受け、問題図形・点・矢印と巻末の解答図を黒40％に調整しました。3ページ目の目次の直後に、TENZU・購入者向け216問WEB特典・商品一覧・点図形メーカーの案内ページを追加しています。

本文はB5、白黒、白い紙、106ページです。紹介ページは従来の末尾白紙を置き換えたため、ページ数は増えていません。KDPの[現行価格表](https://kdp.amazon.co.jp/ja_JP/help/topic/G201834340)では、この判型・黒インクの24〜110ページは固定費のみです。Amazon.co.jpの固定費は1冊530円で、今回の改訂による印刷費増はありません。実際の登録画面の見積もりを最終確認してください。

## 確認ファイル

- [改訂本文PDF](interior.pdf)
- [p.4 TENZU案内ページ](detail-004.png)
- [全ページ一覧 1〜40](contact-001-040.png)・[41〜80](contact-041-080.png)・[81〜106](contact-081-106.png)
- [プリフライト結果](preflight.md)・[機械検査データ](preflight.json)
- [代表ページ](detail-005.png)・[答えページ](detail-094.png)・[末尾ページ](detail-106.png)
- [3問レイアウト確認](three-per-page-preview.pdf)

既存の[採用済みKDP表紙](../cover-kdp.pdf)は、本文ページ数と寸法が変わらないためそのまま使えます。表紙画像を作り直す必要はありません。

## 入稿前に必要な差し替え

p.4の `tenzu.jp/book/216` とQRは仮表示です。キャンペーンの受取先が決まったら、専用URLとそのURLを開くQRに置き換えてください。現時点ではKDPへの再アップロードや校正刷り確認をしていません。

## 再生成

リポジトリの `web/` で以下を実行します。

```powershell
npx tsx scripts/export-kdp-book.ts --out ../docs/drafts/kdp/first-patterns-216/revision-2026-10-18
python scripts/preflight-kdp-book.py --out ../docs/drafts/kdp/first-patterns-216/revision-2026-10-18 --render
```

線と点の濃さは `web/scripts/export-kdp-book.ts` の `question` / `solution` と、共有描画処理 `web/app/products/problems/pdf-render.ts` にあります。試し刷りページと表紙図版は比較できるよう旧濃度を保っています。
