.PHONY: install validate agent-gate

install:
	bun install --frozen-lockfile --ignore-scripts

validate:
	bun run validate

agent-gate: validate
	bun test scripts/composite-targets.test.ts scripts/native-runtime.test.ts scripts/native-coordination.test.ts scripts/authors.test.ts scripts/skill-evidence.test.ts scripts/checkpoint-writeups.test.ts
	node --test challenges/stackstack-first-request/contract.test.mjs
	node --test battles/microservice-migration-battle/iam-boundary.test.mjs
	node --test runtimes/stackstack/names.test.mjs
	node --test challenges/stackstack-defend/intro/*.test.mjs
	node --test challenges/kintone-aruaru/test/*.test.mjs
	python3 -m unittest discover -s challenges/kintone-aruaru/test
