/* サンクスページ＝決済検証＋ PDF DL 解放（サーバーコンポーネント）。
   - session_id を Stripe で照合し payment_status=paid を確認
   - metadata.skus を復元 → 各巻を SkuPrintPreview の purchased モードで描画
   ソフトゲートの実態（オーナー承認済み・2026-06-14）:
     ここの検証は「DL UI の提示」をゲートするだけで、問題座標データ自体は
     公開の商品詳細ページにも既にクライアント配信されている。¥200 MVP の
     割り切りとして、本物データの認証 API 化（再構築）は次フェーズ送り。 */
import Stripe from "stripe";
import SiteHeader from "../../SiteHeader";
import SkuPrintPreview, { type SolidRenderProblem } from "../../products/SkuPrintPreview";
import { toRenderProblems, toSolidRenderProblems, type RenderProblem } from "../../products/problems/render";
import ClearCartOnSuccess from "./ClearCartOnSuccess";
import MarkPurchased from "./MarkPurchased";
import QuickDownload from "./QuickDownload";
import TrackPurchase from "../../TrackPurchase";
import { volBySku, volTitle, PRICE } from "../../products/data";
import { publishedSet } from "../../products/problems/published";
import SiteFooterMini from "../../components/SiteFooterMini";
import "../../products/product.css"; // SkuPrintPreview の spv-* スタイル（チップ/設定/レイアウト）
import "../../cart/cart.css"; // ↑の後に読み、success の上書きを優先させる

export const dynamic = "force-dynamic";

function FailShell({ message }: { message: string }) {
  return (
    <>
      <SiteHeader />
      <main className="wrap success-wrap">
        <div className="success-fail">
          <h1>ご購入を確認できませんでした</h1>
          <p>{message}</p>
          <p>お支払い済みの方は、購入確認メールのリンクから開き直してください。</p>
          <a className="btn-cart-link" href="/contact">お問い合わせ</a>
          <a className="btn-cart-link" href="/cart">カートに戻る →</a>
        </div>
      </main>
      <SiteFooterMini />
    </>
  );
}

/* 非同期決済（コンビニ/銀行振込/一部の PayPay 等）はリダイレクト時点でまだ paid でない
   ことがある。行き止まりにせず「処理中」を見せ、20 秒ごとに自動再読込して paid になり
   次第ダウンロード画面へ自動遷移させる（メール不達でも初回アクセスを成立させる）。 */
function ProcessingShell() {
  return (
    <>
      {/* React 19 が <head> に巻き上げる。完了後の自動再読込。 */}
      <meta httpEquiv="refresh" content="20" />
      <SiteHeader />
      <main className="wrap success-wrap">
        <div className="success-head">
          <h1>お支払いを確認しています</h1>
          <p>コンビニ・銀行振込などの場合、確認に少しお時間がかかることがあります。</p>
          <p className="success-revisit">このページを開いたままお待ちください（確認でき次第、自動でダウンロード画面に切り替わります）。ブックマークして後で開き直しても大丈夫です。ご購入確認メールも届きます。</p>
        </div>
      </main>
      <SiteFooterMini />
    </>
  );
}

export default async function CheckoutSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>;
}) {
  const { session_id } = await searchParams;
  if (!session_id) {
    return <FailShell message="決済情報が見つかりませんでした。" />;
  }

  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    return <FailShell message="現在、お支払いの確認ができません。しばらくしてからお試しください。" />;
  }

  let paid = false;
  let skus: string[] = [];
  let amountTotal: number | null = null;
  try {
    const stripe = new Stripe(key);
    const session = await stripe.checkout.sessions.retrieve(session_id);
    paid = session.payment_status === "paid";
    skus = (session.metadata?.skus ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    amountTotal = session.amount_total;
  } catch {
    return <FailShell message="決済の確認に失敗しました。時間をおいて再度お試しください。" />;
  }

  if (!paid) {
    // セッションは取得できている（＝決済自体は開始済み）→ 行き止まりにせず処理中表示。
    return <ProcessingShell />;
  }

  const purchased = skus
    .map((sku) => ({ sku, resolved: volBySku(sku) }))
    .filter((r) => r.resolved);

  // 購入済みの巻が未入稿になった場合、サンプルのPDFを渡さない。
  const available = purchased.filter(({ sku }) => publishedSet(sku)?.problems.length);

  return (
    <>
      <ClearCartOnSuccess />
      <MarkPurchased sessionId={session_id} />
      <TrackPurchase
        transactionId={session_id}
        value={amountTotal ?? purchased.length * PRICE}
        kind="paper"
        items={purchased.map(({ sku, resolved }) => ({
          id: sku,
          name: volTitle(resolved!.task, resolved!.vol),
          price: PRICE,
        }))}
      />
      <SiteHeader />
      <main className="wrap success-wrap">
        <div className="success-head">
          <h1>ご購入ありがとうございます</h1>
          <p>そのままPDFを保存するか、巻ごとに用紙や問題数を選べます。</p>
          <p className="success-revisit"><b>後で印刷するときは</b>、このページをブックマークするか、購入確認メールのリンクを開いてください。別の端末からもダウンロードできます。メールが見当たらない場合は、迷惑メールフォルダもご確認ください。</p>
        </div>

        {(!available.length || available.length !== skus.length) && (
          <p className="cart-error" role="alert">表示できない巻があります。再購入せず、<a href="/contact">お問い合わせ</a>ください。</p>
        )}
        {available.length > 0 && (
          <QuickDownload
            items={available.map(({ sku, resolved }) => ({ sku, title: volTitle(resolved!.task, resolved!.vol) }))}
          />
        )}

        {available.map(({ sku, resolved }) => {
          const { vol } = resolved!;
          const set = publishedSet(sku)!;
          const isSolid = resolved!.task.slug === "solid";
          /* 写像は商品詳細と同じ problems/render.ts（SSOT）。ここを独自写像にすると
             「商品ページは指示子つき・購入後 PDF は指示子なし」の食い違いが再発する */
          const problems: RenderProblem[] | undefined = isSolid
            ? undefined : toRenderProblems(set);
          const solidProblems: SolidRenderProblem[] | undefined = isSolid
            ? toSolidRenderProblems(set)
            : undefined;
          const qn = set.problems.length;
          return (
            <section className="success-sku" id={`settings-${sku}`} tabIndex={-1} key={sku}>
              <div className="success-sku-head">
                <span className="success-sku-stamp">購入済み</span>
                <h2 className="success-sku-name">{volTitle(resolved!.task, vol)}</h2>
                <p className="success-sku-meta">{vol.grid} · 全 {qn} 問 · ¥{PRICE}（税込）</p>
              </div>
              <SkuPrintPreview sku={sku} grid={vol.grid} problems={problems} solidProblems={solidProblems} purchased />
              {available.length > 1 && <a className="success-back" href="#downloads">↑ 購入したプリント一覧へ</a>}
            </section>
          );
        })}
      </main>

      <SiteFooterMini />
    </>
  );
}
