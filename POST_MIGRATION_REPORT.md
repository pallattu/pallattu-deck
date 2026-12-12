# Post-Migration Report: `pallattu-deck`

- **Repository name:** `pallattu-deck`
- **Previous repository URL:** `https://github.com/jacob-git/pallattu-deck`
- **Current repository URL:** `https://github.com/pallattu/pallattu-deck`
- **Organization:** Pallattu (`https://github.com/pallattu`, domain: `https://pallattu.dev`, email: `opensource@pallattu.dev`)
- **Maintainer:** Jacob George
- **Migration status:** **Completed** (all repository-level changes and builds/tests/packed-consumer checks succeeded; external DNS/Pages HTTPS and npm Trusted Publishing checks documented below)

## Summary of Changes

### Git Remote Changes (**Completed**)
- Updated `origin` remote URL from `git@github.com:jacob-git/pallattu-deck.git` to `git@github.com:pallattu/pallattu-deck.git` (preserving SSH protocol).
- Verified connectivity via `git ls-remote origin HEAD` (`1b1fc77603f8fd2cc0b145bee3c5794983487b4c	HEAD`) and `git branch -vv` (`main` tracks `origin/main`).
- Preserved existing local worktrees (`copilot-worktrees/pallattu-deck/...` and prunable `/private/tmp/pallattu-release-0.5.0.*`), which share `.git/config` and now point to `pallattu/pallattu-deck.git`.
- Confirmed no submodules or `.gitmodules` exist.

### Files Modified and Configuration Changes (**Completed**)
Updated all repository, issue tracker, security advisory, StackBlitz starter, packed-consumer verification, and companion `pallattu-export-java` links from `jacob-git` to `pallattu`, while preserving `https://deck.pallattu.dev`, `https://jacobpallattu.com/article/pallattu-deck`, `author: "Jacob George"`, MIT license terms, `@pallattu/*` package names, and versions (`1.4.0`):

1. `AGENTS.md`: Updated repository identifier to `pallattu/pallattu-deck`.
2. `BACKLOG.md`: Updated issue links (`#1` to `#22`) and Dependabot alerts link to `https://github.com/pallattu/pallattu-deck/...`.
3. `CITATION.cff`: Updated `repository-code` to `https://github.com/pallattu/pallattu-deck`.
4. `README.md`: Updated `pallattu-export-java` repository and Javadocs links (`pallattu/pallattu-export-java`, `https://pallattu.github.io/pallattu-export-java/`) and all 6 StackBlitz starter links (`stackblitz.com/github/pallattu/pallattu-deck/tree/main/starters/...`); preserved `https://jacobpallattu.com/article/pallattu-deck`.
5. `SECURITY.md`: Updated GitHub Security Advisories link to `https://github.com/pallattu/pallattu-deck/security/advisories/new`.
6. `docs/export-architecture.md`: Updated `pallattu-export-java` link to `https://github.com/pallattu/pallattu-export-java`.
7. `docs/export-worker-guide.md`: Updated `pallattu-export-java` link to `https://github.com/pallattu/pallattu-export-java`.
8. `examples/docs-export-java-api.ts`: Updated `pallattu-export-java` repository and Javadocs URLs (`https://github.com/pallattu/pallattu-export-java`, `https://pallattu.github.io/pallattu-export-java/`).
9. `extensions/obsidian-flow/manifest.json`: Updated `authorUrl` to `https://github.com/pallattu/pallattu-deck` (preserved `author: "Jacob George"`).
10. `extensions/vscode-flow/package.json`: Updated `repository.url` and `bugs.url` to `pallattu/pallattu-deck` (preserved `homepage: "https://deck.pallattu.dev"`, `publisher: "Pallattu"`).
11. `index.html`: Updated topbar GitHub link and 3 StackBlitz links (`vanilla-ts`, `react`, `vue`) to `pallattu/pallattu-deck`.
12. All 17 workspace `packages/*/package.json` (`angular`, `charts`, `data`, `deck`, `diff`, `export`, `flow`, `forms`, `ingest`, `layout`, `query`, `react`, `schedule`, `svelte`, `table`, `transport`, `vue`): Updated `repository.url` (`git+https://github.com/pallattu/pallattu-deck.git`) and `bugs` (`https://github.com/pallattu/pallattu-deck/issues`), preserving `homepage: "https://deck.pallattu.dev"` and `author: "Jacob George"`.
13. Workspace READMEs (`packages/charts/README.md`, `packages/data/README.md`, `packages/deck/README.md`, `packages/export/README.md`, `packages/react/README.md`, `packages/table/README.md`): Updated repo blob links to `pallattu/pallattu-deck` and companion links to `pallattu/pallattu-export-java` / `https://pallattu.github.io/pallattu-export-java/`.
14. `scripts/verify-packed-consumer.mjs`: Updated npm provenance assertion (`manifest.repository.url.includes('github.com/pallattu/pallattu-deck')`).

No lockfiles (`package-lock.json`) were modified; `package-lock.json` contains no GitHub repository dependencies (only upstream npm funding URLs).

## Remaining References to `jacob-git`

- `git grep -ni 'jacob-git'` returned **0 matches** in tracked repository files.

## Validation and Test Results

All validations ran after the final edit:

| Check | Status | Verified Result |
| --- | --- | --- |
| Reference re-scan (`git grep -ni 'jacob-git'`) | **Completed** | 0 matches |
| Remote connectivity (`git ls-remote origin HEAD`) | **Completed** | Resolved `1b1fc77603f8fd2cc0b145bee3c5794983487b4c` |
| Production build (`npm run build`) | **Completed** | Built all 17 `@pallattu/*` packages (Vite + `tsc --emitDeclarationOnly` / `ngc`) with 0 errors |
| Type checking (`npm run typecheck`) | **Completed** | Passed across all 17 packages |
| Unit & integration tests (`npm test`) | **Completed** | Vitest: 160 test files passed (160), 570 tests passed (570), 0 failed |
| Packed-package consumer checks (`npm run verify:packages`) | **Completed** | All 13 packed consumer checks passed (including `repository.url` npm provenance check for all packages) |
| Static demo build (`npm run build:demo`) | **Completed** | Built `dist-demo/` (`vite build --base=./ --outDir dist-demo`) cleanly in 1.23s |
| Live URL checks (`curl -sI`) | **Completed** | HTTP `200` for `https://github.com/pallattu/pallattu-deck`, `https://deck.pallattu.dev`, `https://pallattu.github.io/pallattu-export-java/`, and `https://github.com/pallattu/pallattu-export-java` |
| Starter & Playwright E2E suites (`npm run verify:starters`, `npm run test:e2e`) | **Not run locally** | Only static link/metadata strings changed; full CI runs both on push/PR |

## Findings by Classification

### Completed
- Git `origin` remote updated to `git@github.com:pallattu/pallattu-deck.git` and verified.
- All 35 files (17 workspace `package.json` files, 6 workspace READMEs, `verify-packed-consumer.mjs`, `index.html`, `README.md`, `BACKLOG.md`, `AGENTS.md`, `CITATION.cff`, `SECURITY.md`, docs, example, and extension manifests) updated cleanly.
- Full workspace build (17 packages), typecheck (17 packages), Vitest (160 files / 570 tests), `verify:packages` (13 isolated packed-consumer checks), and `build:demo` passed.

### Manual Action Required
- **GitHub Pages custom domain & HTTPS enforcement (`deck.pallattu.dev`):** `gh api /repos/pallattu/pallattu-deck/pages` shows `cname: "deck.pallattu.dev"`, `html_url: "http://deck.pallattu.dev/"`, and `"https_enforced": false`. DNS `dig +short` shows Cloudflare proxy IPs (`104.21.8.218`, `172.67.140.71`) and no `_github-pages-challenge-pallattu.pallattu.dev` TXT record. Although `https://deck.pallattu.dev` currently returns HTTP `200`, verify in Cloudflare DNS that the CNAME record points to `pallattu.github.io` (not `jacob-git.github.io`), verify the domain `pallattu.dev` at the `pallattu` GitHub organization level, and enable **Enforce HTTPS** in repository Pages settings.
- **npm OIDC Trusted Publishing & `NPM_TOKEN` (17 `@pallattu/*` packages):** `.github/workflows/release.yml` publishes all 17 packages with `--provenance --access public` and `id-token: write`, plus `NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}` (`NPM_TOKEN` verified present on `pallattu/pallattu-deck`). If npmjs.com Trusted Publishing is configured on any of the 17 packages, update the linked repository from `jacob-git/pallattu-deck` to `pallattu/pallattu-deck` (workflow `release.yml`). Verified `@pallattu/deck@1.4.0` and `@pallattu/table@1.4.0` currently show `repository.url: git+https://github.com/jacob-git/pallattu-deck.git` on npm until the next release.
- **Organization profile & domain (`pallattu` / `https://pallattu.dev`):** `gh api /orgs/pallattu` shows `name`, `blog`, and `email` are `null`, and `https://pallattu.dev` returned HTTP `000`.

### Warning
- **Repository governance (verified via `gh api`):** `pallattu/pallattu-deck` has no branch protection on `main`, `0` rulesets, and `dependabot_security_updates`, `secret_scanning`, and `secret_scanning_push_protection` are disabled.
- **Organization security (verified via `gh api /orgs/pallattu`):** `two_factor_requirement_enabled` is `false`.
- **Pages HTTPS not enforced at GitHub origin:** `https_enforced: false` in GitHub Pages metadata (`http://deck.pallattu.dev/`).

### Blocked / Could Not Be Inspected
- **Cloudflare DNS target behind proxy & npmjs.com Trusted Publishing UI:** Because `deck.pallattu.dev` is proxied through Cloudflare, the underlying CNAME target cannot be resolved externally via `dig`. npmjs.com per-package Trusted Publishing settings also cannot be inspected locally.
- **Org Actions policies, org rulesets, and org GitHub Packages:** `gh api` returned HTTP `403`/`404` because the local `gh` token lacks `admin:org` and `read:packages` scopes.

### Not Applicable
- **Git submodules:** None present.

## Recommended Next Steps

1. Review the local diff (`git diff`) and commit with the suggested message:
   ```bash
   git add -A
   git commit -m "chore: complete post-migration cleanup for pallattu organization"
   ```
   (Verify no unwanted untracked files are staged; `.gitignore` ignores `dist-demo/`.)
2. Push to `origin main` once reviewed, which will verify `.github/workflows/ci.yml` and `.github/workflows/pages.yml` under `pallattu`.
3. In Cloudflare DNS and GitHub Pages settings for `pallattu/pallattu-deck`, confirm `deck.pallattu.dev` targets `pallattu.github.io`, verify domain ownership under `pallattu`, and enable **Enforce HTTPS**.
4. Verify npm Trusted Publishing / `NPM_TOKEN` across all 17 `@pallattu/*` packages before the next `v*` release tag.
5. Enable branch protection, Dependabot, and secret scanning push protection on `pallattu/pallattu-deck`, plus 2FA and org metadata on `pallattu`.
