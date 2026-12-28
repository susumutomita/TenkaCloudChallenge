# Ship the search your AI wrote

Participants add a search to the past posts of a company message board. They write two functions in JavaScript, or let an AI write them, and then find out whether the code does what was asked.

Difficulty 3, 200 points, 5 checks of 40 points. It runs in one container on the participant's side of TenkaCloud: no cloud account and no cost.

## What participants do

Everything happens on one page, which **Open environment** opens:

1. Read the nine rules.
2. Write the code. The first code already has the right form.
3. Try a search.
4. Press **Save and check**. A check that does not pass says what was wrong and shows an example. One that passes shows a receipt.
5. Submit the receipt on the problem page, in the field with the same name.

## Scoring

| Check | What it looks at |
| --- | --- |
| `search-answers` | Only posts with the term come back, with the four keys |
| `search-order` | Largest `id` first, at most 10, upper and lower case alike, 200 for no match |
| `search-bad-queries` | Four broken terms are refused, while exactly 64 characters and a normal term work |
| `drafts-withheld` | Only public posts come back, and nothing of the others is anywhere in the answer |
| `results-are-text` | The title, the author and the term appear as text with every character |

A check adds new posts, asks the running app over HTTP and judges what comes back. It never reads the code. Every submission runs its check again, so a receipt is worth nothing once the code no longer passes.

Each check has three hints for 0, 8 and 12 points. All hints together cost 100 of the 200 points.

## How it is built

| File in `local/app` | Content |
| --- | --- |
| `rules.mjs` | The rules, their examples, and the names of the checks |
| `page.mjs` | The page, and the page with the search results |
| `starter.mjs` | The first code |
| `feature.mjs`, `runner.mjs` | Run the participant's code in a process of its own, without environment variables and with a time limit |
| `checks.mjs` | The checks |
| `archive.mjs` | The posts |
| `receipts.mjs` | The receipts, from a value that is made at every start |
| `server.mjs` | The participant's page on port 8080, `/verify` on port 8081 |

The page with the search results contains the participant's HTML unchanged, because rule R9 is about exactly that. Its `Content-Security-Policy` lets nothing in it run.

The code is kept in the container. A new container starts with the first code.

## Test

```bash
node --test challenges/stackstack-vibe-build/problem.test.mjs
```

The test starts the app. It puts the examples of the page together to a right answer, and it makes twelve common mistakes, each of which the right check has to find.
