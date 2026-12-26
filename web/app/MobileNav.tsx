"use client";

/* モバイル用ハンバーガーメニュー（幅900px未満 で表示）。カートはこのメニューの外＝
   ヘッダ右に残す（SiteHeader 側）。ドロワーはヘッダ直下に全幅で開く。
   中身は catalog GROUPS 駆動で「プリント一覧＋3群×タスク＋主要リンク」。
   開閉は display トグル（環境依存のアニメ凍結を回避）。 */

import Link from "next/link";
import { QUESTION_COUNT } from "./level-guide/questions";
import { PRICE } from "./products/data";
import { useEffect, useRef, useState } from "react";
import type { MenuGroup } from "./PrintsMenu";

type NavLink = { href: string; label: string };

export default function MobileNav({
  groups, kinds, vol, links, currentNav,
}: { groups: MenuGroup[]; kinds: number; vol: number; links: NavLink[]; currentNav?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); ref.current?.querySelector("button")?.focus(); } };
    document.addEventListener("pointerdown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const close = () => setOpen(false);

  return (
    <div className={`mnav${open ? " is-open" : ""}`} ref={ref} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <button
        type="button"
        className="nav-burger"
        aria-label={open ? "メニューを閉じる" : "メニューを開く"}
        aria-expanded={open}
        aria-controls="mobile-drawer"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="nav-burger-bars" aria-hidden="true" />
      </button>

      <div id="mobile-drawer" className="nav-drawer" aria-label="メニュー">
        <div className="nav-drawer-top">
          <Link className="nav-drawer-all" href="/products" onClick={close}>
            <span className="nav-drawer-all-t">プリント一覧</span>
            <span className="nav-drawer-all-s">{kinds}種類・販売中{vol}巻・¥{PRICE}</span>
          </Link>
          <Link className="nav-drawer-all nav-drawer-all--ghost" href="/level-guide" onClick={close}>
            <span className="nav-drawer-all-t">レベルで選ぶ</span>
            <span className="nav-drawer-all-s">{QUESTION_COUNT}問のガイド</span>
          </Link>
        </div>
        {groups.map((g) => (
          <div className="nav-drawer-group" key={g.label}>
            <p className="nav-drawer-h">{g.label}</p>
            <div className="nav-drawer-tasks">
              {g.tasks.map((t) => (
                <Link key={t.slug} href={`/products/${t.slug}`} onClick={close}>
                  {t.name}
                </Link>
              ))}
            </div>
          </div>
        ))}
        <div className="nav-drawer-links">
          {links.map((l) => (
            <Link key={l.label} href={l.href}
              aria-current={l.label === currentNav ? "page" : undefined}
              onClick={close}>
              {l.label}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
