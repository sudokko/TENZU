"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { drawingOrder, useLineDrawing } from "./lineDrawing";
import { ProblemDemo } from "./CoverageStudio";
import { GROUPS, TOTAL_VOL, LIVE_VOL, TOTAL_KINDS } from "./catalog";
import { PRICE, QUESTIONS_PER_VOL, LEVEL_NAMES } from "./products/data";
import type { RenderProblem } from "./products/problems/render";
import { QUESTIONS, QUESTION_COUNT } from "./level-guide/questions";
import { recommend } from "./level-guide/GuideApp";
import StoreDialog from "./components/StoreDialog";

type Sample = { sku: string; problems: RenderProblem[] };

function Arrow({ direction = "right" }: { direction?: "right" | "down" | "left" | "across" }) {
  const paths = { right: "M9 5l7 7-7 7", down: "M5 9l7 7 7-7", left: "M15 5l-7 7 7 7", across: "M2 12h19m-7-7 7 7-7 7" };
  return <svg className="icon" aria-hidden viewBox="0 0 24 24"><path d={paths[direction]} /></svg>;
}

function Tracing({ problem: { edges, n } }: { problem: RenderProblem }) {
  const strokes = useMemo(() => drawingOrder(edges), [edges]);
  const ref = useLineDrawing(strokes, n);
  return (
    <g ref={ref} stroke="var(--tone)">
      {strokes.map(([[x,y],[u,v]], i) =>
        <path key={i} className="cs-seg" d={`M${x} ${y}L${u} ${v}`} pathLength="100" />)}
    </g>
  );
}

function Grid({ problem, draw, empty }: { problem: RenderProblem; draw?: boolean; empty?: boolean }) {
  const { n, edges } = problem;
  const step = 80 / (n - 1);
  const pos = (i: number) => 10 + i * step;
  return (
    <svg className="grid" viewBox="0 0 100 100" aria-hidden>
      {!empty && (
        <g transform={`translate(10 10) scale(${step})`} fill="none" stroke="#213044"
          strokeWidth={(n < 5 ? 2.35 : 1.65) / step} strokeLinecap="round">
          {draw ? <Tracing problem={problem} /> : edges.map(([[x,y],[u,v]], i) =>
            <path key={i} d={`M${x} ${y}L${u} ${v}`} />)}
        </g>
      )}
      {Array.from({ length: n * n }, (_, i) =>
        <circle key={i} cx={pos(i % n)} cy={pos(Math.floor(i / n))} r={n < 5 ? 2.65 : 1.85} fill="#192f49" />)}
    </svg>
  );
}

function Pair({ problem, empty }: { problem: RenderProblem; empty?: boolean }) {
  return (
    <div className="pair" role="img" aria-label={empty ? "左のお手本と右の書き込み欄" : "左のお手本と同じ位置にある点を右で結ぶ様子"}>
      <div><Grid problem={problem} /><span>お手本</span></div>
      <Arrow direction="across" />
      <div className="write"><Grid problem={problem} draw={!empty} empty={empty} /><span>{empty ? "かいてみよう" : "同じ形を写す"}</span></div>
    </div>
  );
}

const demos = [
  ["copy", "写す", "この形、写せるかな？", "お手本をよく見て、同じ位置の点を結びます。"],
  ["rotate", "回す", "回すと、どんな形？", "右に90度回した形を思い浮かべて描きます。"],
  ["overlay", "重ねる", "重ねると、どうなる？", "ふたつの形を重ねて、線を一枚に写します。"],
];

export function Intro({ problem }: { problem: RenderProblem }) {
  const [kind, pick] = useState(0);
  const [slug, , title, caption] = demos[kind];
  return (
    <section className="opening">
      <div className="spread inner">
        <div className="headline" aria-live="polite">
          <p className="eyebrow">幼児・小学生のためのプリント　全{TOTAL_KINDS}種類</p>
          <h1>{title}</h1>
          <p>{caption}</p>
        </div>
        <div className="board">
          <div className="sheet">{kind === 0 ? <Pair problem={problem} /> : <ProblemDemo slug={slug} />}</div>
          <div className="switches" role="group" aria-label="問題の例">
            {demos.map(([, label], i) => <button key={label} aria-pressed={kind === i} onClick={() => pick(i)}>{label}</button>)}
          </div>
        </div>
        <div className="entry">
          <div className="promise">
            <p>点図形（点描写）は、<br /><strong>見て、考えて、書く練習です。</strong></p>
            <p>1枚の問題数や点の大きさも選べます。</p>
          </div>
          <div className="cost">1巻 <strong>{PRICE}</strong>円<span>全{QUESTIONS_PER_VOL}問・PDF</span><span>購入前に全問公開</span></div>
          <a className="primary" href="#start">今、描ける形から問題を選ぶ<Arrow direction="down" /></a>
        </div>
      </div>
    </section>
  );
}

const levels = [
  ["たて・よこの線から", "はじめて点を結ぶ", "端の点まで、まっすぐ線を引いてみましょう。"],
  ["ななめの線を写す", "三角や四角が描ける", "屋根のような斜めの線にも目を向けます。"],
  ["交わる線を見分ける", "見本を見て形を写せる", "線が交わるところを、一本ずつ目で追います。"],
  ["広い範囲を見渡す", "", "点の数を数えて、線の長さを比べます。"],
  ["複雑な形を分けて見る", "", "一つの形を、いくつかの小さな形に分けて写します。"],
];

function Example({ problems, initial = 0, empty }: { problems: RenderProblem[]; initial?: number; empty?: boolean }) {
  const [index, show] = useState(initial);
  const count = problems.length;
  return <>
    <Pair key={index} problem={problems[index]} empty={empty} />
    <div className="carousel">
      <button aria-label="前の見本" onClick={() => show((index + count - 1) % count)}><Arrow direction="left" /></button>
      <span aria-live="polite">第 {index + 1} 問　/　全 {count} 問</span>
      <button aria-label="次の見本" onClick={() => show((index + 1) % count)}><Arrow /></button>
    </div>
  </>;
}

function AllProblems({ sample: { sku, problems }, level }: { sample: Sample; level: number }) {
  const [index, show] = useState<number | null>(null);
  return <>
    <p className="eyebrow">模写　{LEVEL_NAMES[level]}　Vol.1</p>
    <h2>{problems.length}問の中身</h2>
    {index === null ? <>
      <p>気になる形を選ぶと、大きく表示します。</p>
      <div className="allgrids">{problems.map((problem, i) =>
        <button key={i} onClick={() => show(i)}><Grid problem={problem} />第{i + 1}問</button>)}</div>
    </> : <>
      <Example problems={problems} initial={index} empty />
      <button className="link" onClick={() => show(null)}>{problems.length}問の一覧に戻る</button>
    </>}
    <Link className="primary" href={`/products/${sku}`}>この巻の詳細を見る（{PRICE}円）<Arrow /></Link>
  </>;
}

function Quiz({ samples, select }: { samples: Sample[]; select: (level: number) => void }) {
  const [answers, update] = useState<string[]>([]);
  const question = QUESTIONS[answers.length];
  const back = <button className="link" onClick={() => update(answers.slice(0, -1))}>ひとつ戻る</button>;
  if (question) return <div aria-live="polite">
    <p className="eyebrow">レベル選び　{answers.length + 1} / {QUESTION_COUNT}</p>
    <h2>{question.q}</h2>
    {question.help && <p>{question.help}</p>}
    {question.opts.map(o => <button className="option" key={o.v} onClick={() => update([...answers, o.v])}>{o.label}<Arrow /></button>)}
    {answers.length > 0 && back}
  </div>;
  const { primary: { task }, skuIdx, pickHref } = recommend(Object.fromEntries(QUESTIONS.map((q, i) => [q.key, answers[i]])));
  const copy = task.slug === "copy";
  return <div aria-live="polite">
    <p className="eyebrow">最初の一巻の目安</p>
    <h2>{task.name}　{LEVEL_NAMES[skuIdx]}</h2>
    {copy ? <Pair problem={samples[skuIdx].problems[0]} /> : <ProblemDemo slug={task.slug} />}
    <p>{task.notes[skuIdx]}</p>
    {copy ? <a className="primary" href="#sample" onClick={() => select(skuIdx)}>このレベルの問題を見る</a>
      : <Link className="primary" href={pickHref}>この巻の中身を見る</Link>}
    {back}<button className="link" onClick={() => update([])}>もう一度選ぶ</button>
  </div>;
}

export function Samples({ samples }: { samples: Sample[] }) {
  const [level, setLevel] = useState(1);
  const [modal, open] = useState<"quiz" | "preview" | null>(null);
  const sample = samples[level];
  const href = `/products/${sample.sku}`;
  function select(index: number) {
    setLevel(index);
    open(null);
  }
  return <>
    <section id="start" className="band"><div className="inner">
      <h2>うちの子は、どこから？</h2>
      <p className="lead">幼児から小学生まで、年齢はひとつの目安です。今、描き慣れている形に近いものを選んでください。</p>
      <div className="choices">{levels.slice(0, 3).map(([desc, skill], i) =>
        <a key={skill} href="#sample" onClick={() => select(i)}>
          <Grid problem={samples[i].problems[i === 1 ? 3 : 0]} />
          <span><b>{skill}</b><small>{desc}</small></span><Arrow />
        </a>)}</div>
      <button className="link" onClick={() => open("quiz")}>{QUESTION_COUNT}問で合うレベルを探す<Arrow /></button>
    </div></section>
    <section id="sample" className="block inner" tabIndex={-1}>
      <h2>実際の問題を見てみよう</h2>
      <p className="lead">お手本を見て写す「点図形（点描写）」の練習です。点の数や線の向きで難しさが変わります。</p>
      <div className="tabs" role="group" aria-label="難しさ">{LEVEL_NAMES.map((name, i) =>
        <button key={name} aria-pressed={level === i} onClick={() => select(i)}>{name}</button>)}</div>
      <div className="samplebody">
        <div><Example key={level} problems={sample.problems} /></div>
        <div><p className="eyebrow">模写　{LEVEL_NAMES[level]}　Vol.1</p>
          <h3>{levels[level][0]}</h3><p>{levels[level][2]}</p>
          <p className="amount">{sample.problems.length}問入り　{PRICE}円</p>
          <button className="primary" onClick={() => open("preview")}>この巻の{sample.problems.length}問をすべて見る<Arrow /></button>
          <Link className="link" href={href}>プリントの詳細を見る<Arrow /></Link>
        </div>
      </div>
    </section>
    {modal && <StoreDialog title={modal === "quiz" ? "レベル選び" : "全問一覧"} close={() => open(null)}>
      {modal === "quiz" ? <Quiz samples={samples} select={select} /> : <AllProblems sample={sample} level={level} />}
    </StoreDialog>}
  </>;
}

const explain: Record<string, string> = {
  copy: "見本を見て、同じ位置の点を結びます。", solid: "積み木を斜めから見た形を写します。", fill: "見本と比べて、足りない線を描き足します。",
  mirror: "鏡に映るように、左右を逆にして描きます。", translate: "形はそのまま、位置をずらして描きます。", rotate: "右に90度回した形を想像して描きます。",
  overlay: "ふたつの形を、同じ場所に重ねて描きます。", decompose: "重なった形から、片方を取り除いて描きます。", fold: "折り目で折ったときに重なる線を描きます。",
};

export function Types() {
  const [task, pick] = useState(GROUPS[0].tasks[0]);
  return (
    <section id="types" className="inner block">
      <h2>写す、回す、重ねる。</h2>
      <p className="lead">{TOTAL_KINDS}種類の問題を用意しました。名前を選ぶと、描き方が動いて見えます。</p>
      <div className="types">
        <div className="typelist">{GROUPS.map(g => <div key={g.label}>{g.tasks.map(t =>
          <button key={t.slug} aria-pressed={t.slug === task.slug} onClick={() => pick(t)}>{t.slug === "solid" ? "立体" : t.name}</button>)}</div>)}</div>
        <div className="stage" aria-live="polite">
          <ProblemDemo slug={task.slug} />
          <p>{explain[task.slug] ?? task.desc}</p>
          <Link className="link" href={`/products/${task.slug}`}>{task.name}のプリントを見る<Arrow /></Link>
        </div>
      </div>
      <Link className="outline" href="/products">プリント一覧を見る（全{TOTAL_VOL}巻）<Arrow /></Link>
      {LIVE_VOL < TOTAL_VOL && <p className="availability">現在、{LIVE_VOL}巻の中身を見て購入できます。</p>}
    </section>
  );
}
