import Image from "next/image";
import { BOOK } from "../book/hajimete/catalog";
import ArticleGuideLink from "./ArticleGuideLink";

/** ヘッダーと記事タイトルの間に出す、本の案内。発売前（amazonUrl が空）は出さない。 */
export default function ArticleBookBand() {
  if (!BOOK.amazonUrl) return null;
  return (
    <aside className="book-band" aria-label="TENZUの本">
      <ArticleGuideLink event="article_book_click" target={BOOK.slug} href={BOOK.lpHref} className="book-band-link">
        <Image className="book-band-cover" src={BOOK.cover} width={40} height={57} alt="" />
        <span className="book-band-text">
          <span className="book-band-label">TENZUの本、発売中</span>
          <span className="book-band-title">{BOOK.title}</span>
        </span>
        <span className="book-band-meta">4才ごろから・{BOOK.total}問・¥{BOOK.price.toLocaleString("ja-JP")}</span>
        <span className="book-band-arrow" aria-hidden="true">→</span>
      </ArticleGuideLink>
    </aside>
  );
}
