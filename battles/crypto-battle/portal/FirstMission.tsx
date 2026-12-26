import { useState } from "react";
import EncryptedCargo from "./EncryptedCargo.tsx";

export function checkFirstMission(left: string, right: string): boolean {
  return /^0{0,699}5$/.test(left.trim()) && /^0{0,699}2$/.test(right.trim());
}

/** Fixed public practice: no coordination client, deadline or scoring mutation. */
export default function FirstMission({ locale, onLearn, onDone }: { locale: "ja" | "en"; onLearn: () => void; onDone: () => void }) {
  const ja = locale === "ja";
  const [left, setLeft] = useState("");
  const [right, setRight] = useState("");
  const [result, setResult] = useState<boolean | null>(null);
  return <>
    <p><strong>{ja ? "練習：時間制限なし・得点は変わりません。" : "Practice: no deadline and no score changes."}</strong></p>
    <EncryptedCargo locale={locale} inputs={[{ r: 2, y: 4 }, { r: 3, y: 5 }]} prime={7} left={left} right={right}
      onLeft={value => { setLeft(value); setResult(null); }} onRight={value => { setRight(value); setResult(null); }} />
    <button type="button" className="tc-help-control tc-first-submit" disabled={!left.trim() || !right.trim()} onClick={() => setResult(checkFirstMission(left, right))}>
      {ja ? "2つの答えを確認する（練習）" : "Check both answers (practice)"}
    </button>
    <div role="status">{result === false && <p>{ja ? "まだ一致していません。左と右を分けて計算し、入力欄の上の式を確かめてください。減点はありません。" : "Not quite. Keep the left and right calculations separate and check the equations above the inputs. No penalty."}</p>}
      {result === true && <div className="tc-first-receipt">
        <h3>{ja ? "配送完了！" : "Delivered!"}</h3>
        <div className="tc-first-receipt-pair"><strong><span aria-hidden="true">🔒</span> {ja ? "合計を隠した荷物" : "Sealed total"}</strong><span>{BigInt(left.trim()).toString()}</span><span>{BigInt(right.trim()).toString()}</span></div>
        <p>{ja ? "二つの荷物を一つにまとめました。中身の合計は見えないままです。" : "You combined two packages into one without revealing the total inside."}</p>
      </div>}
    </div>
    {result === true && <div className="tc-help-contents">
      <button type="button" className="tc-help-control" onClick={onLearn}>{ja ? "なぜ開けずに計算できる？図で見る" : "How did that work? View the diagrams"}</button>
      <button type="button" className="tc-help-control" onClick={onDone}>{ja ? "体験を終える" : "Finish practice"}</button>
    </div>}
  </>;
}
