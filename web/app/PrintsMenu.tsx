"use client";

/* ヘッダ「プリントを探す」プルダウン（catalog GROUPS 駆動）。
   PC: ホバー＋クリックで開閉／モバイル: タップで開閉（CSS で全幅展開）。
   データ（群・タスク）は SiteHeader（サーバー）が GROUPS から渡す＝SSOT 維持・
   Fig 関数はクライアント境界に載せない。 */

import Link from "next/link";
import { PRICE } from "./products/data";
import { useEffect, useRef, useState } from "react";

export type MenuGroup = { label: string; tasks: { slug: string; name: string; desc: string }[] };

export default function PrintsMenu({
  groups, kinds, vol, active,
}: { groups: MenuGroup[]; kinds: number; vol: number; active?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const hovering = useRef(false);
  const panelRef = useRef<HTMLDivElement>(null);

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

  // 開くたびに、画面右端をはみ出す分だけパネルを左へずらす（トリガー直下を維持したまま溢れ防止）
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    if (!open || window.innerWidth < 900) { panel.style.left = ""; return; }
    panel.style.left = "0px";
    const margin = 16;
    const overflow = panel.getBoundingClientRect().right - (window.innerWidth - margin);
    if (overflow > 0) panel.style.left = `${-overflow}px`;
  }, [open]);

  return (
    <div
      className={`pmenu${open ? " is-open" : ""}`}
      ref={ref} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
      onMouseEnter={() => {
        hovering.current = matchMedia("(hover: hover)").matches;
        if (hovering.current) setOpen(true);
      }}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        className="pmenu-trigger"
        aria-controls="print-menu"
        aria-expanded={open}
        aria-current={active ? "page" : undefined}
        onClick={(e) => {
          setOpen(e.detail && hovering.current ? true : !open);
          hovering.current = false;
        }}
      >
        プリントを探す
        <span className="pmenu-caret" aria-hidden="true" />
      </button>

      <div id="print-menu" className="pmenu-panel" aria-label="プリントを探す" ref={panelRef}>
        <div className="pmenu-top">
          <Link onClick={() => setOpen(false)} className="pmenu-all pmenu-all--primary" href="/products">
            <span className="pmenu-all-t">すべてのプリント</span>
            <span className="pmenu-all-s">{kinds} 種 ・ 販売中 {vol} 巻 ・ ¥{PRICE}</span>
          </Link>
          <Link onClick={() => setOpen(false)} className="pmenu-all pmenu-all--ghost" href="/level-guide">
            <span className="pmenu-all-t">レベルで選ぶ</span>
            <span className="pmenu-all-s">年齢・段階のめやすから</span>
          </Link>
        </div>
        <div className="pmenu-cols">
          {groups.map((g) => (
            <div className="pmenu-col" key={g.label}>
              <p className="pmenu-h">{g.label}</p>
              {g.tasks.map((t) => (
                <Link onClick={() => setOpen(false)} className="pmenu-tk" href={`/products/${t.slug}`} key={t.slug}>
                  <span className="pmenu-nm">{t.name}</span>
                </Link>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
