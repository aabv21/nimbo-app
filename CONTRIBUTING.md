# Contributing

[`AGENTS.md`](AGENTS.md) is the working guide for humans and AI agents alike: the commands, the
guardrails, the conventions, the documentation map and the Definition of done.

1. Branch from `develop` (`feat/…`, `fix/…`, `docs/…`, `chore/…`).
2. Make the change with its tests, and run the Definition of done locally.
3. Open a pull request into `develop`, titled in [Conventional Commits](https://www.conventionalcommits.org/) form. It's squash-merged once CI is green.

## CI

`.github/workflows/ci.yml` runs four jobs on every pull request and on pushes to `main` and `develop`:

- **Quality**: `pnpm check:supply-chain`, `pnpm run typecheck`, `pnpm run lint`, `pnpm test` and `expo-doctor` (without its SDK-version check, which `pnpm check:expo` covers).
- **Security**: gitleaks over the full history and `pnpm audit --audit-level=high`.
- **Actions**: actionlint and zizmor over the workflows.
- **Database**: starts the lean local stack, rebuilds the database from the migrations, runs the pgTAP tests and `pnpm db:lint`, writes `.env.local` (`pnpm env:local`) and runs the integration suite (`pnpm test:int`), and fails when `src/lib/database.types.ts` differs from the migrations.

`codeql.yml` analyzes the code. Every job runs with read-only `contents` permission unless it needs more, and every action is pinned to a commit SHA. `release.yml` tags and publishes a merged `release: vX.Y.Z` pull request into `main`. `keepalive.yml` calls `public.keep_alive()` on the hosted project once a day (and on demand), so the free plan does not pause it; it reads the repository variables `SUPABASE_URL` and `SUPABASE_ANON_KEY` and only logs a notice until they exist.

Releases are pull requests into `main` from a `release/vX.Y.Z` branch cut from an up-to-date `develop`, titled `release: vX.Y.Z` and merged with a merge commit; `release.yml` then tags the merge commit and publishes the release ([`docs/owner-session.md`](docs/owner-session.md#11-the-release) has the v1.0.0 steps). Report security issues privately, as [`SECURITY.md`](SECURITY.md) describes. Rulesets on `main`, `develop` and `v*` tags enforce the flow above and require the Quality, Security, Actions, Database and Analyze checks.

## Supply-chain hardening

pnpm is pinned in `package.json`'s `packageManager` to an exact `11.x` version. `pnpm-workspace.yaml`
holds the settings pnpm 11 reads instead of `.npmrc`:

- `minimumReleaseAge: 4320`: no package version (transitive ones included) published less than 3
  days ago installs, so a compromised release has a window to be caught and pulled.
- `minimumReleaseAgeExclude`: only `cross-spawn@7.1.0`, one exact version, the fix for a critical advisory
  (GHSA-ghv9-86vm-4v8m) the owner chose not to wait three days for. Nothing else is exempt.
- `overrides`: `cross-spawn@<7.1.0: ^7.1.0` lifts that fix into Expo's and React Native's tooling, whose own
  ranges allow it, without re-resolving their trees. Drop it once they ship 7.1 or later.
- `trustPolicy: no-downgrade`: an install fails if a package's trust evidence (provenance, trusted
  publishing) regresses from an earlier release.
- `blockExoticSubdeps: true`: only a direct dependency may resolve from a git or tarball URL.
- `strictDepBuilds: true` with `dangerouslyAllowAllBuilds: false`: a dependency's install script
  fails the install unless `allowBuilds` approves it.
- `engineStrict: true`: a dependency whose `engines` excludes this repo's Node fails the install.
- `allowBuilds` lists only packages a real install proved need their build script, each with a
  reason: `@parcel/watcher` and `unrs-resolver` (Jest's native watcher and resolver).

`pnpm check:supply-chain` (`scripts/check-supply-chain.ts`) fails if `pnpm-workspace.yaml` loses
`trustPolicy: no-downgrade` or `minimumReleaseAge`, or gains a `trustPolicyExclude`.

**Updating a dependency:** edit `package.json`, run `pnpm install` (not `--frozen-lockfile`), run
the gate, and commit both files together. A lockfile change must always come from a local
`pnpm install` or `pnpm update` with these settings on, never a hand-edited or externally generated
lockfile. When `minimumReleaseAge` refuses a version, wait it out or pin an older compatible one.
Packages with native code go through `pnpm expo install <package>`.

**`eslint-config-expo` is deliberately not used.** It pulls in `eslint-import-resolver-typescript`,
whose only SDK-58-compatible version had a trust-evidence regression this repo's `trustPolicy`
caught. `eslint.config.ts` composes `typescript-eslint`'s `strictTypeChecked`,
`eslint-plugin-security`'s `recommended` and `eslint-plugin-react-hooks`' `recommended-latest`
directly instead.

**`pnpm check:expo` (`expo install --check`) is informational.** It compares every package against
the newest release on npm, with no awareness of `minimumReleaseAge`, so it flags any package whose
newer release is still too young to install. Run it (or `pnpm expo install --fix`) during a
deliberate Expo SDK upgrade, once the versions have cleared the 3-day gate.

## Bumping pinned CI tools and zizmor by hand

Dependabot bumps the `uses:` actions (pinned by commit SHA with a version comment) and npm packages,
both against `develop`. Three CI tools sit outside its reach and are bumped by hand:

- **gitleaks** (`.github/workflows/ci.yml`'s Security job) and **actionlint** (the Actions job) run
  as Docker images pinned by tag and digest, `zricethezav/gitleaks:<tag>@sha256:<digest>` and
  `rhysd/actionlint:<tag>@sha256:<digest>`. To bump one, pick the new release tag, read its digest
  (`docker buildx imagetools inspect <image>:<tag>`, the index digest on the first lines), and
  replace both the tag and the digest in the `run:` line.
- **zizmor** installs with `pip install --require-hashes -r .github/zizmor-requirements.txt`. To bump
  it, change the version in that file, then fetch every file's sha256 from PyPI's JSON API
  (`https://pypi.org/pypi/zizmor/<version>/json`, each `urls[].digests.sha256`: every platform
  wheel and the sdist) and replace the `--hash` lines with them. zizmor declares no runtime
  dependencies, so it is the only entry.

Then open a `chore:` pull request; CI's Actions job runs the new zizmor and actionlint against the
workflows.
