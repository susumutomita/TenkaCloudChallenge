.PHONY: install build validate agent-gate

install:
	bun install --frozen-lockfile --ignore-scripts

# TenkaCloud takes the screens and the rules of Battles as finished files. Commit them.
build:
	bun run scripts/build-battles.ts

validate:
	bun run validate

agent-gate: validate
	bun run scripts/build-battles.ts --check
	bun test scripts/build-battles.test.ts scripts/composite-targets.test.ts scripts/native-runtime.test.ts scripts/native-coordination.test.ts scripts/authors.test.ts scripts/skill-evidence.test.ts scripts/checkpoint-writeups.test.ts
	node --test challenges/stackstack-first-request/contract.test.mjs
	node --test battles/microservice-migration-battle/iam-boundary.test.mjs
	node --test runtimes/stackstack/names.test.mjs
	node --test challenges/stackstack-defend/intro/*.test.mjs
	node --test challenges/wp2shell-local-lab/lab.test.mjs
