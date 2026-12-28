.PHONY: setup dev checkall checkall-ci build test
setup:
	bun install --frozen-lockfile
dev:
	bun run dev
test:
	bun test
build:
	bun run build
checkall:
	bun run typecheck
	bun test
	bun run build
checkall-ci: checkall
