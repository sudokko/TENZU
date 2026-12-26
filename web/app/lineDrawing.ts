import { useEffect, useRef } from "react";
import type { EdgeT, Pt } from "./products/problems/schema";

const same = (a: Pt, b: Pt) => a[0] === b[0] && a[1] === b[1];
const distance = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const compare = (a: Pt, b: Pt) => a[0] - b[0] || a[1] - b[1];
const onLine = ([x,y]: Pt, [u,v]: Pt, [a,b]: Pt) => (u-x)*(b-y) === (v-y)*(a-x);

// 印刷用の辺は点ごとに分割され、向きも正規化されている。
// 同一直線上で接する区間だけをまとめる。離れた区間の間には線を足さない。
export function drawingOrder(edges: EdgeT[]): EdgeT[] {
  const lines: EdgeT[] = [];
  for (const edge of edges) {
    let [a,b] = [...edge].sort(compare);
    for (let i = lines.length - 1; i >= 0; i--) {
      const [u,v] = lines[i];
      if (compare(b,u) < 0 || compare(v,a) < 0 || !onLine(a,b,u) || !onLine(a,b,v)) continue;
      if (compare(u,a) < 0) a = u;
      if (compare(v,b) > 0) b = v;
      lines.splice(i, 1);
    }
    lines.push([a,b]);
  }

  // 左上から輪郭をたどる。続きがなければ近い端点に鉛筆を移す。
  const ordered: EdgeT[] = [];
  let tip: Pt | undefined;
  while (lines.length) {
    const from: Pt | undefined = tip;
    const choices = lines.flatMap(([a,b], i) => [{ a,b,i }, { a:b, b:a, i }]);
    const next = choices.sort((p,q) =>
      (from ? distance(from,p.a) - distance(from,q.a) : 0) ||
      compare(p.a,q.a) || p.b[1] - q.b[1] || p.b[0] - q.b[0])[0];
    ordered.push([next.a, next.b]);
    tip = next.b;
    lines.splice(next.i, 1);
  }
  return ordered;
}

// 長い辺はゆっくり描き切り、角で一息置く。別の始点へ移るときは間を長くする。
export function useLineDrawing(strokes: EdgeT[], grid: number) {
  const ref = useRef<SVGGElement>(null);
  useEffect(() => {
    const group = ref.current;
    if (!group || !strokes.length) return;
    const paths = group.querySelectorAll("path");
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let animations: Animation[] = [];
    function refresh() {
      animations.forEach(a => a.cancel());
      if (motion.matches) return;
      let time = 0;
      const steps = strokes.map(([a,b], i) => {
        time += i === 0 ? 480 : same(strokes[i-1][1], a) ? 140 : 410;
        const start = time;
        time += 210 + 490 * distance(a,b) / (grid - 1);
        return [start, time];
      });
      const duration = time + 2100;
      animations = Array.from(paths, (path, i) => {
        const [start, end] = steps[i];
        return path.animate([
          { strokeDashoffset: "101", opacity: 0, offset: 0 },
          { strokeDashoffset: "101", opacity: 0, offset: start / duration },
          { strokeDashoffset: "101", opacity: 1, offset: start / duration },
          { strokeDashoffset: "0", opacity: 1, offset: end / duration },
          { strokeDashoffset: "0", opacity: 1, offset: 1 - 420 / duration },
          { strokeDashoffset: "0", opacity: 0, offset: 1 },
        ], { duration, iterations: Infinity });
      });
    }
    refresh();
    motion.addEventListener("change", refresh);
    return () => {
      motion.removeEventListener("change", refresh);
      animations.forEach(a => a.cancel());
    };
  }, [strokes, grid]);
  return ref;
}
