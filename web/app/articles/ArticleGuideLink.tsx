"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { trackArticleGuide, type ArticleGuideEvent } from "../analytics";

/** 記事内の案内リンク。どの案内が押されたかをイベント名で分けて送る。 */
export default function ArticleGuideLink({ event, target, href, className, children }: {
  event: ArticleGuideEvent; target: string; href: string; className?: string; children: ReactNode;
}) {
  return <Link href={href} className={className} onClick={() => trackArticleGuide(event, target)}>{children}</Link>;
}
