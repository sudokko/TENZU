import { LEVEL_NAMES, QUESTIONS_PER_VOL, volBySku } from "../products/data";
import ArticleGuideLink from "./ArticleGuideLink";
import ProblemFigure from "./ProblemFigure";
import type { Pick } from "./article-guide";

export const PICK_ID = "problem-pick";

/** 「結論（要点）」の直後に置く、難しさの違う 3 巻への案内。見出しは目次に入れないため p にする。 */
export default function ProblemPick({ picks }: { picks: Pick[] }) {
  return (
    <aside className="problem-pick" id={PICK_ID} aria-labelledby="problem-pick-title">
      <p className="problem-pick-title" id="problem-pick-title">実際の問題を見たい方はこちら</p>
      <p className="problem-pick-lead">近いむずかしさを選ぶと、その巻の{QUESTIONS_PER_VOL}問を買う前に全部見られます。</p>
      <div className="problem-pick-list">
        {picks.map(({ sku, problemId, note }) => {
          const hit = volBySku(sku);
          if (!hit) return null;
          return (
            <ArticleGuideLink key={sku} event="article_problem_click" target={sku} href={`/products/${sku}#preview`} className="problem-pick-card">
              <ProblemFigure sku={sku} id={problemId} />
              <span className="problem-pick-text">
                <span className="problem-pick-name">{LEVEL_NAMES[hit.vol.lv - 1]}</span>
                <span className="problem-pick-note">{note}</span>
                <span className="problem-pick-note">{hit.vol.ageLabel}</span>
                <span className="problem-pick-go">{QUESTIONS_PER_VOL}問を見る →</span>
              </span>
            </ArticleGuideLink>
          );
        })}
      </div>
    </aside>
  );
}
