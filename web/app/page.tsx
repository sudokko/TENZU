import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import SiteHeader from "./SiteHeader";
import { SiteFooter } from "./catalog";
import { SITE_NAME, absoluteUrl } from "./site";
import { SNS_SAME_AS } from "./sns";
import { BOOK } from "./book/hajimete/catalog";
import { listArticles } from "./articles/articles-data";
import { LEVEL_NAMES } from "./products/data";
import { publishedSet } from "./products/problems/published";
import { toRenderProblems } from "./products/problems/render";
import { Intro, Samples, Types } from "./Storefront";
import SkuPrintPreview from "./products/SkuPrintPreview";
import "./top-rich.css";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const ORG_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: SITE_NAME,
  alternateName: "点図形（点描写）プリント専門店 TENZU",
  url: absoluteUrl("/"),
  logo: absoluteUrl("/assets/logo-horizontal.png"),
  sameAs: SNS_SAME_AS,
};

export default async function Home() {
  const samples = LEVEL_NAMES.map((_, index) => {
    const sku = `copy-lv${index + 1}-vol1`;
    const set = publishedSet(sku);
    if (!set) throw new Error(`TOP の見本が未入稿です: ${sku}`);
    return { sku, problems: toRenderProblems(set) };
  });
  const sample = samples[1];
  const articles = await listArticles();
  const notices = [
    { date: BOOK.updatedAt, category: "書籍特典", text: `『${BOOK.title}』特典PDF 第${BOOK.edition}版`, href: BOOK.href },
    ...articles.flatMap(a => a.updated_at && a.status !== "draft" ? [{
      date: a.updated_at, category: "読みもの", text: a.title_main ?? a.title, href: `/articles/${a.slug}`,
    }] : []),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(ORG_JSON_LD).replace(/</g, "\\u003c") }}
      />
      <SiteHeader />

      <main className="storefront">
        <Intro problem={sample.problems[3]} />
        <section id="news" className="spot inner">
          <h2>注目のお知らせ</h2>
          <div className="announcements">
            <Link href={BOOK.lpHref}>
              <Image src={BOOK.cover} width={128} height={181} alt="" />
              <div><em>TENZUの本</em><h3>{BOOK.title}</h3><p>{BOOK.subtitle}</p></div>
              <span aria-hidden>›</span>
            </Link>
            <Link href="/articles/print-settings-guide">
              <svg className="devices" viewBox="0 0 96 88" aria-hidden="true" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" fill="none">
                <rect x="5" y="12" width="74" height="52" rx="4" fill="white" />
                <path d="M5 23H79M12 18h3m4 0h3m4 0h3M41 64v10M24 74h34M22 44l12-12 12 12v12H22z" />
                <rect x="59" y="35" width="30" height="46" rx="4" fill="white" /><path d="M70 75h8M66 56l8-8 8 8-8 8z" />
              </svg>
              <div><em>印刷ガイド</em><h3>その子にちょうどいい<br />一枚の作り方</h3></div>
              <span aria-hidden>›</span>
            </Link>
          </div>
        </section>
        <Samples samples={samples} />
        <Types />
        <section id="print" className="band"><div className="inner">
          <h2>問題の数も、点の大きさも。</h2>
          <p className="lead">大きく描きたい日は1枚に1問。慣れてきたら、何問かを一緒に。点の大きさやお手本の位置も選べます。</p>
          <SkuPrintPreview sku={sample.sku} grid={`${sample.problems[0].n}×${sample.problems[0].n}`} problems={sample.problems} trial />
          <p className="demo-note">模写・{LEVEL_NAMES[1]}での仕上がり例です。購入後に設定を選び、PDFで保存できます。</p>
          <Link className="link" href="/articles/convenience-store-print">コンビニでの印刷方法を見る ›</Link>
        </div></section>
        <section id="updates" className="inner changes">
          <h2>更新情報</h2>
          <div>{notices.map(row => <Link key={row.href} href={row.href}>
            <time dateTime={row.date}>{row.date.replaceAll("-", ".")}</time>
            <b>{row.category}</b><span>{row.text}</span><span aria-hidden>›</span>
          </Link>)}</div>
        </section>
        <section className="block inner author" id="about">
          <h2>わが家で使いたい<br />プリントを作りました。</h2>
          <div><p>大きく描きたい日も、好きな形をもう一度描きたい日も、必要な一枚だけを家で用意できるようにしました。</p>
            <p>二児の父である私が、点図形（点描写）のプリントを作っています。線の数や傾き、点の間隔を少しずつ変えて、お子さんのペースで練習できるようにしています。</p>
            <Link className="link" href="/articles/tenzu-concept">TENZUについて ›</Link>
          </div>
        </section>
        <section className="also"><div className="inner">
          <div className="book"><Image src={BOOK.cover} width={128} height={181} alt={BOOK.title} /><div>
            <h3>本で練習したい方へ</h3>
            <Link className="link" href={BOOK.lpHref}>書籍の紹介を見る ›</Link>
            <Link className="link" href={BOOK.href}>本をお持ちの方へ ›</Link>
          </div></div>
          <div>
            <Link className="link" href="/makers">自分でプリントをつくる ›</Link>
            <Link className="link" href="/articles/point-drawing-guide">点図形（点描写）と点つなぎの違い ›</Link>
            <Link className="link" href="/articles">読みもの一覧 ›</Link>
          </div>
        </div></section>
      </main>
      <SiteFooter />
    </>
  );
}
