# Contributing

Use a feature branch from `origin/dev` and open a PR to `dev`. Agents must never
merge PRs or deploy, even with administrator credentials. Production `main`, image
publishing and Cloudflare releases are maintainer operations.

## Local setup (no credentials)

Use Node 22 (`.nvmrc`, the version CI, deploy and the Docker image use) and the pnpm version in `package.json` (`12.10.0`). Public npm
packages are sufficient; no private handbook, 1Password, Cloudflare login or API
token is needed. If your personal npm config requires authentication, use
`npm_config_userconfig=/dev/null pnpm install --frozen-lockfile`.

```sh
pnpm install --frozen-lockfile
cp .env.example .env
pnpm dev
```

The example sets `VITE_DATA_MODE=static`: the client makes no HTTP requests and
uses the labeled demo seeds. Modules without a demo dataset show their existing
empty state. This mode is for development, not a claim of current official data.
To exercise the companion BFF, run its documented static setup, set
`VITE_DATA_MODE=remote` and `VITE_API_BASE_URL=http://localhost:3000`, then restart
Vite. Some BFF modules use public upstream APIs; see its contributor guide.
Production builds continue to use remote mode unless explicitly configured.

Personal worktrees use `wt new <name> origin/dev` inside this repo, creating
`<repo>/.worktrees/<name>`. Contributors without `wt` can make a separate clone,
fetch `origin`, then `git switch -c <name> origin/dev`.

## Validation

```sh
pnpm check
pnpm build
pnpm exec playwright install chromium
pnpm e2e
```

`check` runs typecheck, ESLint, Vitest and Prettier (including `AGENTS.md`). CI also
builds the Docker image. The stable `verify` check requires `check & build`,
`e2e smoke` and `docker build` to succeed; failed, cancelled or skipped jobs fail
the aggregate. Publish/deploy jobs are excluded. E2E runs a static-mode dev
server, plus a remote-mode one whose BFF host exists only through `page.route`
(error states), and a 375 px mobile project.
Use `pnpm format` for formatting and run checks again before committing.

## API and source boundaries

`src/api/client.ts` owns HTTP requests, Zod validation and demo fallback. Tests
must call its exported fetch functions, not just parse an isolated schema.
`tests/api-contract.test.ts` consumes actual serialized BFF responses from
`tests/fixtures/api-contract.json`. The BFF generates these from static data and
checks them through both Fastify and Worker HTTP handlers. For a contract change,
regenerate there with `node --import tsx scripts/export-contract-fixtures.ts`,
format the fixture, copy the same JSON here and run both suites. Review the diff;
do not automatically accept a changed contract. Link the companion PR.

Money remains strings on the wire and Decimal in calculations. Test fractional
values and reject numeric money rather than silently losing precision. Keep demo
labels, source notes and localization intact. Edit `src/locales/*/messages.ts`
and run `pnpm i18n:extract` when changing messages; compiled catalogs and `dist/`
are generated output. Pure calculations belong in `src/lib/`; I/O belongs in the
API client and UI shell.

In issues describe the affected view/API, expected behavior, reproduction and
acceptance criteria. In PRs include the cause, commands/results, fixture changes,
UI evidence when relevant, and any unrun checks or environment limitations.
Use focused Conventional Commits and preserve Husky hooks. Check existing issues
and PRs for overlap before starting.

## Staging candidate

The release-candidate workflow tests a push to `dev` or a manual run on that branch.
It checks out the event SHA, runs the checks and browser suite, and builds the
dashboard once. An explicitly empty `VITE_API_BASE_URL` makes remote requests
relative to the page origin, so staging and production can each route `/api/`
to their own backend without changing the dashboard bytes. The browser smoke
test extracts the archive and intercepts the summary request on a local origin.

The 14-day artifact `candidate-<sha>-<run_id>-<run_attempt>` contains
`candidate.tar.gz` (the contents of `dist/` at the archive root) and a sibling
`candidate.json`. Its SHA-256 covers that tarball, not the Actions wrapper.
Before staging, independently verify the repository, workflow, successful run,
attempt, dev ref, commit and digest. The staging gate field declares intent.
This workflow has no deploy credentials and supplies neither staging evidence
nor owner approval. Existing deployments still build separately until cutover.

On Linux with GNU tar and jq, run `node --test scripts/candidate.test.mjs`
for archive and input checks. For an offline smoke test after installing Chromium,
run `VITE_DATA_MODE=remote VITE_API_BASE_URL='' pnpm build`, then package
from the repository root with `bash scripts/package-candidate.sh <new-directory>`
and run `node scripts/check-candidate.mjs <new-directory>`. The packager reads
the standard Actions repository, ref, SHA, run ID and attempt variables.
Locally supplied metadata is suitable only for testing.

The existing Cloudflare deployment workflow allows pushes to `dev` and
`main` and manual dispatch on `dev` only. Its verification job must pass
before the deployment job can request an OIDC token. A push to `main`
still deploys production under the current policy. Hardware-backed release
authorization and independent staging verification remain separate cutover work.
