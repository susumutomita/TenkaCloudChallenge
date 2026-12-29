// Keep the panel independent of portal themes, fonts and surrounding layout.
export const style = `
.growService {
 container-type:inline-size; background:#f6f9fc; color:#172f4b; color-scheme:light;
 font: 15px/1.55 system-ui,sans-serif; font-variant-numeric:tabular-nums;
 border:1px solid #cfdae4; border-radius:16px; padding:clamp(9px,2vw,22px);
 margin:12px auto; width:100%; max-width:1040px; box-sizing:border-box;
 scroll-margin-top:84px; overflow-wrap:anywhere; outline:none;
 & * {box-sizing:border-box}
 & fieldset {margin:0; padding:0; min-width:0; border:0}
 & h2,& h3 {font-weight:800; color:#172f4b; line-height:1.35}
 & h2 {font-size:clamp(19px,4cqw,26px); margin:0 0 7px}
 & h3 {font-size:17px; margin:16px 0 8px}
 & p {margin:9px 0;color:#233c53}
 & button,& select,& summary {
  cursor:pointer; font:inherit; font-weight:650; min-height:44px; white-space:normal;
  padding:9px 14px; border-radius:10px; background:white; border:1px solid #9aadbd; color:#172f4b;
 }
 & summary {background:transparent; border:0; padding-left:0}
 & details {border-top:1px solid #cdd9e5;margin-top:16px}
 & :is(button,select,summary):focus-visible {outline:3px solid #245dc2;outline-offset:2px}
 & button:not(:disabled):hover {border-color:#086b60;box-shadow:0 2px 0 #086b60}
 & button:disabled {opacity:1;cursor:default;color:#465a6b;background:#edf1f5}
 & button[aria-pressed=true] {box-shadow:inset 0 0 0 1px #087568;border-color:#087568;background:#ddf6ee}
 & button[aria-pressed=true] strong:before {content:"✓ ";color:#075b53}
 & .primary {display:block;width:100%;background:#086b60;color:white;border-color:#086b60;min-height:49px;font-size:16px}
 & .primary:hover:not(:disabled) {background:#05554e}
 & .intro,& .note,& .yearKey {color:#415973;font-size:14px}
 & .cards,& .options {display:grid;gap:12px;grid-template-columns:repeat(3,minmax(0,1fr));margin-top:16px}
 & .cards button {padding:0;text-align:left;overflow:hidden;border-color:#c3d2df;box-shadow:0 3px 0 #dbe5ef}
 & .art {display:flex;align-items:center;padding:10px 0}
 & .photo {background:#c5f3e6}
 & .news {background:#e6e1ff}
 & .ticket {background:#ffe6ba}
 & .cardBody {display:block;padding:14px}
 & .cardBody strong {display:flex;justify-content:space-between;font-size:18px}
 & .cells {display:grid;grid-template-columns:repeat(10,1fr);gap:2px;margin:12px 0 6px}
 & .cell {text-align:center;color:white;border-radius:4px;font-size:13px;line-height:26px}
 & .c0 {background:#087368}
 & .c1 {background:#5045ad}
 & .c2 {background:#a44407}
 & .mix {font-size:13px}
 & .stats {display:flex;justify-content:space-around;align-items:center;background:#172f4b;color:#dbeafa;border-radius:12px;padding:13px 6px;text-align:center;gap:4px;font-size:14px}
 & .stats strong {display:block;font-size:clamp(16px,3cqw,22px);color:white}
 & .diagram {max-width:550px;width:100%;margin:0 auto;padding:4px 0 10px}
 & .diagram svg {display:block}
 & .meters {display:grid;grid-template-columns:14% 14% 30% 12% 30%;text-align:center;font-size:14px;align-items:start;line-height:1.4}
 & .meters strong {display:block}
 & .meters>b {font-size:12px;color:#40546c}
 & .note {text-align:center;margin:0 0 10px}
 & .forecast {display:grid;grid-template-columns:1fr 1fr;gap:8px;background:#e4efff;border:1px solid #c7dcfa;border-radius:12px;padding:12px;color:#244677;font-size:14px}
 & .forecast strong {display:block;font-size:16px;color:#172f4b}
 & .forecast span {grid-column:1/-1}
 & .options {gap:8px;margin:0}
 & .options button {display:flex;flex-direction:column;align-items:stretch;text-align:left;padding:12px;gap:4px;font-weight:400;font-size:14px}
 & .options strong {font-size:16px}
 & .prices,& .row {display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap}
 & .prices {margin-top:auto;padding-top:5px;font-size:13px}
 & .part {margin:6px 0}
 & .quit {margin:14px 0;border:0;background:transparent}
 & .dock {position:sticky;bottom:0;background:#f6f9fc;padding:9px 0;border-top:1px solid #c8d6e4;text-align:center;z-index:1}
 & .selection {font-size:13px;margin-bottom:5px}
 & .hot {color:#ad1a32;font-weight:700}
 & .flow {width:100%;padding:0 0 10px}
 & .report {background:white;font-size:16px;padding:16px;border-radius:12px;margin:12px 0;line-height:1.9}
 & .report strong {font-size:19px}
 & .yearKey {display:flex;flex-wrap:wrap;gap:4px 14px}
 & .yearKey span,& .waveMark {display:flex;align-items:center;justify-content:center;gap:4px}
 & .waveMark svg {width:22px;height:22px}
 & .waveMark b {line-height:18px;font-size:18px}
 & .chart {display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:12px 2px;margin:12px 0 18px;text-align:center;font-size:14px}
 & .chart>div {display:flex;flex-direction:column;justify-content:end;gap:3px}
 & .emptyMonth {color:#59728a}
 & .bar {display:flex;flex-direction:column;align-items:center;border-bottom:1px solid #91aab8}
 & .bar div {width:68%;flex:none;background:#08786e;border-radius:4px 4px 0 0}
 & .hot .bar div {background:#c53246}
 & .bar span {white-space:nowrap;margin-bottom:4px;font-weight:650}
 & .yearChanges {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,310px),1fr));gap:6px;margin-bottom:18px}
 & .yearChange {display:grid;grid-template-columns:auto auto 30px 1fr;align-items:center;gap:8px;padding:8px 10px;background:white;border-radius:9px;font-size:14px}
 & .yearChange span {color:#415973;white-space:nowrap}
 & .yearChange b {padding:2px 6px;border-radius:5px;font-size:13px}
 & .built {color:#065d54;background:#ddf6ee}
 & .stopped {color:#9f2136;background:#ffe5ea}
 & .yearEnd {margin-top:18px;padding:14px 0;background:white;border-radius:12px;text-align:center}
 & .yearEnd h3 {margin:0}
 & .sessionStatus {display:flex;justify-content:center;align-items:center;gap:6px;font-size:14px}
 & .options button,& .part button {scroll-margin-block:100px 140px}
 & .meters strong {font-size:clamp(13px,3.7cqw,21px)}
 & .meters b {display:block}
 & .selection {font-variant-numeric:tabular-nums}
 & .endActions {display:grid;gap:12px;margin:16px auto 0;max-width:460px}
 & .endActions .row>* {flex:auto}
 @container (max-width:740px) {
   & .cards {grid-template-columns:1fr;gap:10px}
   & .cards button {display:grid;grid-template-columns:25% 1fr}
   & .cardBody {padding:10px}
   & .cells {margin:5px 0}
   & .options {grid-template-columns:repeat(2,minmax(0,1fr))}
   & .chart {grid-template-columns:repeat(6,minmax(0,1fr))}
 }
 @container (max-width:470px) {
   & .options {grid-template-columns:1fr}
   & .cardBody strong {font-size:16px}
   & .stats,& .mix,& .cell,& .meters {font-size:12px}
   & .stats strong,& .forecast strong {font-size:14px}
   & .chart {font-size:13px}
   & .yearChange {padding:7px;gap:6px}
   & .yearEnd .meters>b {word-break:keep-all}
   & .yearEnd .meters {grid-template-columns:14% 14% 25% 20% 27%}
   & .endActions .row>* {width:100%}
   & .meters strong {font-size:12px}
   & .forecast {padding:9px}
   & .note {font-size:13px}
 }
}
`;
