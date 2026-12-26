"use client";

import { useEffect, useState, type ReactNode } from "react";
import ArticleGuideLink from "./ArticleGuideLink";

const CLOSED_KEY = "tenzu_problem_bar_closed";

/** 画面下の細い帯。問題を選ぶ枠を読み過ぎてから、本文が終わるまで出す（同じ案内を同時に 2 つ見せない）。
    閉じたら、そのタブの間はほかの記事でも出さない。 */
export default function ProblemBar({ pickId, sku, level, count, figure }: {
  pickId: string; sku: string; level: string; count: number; figure: ReactNode;
}) {
  const [show, setShow] = useState(false);
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    if (closed) return;
    try {
      if (window.sessionStorage.getItem(CLOSED_KEY)) return;
    } catch { /* 読めない環境では、このページの間だけ閉じた状態を保つ */ }
    const pick = document.getElementById(pickId);
    const body = pick?.closest("article");
    if (!pick || !body) return;
    const update = () => {
      setShow(pick.getBoundingClientRect().bottom < 40 && body.getBoundingClientRect().bottom > window.innerHeight);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [pickId, closed]);

  if (!show || closed) return null;
  return (
    <aside className="problem-bar" aria-label="実際の問題を見る">
      <div className="problem-bar-inner">
        {figure}
        <p className="problem-bar-text">
          <span className="problem-bar-title">実際の問題を見る</span>
          <span className="problem-bar-note">{level}・全{count}問</span>
        </p>
        <ArticleGuideLink event="article_bar_click" target={sku} href={`/products/${sku}#preview`} className="problem-bar-go">{count}問を見る</ArticleGuideLink>
        <button type="button" className="problem-bar-close" aria-label="閉じる" onClick={() => {
          try { window.sessionStorage.setItem(CLOSED_KEY, "1"); } catch { /* 保存できなくても閉じる */ }
          setClosed(true);
        }}>
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 4L16 16M16 4L4 16" /></svg>
        </button>
      </div>
    </aside>
  );
}
