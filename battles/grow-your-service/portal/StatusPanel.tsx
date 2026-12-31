import { useEffect, useMemo, useRef, useState } from "react";
import type { PortalSlotProps } from "@tenkacloud/portal-plugin-sdk";
import { limits, services } from "../game/src/rules";
import type { Op, Projection, Run } from "../game/src/types";
import { Card, Diagram } from "./Art";
import { Build } from "./Build";
import { Year } from "./Year";
import { words, number, type Copy } from "./words";
import { style } from "./style";

function Result({ run, t, done }: { run: Run; t: Copy; done: () => void }) {
  const [flow, setFlow] = useState(() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    if (!flow) return;
    const timer = window.setTimeout(() => setFlow(false), 3000);
    return () => window.clearTimeout(timer);
  }, [flow]);
  const { company: c, history } = run;
  const h = history.at(-1)!;
  const { before, wave, reason } = h;
  const diagram = <Diagram t={t} company={c} low={h} high={h} flow={flow} />;
  return (
    <>
      <h2>
        {t.month(history.length)} · {t.names[wave.kind]} {t.strength(wave.kind, String(wave.strength))}
      </h2>
      {flow ? (
        <button className="flow" onClick={() => setFlow(false)}>
          {diagram}
          {t.jump}
        </button>
      ) : (
        <>
          {diagram}
          <div className="report" role="status">
            <strong>{t.served(h.percent)} </strong>
            {reason === "failure"
              ? t.outage(t.names[wave.failure!])
              : reason && <b className="hot">{t.blocked(t.names[reason], limits[c[reason]], h[reason])}</b>}
            <div>
              {t.money}{" "}
              <b>
                {number(before.money)} → {number(c.money)}
              </b>{" "}
              ({t.revenue} +{number(h.revenue)}
              {t.separator}
              {t.maintenance} −{number(h.maintenance)}
              {t.separator}
              {t.expense} {h.expense > 0 ? "−" : ""}
              {number(h.expense)})
            </div>
            <div>
              {t.regulars}{" "}
              <b>
                {number(before.regulars)} → {number(c.regulars)}
                {t.unit}
              </b>
            </div>
            {run.end === "bankrupt" && <b className="hot">{t.bankrupt}</b>}
          </div>
          <button className="primary" onClick={done}>
            {run.end ? t.show : t.continue}
          </button>
        </>
      )}
    </>
  );
}

export default function StatusPanel({ locale, coordinationClient: client }: PortalSlotProps) {
  const t = useMemo(() => words(locale), [locale]);
  const [view, setView] = useState<Projection>();
  const [mode, setMode] = useState<"play" | "result" | "choose">("play");
  const [notice, setNotice] = useState<"stale" | "error" | "rejected" | null>(null);
  const [busy, setBusy] = useState(false);
  const request = useRef(0);
  const writing = useRef(false);
  const root = useRef<HTMLDivElement>(null);
  function show(next: typeof mode) {
    setMode(next);
    root.current?.focus({ preventScroll: true });
    root.current?.scrollIntoView({ block: "start" });
  }
  useEffect(() => {
    async function read() {
      if (document.hidden || writing.current) return;
      const id = ++request.current;
      const response = await client?.getProjection().catch(() => null);
      if (id !== request.current) return;
      if (response?.kind !== "ok") {
        setNotice("error");
        return;
      }
      const updated = response.projection as Projection;
      setNotice(null);
      setView(updated);
    }
    void read();
    document.addEventListener("visibilitychange", read);
    return () => {
      request.current++;
      document.removeEventListener("visibilitychange", read);
    };
  }, [client]);

  async function send(op: Op) {
    if (writing.current) return;
    writing.current = true;
    request.current++;
    setBusy(true);
    setNotice(null);
    try {
      const result = await client?.submitOp(op);
      if (result?.kind === "ok") {
        setView(result.projection as Projection);
        show(op.type === "advance" ? "result" : "play");
      } else {
        const latest = await client?.getProjection();
        if (latest?.kind !== "ok") throw new Error();
        setView(latest.projection as Projection);
        setNotice(
          result?.kind === "conflict" || (result?.kind === "rejected" && result.error === "stale")
            ? "stale"
            : "rejected",
        );
        show("play");
      }
    } catch {
      setNotice("error");
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }
  const run = view?.run;
  return (
    <div className="growService" tabIndex={-1} ref={root} lang={locale}>
      <style>{style}</style>
      {notice && (
        <div className="hot" role="alert">
          {t[notice]}
        </div>
      )}
      <fieldset disabled={busy} aria-busy={busy}>
        {!view ? (
          !notice && t.loading
        ) : !run || (mode === "choose" && run.end) ? (
          <>
            <h2>{t.choose}</h2>
            <div className="intro">{t.intro}</div>
            <div className="cards">
              {services.map((service) => (
                <button key={service} onClick={() => send({ type: "start", service })}>
                  <Card service={service} t={t} />
                </button>
              ))}
            </div>
          </>
        ) : mode === "result" && run.history.length > 0 ? (
          <Result run={run} t={t} done={() => show("play")} />
        ) : run.end ? (
          <Year
            run={run}
            best={view.best}
            t={t}
            another={() => show("choose")}
            retry={(month) => send({ type: "retry", month, year: run.year })}
          />
        ) : (
          <Build
            key={run.year + "-" + run.history.length}
            run={run}
            best={view.best}
            forecast={view.forecast!}
            t={t}
            send={send}
          />
        )}
      </fieldset>
      <details>
        <summary>{t.rules}</summary>
        {t.explanations.map((line, i) => (
          <p key={i}>{line}</p>
        ))}
      </details>
    </div>
  );
}
