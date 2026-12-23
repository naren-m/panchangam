#!/usr/bin/env bash
# The one command that says whether a change is done. CI runs it on every PR.
# Needs no running service. ci-cd.yml adds the race, coverage, security and browser jobs.
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.." || exit 1

die() { echo "check.sh: $*" >&2; exit 1; }
failed=()
run() { # run NAME DIR COMMAND...
  local name=$1 dir=$2
  shift 2
  echo "== $name"
  (cd "$dir" && "$@") || failed+=("$name")
}

# Node 25+ has its own localStorage, which hides the one jsdom gives the tests.
if [ "$(node -p 'process.versions.node.split(".")[0]')" -ge 25 ]; then
  export NODE_OPTIONS="${NODE_OPTIONS:-} --no-experimental-webstorage"
fi
if [ ! -d ui/node_modules ]; then
  npm --prefix ui ci --no-audit --no-fund || die "npm ci failed in ui/"
fi

formatted() {
  local files
  files=$(git ls-files '*.go' | xargs gofmt -s -l)
  [ -z "$files" ] || { echo "run gofmt -s -w on:"; echo "$files"; return 1; }
}

run "gofmt" . formatted
run "go vet" . go vet ./...
run "go tests" . go test ./...
run "ui lint" ui npm run -s lint
run "ui types" ui npm run -s typecheck
run "ui tests" ui npx vitest run

if [ ${#failed[@]} -gt 0 ]; then
  printf 'FAILED: %s\n' "${failed[@]}"
  exit 1
fi
echo "All checks passed."
