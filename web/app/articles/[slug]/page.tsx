/* =========================================================================
   /articles/[slug] — 記事 MDX 公開パイプライン
   - web/content/articles/*.mdx を列挙して SSG（dynamicParams=false で未定義は404）
   - フロントマター(remark-mdx-frontmatter の `frontmatter` export)からヘッダを描画
   - 本文は MDX を描画。独自ブロックは web/mdx-components.tsx が供給
   - デザインは app/articles/article.css を再利用
   ========================================================================= */

import { Children, Fragment, isValidElement, type ReactNode } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import SiteHeader from "../../SiteHeader";
import { SITE_NAME, absoluteUrl } from "../../site";
import { isListedSlug, isLiveSlug, listSlugs, loadArticle, type ArticleFrontmatter, type ArticleModule } from "../articles-data";
import ArticleContents from "../ArticleContents";
import ArticleBookBand from "../ArticleBookBand";
import ProblemBar from "../ProblemBar";
import ProblemFigure from "../ProblemFigure";
import ProblemPick, { PICK_ID } from "../ProblemPick";
import { picksFor } from "../article-guide";
import { LEVEL_NAMES, QUESTIONS_PER_VOL, volBySku } from "../../products/data";
import "../article.css";
import "../article-guide.css";
import { SNS_SAME_AS } from "../../sns";
import SiteFooterMini from "../../components/SiteFooterMini";

export const dynamicParams = false;

export function generateStaticParams() {
  return listSlugs().map((slug) => ({ slug }));
}

export async function generateMetadata(
  { params }: { params: Promise<{ slug: string }> },
): Promise<Metadata> {
  const { slug } = await params;
  const { frontmatter: fm } = await loadArticle(slug);
  const url = `/articles/${slug}`;
  // og:title は title.template の対象外なので明示的にサフィックスを付ける。
  const ogTitle = `${fm.title} · ${SITE_NAME}`;
  return {
    // layout の template により <title> は「<fm.title> · TENZU」になる。
    title: fm.title,
    description: fm.description,
    alternates: { canonical: url },
    // 一覧・sitemap に出さない記事（unlisted / staging の draft）は検索面からも外す。
    ...(isListedSlug(slug) ? {} : { robots: { index: false, follow: false } }),
    openGraph: {
      type: "article",
      url,
      title: ogTitle,
      description: fm.description,
      publishedTime: fm.published_at ?? fm.updated_at,
      modifiedTime: fm.updated_at,
      authors: fm.author ? [fm.author] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description: fm.description,
    },
    // og:image / twitter:image は opengraph-image.tsx（動的 OG / 手動 eyecatch）が供給する。
  };
}

/* 構造化データ（LLMO の核）: Article + BreadcrumbList（+ FAQ 記事は FAQPage）。
   AI クローラに「結論・出典・階層」を機械可読で渡す。絶対URLは SITE_URL 基点。 */
function buildJsonLd(slug: string, fm: ArticleFrontmatter) {
  const url = absoluteUrl(`/articles/${slug}`);
  const ogImage = absoluteUrl(`/articles/${slug}/opengraph-image`);

  const article = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: fm.title,
    description: fm.description,
    inLanguage: "ja",
    author: { "@type": "Person", name: fm.author ?? "店主" },
    publisher: {
      "@type": "Organization",
      name: SITE_NAME,
      logo: { "@type": "ImageObject", url: absoluteUrl("/assets/logo-horizontal.png") },
      /* 運営主体と各 SNS を同一エンティティとして申告する。表示上は名義を
         2 層に分けているが（app/sns.ts）、検索エンジンに対しては 1 主体。 */
      sameAs: SNS_SAME_AS,
    },
    datePublished: fm.published_at ?? fm.updated_at,
    dateModified: fm.updated_at ?? fm.published_at,
    image: ogImage,
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
  };

  // 実 href を持つパンくずのみ item に採用し、末尾に現在ページを追加。
  const crumbItems = [
    ...(fm.breadcrumb ?? []).filter((c) => c.href && c.href !== "#"),
    { label: fm.title_main ?? fm.title, href: `/articles/${slug}` },
  ];
  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbItems.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.label,
      item: absoluteUrl(c.href),
    })),
  };

  const graphs: object[] = [article, breadcrumb];

  if (fm.faq_schema && fm.faq_schema.length > 0) {
    graphs.push({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: fm.faq_schema.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    });
  }

  return graphs;
}

/* 本文の 2 つ目の h2 の直前（＝「結論（要点）」の直後）に案内を差し込む。
   MDX の本体は要素の並びを返すただの関数なので、記事ファイルに手を入れずに位置を決められる。 */
function withGuide(Body: ArticleModule["default"], guide: ReactNode): ReactNode {
  const body = (Body as (props: object) => ReactNode)({});
  if (!isValidElement<{ children?: ReactNode }>(body) || body.type !== Fragment) return <>{body}{guide}</>;
  const blocks = Children.toArray(body.props.children);
  const second = blocks.flatMap((b, i) => (isValidElement(b) && b.type === "h2" ? [i] : []))[1] ?? blocks.length;
  return <>{blocks.slice(0, second)}{guide}{blocks.slice(second)}</>;
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { default: Body, frontmatter: fm } = await loadArticle(slug);
  const jsonLd = buildJsonLd(slug, fm);

  // 「次に読む」から未公開記事を落とす（本文中リンクは mdx-components 側で解除される）。
  const related = (fm.related ?? []).filter((r) => {
    const target = r.href ? /^\/articles\/([a-z0-9-]+)\/?$/.exec(r.href)?.[1] : undefined;
    return !target || isLiveSlug(target);
  });

  const picks = picksFor(slug);
  const first = picks?.[0];
  const firstVol = first ? volBySku(first.sku)?.vol : undefined;

  return (
    <>
      {jsonLd.map((g, i) => (
        <script
          key={i}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(g) }}
        />
      ))}
      <SiteHeader currentNav="読みもの" />
      <ArticleBookBand />

      <nav className="crumb-article" aria-label="パンくず">
        {(fm.breadcrumb ?? []).map((c) => (
          <span key={c.label}>
            <a href={c.href}>{c.label}</a>
            <span className="sep">/</span>
          </span>
        ))}
        <span className="cur">{fm.title_main ?? fm.title}</span>
      </nav>

      <main className="wrap-article" key={slug}>
        <header className="article-meta">
          {fm.kicker ? <div className="kicker">{fm.kicker}</div> : null}
          <div className="pillar-bar">
            {fm.series ? <span>{fm.series}</span> : null}
            {fm.updated_at ? <span className="pdate">· {fm.updated_at}</span> : null}
            {fm.reading_time ? <span className="pdate">· 読了 {fm.reading_time} 分</span> : null}
          </div>
          <h1>{(fm.title_main ?? fm.title) + (fm.title_sub ?? "")}</h1>
          {fm.lead ? <p className="lead">{fm.lead}</p> : null}
          <div className="author">
            <span className="by">執筆 · </span>
            {fm.author ?? "店主"}
            {fm.updated_at ? ` · ${fm.updated_at}` : ""}
          </div>
        </header>

        <ArticleContents />
        <article className="article-body">
          {picks ? withGuide(Body, <ProblemPick picks={picks} />) : <Body />}
        </article>
        <Link href="/articles" className="reading-back">← 読みもの一覧へ</Link>
      </main>

      {related.length > 0 ? (
        <section className="s-article">
          <div className="wrap">
            <h2 className="outer">{fm.related_heading ?? "関連記事"}</h2>
            <div className="related-articles">
              {related.map((r) => (
                <a className="ra" href={r.href ?? "#"} key={r.title}>
                  <div className="ra-meta">{r.meta}</div>
                  <div className="ra-title">{r.title}</div>
                  <div className="ra-lead">{r.lead}</div>
                </a>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <SiteFooterMini variant="article" />
      {first && firstVol ? (
        <ProblemBar key={`bar-${slug}`} pickId={PICK_ID} sku={first.sku} level={LEVEL_NAMES[firstVol.lv - 1]} count={QUESTIONS_PER_VOL}
          figure={<ProblemFigure sku={first.sku} id={first.problemId} />} />
      ) : null}
    </>
  );
}
