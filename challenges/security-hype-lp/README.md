# Question the Limit-Up Landing Page

**Draft.** The problem was started from TenkaCloud with Docker and solved from beginning to end by a script. No person has played it yet. Have somebody play it before setting `status` to `ready`.

An exercise for defenders. Kagero Shield, a fictional maker of security products, goes limit-up on hype. An offer of a free security check in its name reaches the accounting team of the fictional Hinata Foods, and a colleague asks whether to sign up. Participants look after security there. They answer one question: does this offer come from the company?

It does not. Somebody uses the company's name to collect administrator passwords and one-time codes. What was received is false or dressed up. What it can be checked against is genuine.

Every company, person, product, certification body and domain is fictional; all domains use the reserved `.example` TLD. Nothing names a real company, stock or brand.

## Participant route and scoring evidence

`scoring.kind` is `multi-verify`: six checkpoints, 100 points in total (Easy tier), 1 point per wrong answer, two hints each (48 points across all hints, under the 50% cap).

| Checkpoint | What participants do | Where | Answer |
| --- | --- | --- | --- |
| `campaign-timer` (15) | Reload the page and see the countdown start again | `/` | Minutes that the countdown starts from |
| `customer-count` (15) | Read the pale footnote, then find the real number | `/`, `/news` | Companies with a paid contract |
| `cert-badges` (15) | Look up three badges in the register | `/`, `/registry` | The number that belongs to another company |
| `customer-voices` (15) | Compare the pictures of three customers | `/` | The number on the picture used twice |
| `support-line` (20) | Compare the offered telephone number with the company's | `/`, `/mail`, `/chat`, `/company`, `/news` | The number that the company does not publish |
| `mail-sender` (20) | Compare the sender's domain with the company's, letter by letter | `/mail`, `/news`, `/domains` | The sender's domain |

The countdown can be solved on the first screen. The email comes last: its line "Sender check (SPF): pass" seems to speak for the sender, and the explanation says why it does not.

Every page carries a bar with two groups of links, "What you received" and "What you can check it against". Every page is there in English and in Japanese; the browser shows the one it is set to.

## Components

- `local/app/scenario.mjs` (verifier image only): derives every per-run value (minutes, paid count, badge numbers and which one is fake, stock ids, phone numbers, lookalike domain) from `FLAG_SEED` with HMAC-SHA256. No answer or default seed is committed; a missing or malformed seed stops startup.
- `local/app/site.mjs`: participant forwarding surface on `:8080`. It requests only allowlisted public pages and portraits from the verifier, without forwarding participant headers or bodies, following redirects or accepting arbitrary upstream URLs. It has no seed, scenario generator or answer mapping. Missing presentation returns 503.
- `local/app/presentation.mjs` and `answers.mjs` (verifier image only): render the public pages and own the private checkpoint mapping. The verifier serves the pages read-only at its internal `/surface` route; the participant forwarder cannot reach `/verify`.
- `local/app/verifier.mjs`: separate container on `:8081`. Accepts `{ checkpointId, submission, context }` at `POST /verify` and returns `{ checkpointId, correct, message }`. Unknown checkpoints and malformed bodies get a 4xx. The message never carries the expected value. Spelling variants (full-width digits, `23分`, `00:23:00`, a URL or email address containing the domain) are normalised.
- `local/Dockerfile`: two targets. The `challenge` image copies only `site.mjs`; scenario, presentation, answers, verifier, tests, metadata and writeup stay out of it. Only the verifier receives `FLAG_SEED`.
- `local/tests/site.test.mjs`: solves all six checkpoints from the HTTP surface across several seeds, checks accepted spellings, decoy rejection, the form's no-store behaviour and the `.example`-only rule.

## Safety boundary

- The "free diagnosis" form is the credential-harvesting lure under study, not a working kit. It posts only to `/diagnosis` on the same container, which drains and discards the body (max 16 KiB) without logging, storing, echoing or forwarding it, and answers with a training notice.
- Every page says at the top that this is training and that no real ID, password or personal detail belongs here. The form repeats it above its first field.
- Compose binds both ports to `127.0.0.1`, runs as the non-root `node` user with a read-only root, dropped capabilities, `no-new-privileges`, resource limits and health checks. No volumes, host mounts or Docker socket.

## Run through TenkaCloud

Select this catalog revision with TenkaCloud's catalog-source configuration (`CATALOG_SOURCES=my-catalogs.json make local`), create an event containing this problem, and start it from Participant Portal. Open the **Web** access URL. Docker Engine with Compose is required. The platform assigns ports and injects `FLAG_SEED`; do not distribute the fixed development ports.

## Local verification

From the repository root (Node 22 or newer):

```bash
make install
make agent-gate
node --test challenges/security-hype-lp/local/tests/site.test.mjs
```

The tests use synthetic seeds and ephemeral loopback listeners; no browser, Docker, cloud or real secret is needed.

Docker smoke test:

```bash
cd challenges/security-hype-lp/local
export FLAG_SEED="$(node -e 'console.log(require("node:crypto").randomBytes(32).toString("hex"))')"
docker compose up --build -d --wait
curl -fsS http://127.0.0.1:18080/ | grep -q 'カゲロウシールド'
curl -fsS -X POST http://127.0.0.1:18081/verify -H 'content-type: application/json' \
  -d '{"checkpointId":"campaign-timer","submission":"0"}'   # expect "correct":false
docker compose down
unset FLAG_SEED
```

## Resources, cost and teardown

No AWS or other cloud resources, no Region. Two local containers, each limited to 128 MiB, 0.5 CPU and 32 processes, plus two loopback ports. Building pulls the pinned Node image. Budget 40 minutes per session. There are no persistent volumes: `docker compose down` (or TenkaCloud's problem teardown) removes everything. Restarting with the same seed keeps the same answers.
