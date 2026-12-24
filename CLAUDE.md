# wkd

The website of the workshop (Astro 7, TypeScript, Biome), published to GitHub Pages under `/wkd/`. Read
[README.md](README.md) first: two skins (`modern`, `tui`) over one content layer, the areas and addresses, and how
content is read from the sibling repositories at build time. Nothing about a plugin or an app is written twice.

## Before you change something

- Every page exists in both skins (`test/nav.test.ts`); an address that is linked from outside stays (`MOVED` in
  `src/lib/nav.ts`, checked after every build by `src/integrations/routes.ts`).
- Content comes from the repositories (README, docs, git); do not copy it into this repo.

## Checks

`pnpm verify` (= `pnpm lint && pnpm lint:legacy && pnpm check && pnpm test && pnpm build && pnpm budget`; the size budgets of `dist/` are in `budgets.json`), then `pnpm test:browser` against the built
`dist/`. The test sheets in `TESTS/sheets` run with testing.nvim (`.testing.lua`, engine `browser`). CI:
`.github/workflows/deploy.yml`.

A commit is checked by testing.nvim in a worktree of its own (`ci` section of `.testing.lua`, one step per script of
`package.json`): `ci commit <sha> --quick --profile=quick` after each commit (install, lint, unit tests; in WSL2 by
itself), `ci commit HEAD --base=origin/main --wsl` once before a push (the profile `full`: `pnpm verify` and
`pnpm test:browser`). WSL2 needs `node` and `pnpm` on its PATH (`~/.local/bin`) and has no Chrome: the
step `browser` is skipped there, and the build takes its plugin pages from the checkouts `ci.reads` of `.testing.lua` names
(a new repository with a page goes in there; a check that misses one says `undeclared read`), so `pnpm test:browser` (with
`PLUGINS_DIR`) or `ci commit HEAD --base=origin/main --no-wsl` stays the browser check before a push. On Windows the
build reads `PLUGINS_DIR`, else `REPOS_DIR`.

`pnpm lhci` (after `pnpm build`, about 5 minutes): Lighthouse CI over `dist/`, one page per kind in both skins, three runs,
median; budgets in `lighthouserc.cjs` (LCP <= 2.5 s, CLS <= 0.1 and a page weight <= 258050 bytes are errors, TBT <= 300 ms a warning); reports go to
`.lighthouseci/` (no service, no token). Chrome: `$CHROME_PATH` or the one `test/browser/chrome.mjs` finds. In CI the step is
informative and uploads the reports as an artifact. Without the plugin checkouts only the pages the build has are measured.

## Web platform

- Browser Support: Baseline Widely available (`.mwgrc`, `browserslist` in `package.json`). Newer features only behind
  feature detection with a fallback; polyfills where browsers still in use need them (rather one too many), run only after the check: dynamic `import()`, or bundled in a `file://` page. The site must also work without script.
- Before writing or changing HTML, CSS or client-side JS, use the `modern-web-guidance` skill (`search` → `retrieve` →
  verify). Not for build config, CI or the content loaders.
- `pnpm lint:css` (Biome `useBaseline`, an override for `**/*.css` in `biome.json`, part of `pnpm lint` and a CI gate):
  every CSS feature is Baseline at the target of `.mwgrc`, or stands behind `@supports`, or is an exception. The
  exceptions and their reasons are in the head of `test/baseline.test.ts`, which also checks each fallback (the
  `-webkit-` prefix right before, `ui-monospace` never last) and runs a probe. `light-dark()` and `subgrid` are there
  only because the Baseline data of Biome 2.5 is older; the test turns red when Biome is lifted, and then they go.
  A new feature outside the target: `@supports` with the fallback outside it, not a new exception.
- `pnpm lint:legacy` (part of `pnpm verify` and a CI gate): the legacy scan of the pinned scanner (exact devDependency)
  finds nothing beyond `lint/legacy-scan.baseline.json`. A new finding is fixed, or goes there with its reason; a new
  version of the scanner renews the file in the same commit.
  Known false positive (decided 2026-11-21): `checkbox` in `src/styles/tui.css`. It is not a
  checkbox with `opacity: 0` but the radio filters of the TUI pills (`CategoryFilter`, `AreaFilter`): their inputs are
  visually hidden (`.visually-hidden`), stay keyboard-operable and work without script, which is the `dropWhen` case of
  the guide; the `[ ]` brackets of the labels switch with `opacity`. Check each other finding against `keepWhen`/`dropWhen`.
- `.claude/settings.json` turns the tool's telemetry off and allows only `npx -y modern-web-guidance@latest *`.
- Rules: the maintainer's ruleset for the web platform (private, so not named or cited here by id).

## Security headers

GitHub Pages sends no custom headers, so the policy lives in `<meta>` tags, which Astro writes and `src/integrations/head.ts`
moves to the top of every `<head>` (right after `<meta charset>`, then the referrer policy). Known and accepted: the
Mozilla HTTP Observatory fails `X-Content-Type-Options` and `X-Frame-Options` (note B, 75 points, 21.11.2026), because
both exist only as HTTP headers (`frame-ancestors` does not work in a `<meta>` either). The CSP carries
`require-trusted-types-for 'script'`; the `default` policy in `src/scripts/trusted-types.ts` lets only same-origin
script URLs through (the Pagefind worker, the audio worklet), and the search excerpt goes through its own escaping
policy (`src/scripts/search.ts`). A new script sink that takes a string (`innerHTML`, `eval`, a foreign `Worker` URL) is
refused by the browser; `test:browser` fails on it.
- Git: in a cloud session (`CLAUDE_CODE_REMOTE` is set) never push to `main`, only to your own `claude/…` branch; a local session lands it by rebase and the device key re-signs it (`GIT-09`). "Push to main" (`GIT-01`) applies locally only.
