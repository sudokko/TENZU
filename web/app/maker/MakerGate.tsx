"use client";

/* =========================================================================
   MakerGate — メーカーごとの文脈バー（9 メーカー共通）
   page.tsx（server）が readOwned した initialOwned を渡し、children に実エディタを渡す。
     <MakerGate makerKey="mirror" initialOwned={owned}><MakerMirrorApp/></MakerGate>
   useAuth で /api/me 確定値に置換（楽観初期値→確定）。
   買い切りモデル（decisions §4.6/§4.7）: 入室はゲートしない＝全メーカー触れる・プレビュー可。
   有料ゲート（PDF 書き出し）は各 MakerApp 側。ここは introbar に所有状態と購入導線を出すだけ。
   ========================================================================= */

import { createContext, useState } from "react";
import { useAuth } from "../AuthContext";
import {
  ownsMaker, MAKER_PRICE, FREE_MAKER, type MakerKey,
} from "../products/capabilities";
import { makerByKey } from "../products/makers";
import { buyMaker } from "./buyMaker";
import "./maker-gate.css";

// 公開メーカーではカタログ名を使い、ロゴの下に購入・復元の操作を並べる。
export const MakerIntro = createContext<{ name?: string; bar: React.ReactNode } | null>(null);

export default function MakerGate({
  makerKey, initialOwned = [], children,
}: {
  makerKey: MakerKey;
  initialOwned?: MakerKey[];
  children: React.ReactNode;
}) {
  const { owned: liveOwned, ready } = useAuth();
  const owned = ready ? liveOwned : initialOwned;
  const meta = makerByKey(makerKey);
  const isOwned = makerKey === FREE_MAKER || ownsMaker(owned, makerKey);
  const [busy, setBusy] = useState(false);

  const onBuy = async () => {
    setBusy(true);
    try { await buyMaker(makerKey); }
    catch (e) { alert(e instanceof Error ? e.message : "購入に進めませんでした"); setBusy(false); }
  };

  const bar = (
    <>
      <div className="maker-introbar">
        {/* 立体はヘッダーに同じリンクがある。 */}
        {makerKey !== "solid" && <a className="mib-back" href="/makers">← メーカー一覧</a>}
        {meta && (
          <span className="mib-ctx">
            <span className="mib-desc">{meta.desc}</span>
          </span>
        )}
        <span className="mib-auth">
          {isOwned ? (
            <>
              <span className="mib-badge">{makerKey === FREE_MAKER ? "無料" : "購入済み"}</span>
              <a href="/account">マイページ</a>
            </>
          ) : (
            <>
              <button className="mib-buy" onClick={onBuy} disabled={busy}>
                {busy ? "…" : `PDF出力を購入　¥${MAKER_PRICE}`}
              </button>
              {/* 既購入者が別ブラウザで来たときの復元導線（ログインは無い＝メール復元のみ） */}
              <a className="mib-restore" href="/login">購入を復元</a>
            </>
          )}
        </span>
      </div>
      {/* 買う前に「何を買うのか」を明示する（買い切り・端末に紐づく・別端末は復元できる）。
          ¥980 は道具を使う権利の買い切りで、所有はブラウザに記録される＝この説明が無いと
          「別の端末で開いたら使えない」が事故に見える（decisions §3.114）。 */}
      {!isOwned && (
        <p className="maker-buynote">
          <b>作図とプレビューは無料です。</b>一度購入すると、このブラウザでPDFを保存できます。
          月額料金はかかりません。別の端末でも購入時のメールアドレスで<a href="/login">復元</a>できます。
        </p>
      )}
    </>
  );
  return <MakerIntro.Provider value={{ name: meta?.name, bar }}>{children}</MakerIntro.Provider>;
}
