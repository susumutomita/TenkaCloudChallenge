import { useState } from "react";
import { MONTHS, limits, points, value } from "../game/src/rules";
import type { Run } from "../game/src/types";
import { number, type Copy } from "./words";

export function Year({
  run,
  t,
  best,
  another,
  retry,
}: {
  run: Run;
  t: Copy;
  best: number;
  another: () => void;
  retry: (n: number) => void;
}) {
  const { marks, badges } = t;
  const { history, company } = run;
  const [month, setMonth] = useState(1);
  const after = history.map((_, i) => history[i + 1]?.before ?? company);
  const peak = Math.max(0, ...after.filter((c) => c.money >= 0).map(value));
  const height = Math.max(1, ...after.map((c) => Math.log10(1 + c.regulars)));
  const used = new Set(history.flatMap((h) => (h.work ? [h.work, ...h.stop] : h.stop)));
  return (
    <>
      <h2>
        {run.end === "bankrupt" ? t.bankrupt : run.end === "quit" ? t.ended : t.finished} ·{" "}
        {t.names[run.service]}
      </h2>
      {run.practice && <b>{t.practice}</b>}
      <div className="yearKey">
        {t.chart}　<span>! {t.fault}</span>
        {(["tv", "sale", "bot"] as const).map((k) => (
          <span key={k}>
            {marks[k]} {t.names[k]}{" "}
          </span>
        ))}
      </div>
      <div className="chart">
        {Array.from({ length: MONTHS }, (_, i) => {
          const h = history[i],
            c = after[i];
          if (!h || !c) return <div key={i}>{i + 1}</div>;
          const hot = h.server > limits[c.server] || h.db > limits[c.db];
          const count = number(c.regulars);
          return (
            <div
              key={i}
              className={hot ? "hot" : ""}
              title={t.month(i + 1) + " · " + t.names[h.wave.kind] + (hot ? " · " + t.full : "")}
            >
              <b>{i + 1}</b>
              <span title={t.names[h.wave.kind]}>
                {marks[h.wave.kind]}
                {h.wave.failure ? "!" : ""}
              </span>
              <div className="bar">
                <span>{count}</span>
                <svg
                  width="100%"
                  style={{ height: Math.round((104 * Math.log10(c.regulars + 1)) / height) }}
                  aria-hidden="true"
                >
                  <rect width="100%" height="100%" rx="3" fill={hot ? "#c53246" : "#08786e"} />
                </svg>
              </div>
              {h.work && <b>+{badges[h.work]}</b>}
              {h.stop.map((p) => (
                <b key={p}>−{badges[p]}</b>
              ))}
            </div>
          );
        })}
      </div>
      <div className="yearKey">
        {t.changes}　
        {Array.from(used, (w) => (
          <span key={w}>
            {badges[w]} {t.names[w]}{" "}
          </span>
        ))}
      </div>
      <div className="stats">
        <div>
          {t.company}
          <strong>{company.money < 0 ? "—" : number(value(company))}</strong>
        </div>
        <div>
          {t.annual}
          <strong>{run.practice ? "—" : number(points(peak))}</strong>
        </div>
        <div>
          {t.best}
          <strong>{number(points(best))}</strong>
        </div>
      </div>
      <div className="endActions">
        <button className="primary" onClick={another}>
          {t.another}
        </button>
        {history.length > 0 && (
          <div className="row">
            <select aria-label={t.retry} value={month} onChange={(e) => setMonth(Number(e.target.value))}>
              {history.map((_, i) => (
                <option key={i} value={i + 1}>
                  {t.month(i + 1)}
                </option>
              ))}
            </select>
            <button onClick={() => retry(month)}>{t.retry}</button>
          </div>
        )}
      </div>
    </>
  );
}
