import Link from "next/link";
import type { ArticleFrontmatter } from "./articles/articles-data";

/* TOP に載せる 4 本。slug のみ固定し、存在しない slug は自動スキップ。 */
const TOP_ARTICLE_PICKS = [
  { slug: "point-drawing-guide", note: "まず読むなら" },
  { slug: "point-drawing-effects", note: "効果・根拠" },
  { slug: "kumon-math-shape", note: "次の一手" },
  { slug: "weak-at-shapes", note: "つまずき" },
];

export default function ArticlesSection({ articles }: { articles: ArticleFrontmatter[] }) {
  const bySlug = new Map(articles.filter(a => a.status !== "draft").map(a => [a.slug, a]));
  const picks = TOP_ARTICLE_PICKS.flatMap(({ slug, note }) => {
    const a = bySlug.get(slug);
    return a ? [{ slug, note, title: a.title_main ?? a.title }] : [];
  });
  if (!picks.length) return null;
  return (
    <section id="recommended" className="block inner reading-picks">
      <h2>おすすめの読みもの</h2>
      <ul>
        {picks.map(({ slug, title, note }) => (
          <li key={slug}>
            <Link href={`/articles/${slug}`}>
              <span className="eyebrow">{note}</span>
              <strong>{title}</strong>
              <span aria-hidden="true">›</span>
            </Link>
          </li>
        ))}
      </ul>
      <Link className="link" href="/articles">読みもの一覧を見る ›</Link>
    </section>
  );
}
