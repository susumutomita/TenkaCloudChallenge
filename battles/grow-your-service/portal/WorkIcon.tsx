import type { Work } from "../game/src/rules";

function symbol(work: Work) {
  switch (work) {
    case "server2":
    case "server3":
    case "auto":
      return (
        <>
          {[3, 11, 19].map((y) => (
            <g key={y} transform={`translate(3 ${y})`}>
              <rect width="26" height="8" rx="2" fill="white" />
              <rect x="3" y="2" width="11" height="4" rx="1" fill="#84c5fa" />
              <circle cx="21" cy="4" r="1.5" fill="#087d72" />
            </g>
          ))}
          {work === "auto" && <path d="M19 23h12m-6-6v12" strokeWidth="3" />}
        </>
      );
    case "db2":
    case "db3":
    case "standby":
      return (
        <>
          <path d="M4 8v16a12 5 0 0 0 24 0V8" fill="#c7bbff" />
          <path d="M4 16a12 5 0 0 0 24 0" fill="none" />
          <ellipse cx="16" cy="8" rx="12" ry="5" fill="#ede9ff" />
          {work === "standby" && <path d="M19 23h12m-6-6v12" strokeWidth="3" />}
        </>
      );
    case "cdn":
      return (
        <>
          <rect x="2" y="5" width="28" height="22" rx="3" fill="#c6ecff" />
          <circle cx="22" cy="12" r="3" fill="#ffcc59" />
          <path d="M3 23l8-11 7 10 4-4 7 6v2H3z" fill="#37bfa8" />
        </>
      );
    case "waf":
      return <path d="M16 2l12 5v8q0 9-12 15Q4 24 4 15V7zM10 15l4 4 8-9" fill="#9adbd3" />;
    case "session":
      return (
        <>
          <rect x="3" y="10" width="26" height="19" rx="3" fill="white" />
          <path d="M12 5h8v9h-8zM7 24q4-7 8 0m4-5h6m-6 5h5" fill="#9adbd3" />
          <circle cx="11" cy="19" r="2.5" fill="#ffbc58" />
        </>
      );
    case "cache":
      return <path d="M17 2L5 18h10l-1 12 13-18H17z" fill="#ffcc59" />;
    case "queue":
      return [3, 13, 23].map((x) => (
        <rect key={x} x={x} y="8" width="7" height="16" rx="2" fill={x === 23 ? "#ffbc58" : "#9adbd3"} />
      ));
  }
}

export function WorkIcon({ work }: { work: Work }) {
  return (
    <svg
      width="30"
      height="30"
      viewBox="0 0 32 32"
      aria-hidden="true"
      stroke="#173650"
      strokeWidth="1.8"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {symbol(work)}
    </svg>
  );
}
