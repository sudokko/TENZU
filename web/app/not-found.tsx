import Link from "next/link";
import SiteHeader from "./SiteHeader";
import SiteFooterMini from "./components/SiteFooterMini";

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="store-message">
        <h1>ページが見つかりませんでした</h1>
        <p>お探しのページは移動したか、公開を終了した可能性があります。</p>
        <nav aria-label="移動先">
          <Link href="/">トップへ戻る</Link>
          <Link href="/products">プリントを探す</Link>
          <Link href="/articles">読みもの一覧へ</Link>
        </nav>
      </main>
      <SiteFooterMini />
    </>
  );
}
