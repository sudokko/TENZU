"use client";

/* カートページ（複数巻まとめ買い）。
   items を data.ts の volBySku で解決して一覧表示 → /api/checkout で Stripe へ。
   初回限定クーポンはここで入れる（CouponField・Stripe の入力欄は使わない・lib/coupon.ts）。
   確かめたコードを合計に反映し、メールと一緒に /api/checkout へ渡す。 */

import Link from "next/link";
import { useState } from "react";
import SiteHeader from "../SiteHeader";
import { useCart } from "./CartContext";
import {
  volBySku, volTitle, PRICE, QUESTIONS_PER_VOL,
  TIERS, cartTotal, currentTier,
} from "../products/data";
import { trackBeginCheckout } from "../analytics";
import CouponField, { type AppliedCoupon } from "../components/CouponField";
import "../products/product.css";
import "./cart.css";
import SiteFooterMini from "../components/SiteFooterMini";

export default function CartPage() {
  const { items, remove, ready } = useCart();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [coupon, setCoupon] = useState<AppliedCoupon | null>(null);
  const [email, setEmail] = useState("");

  const rows = items
    .map((sku) => ({ sku, resolved: volBySku(sku) }))
    .filter((r) => r.resolved);
  /* まとめ買い割引は冊数だけで決まる（種類・レベルは見ない）。SSOT は products/data.ts */
  const gross = rows.length * PRICE;
  const total = cartTotal(rows.length);
  const tier = currentTier(rows.length);
  const pay = coupon ? Math.max(0, total - coupon.amountOff) : total;

  const checkout = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ skus: rows.map((r) => r.sku), ...(coupon ? { coupon: coupon.code, email } : {}) }),
      });
      const data = await res.json();
      if (!res.ok || !data.url) {
        setError(res.status < 500 && data.error ? data.error : "決済を開始できませんでした。少し待ってからもう一度お試しください。");
        setBusy(false);
        return;
      }
      trackBeginCheckout(rows.map(({ sku, resolved }) => ({
        id: sku,
        name: volTitle(resolved!.task, resolved!.vol),
        price: PRICE,
        category: "paper",
      })), pay);
      window.location.assign(data.url);
    } catch {
      setError("決済画面に接続できませんでした。通信環境を確認して、もう一度お試しください。");
      setBusy(false);
    }
  };

  return (
    <>
      <SiteHeader />
      <div className="wrap">
        <nav className="crumb" aria-label="パンくず">
          <Link href="/products">商品</Link><span className="sep">/</span>
          <span className="cur">カート</span>
        </nav>
      </div>

      <main className="wrap cart-wrap">
        <h1 className="cart-title">カート</h1>

        {!ready ? (
          <p className="cart-empty">読み込み中…</p>
        ) : rows.length === 0 ? (
          <div className="cart-empty">
            <p>カートは空です。</p>
            <Link className="btn-cart-link" href="/products">商品一覧を見る →</Link>
          </div>
        ) : (
          <div className="cart-order">
            <div>
              <ul className="cart-list" aria-label="選んだプリント">
                {rows.map(({ sku, resolved }) => {
                  const { task, vol } = resolved!;
                  return (
                    <li className="cart-item" key={sku}>
                      <div className="cart-item-body">
                        <Link className="cart-item-name" href={`/products/${sku}`}>
                          {volTitle(task, vol)}
                        </Link>
                        <span className="cart-item-meta">
                          全 {QUESTIONS_PER_VOL} 問 · {vol.ageLabel} · PDF ダウンロード
                        </span>
                      </div>
                      <span className="cart-item-price mono">¥{PRICE}</span>
                      <button type="button" className="cart-item-remove"
                        disabled={busy} onClick={() => { setError(null); remove(sku); }} aria-label={`${volTitle(task, vol)} を削除`}>
                        削除
                      </button>
                    </li>
                  );
                })}
              </ul>
              <Link className="btn-cart-link" href="/products">← プリントを選び続ける</Link>
            </div>

            <div className="cart-foot">
              {/* 割引の正本。到達済みの段階を塗り、合計の冊数で決まることを明示する。
                  「あと◯冊で」型の煽り文言は置かない（総額はむしろ上がるため事実として誤り）。 */}
              <div className="cart-tier">
                <p className="cart-tier-h">まとめ買い割引</p>
                <ul className="cart-tier-steps">
                  {[...TIERS].reverse().map((t) => (
                    <li className={rows.length >= t.min ? "done" : undefined} key={t.min}>
                      <span className="q">{t.min} 冊から</span>
                      <span className="p mono">{Math.round(t.rate * 100)}% OFF</span>
                    </li>
                  ))}
                </ul>
                <p className="cart-tier-any">ちがう種類をまぜても、合計の冊数で決まります。</p>
              </div>

              {/* 初回限定クーポン（まとめ買い割引と併用できる）。開くまでは1行だけ。 */}
              <CouponField onChange={(c) => { setCoupon(c.coupon); setEmail(c.email); }} />

              {(tier || coupon) && (
                <div className="cart-sub">
                  <span>小計（{rows.length} 冊）</span>
                  <span className="mono">¥{gross.toLocaleString()}</span>
                </div>
              )}
              {tier && (
                <div className="cart-sub off">
                  <span>まとめ買い {tier.min} 冊から {Math.round(tier.rate * 100)}%</span>
                  <span className="mono">−¥{(gross - total).toLocaleString()}</span>
                </div>
              )}
              {coupon && (
                <div className="cart-sub off">
                  <span>{coupon.label}</span>
                  <span className="mono">−¥{(total - pay).toLocaleString()}</span>
                </div>
              )}
              <div className="cart-total" aria-live="polite" aria-atomic="true">
                <span>合計（税込）</span>
                <span className="cart-total-yen mono">¥{pay.toLocaleString()}</span>
              </div>
              <p className="cart-total-note">{rows.length} 冊分のPDFです。購入後は確認メールのリンクから、用紙や問題数を変えて保存できます。</p>
              {error && <p className="cart-error" role="alert">{error}</p>}
              <button type="button" className="cart-checkout" onClick={checkout} disabled={busy || (coupon != null && !email.includes("@"))}>
                {busy ? "決済画面へ移動中…" : "購入手続きへ"}
              </button>
              <p className="cart-secure">決済は Stripe の安全な画面で行われます</p>
            </div>
          </div>
        )}
      </main>

      <SiteFooterMini />
    </>
  );
}
