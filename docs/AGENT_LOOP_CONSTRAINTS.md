# Agent loop constraints

A scheduled agent works this repository toward zero open Issues and zero open PRs, one item per run. Read this file before anything else in a run. `AGENTS.md` still applies; this file adds only what an unattended run gets wrong.

A 1,051-line version of this file was removed in #604 together with the tooling it described. This one keeps the rules that still hold. Do not turn it into a work log: record progress in the PR.

## 1. Do not leak answers

- Never write a flag, answer value, fixture seed, hidden check or reference solution into an Issue, PR, comment, commit message or report. Name the mechanism and the path only. This repository is public.
- Issue bodies can contain solutions. Do not open the body of an Issue about a problem you intend to play blind.

## 2. Blind play

A blind play uses only the participant surface:

- `metadata.json`: `name`, `shortDescription`, `instructions`, `hints` and checkpoint `label`
- the endpoints and files the running problem serves to a participant

Off limits before and during the play: `writeup` and `description` in `metadata.json`, `OPERATOR.md`, `redteam/`, tests, verifier source, and the Issues and PRs that discuss the solution. The READMEs are off limits too when they cover scoring evidence or author verification.

If you saw any of these, the play is not blind. Say so, and say what you saw. There is no "partially blind".

Do not raise `status` from `draft` to `ready` on automated checks alone: #479 did, and #481 reverted it. Promote only after a real blind play, and state in the PR who played, from what starting state and what happened. A multi-team battle cannot be proven by one agent playing alone.

## 3. Do not silence a check

- Never skip, delete or loosen a test or validator rule to get green. Fix the problem it found.
- Any allowlist or baseline of known findings is shrink-only: remove entries as they are fixed, never add one. The original `scripts/answer-reachability-baseline.json` and its detector were removed in #604, so no tool detects answer leakage now. Check by hand what each changed Dockerfile copies into the participant image.

## 4. Merging

**Do not merge.** Open a draft PR and leave the merge to the owner.

The removed version recorded a self-merge authorisation dated 2026-08-26. It is not carried over. If the owner grants it again, the owner records the scope here, and these conditions apply at minimum:

- Every check on the head commit has finished, and none failed. A check that is still running is not a pass.
- Squash merge only, which is all the `main` ruleset permits.
- Never delete the base branch of a stacked PR.

## 5. Choosing work

- Count open PRs first. Finish or unblock one before starting another.
- If an item needs an owner decision, say which decision, and pick different work.
- Do not push to a branch another person or session is working on.

## 6. Environment traps

- The scheduled container may have no Docker daemon. Then no `docker compose` problem can be started, played or verified there. Say so in the PR instead of describing it as working.
- Where Docker exists, always pass `docker compose -p <unique-name>` and never `--remove-orphans`. Most problems keep their compose file in a directory named `local`, so default project names can collide and one problem's teardown can delete another's containers. This has happened.
- The clone may be shallow. An empty `git log` does not prove that a file never existed; check with `gh api "repos/<owner>/<repo>/commits?path=<path>"`.
- Do not pipe a gate into `head` or `tail`: the pipe hides its exit code.
- A CI run reported as failed can consist only of cancelled jobs that never got a runner. Read the jobs before calling it a test failure.
- A download blocked by the network policy is not a defect in the problem.

## 7. Reporting

Report only what you watched happen. For a fix, reproduce the original failure and show that it no longer occurs. State what was not verified.
