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
-- the snapshot folder). Here it is PLUGINS_DIR or REPOS_DIR of the environment that starts the run; without either
-- (a check in WSL2, which gets neither) a folder that does not exist, so the build has only the pages of this
-- repository, the same at the commit and at its base. The browser checks need those plugin pages and a Chrome, which
-- WSL2 has neither of: `browser` runs on Windows only (`--no-wsl`, or the browser job of the hosted CI); in WSL2 it is
-- skipped and the run stays complete. On Windows pnpm is a shell script libuv cannot spawn: the step starts pnpm.cmd.
local windows = package.config:sub(1, 1) == "\\"
local pnpm = windows and "pnpm.cmd" or "pnpm"
local plugins = os.getenv("PLUGINS_DIR") or os.getenv("REPOS_DIR") or "${root}/.no-plugins"
local env = { PLUGINS_DIR = plugins }

return {
  ci = {
    default = "full",
    profiles = {
      quick = { "install", "lint", "unit" },
      full = { "quick", "check", "build", "budget", "dist-words", "browser" },
    },
    steps = {
      install = {
        run = { pnpm, "install", "--frozen-lockfile", "--prefer-offline" },
        timeout = "10m",
      },
      lint = { run = { pnpm, "lint" }, timeout = "5m" },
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
