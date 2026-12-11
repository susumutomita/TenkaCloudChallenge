import FirstMission from "./FirstMission.tsx";
/** Optional reference on a separate scroll surface. The live answer form stays mounted. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { PortalSlotProps } from "@tenkacloud/portal-plugin-sdk";
import ConceptExplanation from "./ConceptExplanation.tsx";
import CoreStatusPanel from "./StatusPanelCore.tsx";
import CoreHelpDrawer from "./HelpDrawerCore.tsx";
import QuickRules from "./QuickRules.tsx";
import TutorialWalkthrough from "./TutorialWalkthrough.tsx";

const TOPICS = ["first", "play", "concepts", "practice", "reference"] as const;
type Topic = "menu" | typeof TOPICS[number];
export type BattleHelpControls = { readonly first: ReactNode; readonly help: ReactNode };
const LABELS = {
  ja: { menu: "遊び方と練習", first: "まず1問体験", play: "遊び方", concepts: "暗号を図と式で見る", practice: "一桁の穴埋めで練習", reference: "ルール一覧" },
  en: { menu: "Help and practice", first: "Try your first mission", play: "How to play", concepts: "Cryptography in diagrams and formulas", practice: "One-digit practice", reference: "Rules reference" },
} as const;

export default function BattleHelp({ children, ...props }: PortalSlotProps & { readonly children: (controls: BattleHelpControls) => ReactNode }) {
  const ja = props.locale === "ja";
  const locale = ja ? "ja" : "en";
  const labels = LABELS[locale];
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [topic, setTopic] = useState<Topic | null>(null);
  const [conceptStart, setConceptStart] = useState<"fhe" | undefined>();
  useEffect(() => {
    if (topic && dialog.current?.open) heading.current?.focus({ preventScroll: true });
  }, [topic]);
  const close = () => dialog.current?.close();
  const open = (next: Topic) => {
    setConceptStart(undefined);
    setTopic(next);
    if (!dialog.current?.open) dialog.current?.showModal();
  };
  const first = <button type="button" className="tc-help-button tc-help-first" aria-haspopup="dialog" onClick={() => open("first")}>{labels.first}</button>;
  const help = <button type="button" className="tc-help-button" aria-haspopup="dialog" onClick={() => open("menu")}>{labels.menu}</button>;
  return <>
    <style>{`
      .tc-help-entry,.tc-help-contents{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
      .tc-help-button,.tc-help-dialog button.tc-help-control{font:inherit;font-size:13px;background:#fff;color:#245986;border:1px solid #8da9c2;border-radius:6px;min-height:44px;padding:7px 10px;cursor:pointer}
      .tc-help-button.tc-help-first,.tc-help-dialog button.tc-help-control.tc-first-submit{padding:10px 16px;font-weight:700}
      .tc-help-dialog button.tc-help-control.tc-first-submit{background:#245986;color:#fff;border-color:#245986}
      .tc-help-dialog button.tc-first-submit:disabled{background:#dce5ed;color:#344f67;border-color:#b8c9db;cursor:default}
      .tc-help-button:focus-visible,.tc-help-dialog button:focus-visible{outline:3px solid #0972d3;outline-offset:3px}
      .tc-help-dialog{box-sizing:border-box;width:min(960px,calc(100% - 24px));max-height:calc(100dvh - 24px);border:1px solid #b8c9db;border-radius:12px;padding:0;background:#fff;color:#16212e;overflow:auto;overscroll-behavior:contain}
      .tc-help-dialog::backdrop{background:rgb(15 28 44 / .55)}
      html:has(.tc-help-dialog[open]){overflow:hidden;scrollbar-gutter:stable}
      .tc-help-dialog header{position:sticky;top:0;z-index:1;display:flex;justify-content:space-between;align-items:center;gap:12px;padding:14px 20px;background:#fff;border-bottom:1px solid #dce3ec}
      .tc-help-dialog h2{font-size:20px;margin:0}.tc-help-content{padding:16px 20px}
      .tc-help-notice{font-size:13px;color:#526277;margin:0 0 14px}
      .tc-first-receipt{display:grid;gap:8px;margin-top:14px;padding:14px;border:1px solid #8da9c2;border-radius:8px;background:#edf6ff;color:#183650}
      .tc-first-receipt h3,.tc-first-receipt p{margin:0}
      .tc-first-receipt-pair{display:inline-flex;gap:8px;align-items:center;overflow-wrap:anywhere}
      .tc-first-receipt-pair span{min-width:0;padding:4px 8px;border:1px solid #8da9c2;border-radius:5px;background:#fff;color:#183650}
      @media(max-width:560px){.tc-help-dialog header,.tc-help-content{padding:12px}.tc-help-dialog h2{font-size:17px}}
    `}</style>
    {children({ first, help })}
    <dialog ref={dialog} className="tc-help-dialog" aria-labelledby="tc-help-title" onClose={() => setTopic(null)}>
      <header>
        <h2 id="tc-help-title" ref={heading} tabIndex={-1}>{topic ? labels[topic] : ""}</h2>
        <button type="button" className="tc-help-control" onClick={close}>{ja ? "画面に戻る" : "Back to the game"}</button>
      </header>
      <div className="tc-help-content">
        {topic !== "first" && <p className="tc-help-notice">{ja ? "解説と練習では得点は変わりません。開始済みの試合の時間は進みます。" : "Explanations and practice do not change your score. An ongoing match keeps running."}</p>}
        {topic === "menu" && <nav className="tc-help-contents" aria-label={labels.menu}>
          {TOPICS.map(item => <button type="button" key={item} className="tc-help-control" onClick={() => open(item)}>{labels[item]}</button>)}
        </nav>}
        {topic !== null && topic !== "menu" && topic !== "first" && <button type="button" className="tc-help-control" onClick={() => open("menu")}>{labels.menu}</button>}
        {topic === "first" && <p className="tc-help-notice">{ja ? "本戦が始まっている場合、試合の時計は進みます。" : "If the match has started, its clock keeps running."}</p>}
        {topic === "first" && <FirstMission locale={locale} onLearn={() => { setConceptStart("fhe"); setTopic("concepts"); }} onDone={close} />}
        {topic === "play" && <QuickRules locale={locale} />}
        {topic === "concepts" && <ConceptExplanation locale={locale} topic={conceptStart} initialTopic={conceptStart} embedded />}
        {topic === "practice" && <TutorialWalkthrough locale={locale} embedded onDone={close} />}
        {topic === "reference" && <><CoreHelpDrawer {...props} /><details><summary>{ja ? "詳細な試合データ" : "Detailed match data"}</summary><CoreStatusPanel {...props} /></details></>}
      </div>
    </dialog>
  </>;
}
