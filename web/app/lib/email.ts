/* トランザクションメール送信（購入完了→DLリンク配送・復元マジックリンク・問い合わせ通知）。
   配送業者は MAIL_PROVIDER で差し替える＝1 業者に人質を取られない構造:
     - "resend" … Resend REST API（RESEND_API_KEY・依存パッケージ不要）
     - "ses"    … Amazon SES（既定・サンドボックス中は宛先も検証済みである必要がある）
   MAIL_PROVIDER 未設定なら RESEND_API_KEY の有無で自動判定し、無ければ SES へ落ちる。 */
import { SESClient, SendEmailCommand } from "@aws-sdk/client-ses";

/* Amplify Hosting は "AWS" 接頭辞の環境変数を予約済みで設定できないため、SES 認証情報は
   別名（SES_*）で受ける。SES_* が無ければ既定の認証チェーン（ローカルの AWS_* env / IAM
   ロール）にフォールバックする＝ローカル開発と Amplify コンピュートロール運用の両対応。 */
const ses = new SESClient({
  region: process.env.SES_REGION ?? process.env.AWS_REGION ?? "ap-northeast-1",
  ...(process.env.SES_ACCESS_KEY_ID && process.env.SES_SECRET_ACCESS_KEY
    ? {
        credentials: {
          accessKeyId: process.env.SES_ACCESS_KEY_ID,
          secretAccessKey: process.env.SES_SECRET_ACCESS_KEY,
        },
      }
    : {}),
});

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

type Mail = {
  to: string[];
  subject: string;
  text: string;
  html: string;
  replyTo?: string[];
};

/* 送信元。MAIL_FROM_EMAIL が正・未設定なら従来の SES_FROM_EMAIL を流用する。
   "TENZU <no-reply@tenzu.jp>" の表示名つき形式も両業者でそのまま通る。 */
function fromAddress(): string {
  const from = process.env.MAIL_FROM_EMAIL ?? process.env.SES_FROM_EMAIL;
  if (!from) throw new Error("送信元メール未設定（MAIL_FROM_EMAIL / SES_FROM_EMAIL）");
  return from;
}

/* 顧客向けメールの返信先。送信元は no-reply@send.tenzu.jp（MX を持たない送信専用
   サブドメイン）なので、そのままだと返信が宛先不明で消える。実在の窓口を Reply-To に
   置いて「返信できる差出人」にする＝ユーザー体験と、迷惑メール判定の両方に効く
   （[decisions.md §3.113](../../../decisions.md)）。宛先は問い合わせ通知の先頭を流用。 */
/* 本文中の案内リンク（再送ページ等）用のサイト URL。SITE_URL 未設定でも文面は壊さない。 */
function siteUrl(): string {
  return (process.env.SITE_URL ?? "https://tenzu.jp").replace(/\/$/, "");
}

function replyToAddress(): string {
  const first = (process.env.CONTACT_NOTIFY_EMAILS ?? "tenzu.info@gmail.com")
    .split(",")[0]
    .trim();
  return first || "tenzu.info@gmail.com";
}

async function deliverResend(from: string, m: Mail): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("RESEND_API_KEY 未設定");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: m.to,
      subject: m.subject,
      text: m.text,
      html: m.html,
      ...(m.replyTo?.length ? { reply_to: m.replyTo } : {}),
    }),
  });
  if (!res.ok) {
    throw new Error(`Resend 送信失敗 ${res.status}: ${await res.text()}`);
  }
}

async function deliverSes(from: string, m: Mail): Promise<void> {
  await ses.send(new SendEmailCommand({
    Source: from,
    Destination: { ToAddresses: m.to },
    ...(m.replyTo?.length ? { ReplyToAddresses: m.replyTo } : {}),
    Message: {
      Subject: { Data: m.subject, Charset: "UTF-8" },
      Body: {
        Text: { Data: m.text, Charset: "UTF-8" },
        Html: { Data: m.html, Charset: "UTF-8" },
      },
    },
  }));
}

async function deliver(m: Mail): Promise<void> {
  const from = fromAddress();
  const provider =
    process.env.MAIL_PROVIDER ?? (process.env.RESEND_API_KEY ? "resend" : "ses");
  if (provider === "resend") return deliverResend(from, m);
  return deliverSes(from, m);
}

export async function sendPurchaseEmail(opts: {
  to: string;
  downloadUrl: string;
  items: string[]; // 巻名（volTitle）の配列
}): Promise<void> {
  const list = opts.items.length ? opts.items : ["ご購入の商品"];
  const textBody = [
    "TENZU をご利用いただきありがとうございます。",
    "",
    "ご購入いただいた商品：",
    ...list.map((t) => `・${t}`),
    "",
    "下記のリンクからダウンロードページを開けます（用紙・問題数を選んで PDF を保存できます）。",
    "このリンクはブックマークすれば、いつでも・別の端末からでも再ダウンロードできます。",
    "",
    opts.downloadUrl,
    "",
    "— 点図形（点描写）プリントの専門店 TENZU",
  ].join("\n");

  const htmlBody = `
    <div style="font-family:sans-serif;line-height:1.7;color:#3A424E">
      <p>TENZU をご利用いただきありがとうございます。</p>
      <p>ご購入いただいた商品：</p>
      <ul>${list.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
      <p>下記のボタンからダウンロードページを開けます（用紙・問題数を選んで PDF を保存できます）。<br>
      このリンクはブックマークすれば、いつでも・別の端末からでも再ダウンロードできます。</p>
      <p><a href="${esc(opts.downloadUrl)}"
        style="display:inline-block;background:#2C6E7F;color:#fff;text-decoration:none;
        padding:12px 24px;border-radius:4px;font-weight:600">ダウンロードページを開く</a></p>
      <p style="font-size:12px;color:#9AA0AA">ボタンが開けないときは、こちらのリンクから：<br>
      <a href="${esc(opts.downloadUrl)}" style="color:#9AA0AA">${esc(opts.downloadUrl)}</a></p>
      <p style="font-size:12px;color:#9AA0AA">このメールにはそのままご返信いただけます。<br>
      — 点図形（点描写）プリントの専門店 TENZU</p>
    </div>`;

  await deliver({
    to: [opts.to],
    subject: "【TENZU】ご購入ありがとうございます — ダウンロードリンク",
    text: textBody,
    html: htmlBody,
    replyTo: [replyToAddress()],
  });
}

/* 問い合わせフォーム（/contact）の内容をオーナーへ通知する。
   宛先は CONTACT_NOTIFY_EMAILS（カンマ区切り）。問い合わせ者のメールがあれば
   Reply-To に入れて、受信メールからそのまま返信できるようにする。
   ⚠ SES サンドボックス中は宛先も検証済みである必要がある（ファイル冒頭コメント参照）。 */
export async function sendContactMail(opts: {
  company?: string;
  name?: string;
  email?: string;
  phone?: string;
  message?: string;
}): Promise<void> {
  const to = (process.env.CONTACT_NOTIFY_EMAILS ?? "tenzu.info@gmail.com,k-sudou@hotmail.co.jp")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (to.length === 0) throw new Error("CONTACT_NOTIFY_EMAILS 未設定");

  const rows: [string, string][] = [
    ["会社名", opts.company ?? "（未記入）"],
    ["お名前", opts.name ?? "（未記入）"],
    ["メール", opts.email ?? "（未記入）"],
    ["電話番号", opts.phone ?? "（未記入）"],
  ];
  const textBody = [
    "TENZU サイトの問い合わせフォームから新しい問い合わせが届きました。",
    "",
    ...rows.map(([k, v]) => `${k}: ${v}`),
    "",
    "問い合わせ内容:",
    opts.message ?? "（未記入）",
    "",
    "— TENZU 問い合わせフォーム（/contact）",
  ].join("\n");

  const htmlBody = `
    <div style="font-family:sans-serif;line-height:1.7;color:#3A424E">
      <p>TENZU サイトの問い合わせフォームから新しい問い合わせが届きました。</p>
      <table style="border-collapse:collapse">
        ${rows
          .map(
            ([k, v]) =>
              `<tr><td style="padding:4px 16px 4px 0;color:#9AA0AA;white-space:nowrap">${esc(k)}</td><td style="padding:4px 0">${esc(v)}</td></tr>`,
          )
          .join("")}
      </table>
      <p style="margin-top:16px;color:#9AA0AA">問い合わせ内容:</p>
      <p style="white-space:pre-wrap;border-left:3px solid #E4E7EC;padding-left:12px">${esc(opts.message ?? "（未記入）")}</p>
      <p style="font-size:12px;color:#9AA0AA">— TENZU 問い合わせフォーム（/contact）</p>
    </div>`;

  await deliver({
    to,
    subject: "【TENZU】問い合わせフォームから新着",
    text: textBody,
    html: htmlBody,
    ...(opts.email && opts.email.includes("@") ? { replyTo: [opts.email] } : {}),
  });
}

/* 本のアンケート（/book/hajimete/bookenq）の回答をオーナーへ知らせる。宛先は問い合わせと同じ CONTACT_NOTIFY_EMAILS。
   rows は設問と答え（表示用の文字に直したもの）。回答者のメールは聞いていないので Reply-To はない。 */
export async function sendSurveyMail(rows: [string, string][]): Promise<void> {
  const to = (process.env.CONTACT_NOTIFY_EMAILS ?? "tenzu.info@gmail.com,k-sudou@hotmail.co.jp")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (to.length === 0) throw new Error("CONTACT_NOTIFY_EMAILS 未設定");
  const textBody = [
    "『はじめての点図形（点描写）』のアンケートに回答が届きました。",
    "",
    ...rows.map(([k, v]) => `${k}: ${v}`),
    "",
    "— TENZU 本のアンケート（/book/hajimete/bookenq・一覧は /admin/book-survey）",
  ].join("\n");
  const htmlBody = `
    <div style="font-family:sans-serif;line-height:1.7;color:#3A424E">
      <p>『はじめての点図形（点描写）』のアンケートに回答が届きました。</p>
      <table style="border-collapse:collapse">
        ${rows
          .map(
            ([k, v]) =>
              `<tr><td style="padding:4px 16px 4px 0;color:#9AA0AA;vertical-align:top;white-space:nowrap">${esc(k)}</td><td style="padding:4px 0;white-space:pre-wrap">${esc(v)}</td></tr>`,
          )
          .join("")}
      </table>
      <p style="font-size:12px;color:#9AA0AA">— TENZU 本のアンケート（/book/hajimete/bookenq・一覧は /admin/book-survey）</p>
    </div>`;
  await deliver({ to, subject: "【TENZU】本のアンケートに回答", text: textBody, html: htmlBody });
}

/* 購入が入ったことをオーナーへ知らせる（プリント・メーカー共通）。宛先は問い合わせと同じ
   CONTACT_NOTIFY_EMAILS。Stripe Webhook が入金確定のたびに呼ぶ。
   Reply-To は付けない＝この通知への返信が、うっかり購入者へ飛ばないようにする
   （購入者へ連絡するときは本文のメールアドレスへ、窓口のアドレスから送る）。
   テストモードの決済（staging・ローカル）は件名に（テスト）を付けて本番と見分ける。 */
export async function sendOwnerPurchaseNotice(opts: {
  kind: "print" | "maker";
  items: string[]; // 巻名またはメーカー名
  amount: number | null; // 支払い合計（円）
  discount?: number; // 割引額（円・クーポンやまとめ買い）
  buyerEmail: string;
  buyerName?: string | null;
  paidAt: Date;
  paymentId?: string | null; // pi_...（Stripe 管理画面のリンク用）
  livemode: boolean;
}): Promise<void> {
  const to = (process.env.CONTACT_NOTIFY_EMAILS ?? "tenzu.info@gmail.com,k-sudou@hotmail.co.jp")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (to.length === 0) throw new Error("CONTACT_NOTIFY_EMAILS 未設定");

  const yen = (n: number) => `¥${n.toLocaleString("ja-JP")}`;
  const amountLabel = opts.amount == null ? "（不明）" : yen(opts.amount);
  const list = opts.items.length ? opts.items : ["（商品名を復元できませんでした）"];
  const when = new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit",
  }).format(opts.paidAt);
  const stripeUrl = opts.paymentId
    ? `https://dashboard.stripe.com/${opts.livemode ? "" : "test/"}payments/${opts.paymentId}`
    : null;

  const rows: [string, string][] = [
    ["日時", when],
    ["種類", opts.kind === "maker" ? "メーカー買い切り" : "プリント"],
    ["金額", opts.discount ? `${amountLabel}（割引 ${yen(opts.discount)}）` : amountLabel],
    ["購入者", opts.buyerName ? `${opts.buyerName}（${opts.buyerEmail}）` : opts.buyerEmail],
  ];
  const test = opts.livemode ? "" : "（テスト）";
  const lead = `TENZU で購入が入りました${test}。`;

  const textBody = [
    lead,
    "",
    ...rows.map(([k, v]) => `${k}: ${v}`),
    "",
    "商品:",
    ...list.map((t) => `・${t}`),
    ...(stripeUrl ? ["", "Stripe の取引:", stripeUrl] : []),
    "",
    "— TENZU 購入通知（Stripe Webhook）",
  ].join("\n");

  const htmlBody = `
    <div style="font-family:sans-serif;line-height:1.7;color:#3A424E">
      <p>${esc(lead)}</p>
      <table style="border-collapse:collapse">
        ${rows
          .map(
            ([k, v]) =>
              `<tr><td style="padding:4px 16px 4px 0;color:#9AA0AA;white-space:nowrap">${esc(k)}</td><td style="padding:4px 0">${esc(v)}</td></tr>`,
          )
          .join("")}
      </table>
      <p style="margin-top:16px;color:#9AA0AA">商品:</p>
      <ul>${list.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
      ${stripeUrl ? `<p><a href="${esc(stripeUrl)}" style="color:#2C6E7F">Stripe の取引を開く</a></p>` : ""}
      <p style="font-size:12px;color:#9AA0AA">— TENZU 購入通知（Stripe Webhook）</p>
    </div>`;

  await deliver({
    to,
    subject: `【TENZU】購入が入りました${test} — ${amountLabel}・${list[0]}${list.length > 1 ? ` ほか${list.length - 1}点` : ""}`,
    text: textBody,
    html: htmlBody,
  });
}

/* 購入したメーカーの別端末復元リンク（マジックリンク）。
   買い切り（payment mode）完了時・別端末からの復元時に送る。
   リンク先 = /restore?t=...（説明ページ → ボタンで POST /api/auth/verify → 所有を再 mint）。
   ⚠ メールの読み手はまず「買った端末ではもう使える」を知る必要がある。リンクは
   「別の端末でも使いたいとき"だけ"の道具」だと本文で先に言い切ること（decisions §3.114）。 */
export async function sendRestoreLink(opts: {
  to: string;
  restoreUrl: string;
  items: string[]; // 購入メーカー名の配列（空でも可）
}): Promise<void> {
  const list = opts.items.length ? opts.items : ["ご購入のメーカー"];
  const textBody = [
    "TENZU メーカーのご購入ありがとうございます。",
    "",
    "ご購入いただいたメーカー：",
    ...list.map((t) => `・${t}`),
    "",
    "■ ご購入いただいた端末では、もうお使いいただけます",
    "メーカーは「作る道具を使う権利」の買い切り商品です（月額はありません）。",
    "権利はお使いのブラウザに記録されるので、購入された端末では、このメールを",
    "開かなくてもそのまま PDF を書き出せます。ログインもパスワードも不要です。",
    "",
    "■ 別の端末でも使いたいときだけ、下のリンクを",
    "スマホとパソコンの両方で使いたいときや、ブラウザのデータを消したときは、",
    "下記を開いてボタンを押すと、その端末でも使えるようになります。",
    "何台でも、何度でも大丈夫です（追加のお支払いはありません）。",
    "",
    opts.restoreUrl,
    "",
    "※ このリンクは安全のため 30 分で切れます。切れていても、下記のページから",
    "　 新しいリンクをいつでもお送りできます。",
    `${siteUrl()}/login`,
    "",
    "— 点図形（点描写）プリントの専門店 TENZU",
  ].join("\n");

  const htmlBody = `
    <div style="font-family:sans-serif;line-height:1.7;color:#3A424E">
      <p>TENZU メーカーのご購入ありがとうございます。</p>
      <p>ご購入いただいたメーカー：</p>
      <ul>${list.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>

      <p style="margin-top:24px"><b>ご購入いただいた端末では、もうお使いいただけます。</b><br>
      メーカーは「作る道具を使う権利」の買い切り商品です（月額はありません）。
      権利はお使いのブラウザに記録されるので、購入された端末では、このメールを開かなくても
      そのまま PDF を書き出せます。ログインもパスワードも必要ありません。</p>

      <p style="margin-top:24px"><b>別の端末でも使いたいときだけ、下のボタンを。</b><br>
      スマホとパソコンの両方で使いたいときや、ブラウザのデータを消したときは、
      ボタンを開いて「この端末で使えるようにする」を押してください。
      何台でも、何度でも大丈夫です（追加のお支払いはありません）。</p>
      <p><a href="${esc(opts.restoreUrl)}"
        style="display:inline-block;background:#2C6E7F;color:#fff;text-decoration:none;
        padding:12px 24px;border-radius:4px;font-weight:600">別の端末でも使えるようにする</a></p>
      <p style="font-size:12px;color:#9AA0AA">ボタンが開けないときは、こちらのリンクから：<br>
      <a href="${esc(opts.restoreUrl)}" style="color:#9AA0AA">${esc(opts.restoreUrl)}</a></p>
      <p style="font-size:12px;color:#9AA0AA">
      ※ このリンクは安全のため 30 分で切れます。切れていても、
      <a href="${esc(siteUrl())}/login" style="color:#9AA0AA">${esc(siteUrl())}/login</a>
      から新しいリンクをいつでもお送りできます。</p>
      <p style="font-size:12px;color:#9AA0AA">このメールにはそのままご返信いただけます。<br>
      — 点図形（点描写）プリントの専門店 TENZU</p>
    </div>`;

  await deliver({
    to: [opts.to],
    subject: "【TENZU】ご購入ありがとうございます — 別端末での復元リンク",
    text: textBody,
    html: htmlBody,
    replyTo: [replyToAddress()],
  });
}
