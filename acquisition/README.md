# acquisition/ — 認知獲得・CV 導線

## このディレクトリの責務

TENZU の **認知を取って CV へ渡す** 動きを扱う。市場の読み・立ち位置の決定は [../market/](../market/README.md) を参照。期別の運用ルールや KPI は [../launch/](../launch/README.md) を参照。

## ファイル一覧

| ファイル | 責務 |
|---|---|
| [ads.md](ads.md) | 広告運用 SSOT（**当面は Google 検索広告に一本化**・原資と実施窓・キャンペーン A〜D・CV と計測・判定ゲート・**KDP 書籍のキャンペーン＝着地は `/book`・¥40,000・2027-02-16 まで**） |
| [ads-keywords.md](ads-keywords.md) | Google 検索広告のキーワード設計 SSOT（ラッコ調査・語の階層・除外語・予算の配り方・KDP 書籍のキャンペーンの語） |
| [ads-amazon.md](ads-amazon.md) | KDP 紙書籍の Amazon 広告 SSOT（スポンサープロダクト広告・損益分岐 ACOS 約 14%・キーワード 3 層と除外語・商品ターゲティング・表紙サムネイルの条件・検索語レポートでの実測） |
| [channels.md](channels.md) | 認知獲得チャネル戦略（DM 3通・インフルエンサー・記事まとめ誘導・広告・Pinterest パイロット） |
| [sns-accounts.md](sns-accounts.md) | SNS アカウント設計 SSOT（**名義の 2 層＝TENZU／SUDO CRAFT**・表示名・ハンドル・プロフィール実文言・固定ポスト/ボード/ハイライト・ハッシュタグ方針・開設チェックリスト・**サイト → SNS の導線＝全ページに 4 つ・公式アイコン §9**） |
| [sns-operations.md](sns-operations.md) | SNS 運用オペ SSOT（開店在庫・週次カレンダー・素材4源泉・季節トラック・90日ゲート） |
| [sns-operations-guide.md](sns-operations-guide.md) | SNS 運用 方針書（平易版・自己完結の読み物・運用の考え方を最初から平易に説明） |
| [funnel.md](funnel.md) | CV 導線（レベル選びガイド・LP・クーポン・購入導線） |
| [monitor-recruit.md](monitor-recruit.md) | 退役スタブ（公募廃止・公開後モニターは [../launch/monitor.md](../launch/monitor.md)・[decisions.md §3.76](../decisions.md)） |
| [onsite-messaging.md](onsite-messaging.md) | オンサイトメッセージ（自前 Web 接客・**既定は全停止・必要時だけ 1 本ずつ稼働**・スマホは中央寄せ/下部/文脈内のシナリオ別配置・画像つきテンプレート・DynamoDB＋管理画面 /admin/onsite・first-party計測） |

## 読む順序

1. **channels.md** で認知獲得の手段（戦略）を押さえる
2. **sns-accounts.md** で各 SNS アカウントの看板（表示名・bio・固定要素・ハンドル）を確認
3. **sns-operations.md** で SNS の実務オペ（何を用意し毎週何をするか）を確認。考え方を平易に読むなら **sns-operations-guide.md**
4. **funnel.md** で連れてきた人をどう SKU に渡すかを確認

## 関連

- 市場ポジショニング → [../market/positioning.md](../market/positioning.md)
- ターゲット中核3/受動拾い4 → [../market/targeting.md](../market/targeting.md)
- 公開後モニター運用ルール → [../launch/monitor.md](../launch/monitor.md)
- KPI ・計測 → [../launch/measurement.md](../launch/measurement.md)
- Voice/Tone（DM コピー作成時に参照） → [../foundation/voice-tone.md](../foundation/voice-tone.md)
