import Image from "next/image";
import Link from "next/link";
import CartBadge from "./cart/CartBadge";
import PrintsMenu, { type MenuGroup } from "./PrintsMenu";
import MobileNav from "./MobileNav";
import { GROUPS, TOTAL_KINDS, LIVE_VOL } from "./catalog";

type NavKey = "プリントを探す" | "つくる" | "読みもの" | "お店のこと";

const NAV_LINKS: { href: string; label: string }[] = [
  { href: "/#start", label: "レベル選び" },
  { href: "/#print", label: "印刷設定" },
  { href: "/makers",   label: "つくる" },
  { href: "/articles", label: "読みもの" },
  { href: "/articles/tenzu-concept", label: "お店のこと" },
];

export default function SiteHeader({ currentNav }: { currentNav?: NavKey }) {
  const menu: MenuGroup[] = GROUPS.map((g) => ({
    label: g.label,
    tasks: g.tasks.map((t) => ({ slug: t.slug, name: t.name, desc: t.desc })),
  }));
  return (
    <header className="site">
      <div className="wrap header-inner">
        <Link className="logo-cluster" href="/" aria-label="TENZU ホーム">
          <Image className="logo-img" width={166} height={55} unoptimized src="/assets/logo-horizontal.png" alt="TENZU" />
          <p className="ident">点図形（点描写）プリント専門店</p>
        </Link>
        <nav className="nav-main" aria-label="主要ナビゲーション">
          <PrintsMenu groups={menu} kinds={TOTAL_KINDS} vol={LIVE_VOL}
            active={currentNav === "プリントを探す"} />
          {NAV_LINKS.map((l) => (
            <Link key={l.label} href={l.href}
              aria-current={l.label === currentNav ? "page" : undefined}>
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="header-right">
          <CartBadge />
          <MobileNav groups={menu} kinds={TOTAL_KINDS} vol={LIVE_VOL}
            links={NAV_LINKS} currentNav={currentNav} />
        </div>
      </div>
    </header>
  );
}
