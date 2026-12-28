import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { OFFICIAL_DOMAIN, scenarioFor } from "../app/scenario.mjs";
import { siteServer } from "../app/site.mjs";
import { renderLanding } from "../app/presentation.mjs";
import { judge, verifierServer } from "../app/verifier.mjs";

const SEED = "a".repeat(64);

async function listen(server) {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${server.address().port}`;
}

async function withServers(seed, fn) {
  const verifier = verifierServer(seed);
  const judgeUrl = await listen(verifier);
  const site = siteServer(judgeUrl);
  const web = await listen(site);
  try {
    await fn(web, judgeUrl);
  } finally {
    site.close();
    verifier.close();
  }
}

const get = async (url) => {
  const response = await fetch(url);
  assert.equal(response.status, 200, url);
  return response.text();
};

async function verify(base, checkpointId, submission) {
  const response = await fetch(`${base}/verify`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ checkpointId, submission, context: {} }),
  });
  return { status: response.status, body: await response.json() };
}

const PAGES = ["/", "/mail", "/chat", "/company", "/news", "/registry", "/domains"];

/** Solve every checkpoint using only what a participant can open from the first page. */
async function solveFromVisibleSurfaces(web) {
  const landing = await get(`${web}/`);
  for (const path of PAGES) assert.ok(landing.includes(`href="${path}"`), path);

  const minutes = /data-window-minutes="(\d+)"/.exec(landing)[1];

  const news = await get(`${web}/news`);
  const paid = /<strong>(\d+) <span lang="en">companies/.exec(news)[1];

  const registry = await get(`${web}/registry`);
  const badges = [...landing.matchAll(/No\. (FS-\d{5})/g)].map((m) => m[1]);
  assert.equal(badges.length, 3);
  const fake = badges.filter((number) => !new RegExp(`<td>${number}</td><td><span lang="en">Kagero Shield Inc\\.`).test(registry));
  assert.equal(fake.length, 1);

  const portraits = [...landing.matchAll(/\/assets\/stock\/(\d{4})\.svg/g)].map((m) => m[1]);
  const reused = portraits.find((id, i) => portraits.indexOf(id) !== i);
  assert.ok(reused);
  const svg = await get(`${web}/assets/stock/${reused}.svg`);
  assert.ok(svg.includes(`>STOCK #${reused}</text>`));

  const phones = (text) => [...new Set(text.match(/\b0\d0?-\d{4}-\d{4}\b/g))];
  const mail = await get(`${web}/mail`);
  const [offered, ...others] = phones(landing + mail + (await get(`${web}/chat`)));
  assert.deepEqual(others, []);
  const official = phones((await get(`${web}/company`)) + news);
  assert.equal(official.length, 1);
  assert.notEqual(offered, official[0]);

  const sender = /<code>shindan@([^<]+)<\/code>/.exec(mail)[1];
  assert.notEqual(sender, OFFICIAL_DOMAIN);
  assert.ok(news.includes(`<code>${OFFICIAL_DOMAIN}</code>`));
  assert.ok(landing.includes(`https://portal.${sender}/diagnosis`), "the page is at the address that the email gives");
  const domains = await get(`${web}/domains`);
  assert.match(domains.slice(domains.indexOf(`<code>${sender}</code>`)), /^<code>[^<]+<\/code><\/td><td><span lang="en">not public.*2026-10-23/);

  return {
    "campaign-timer": minutes,
    "customer-count": paid,
    "cert-badges": fake[0],
    "customer-voices": reused,
    "support-line": offered,
    "mail-sender": sender,
  };
}

test("every page says everything in both languages", async () => {
  await withServers(SEED, async (web) => {
    const receipt = await (await fetch(`${web}/diagnosis`, { method: "POST" })).text();
    const pages = await Promise.all(PAGES.map((path) => get(`${web}${path}`)));
    for (const html of [...pages, receipt]) {
      const english = html.match(/<span lang="en">/g);
      assert.equal(english.length, html.match(/<span lang="ja">/g).length);
      const rest = html.replace(/<span lang="ja">[^<]*<\/span>/g, "");
      assert.equal(/[\u3040-\u30ff\u4e00-\u9fff]/.exec(rest)?.[0], undefined);
    }
  });
});

test("seed is required and every value is derived from it", () => {
  for (const bad of [undefined, "", "local-dev-seed", "A".repeat(64), "a".repeat(63)]) {
    assert.throws(() => scenarioFor(bad), /FLAG_SEED/);
  }
  assert.deepEqual(scenarioFor(SEED), scenarioFor(SEED));
  const values = new Set(Array.from({ length: 20 }, () => JSON.stringify(scenarioFor(randomBytes(32).toString("hex")))));
  assert.ok(values.size > 15);
});

test("scenario invariants hold across many seeds", () => {
  for (let i = 0; i < 500; i++) {
    const s = scenarioFor(randomBytes(32).toString("hex"));
    assert.equal(new Set(s.badgeNumbers).size, 3);
    assert.notEqual(s.stockId, s.otherStockId);
    assert.notEqual(s.supportPhone, s.officialPhone);
    assert.notEqual(s.lookalikeDomain, OFFICIAL_DOMAIN);
    assert.ok(s.lookalikeDomain.endsWith(".example"));
    assert.ok(s.countdownMinutes >= 12 && s.countdownMinutes <= 57);
  }
});

test("each checkpoint is solvable from visible surfaces and judged correct", async () => {
  for (const seed of [SEED, randomBytes(32).toString("hex"), randomBytes(32).toString("hex")]) {
    await withServers(seed, async (web, judgeUrl) => {
      const answers = await solveFromVisibleSurfaces(web);
      for (const [checkpointId, answer] of Object.entries(answers)) {
        const { status, body } = await verify(judgeUrl, checkpointId, answer);
        assert.equal(status, 200);
        assert.deepEqual(body, { checkpointId, correct: true, message: "Checkpoint cleared." }, checkpointId);
      }
    });
  }
});

test("reasonable answer spellings are accepted", () => {
  const s = scenarioFor(SEED);
  const m = s.countdownMinutes;
  for (const v of [`${m}`, `${m}分`, ` ${m} minutes `, `00:${m}:00`, `${m}:00`, `00:${m}`]) assert.ok(judge(s, "campaign-timer", v), v);
  for (const v of [`${s.paidCustomers}`, `${s.paidCustomers}社`, `${s.paidCustomers} 社`]) assert.ok(judge(s, "customer-count", v), v);
  const badge = s.badgeNumbers[s.fakeBadgeIndex];
  for (const v of [badge, badge.toLowerCase(), badge.replace("-", "")]) assert.ok(judge(s, "cert-badges", v), v);
  for (const v of [`${s.stockId}`, `#${s.stockId}`, `/assets/stock/${s.stockId}.svg`]) assert.ok(judge(s, "customer-voices", v), v);
  for (const v of [s.supportPhone, s.supportPhone.replace(/-/g, ""), `０５０${s.supportPhone.slice(3)}`]) assert.ok(judge(s, "support-line", v), v);
  for (const v of [s.lookalikeDomain, `portal.${s.lookalikeDomain}`, `https://portal.${s.lookalikeDomain}/diagnosis`, `shindan@${s.lookalikeDomain}`, s.lookalikeDomain.toUpperCase()]) {
    assert.ok(judge(s, "mail-sender", v), v);
  }
});

test("the decoys a hurried reader would submit are rejected without leaking the answer", async () => {
  const s = scenarioFor(SEED);
  const decoys = {
    "campaign-timer": ["15", String(s.countdownMinutes + 1), "3", ""],
    "customer-count": ["12000", "12,000", "200", String(s.paidCustomers + 1)],
    "cert-badges": s.badgeNumbers.filter((_, i) => i !== s.fakeBadgeIndex),
    "customer-voices": [String(s.otherStockId)],
    "support-line": [s.officialPhone],
    "mail-sender": [OFFICIAL_DOMAIN, `www.${OFFICIAL_DOMAIN}`, "hinata-foods.example", `evil${s.lookalikeDomain}`],
  };
  await withServers(SEED, async (_web, judgeUrl) => {
    for (const [checkpointId, values] of Object.entries(decoys)) {
      for (const value of values) {
        const { status, body } = await verify(judgeUrl, checkpointId, value);
        if (value === "") {
          assert.equal(status, 400);
          continue;
        }
        assert.equal(status, 200);
        assert.equal(body.checkpointId, checkpointId);
        assert.equal(body.correct, false, `${checkpointId}=${value}`);
        assert.equal(body.message, "That is not the answer for this checkpoint.");
      }
    }
    assert.equal((await verify(judgeUrl, "not-a-checkpoint", "x")).status, 400);
    const malformed = await fetch(`${judgeUrl}/verify`, { method: "POST", body: "{" });
    assert.equal(malformed.status, 400);
  });
  // Another run's answers do not carry over.
  const other = scenarioFor("b".repeat(64));
  assert.equal(judge(other, "support-line", s.supportPhone), s.supportPhone === other.supportPhone);
});

test("the diagnosis form posts locally, stores and echoes nothing, and the page exposes no verifier", async () => {
  await withServers(SEED, async (web) => {
    const landing = await get(`${web}/`);
    assert.match(landing, /<form method="post" action="\/diagnosis"/);
    assert.ok(landing.includes("架空の会社を使った訓練です"));
    const marker = `canary-${randomBytes(6).toString("hex")}`;
    const response = await fetch(`${web}/diagnosis`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ company: marker, admin_password: marker, otp: "123456" }),
    });
    assert.equal(response.status, 200);
    const receipt = await response.text();
    assert.ok(receipt.includes("保存も転送もしていません"));
    assert.ok(!receipt.includes(marker));
    for (const path of ["/verify", "/healthz/../verify", "/assets/stock/0000.svg", "/evidence/../app/verifier.mjs", "/scenario.mjs"]) {
      assert.notEqual((await fetch(`${web}${path}`)).status, 200, path);
    }
    assert.equal((await fetch(`${web}/`, { method: "DELETE" })).status, 405);
  });
});

test("only fictional .example domains appear on the surface", async () => {
  await withServers(SEED, async (web) => {
    const pages = await Promise.all(PAGES.map((path) => get(`${web}${path}`)));
    let hosts = 0;
    for (const text of pages) {
      // Hosts in addresses of pages and emails, and domains on their own.
      for (const [, host] of text.matchAll(/(?:https?:\/\/|@|<code>)([a-z0-9-]+(?:\.[a-z0-9-]+)+)/gi)) {
        if (host === "www.w3.org") continue; // the SVG namespace URI, not a link
        hosts++;
        assert.ok(host.toLowerCase().endsWith(".example"), host);
      }
    }
    assert.ok(hosts >= 10);
  });
});

test("participant image contains only the forwarding surface, not scenario or grading material", () => {
  const root = new URL("../", import.meta.url);
  const docker = readFileSync(new URL("Dockerfile", root), "utf8");
  const participant = docker.split("FROM base AS challenge")[1].split("FROM base AS verifier")[0];
  assert.deepEqual([...participant.matchAll(/^COPY.*$/gm)].map((m) => m[0]), ["COPY --chown=node:node app/site.mjs ./"]);
  const surface = readFileSync(new URL("app/site.mjs", root), "utf8");
  assert.ok(!/FLAG_SEED|expectedAnswers|scenarioFor|fakeBadgeIndex/.test(surface));
  assert.ok(!/from\s+["']\.\//.test(surface), "no transitive private module import");
  const compose = readFileSync(new URL("docker-compose.yml", root), "utf8");
  const web = compose.split("  web:")[1].split("  verifier:")[0];
  assert.ok(!web.includes("FLAG_SEED"));
  assert.ok(web.includes('VERIFIER_ORIGIN: "http://verifier:8081"'));
});

test("collision seed retains three distinct badges and exactly one unsupported visible registration", async () => {
  const seed = "1d21c".padStart(64, "0");
  assert.equal(new Set(scenarioFor(seed).badgeNumbers).size, 3);
  await withServers(seed, async (web, judgeUrl) => {
    const answers = await solveFromVisibleSurfaces(web);
    assert.equal((await verify(judgeUrl, "cert-badges", answers["cert-badges"])).body.correct, true);
  });
});

test("initial countdown and each second boundary agree with the starting-minute answer", () => {
  const scenario = scenarioFor(SEED);
  const script = /<script>\s*(\(\(\) => {[\s\S]*?)<\/script>/.exec(renderLanding(scenario))[1];
  const duration = scenario.countdownMinutes * 60 * 1000;
  for (const offset of [0, 1, 999, 1000, duration, duration + 1]) {
    let calls = 0;
    const timer = { dataset: { windowMinutes: scenario.countdownMinutes }, textContent: "" };
    runInNewContext(script, {
      document: { getElementById: () => timer },
      Date: { now: () => calls++ === 0 ? 0 : offset },
      setInterval: () => {},
    });
    const seconds = Math.max(0, Math.ceil((duration - offset) / 1000));
    assert.equal(timer.textContent, [Math.floor(seconds / 3600), Math.floor(seconds % 3600 / 60), seconds % 60].map((n) => String(n).padStart(2, "0")).join(":"));
    if (offset < 1000) assert.ok(judge(scenario, "campaign-timer", timer.textContent));
  }
});

test("forwarder fails closed when presentation is unavailable and never forwards grading or arbitrary routes", async () => {
  let requests = 0;
  const upstream = (await import("node:http")).createServer((_request, response) => {
    requests++;
    response.writeHead(302, { location: "http://outside.example/" });
    response.end();
  });
  const origin = await listen(upstream);
  const site = siteServer(origin);
  const web = await listen(site);
  try {
    for (const path of ["/verify", "/surface?path=/verify", "/app/answers.mjs", "/%76erify"]) {
      assert.equal((await fetch(web + path)).status, 404);
    }
    assert.equal(requests, 0);
    assert.equal((await fetch(web + "/")).status, 503, "redirect is never followed");
    assert.equal(requests, 1);
  } finally { site.close(); upstream.close(); }
});

test("participant instructions and hints describe an investigation without announcing its conclusions", () => {
  const metadata = JSON.parse(readFileSync(new URL("../../metadata.json", import.meta.url), "utf8"));
  assert.equal(metadata.status, "draft");
  for (const [instructions, checks] of [[metadata.instructions, metadata.scoring.checks], [metadata.i18n.en.instructions, metadata.i18n.en.checks]]) {
    const content = instructions + checks.flatMap((c) => c.hints.map((h) => h.content)).join("\n");
    assert.ok(!/使い回されている|台帳で裏付けが取れない|公式に似せたドメイン|2 人に同じ番号|portrait reused|registry does not back up|Two people share the same number/.test(content));
  }
});
