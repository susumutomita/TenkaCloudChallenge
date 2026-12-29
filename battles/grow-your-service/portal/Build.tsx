import { useState } from "react";
import {
  MONTHS,
  limits,
  advance,
  available,
  cost,
  points,
  upkeep,
  type Plan,
  type Work,
} from "../game/src/rules";
import type { Run, Projection, Op } from "../game/src/types";
import { Diagram } from "./Art";
import { number, type Copy } from "./words";

type Props = {
  run: Run;
  best: number;
  forecast: NonNullable<Projection["forecast"]>;
  t: Copy;
  send: (op: Op) => void;
};
export function Build({ run, best, forecast, t, send }: Props) {
  const { company: c, history, year, service } = run;
  const month = history.length + 1;
  const [plan, setPlan] = useState<Plan>({ work: null, stop: [] });
  const [confirm, setConfirm] = useState<"quit" | "risk" | null>(null);
  const { work, stop } = plan;
  const { kind, range, next } = forecast;
  const [lo, hi] = range;
  function change(p: Plan) {
    setPlan(p);
    setConfirm(null);
  }
  const preview = (strength: number) => advance(c, service, plan, { kind, strength });
  const low = preview(lo),
    high = preview(hi);
  function proceed() {
    if (confirm !== "risk" && (low.next.money < 0 || high.next.money < 0)) {
      setConfirm("risk");
      return;
    }
    send({ type: "advance", month, year, work, stop });
  }
  function option(w: Work) {
    const price = cost(c, w);
    const missing = price - c.money;
    return (
      <button
        key={w}
        disabled={missing > 0}
        aria-pressed={work === w}
        onClick={() => change({ work: work === w ? null : w, stop })}
      >
        <strong>{t.names[w]}</strong>
        <span>{t.effects[w]}</span>
        <div className="prices">
          <b>
            {t.cost} {number(price)}
          </b>
          <span>
            {t.maintenance} {upkeep(c, w)}
            {w === "auto" && t.variable}
          </span>
        </div>
        {missing > 0 && <b className="hot">{t.need(missing)}</b>}
      </button>
    );
  }
  return (
    <>
      <div className="stats">
        <div>
          {t.names[service]}
          <strong>
            {t.month(month)} / {MONTHS}
          </strong>
        </div>
        <div>
          {t.money}
          <strong>{number(c.money)}</strong>
        </div>
        <div>
          {t.regulars}
          <strong>{number(c.regulars)}</strong>
        </div>
        <div>
          {t.score}
          <strong>{number(points(best))}</strong>
        </div>
      </div>
      {run.practice && <b>{t.practice}</b>}
      <Diagram t={t} company={low.next} low={low} high={high} />
      <div className="note">{t.pipeline}</div>
      <div className="forecast">
        <div>
          {t.now}
          <strong>
            {t.names[kind]} {t.strength(kind, t.span(lo, hi))}
          </strong>
        </div>
        <div>
          {t.next}
          <strong>{next ? t.names[next] : "—"}</strong>
        </div>
        <span>
          {t.waveInfo[kind]}
          <br />
          {history.some((h) => h.wave.failure) ? t.done : t.failure}
        </span>
      </div>
      <h3>{t.works}</h3>
      {c.session === "building" && <p>{t.building}</p>}
      <div className="options">{available(c).map(option)}</div>
      {c.parts.length > 0 && <h3>{t.running}</h3>}
      {c.parts.map((p) => {
        const off = stop.includes(p);
        return (
          <div className="row part" key={p}>
            <div>
              <b>{t.names[p]}</b> · {t.maintenance} {upkeep(low.next, p)}
            </div>
            <button
              aria-pressed={off}
              onClick={() => change({ work, stop: off ? stop.filter((s) => s !== p) : [...stop, p] })}
            >
              {off ? t.undo : t.stop}
            </button>
          </div>
        );
      })}
      <button className="quit" onClick={() => setConfirm("quit")}>
        {t.quit}
      </button>
      <div className="dock">
        {confirm === "quit" ? (
          <>
            <b role="alert">{t.quitPrompt}</b>
            <div className="row">
              <button onClick={() => setConfirm(null)}>{t.cancel}</button>
              <button className="hot" onClick={() => send({ type: "quit", year })}>
                {t.quit}
              </button>
            </div>
          </>
        ) : (
          <>
            {confirm === "risk" && (
              <div role="alert" className="hot">
                {t.warning}
              </div>
            )}
            {(work || stop.length > 0) && (
              <div className="selection" role="status">
                {work && t.names[work]} {stop.map((p) => "−" + t.names[p]).join(" ")}
                <br />
                {t.names.server} {t.fullness(low.server, high.server, limits[low.next.server])} · {t.names.db}{" "}
                {t.fullness(low.db, high.db, limits[low.next.db])}
              </div>
            )}
            <button className="primary" onClick={proceed}>
              {confirm === "risk" ? t.confirm : work ? t.advance : t.skip}
            </button>
          </>
        )}
      </div>
    </>
  );
}
