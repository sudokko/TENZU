# 4〜6才から 図形を考える 点図形（点描写）

改訂確認用のデータ一式。13巻・9課題・156問、B5・白黒・白い紙・塗り足しなし・106ページ。

- 入稿ファイル: [interior.pdf](interior.pdf)、[cover.pdf](cover.pdf)
- 検査: [preflight.md](preflight.md)、[目視記録](visual-review.md)、[公式値と未確認項目](kdp-sources.md)
- ページ一覧: [1〜40](contact-001-040.png)、[41〜80](contact-041-080.png)、[81〜106](contact-081-106.png)
- [表紙画像](cover-preview.png)、[各ページの画像](pages/)、`detail-*.png`は主要ページ150dpiの確認用画像（入稿しない）
- 販売準備: [商品ページ下書き](listing.md)
- 出典と対応: [manifest.json](manifest.json)（全156問の元ID・巻・D・年齢・本文／完成図ページ・元JSONとフォントのハッシュ）
- 設計の正本: [product/kdp-paperback.md](../../../../product/kdp-paperback.md)

## 3問の比較見本

[three-per-page-preview.pdf](three-per-page-preview.pdf) は模写Lv.2と、かさねLv.2の2ページ。画像は [模写](trial-1.png)・[かさね](trial-2.png)。本編は平面2問／ページのままで、3問の全体採用は未確定。

[収録一覧の案A／Bと3問配置の216問目次](review-options/README.md)も比較用に作成した。こちらの設問見本はDを表示しない場合の紙面。目次はページ計算のみで、216問版の本文・表紙は未制作。

## 再現方法

`web/`で依存をインストール済みの状態から実行する。フォントはリポジトリ同梱。

```powershell
npx tsx scripts/export-kdp-book.ts
python scripts/preflight-kdp-book.py --render
```

Pythonはpypdf・pdfplumber・Pillow、画像化にはPopplerの`pdftoppm`が必要。今回の環境ではCodex同梱Pythonを使用した。`--out`で出力先を変更可能。書き出し後にプリフライトを再実行し、画像と目視記録を更新する。プリフライトは不合格なら終了コード1を返す。

## オーナーがKDPで選ぶ印刷設定

ペーパーバック／日本語／黒インク・白い紙／182×257mm／本文の塗り足しなし。表紙は塗り足しを含む一枚PDF、バーコードはKDPで自動付与。表紙仕上げはマットを想定。タイトルはPDFと同じ案1、別案にする場合は再書き出しする。

価格は未決定。税込¥1,650は税抜¥1,500、税込¥1,980は税抜¥1,800の入力に相当。最終的な登録・税務情報・アップロード・価格決定・広告設定はこの作業に含まない。コミット・pushは行わない。
