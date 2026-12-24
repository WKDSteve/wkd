-- .testing.lua -- what the test sheets of this repository run against (testing.nvim, docs/SHEETS.md there).
-- The sheets in TESTS/sheets only name the app; how it starts is here, under testing.nvim's trust gate.
-- wkd has no Lua spec: `testing sheets run --all --engine browser` runs the sheets, after `pnpm build`.
--
-- `ci`: the pipeline of `testing ci` / `testing ci commit` (testing.nvim docs/CI.md, "Native apps") as process steps,
-- one per script of package.json, so a commit is checked in a worktree of its own and never in the checkout other
-- sessions work in. There is no Lua suite, so `--quick` selects nothing and runs every step of the profile it gets:
-- `quick` (install, lint, the unit tests) is the profile for each commit (`ci commit <sha> --quick --profile=quick`),
-- `full` (the default, what `pnpm verify` and `pnpm test:browser` check) the one before a push.
--
-- The build reads the plugin checkouts from PLUGINS_DIR (default: the parent of the checkout, which in a snapshot is
-- the snapshot folder). Here it is PLUGINS_DIR or REPOS_DIR of the environment that starts the run; without either a
-- folder that does not exist, so the build has only the pages of this repository. A check in WSL2 gets a REPOS_DIR of
-- its own that holds only what `ci.reads` names (below): a repository missing there is missing in the build, and the
-- check says so (`WARNING undeclared read`). The browser checks need a Chrome, which WSL2 has not: `browser` runs on
-- Windows only (`--no-wsl`, or the browser job of the hosted CI); in WSL2 it is skipped and the run stays complete.
-- On Windows pnpm is a shell script libuv cannot spawn: the step starts pnpm.cmd.
local windows = package.config:sub(1, 1) == "\\"
local pnpm = windows and "pnpm.cmd" or "pnpm"
local plugins = os.getenv("PLUGINS_DIR") or os.getenv("REPOS_DIR") or "${root}/.no-plugins"
local env = { PLUGINS_DIR = plugins }

return {
  ci = {
    -- the checkouts below REPOS_DIR the build takes its pages from: a check in WSL2 copies these and no others
    -- stylua: ignore
    reads = {
      "ai-desktop", "ai.nvim", "appkit", "buffer-ctx.nvim", "cascade.nvim", "cmdlog.nvim",
      "color_my_ascii.nvim", "dap.nvim", "data.nvim", "debugging.nvim", "diff.nvim", "docmap-desktop",
      "docmap.nvim", "emojis.nvim", "fileops.nvim", "filetree.nvim", "github_stats.nvim", "gitsuite.nvim",
      "gopath.nvim", "hover.nvim", "hub-desktop", "images.nvim", "insights.nvim", "language.nvim", "lsp.nvim",
      "markdown.nvim", "mdview.nvim", "media.nvim", "open.nvim", "openinnvim", "pdfport.nvim", "pickers.nvim",
      "pult", "recommender.nvim", "replacer.nvim", "reposcope.nvim", "rules-desktop", "rules.nvim",
      "runtime-analysis.nvim", "sandbox.nvim", "sessions.nvim", "spotlight.nvim", "streamtap", "takt", "tasks-desktop",
      "tasks-mobile", "tasks-web", "tasks.nvim", "terminal.nvim", "testing-desktop", "testing-web", "ui.nvim",
    },
    default = "full",
    profiles = {
      quick = { "install", "lint", "lint-legacy", "unit" },
      full = { "quick", "check", "build", "budget", "dist-words", "browser" },
    },
    steps = {
      install = {
        run = { pnpm, "install", "--frozen-lockfile", "--prefer-offline" },
        timeout = "10m",
      },
      lint = { run = { pnpm, "lint" }, timeout = "5m" },
      -- no legacy web pattern beyond lint/legacy-scan.baseline.json (modern-web-guidance)
      ["lint-legacy"] = { run = { pnpm, "lint:legacy" }, timeout = "5m" },
      unit = { run = { pnpm, "test" }, timeout = "10m" },
      check = { run = { pnpm, "check" }, timeout = "10m" },
      build = { run = { pnpm, "build" }, env = env, timeout = "20m" },
      budget = { run = { pnpm, "budget" }, timeout = "5m" },
      ["dist-words"] = { run = { pnpm, "dist-words" }, timeout = "5m" },
      browser = {
        run = { pnpm, "test:browser" },
        -- no Chrome is a failure here, not a skipped suite (as in the CI)
        env = { PLUGINS_DIR = plugins, WKD_BROWSER_REQUIRED = "1" },
        timeout = "20m",
        when = { os = { "windows" } },
      },
    },
  },
  sheets = {
    -- the Chrome of the machine, as test/browser/ uses it; playwright-core at a fixed version from tools/sheets
    browser = { playwright_dir = "tools/sheets", channel = "chrome" },
    apps = {
      -- The built site under /wkd, as GitHub Pages serves it. No build step here: the sheets check the
      -- dist/ that `pnpm build` wrote, like `pnpm test:browser`, and the server refuses to start without one.
      site = {
        run = { "node", "scripts/serve-dist.mjs" },
        ready = { stdout = "^http", as = "link" },
      },
      -- the site built from the fixture repositories of the page profile (blocks no real repository asks for yet)
      fixtures = {
        run = { "node", "scripts/serve-fixtures.mjs" },
        -- it builds first (about half a minute), then serves
        ready = { stdout = "^http", as = "link", timeout_ms = 180000 },
      },
    },
  },
}
