# ideas/

検討中アイデアの待機場所。SSOT 反映前の思考地層を残す。

## 役割

- 「まだ生きているが確定はしていない」アイデアを保管
- `archive/` とは性質が逆（過去の死んだもの vs 現在の生きている候補）
- SSOT 本体に書くと CLAUDE.md 原則③（時制レス・経緯混入禁止）違反になる思考メモを退避

## ファイル命名規則

`YYYY-MM-DD-{kebab-slug}.md`

時系列でソートされる。

## status 4 値

| status | 意味 |
|---|---|
| **alive** | 検討中・まだ生きている |
| **parked** | 一旦寝かせる（条件待ち） |
| **promoted** | SSOT に昇格（実装決定）→ ファイルは履歴として残し、本体設計書へリンク |
| **rejected** | 採用しない（理由明記） |

## アイデアファイルのテンプレ

```markdown
---
status: alive | parked | promoted | rejected
created: YYYY-MM-DD
related: [path/to/file.md, ...]
---

# {タイトル}

## 着想
（なぜ思いついたか・どの課題への対応か）

## 案の中身
（具体的な内容）

## 効くポイント
（なぜ筋いいか）

## 課題・落とし穴
（コスト・複雑度・リスク）

## 判断保留の理由
（なぜ今は採用しないか・何が解ければ採用か）

## 次の判定タイミング
（いつ再評価するか・トリガー条件）
```

## 現在のアイデア一覧

| 日付 | タイトル | status | 関連 |
|---|---|---|---|
| 2026-05-28 | [App 装飾・再印刷機能の購入者解放](2026-05-28-app-decoration-for-buyers.md) | alive | pack-design.md / funnel.md / engineering/README.md / launch/phases.md |
| 2026-05-28 | [印刷メンバーシップ（App サブスク）モデル](2026-05-28-app-subscription-model.md) | **rejected**（→ decisions §4.6 per-maker 買い切りで確定） | brand.md / voice-tone.md / pack-design.md / funnel.md / engineering/README.md / launch/plan.md / launch/phases.md |
| 2026-06-11 | [点つなぎ（番号順点結び）の商品ライン／メーカー機能化](2026-06-11-dot-to-dot-product-line.md) | alive | pack-design.md / targeting.md / competitive.md / launch/phases.md |
| 2026-06-15 | [物語アーク点描写プリント（第3ライン「ものがたり」構想）](2026-06-15-story-arc-tenzu-line.md) | **parked**（ローンチ図形を作りきるまで保留） | pack-design.md / personas.md / brand.md / voice-tone.md / competitive.md |
| 2026-07-05 | [ブランディングコンセプト「考えながら書く力」＋年長主軸シフト](2026-07-05-brand-concept-kangaenagara-kaku.md) | **promoted**（→ decisions §3.62） | brand.md / targeting.md / positioning.md / voice-tone.md / personas.md / decisions.md |
| 2026-07-06 | [外部発信連載「AIとふたりで、EC サイトを開業する」記事編成案](2026-07-06-ai-ec-knowhow-article-series.md) | alive | journal/（EP-000〜099・themes 3本）＝journal Phase 5 の実体化 |
| 2026-07-07 | [点描写スキーム転用の第2サイト題材：6候補比較（本命＝積み木）](2026-07-07-second-site-tsumiki.md) | alive | brand.md / competitive.md / targeting.md / pack-tasks.md / 2026-06-11 点つなぎ案 |
| 2026-07-07 | [TSUMIKI（仮）兄弟サイト構築方針書](2026-07-07-tsumiki-site-policy.md) | **parked**（TENZU ローンチ後・クロスセル MVP 完了で T0 起動判断） | 2026-07-07 6候補比較 / brand.md / voice-tone.md / pack-tasks.md / pack-commerce.md / targeting.md / launch/plan.md |
| 2026-11-10 | [高齢者向けテーマ別点つなぎの姉妹店](2026-11-10-senior-dot-to-dot-store.md) | alive（Deep Research 待ち） | brand.md / keyword-research.md / ads-amazon.md / personas.md / 2026-06-11 点つなぎ案 / 2026-07-07 第2サイト案 |
| 2026-11-14 | [立体模写を 10 巻へ：積む → 斜めの面と隠れ辺 → 組み合わせ](2026-11-14-solid-8vol-curriculum.md) | alive（基礎 3 巻を試作済み・手引き＝docs/drafts/solid-curriculum/README.md） | pack-tasks.md §22 / pack-design.md §13.3.3 / motif-craft.md / gen/solid.ts |
