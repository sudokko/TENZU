# KDP 入稿前検査

確認日: 2026-10-05 / 機械検査: PASS

検査対象は書き出されたPDFです。余白は描画オブジェクトの座標と文字外接矩形から検査し、線端の太さも含めます。拡縮CTMは拒否するため、線幅を座標変換で誤判定しません。文字の字形自体の細い画線は線幅判定の対象外です。

| 検査 | 結果 | 実測・内容 |
|---|---|---|
| interior: manifest照合 | PASS | PDF SHA-256 |
| interior: ページ数 | PASS | 106 |
| interior: ファイル容量 | PASS | 7,249,102 bytes |
| interior: 暗号化なし | PASS | False |
| interior: メタデータなし | PASS | Info / XMP |
| interior: ページ寸法 | PASS | 182.000 × 257.000 mm; 異常ページ [] |
| interior: 埋め込みフォント | PASS | /IBMPlexMono-Regular-4189, /IBMPlexSansJP-Regular-5181, /KleeOne-SemiBold-1340 |
| interior: ベクターのみ | PASS | ラスター画像のあるページ [] |
| interior: 注釈なし | PASS | [] |
| interior: 拡縮・傾斜CTMなし | PASS | [] |
| interior: 線幅 | PASS | 最小 0.8504 pt (0.3000 mm) |
| interior: 点の直径 | PASS | 最小 0.4000 mm |
| interior: 文字サイズ | PASS | 最小 7.50 pt |
| interior: グレースケール・濃度10%以上 | PASS | [] |
| interior: 余白内 | PASS | 全文字・線・点の外接矩形＋線幅の半分を検査 |
| 全156問: 本文・完成図の番号 | PASS | [] |
| 全156問: 一覧の番号・D | PASS | [] |
| 全13巻: 一覧の課題・Lv・盤面・掲載頁 | PASS | [] |
| 一覧は2ページ | PASS | 巻ごとの見出し＋全問の番号:D |
| 不要な完成図の省略 | PASS | ['copy', 'solid'] |
| 各課題の直前に説明 | PASS | {'0': 4, '2': 17, '3': 24, '4': 31, '5': 38, '6': 45, '7': 52, '8': 59, '12': 84} |
| 改ページ: 予定との一致 | PASS | 106 pages |
| cover: manifest照合 | PASS | PDF SHA-256 |
| cover: ページ数 | PASS | 1 |
| cover: ファイル容量 | PASS | 6,666,323 bytes |
| cover: 暗号化なし | PASS | False |
| cover: メタデータなし | PASS | Info / XMP |
| cover: ページ寸法 | PASS | 376.463 × 263.400 mm; 異常ページ [] |
| cover: 埋め込みフォント | PASS | /IBMPlexSansJP-Regular-7592, /KleeOne-SemiBold-5845 |
| cover: ベクターのみ | PASS | ラスター画像のあるページ [] |
| cover: 注釈なし | PASS | [] |
| cover: 拡縮・傾斜CTMなし | PASS | [] |
| cover: 線幅 | PASS | 最小 0.9638 pt (0.3400 mm) |
| cover: 点の直径 | PASS | 最小 0.4000 mm |
| cover: 文字サイズ | PASS | 最小 8.50 pt |
| cover: グレースケール・濃度10%以上 | PASS | [] |
| cover: 余白内 | PASS | 全文字・線・点の外接矩形＋線幅の半分を検査 |
| cover: バーコード用空白 | PASS | 裏表紙下部43 mm全幅を空白に確保: 0 objects |
| three-per-page-preview: manifest照合 | PASS | PDF SHA-256 |
| three-per-page-preview: ページ数 | PASS | 2 |
| three-per-page-preview: ファイル容量 | PASS | 6,656,897 bytes |
| three-per-page-preview: 暗号化なし | PASS | False |
| three-per-page-preview: メタデータなし | PASS | Info / XMP |
| three-per-page-preview: ページ寸法 | PASS | 182.000 × 257.000 mm; 異常ページ [] |
| three-per-page-preview: 埋め込みフォント | PASS | /IBMPlexMono-Regular-5563, /IBMPlexSansJP-Regular-4525, /KleeOne-SemiBold-7720 |
| three-per-page-preview: ベクターのみ | PASS | ラスター画像のあるページ [] |
| three-per-page-preview: 注釈なし | PASS | [] |
| three-per-page-preview: 拡縮・傾斜CTMなし | PASS | [] |
| three-per-page-preview: 線幅 | PASS | 最小 0.8504 pt (0.3000 mm) |
| three-per-page-preview: 点の直径 | PASS | 最小 0.9000 mm |
| three-per-page-preview: 文字サイズ | PASS | 最小 8.50 pt |
| three-per-page-preview: グレースケール・濃度10%以上 | PASS | [] |
| three-per-page-preview: 余白内 | PASS | 全文字・線・点の外接矩形＋線幅の半分を検査 |
| 出典JSON: ハッシュ一致 | PASS | [] |
| 収録: 重複なし | PASS | 13巻×12問 |
| D: 元データ照合 | PASS | difficulty.valueをそのまま掲載 |
| 本文・表紙: 禁止表現 | PASS | [] |
| 商品ページ下書き: 禁止表現 | PASS | [] |
| 本文・表紙: URL | PASS | ['tenzu.jp'] |
| 日本語テキスト抽出 | PASS | 埋め込みフォントのToUnicode確認 |
| 全ページ画像 | PASS | 106 |

## 実測最小余白

- interior: left 12.00 mm, right 14.15 mm, top 18.55 mm, bottom 16.95 mm, inside 18.00 mm
- cover: left 19.20 mm, right 24.00 mm, top 19.80 mm, bottom 15.08 mm, inside 19.20 mm
- three-per-page-preview: left 12.00 mm, right 14.15 mm, top 18.55 mm, bottom 16.95 mm, inside 18.00 mm

## 目視確認と公式基準

目視記録は [visual-review.md](visual-review.md)、確認したKDP基準と未確認事項は [kdp-sources.md](kdp-sources.md) を参照。

[本文PDF](interior.pdf) / [表紙PDF](cover.pdf) / [表紙画像](cover-preview.png)

全ページ一覧: [1〜40](contact-001-040.png) / [41〜80](contact-041-080.png) / [81〜106](contact-081-106.png)

再現手順は [README.md](README.md) を参照。KDP側の印刷プレビューと実製本の開き具合はこの機械検査では確認できません。
