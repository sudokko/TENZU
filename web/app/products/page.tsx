/* =========================================================================
   /products — 商品一覧まとめ（標準＝リスト一枚型）
   構成: 一行リード → 最初の 1 冊（値段・紙面・直行ボタン）→ まとめ買い割引 → レベル帯グラフ（5段階×年齢めやす）→ 3群×タスク行。
   タスク行＝アイコン＋名前＋一言解説＋レベルチップ（一歩〜発展・存在する
   レベルだけクリッカブル・巻数は出さない）。チップは /products/{slug}#lv{n} へ。
   ========================================================================= */

import type { Metadata } from "next";
import SiteHeader from "../SiteHeader";
import { GROUPS, LEVELS, LevelGraph, SiteFooter, TOTAL_KINDS, TOTAL_VOL, LIVE_VOL } from "../catalog";
import { TIERS, PRICE } from "./data";
import { TASK_MINIFIG } from "./task-minifigs";
import ShelfStarter from "./ShelfStarter";
import BookNotice from "../components/BookNotice";
/* 設問数はレベル選びガイドの SSOT から引く（数字を直書きしないこと）。 */
import { QUESTION_COUNT } from "../level-guide/questions";
import "./product.css";

export const metadata: Metadata = {
  alternates: { canonical: "/products" },
  title: `商品一覧 — ${TOTAL_KINDS} 種類 × 5 段階`,
  description:
    `点図形（点描写）プリントの品ぞろえ。3 つの力 × ${TOTAL_KINDS} 種類 × 5 レベル・販売中 ${LIVE_VOL} 巻。¥${PRICE} 一律・サブスクなし。`,
};

/* レベルチップの短縮表記（Lv.1〜5 順） */
const LV_SHORT = ["入門", "初級", "基礎", "応用", "発展"];

/* 力スタンプ（漢字一字＝力の本質・群 index 順）。「重」は「動」と字面がかぶるため「組」を採用。 */
const FORCE_STAMPS = ["写", "動", "組"];

export default function ProductsHub() {
  return (
    <>
      <SiteHeader currentNav="プリントを探す" />
      <main>
        <div className="wrap">
          <header className="plp-hub-head">
            <h1 className="plp-hub-lead">
              描ける形から選ぶプリント
            </h1>
            {/* 1 画面目に値段・紙面・最初の 1 冊（広告の着地。¥200 を見て来た人へ、中身と入口を先に） */}
            {LIVE_VOL < TOTAL_VOL && <p>全{TOTAL_VOL}巻のうち、{LIVE_VOL}巻を販売しています。</p>}
            <ShelfStarter />
            {/* まとめ買い割引＝料金ルール（オファーではない）。¥200 一律と同格の情報として置く。
                「合計の冊数で決まります」が無いと縦串でそろえる買い方だと誤解される。 */}
            <p className="rate-line">
              <b>まとめ買い割引</b>
              {[...TIERS].reverse().map((t) => (
                <span key={t.min}>{t.min} 冊から {Math.round(t.rate * 100)}%</span>
              ))}
              <span className="rate-any">ちがう種類をまぜても、合計の冊数で決まります</span>
            </p>
          </header>

          {/* レベルの解説図（5段階×対象年齢のめやす・帯グラフ） */}
          <div className="level-guide plpc-levelband">
            <p className="level-guide-label">レベル目安表</p>
            <div className="lvgraph-wrap"><LevelGraph /></div>
          </div>

          {/* 3群×タスク行（案A: 力スタンプ見出し＋群パネル＋白カード行・図版は実問題準拠の 2〜3 ペイン） */}
          <div className="plpc-list">
            {GROUPS.map((g, gi) => (
              <section className="plpc-group" id={`cat-g${gi + 1}`} key={g.label}>
                <div className="plpc-force-head">
                  <span className="plpc-stamp" aria-hidden="true">{FORCE_STAMPS[gi]}</span>
                  <div>
                    <h2 className="plpc-force-title">{g.label}</h2>
                    <p className="plpc-force-sub">{g.sub}</p>
                  </div>
                </div>
                {g.tasks.map((t) => {
                  const Fig = TASK_MINIFIG[t.slug];
                  return (
                    <div className="plpc-row" key={t.slug}>
                      <div className="plpc-row-main">
                        <p className="plpc-name">{t.name}</p>
                        <p className="plpc-desc">{t.desc}</p>
                      </div>
                      <span className="plpc-fig">{Fig && <Fig />}</span>
                      <div className="plpc-lvs">
                        {LEVELS.map((name, i) =>
                          t.lv[i] > 0 ? (
                            <a
                              className="plpc-lv"
                              href={`/products/${t.slug}#lv${i + 1}`}
                              key={name}
                              aria-label={`${t.name} ${name}`}
                            >
                              {LV_SHORT[i]}
                            </a>
                          ) : (
                            <span className="plpc-lv is-off" key={name} aria-hidden="true">
                              {LV_SHORT[i]}
                            </span>
                          )
                        )}
                      </div>
                    </div>
                  );
                })}
              </section>
            ))}
          </div>

          {/* 棚を見終えて迷った人への導線（レベル選びガイド） */}
          <a className="level-guide-cta plpc-guide-cta" href="/level-guide">
            <span className="level-guide-cta-main">どこから始めるか迷ったら、<b>レベル選びガイド</b>へ。</span>
            <span className="level-guide-cta-sub">{QUESTION_COUNT} つの質問に答えると、はじめる位置の目安とおすすめの一冊が出ます →</span>
          </a>
        </div>
        <BookNotice />
      </main>
      <SiteFooter />
    </>
  );
}
