import { useState } from "react";
import { MONTHS, limits, points, value, type Kind } from "../game/src/rules";
import type { Run } from "../game/src/types";
import { Diagram } from "./Art";
import { WorkIcon } from "./WorkIcon";
import { number, type Copy } from "./words";

function WaveIcon({ kind }: { kind: Kind }) {
  if (kind === "calm") return null;
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
      aria-hidden="true"
    >
      {kind === "tv" && (
        <>
          <rect x="2" y="7" width="20" height="14" rx="3" />
          <path d="M7 2l5 5 5-5" />
        </>
      )}
      {kind === "sale" && (
        <>
          <path d="M3 3h10l9 9-10 10-9-9z" />
          <circle cx="8" cy="8" r="1.5" />
        </>
      )}
      {kind === "bot" && (
        <>
          <rect x="3" y="7" width="18" height="14" rx="4" />
          <path d="M12 7V3M8 12v2m8-2v2m-6 3h4" />
        </>
      )}
    </svg>
  );
}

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
  const { history, company } = run;
  const [month, setMonth] = useState(1);
  const after = history.map((_, i) => history[i + 1]?.before ?? company);
  const peak = Math.max(0, ...after.filter((c) => c.money >= 0).map(value));
  const mostRegulars = Math.max(1, ...after.map((c) => c.regulars));
  const last = history.at(-1) ?? { server: 0, db: 0, reason: null };
  const changes = history.flatMap((h, i) => {
    const items = h.work ? [h.work, ...h.stop] : h.stop;
    return items.map((work) => (
      <div className="yearChange" key={i + work}>
        <span>{t.month(i + 1)}</span>
        <b className={work === h.work ? "built" : "stopped"}>{work === h.work ? t.built : t.stopped}</b>
        <WorkIcon work={work} />
        <strong>{t.names[work]}</strong>
      </div>
    ));
  });
  return (
    <>
      <h2>
        {run.end === "bankrupt" ? t.bankrupt : run.end === "quit" ? t.ended : t.finished} ·{" "}
        {t.names[run.service]}
      </h2>
      {run.practice && <b>{t.practice}</b>}
      <h3>{t.chart}</h3>
      <div className="yearKey">
        <span className="hot">■ {t.full}</span>
        <span>! {t.fault}</span>
        {(["tv", "sale", "bot"] as const).map((k) => (
          <span key={k}>
            <WaveIcon kind={k} /> {t.names[k]}
          </span>
        ))}
      </div>
      <div className="chart">
        {Array.from({ length: MONTHS }, (_, i) => {
          const h = history[i],
            c = after[i];
          if (!h || !c) {
            return (
              <div key={i} className="emptyMonth">
                {i + 1}
              </div>
            );
          }
          const hot = h.server > limits[c.server] || h.db > limits[c.db];
          const label = [t.month(i + 1), t.names[h.wave.kind], h.wave.failure && t.fault, hot && t.full]
            .filter(Boolean)
            .join(" · ");
          return (
            <div key={i} className={hot ? "hot" : ""} title={label} role="group" aria-label={label}>
              <div className="waveMark">
                <WaveIcon kind={h.wave.kind} />
                {h.wave.failure && <b>!</b>}
              </div>
              <div className="bar">
                <span>{number(c.regulars)}</span>
                <div style={{ height: (128 * c.regulars) / mostRegulars }} />
              </div>
              <b>{i + 1}</b>
            </div>
          );
        })}
      </div>
      {changes.length > 0 && (
        <>
          <h3>{t.changes}</h3>
          <div className="yearChanges">{changes}</div>
        </>
      )}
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
      <div className="yearEnd">
        <h3>{run.end === "finished" ? t.finalSetup : t.lastSetup}</h3>
        <Diagram t={t} company={company} low={last} high={last} />
        {company.session !== "none" && (
          <div className="sessionStatus">
            <WorkIcon work="session" />
            {t.sessionStatus[company.session]}
          </div>
        )}
      </div>
    </>
  );
}
