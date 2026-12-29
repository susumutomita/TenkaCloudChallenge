import { limits, traffic, type Company, type Service } from "../game/src/rules";
import type { Copy } from "./words";

function Illustration({ service: s }: { service: Service }) {
  return (
    <svg
      viewBox="0 0 200 90"
      aria-hidden="true"
      height="90"
      width="100%"
      stroke="#162d46"
      strokeWidth="2.4"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <ellipse cx="100" cy="77" rx="51" ry="6" fill="#172f4b" opacity=".13" stroke="none" />
      <path d="M39 29v12m-6-6h12m111 13v12m-6-6h12" />
      <circle cx="150" cy="22" r="3" fill="white" />
      <circle cx="50" cy="64" r="2" fill="white" />
      {s === "photo" ? (
        <g>
          <rect x="61" y="15" width="74" height="56" rx="5" transform="rotate(-12 98 43)" fill="#0f9184" />
          <g transform="rotate(7 100 46)">
            <rect x="68" y="16" width="73" height="58" rx="5" fill="white" />
            <path d="M74 22h61v40H74z" fill="#c6ecff" />
            <circle cx="119" cy="33" r="6" fill="#ffcc59" />
            <path d="M74 55l19-21 15 17 8-8 19 16v3H74z" fill="#37bfa8" />
          </g>
        </g>
      ) : s === "news" ? (
        <g transform="rotate(-6 100 45)">
          <path d="M66 29H54v36q0 8 8 8h68l10-44Z" fill="#9684eb" />
          <path d="M65 14h77v50q0 9-9 9H60q5 0 5-8Z" fill="white" />
          <path d="M74 23h58v9H74z" fill="#9989ec" />
          <path d="M74 40h23v17H74z" fill="#ffcf74" />
          <path d="M104 40h28m-28 8h28m-28 9h28M74 64h58" />
        </g>
      ) : (
        <g transform="rotate(-15 100 45)">
          <path d="M56 19h88v17a9 9 0 0 0 0 18v17H56V54a9 9 0 0 0 0-18z" fill="#ffb957" />
          <path d="M119 20v50" strokeDasharray="4 5" />
          <path d="M89 28l5 11 12 1-9 9 2 12-10-6-11 6 2-12-9-9 13-1z" fill="white" />
          <path d="M127 30h8m-8 30h8" />
        </g>
      )}
    </svg>
  );
}

export function Card({ service, t }: { service: Service; t: Copy }) {
  return (
    <>
      <span className={"art " + service}>
        <Illustration service={service} />
      </span>
      <span className="cardBody">
        <strong>
          {t.names[service]} <span aria-hidden="true">→</span>
        </strong>
        <span className="cells" aria-hidden="true">
          {traffic[service].map((n, i) =>
            Array.from({ length: n }, (_, j) => (
              <span className={"cell c" + i} key={j}>
                {t.letters[i]}
              </span>
            )),
          )}
        </span>
        <span className="mix">{t.mix(service)}</span>
      </span>
    </>
  );
}

type Loads = { server: number; db: number; reason: "db" | "server" | "failure" | null };
export function Diagram({
  t,
  company: c,
  low,
  high,
  flow = false,
}: {
  t: Copy;
  company: Company;
  low: Loads;
  high: Loads;
  flow?: boolean;
}) {
  const crowded = (k: "server" | "db") => high[k] > limits[c[k]];
  const color = (k: "server" | "db") => (crowded(k) ? "#ba283c" : "#087d72");
  function pipe(k: "server" | "db", x: number, end: number) {
    const limit = limits[c[k]];
    const width = Number.isFinite(limit) ? 9 + Math.log10(limit / limits.server1) * 9 : 25;
    const volume = Math.min(width - 2, 2 + Math.sqrt(high[k] / limits.server1) * 4);
    return (
      <g>
        <path d={`M${x} 55H${end}`} stroke="#c4d5de" strokeWidth={width} />
        <path d={`M${x} 55H${end}`} stroke={color(k)} strokeWidth={volume} />
        {!flow && <path d={`M${end - 12} 50l5 5-5 5`} stroke="white" fill="none" strokeWidth="2.5" />}
      </g>
    );
  }
  const end = high.reason === "db" ? 267 : crowded("server") ? 125 : crowded("db") ? 267 : 313;
  function meter(k: "server" | "db") {
    const limit = limits[c[k]];

    return (
      <div className={crowded(k) ? "hot" : ""}>
        {t.names[k]} {t.size[c[k]]}
        <strong>{t.fullness(low[k], high[k], limit)}</strong>
        {crowded(k) && <b>{t.full}</b>}
        {k === "db" && c.parts.includes("standby") && <b>{t.names.standby}</b>}
      </div>
    );
  }
  return (
    <div className="diagram">
      <svg viewBox="0 0 340 96" aria-hidden="true" width="100%">
        {pipe("server", 43, 132)}
        {pipe("db", 177, 273)}
        <g stroke="#173650" strokeWidth="2.3" strokeLinejoin="round">
          {[12, 41, 26].map((x, i) => (
            <g
              key={x}
              transform={`translate(${x} ${i === 2 ? 50 : 40})`}
              fill={i === 2 ? "#ffbc58" : "#9adbd3"}
            >
              <path d="M-10 24v-6q0-9 10-9t10 9v6z" />
              <circle r="7" />
            </g>
          ))}
          {[62, 42, 22].map((y) => (
            <g key={y} transform={`translate(130 ${y})`}>
              <rect width="51" height="18" rx="4" fill="#fff" />
              <rect x="5" y="5" width="22" height="8" rx="2" fill="#84c5fa" />
              <circle fill={color("server")} cx="41" cy="9" r="3" />
            </g>
          ))}
          <path d="M272 32v39a26 10 0 0 0 52 0V32z" fill="#c7bbff" />
          <path d="M272 44a26 10 0 0 0 52 0m-52 14a26 10 0 0 0 52 0" fill="none" />
          <ellipse cx="298" cy="32" rx="26" ry="10" fill="#ede9ff" />
        </g>
        {flow &&
          Array.from({ length: 10 }, (_, i) => (
            <circle key={i} cx="48" cy="55" r="4.5" fill="#ffd76c" stroke="#173650" strokeWidth="1.5">
              <animate
                attributeName="cx"
                from="48"
                to={end - (end < 313 ? i * 6 : 0)}
                begin={i * 0.15 + "s"}
                dur="1.3s"
                fill="freeze"
              />
              {end < 313 && (
                <set attributeName="fill" to="#ef344b" begin={i * 0.15 + 1.3 + "s"} fill="freeze" />
              )}
            </circle>
          ))}
      </svg>
      <div className="meters">
        <div>{t.people}</div>
        <b>
          {c.parts.includes("cdn") && t.names.cdn + " "}
          {c.parts.includes("waf") && t.names.waf}
        </b>
        {meter("server")}
        <b>
          {c.parts.includes("cache") && t.names.cache + " "}
          {c.parts.includes("queue") && t.names.queue}
        </b>
        {meter("db")}
      </div>
    </div>
  );
}
