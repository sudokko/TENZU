"use client";

import Link from "next/link";
import SiteHeader from "./SiteHeader";
import SiteFooterMini from "./components/SiteFooterMini";

export default function PageError({ reset }: { reset: () => void }) {
  return (
    <>
      <SiteHeader />
      <main className="store-message">
        <h1>ページを表示できませんでした</h1>
        <p>少し時間をおいてから、もう一度お試しください。</p>
        <nav aria-label="次の操作">
          <button type="button" onClick={reset}>もう一度表示する</button>
          <Link href="/">トップへ戻る</Link>
          <Link href="/contact">お問い合わせ</Link>
        </nav>
      </main>
      <SiteFooterMini />
    </>
  );
}
