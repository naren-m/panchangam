# CLAUDE.md

## Workflow

- One issue per branch and PR. Put the issue number in the branch name and the PR description, so each change
  traces back to its issue.
- Open PRs as drafts. Merge only when CI is green, because a merge to `main` deploys.

## Tests and coverage

- `bash scripts/check.sh` is the fast gate (gofmt, vet, Go tests, UI lint, types and tests). It takes under a
  minute, needs no service, and CI runs it on every PR.
- Backend: `make test` (`go test ./...`). Integration tests sit behind a build tag: `make test-integration`.
- Frontend: `cd ui && npm run test`. E2E: `make test-e2e` (Playwright).
- Target 90% coverage on new code, with unit and integration tests. CI enforces less: `ci-cd.yml` fails the backend
  below 55% total, and the frontend `test:coverage:check` script has no threshold yet. Don't read a green
  coverage job as meeting the target.
- `make check` runs fmt, lint and test. Lint uses `golangci-lint` only when it is installed, so a local pass can
  miss what it would flag.
