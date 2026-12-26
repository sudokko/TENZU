"use client";

import { useEffect, useRef } from "react";

// 公開画面に描画された見出しを使う。記事原稿の独自IDと既存の目次はそのまま残す。
export default function ArticleContents() {
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const target = list.current;
    const details = target?.closest("details");
    const body = details?.nextElementSibling;
    if (!target || !details || !body || body.querySelector('nav[aria-label="目次"], .toc')) return;
    const headings = Array.from(body.querySelectorAll("h2")).filter(h => h.textContent?.trim());
    if (headings.length < 3 || headings.some(h => h.textContent?.trim() === "目次")) return;
    const items = headings.map((heading, i) => {
      if (!heading.id) {
        let id = `article-part-${i + 1}`;
        while (document.getElementById(id)) id += "-section";
        heading.id = id;
      }
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.href = "#" + encodeURIComponent(heading.id);
      a.textContent = heading.textContent;
      li.append(a);
      return li;
    });
    target.replaceChildren(...items);
    details.hidden = false;
    if (location.hash.startsWith("#article-part-")) {
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
    }
  }, []);
  return (
    <details className="reading-contents" hidden>
      <summary>この記事の目次</summary>
      <nav aria-label="目次"><ol ref={list} /></nav>
    </details>
  );
}
