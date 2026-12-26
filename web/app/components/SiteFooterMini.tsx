/* 軽量フッター（フル版 SiteFooter を出さないページ用）。
   これまで 10 ページに同じ markup がコピーされていたので 1 か所へ集約した
   （SNS 導線を全ページへ出すにあたり、10 箇所へ同じ変更を撒くのを避けるため）。
   variant: "mini" = 通常ページ／"article" = 記事ページ（余白の詰め方が違う）。 */

import Link from "next/link";
import SnsLinks from "./SnsLinks";

export default function SiteFooterMini({ variant = "mini" }: { variant?: "mini" | "article" }) {
  return (
    <footer className={`site footer-${variant}`}>
      <div className="wrap">
        <nav aria-label="関連リンク">
          <Link href="/products">プリント一覧</Link>
          <Link href="/level-guide">レベル選び</Link>
          <Link href="/#print">印刷設定</Link>
          <Link href="/contact">お問い合わせ</Link>
        </nav>
        <SnsLinks heading="フォローする" className="sns-foot" />
        <p><Link href="/book">TENZUの本『はじめての点図形（点描写）』</Link></p>
        <p><Link href="/book/hajimete">本をお持ちの方へ · PDF受け取り</Link></p>
        <span className="copyright">© 2026 TENZU · 点図形（点描写）プリント専門店</span>
      </div>
    </footer>
  );
}
