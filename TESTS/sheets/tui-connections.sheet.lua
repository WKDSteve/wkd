-- The connections and combos of a repository page in the TUI skin (src/components/TuiConnections.astro), on the real
-- build: ui.nvim, which has both, and pult, an app, on a phone and a tablet. Each line wraps inside the screen; the
-- names lead to the TUI pages of the neighbours. Needs the build with the plugin checkouts (PLUGINS_DIR); without
-- script the same is checked by test/browser/site.browser.mjs.
--   testing sheets step tui-connections --headed
local fits = "document.documentElement.scrollWidth <= innerWidth"
local inside = "[...document.querySelectorAll('[data-tui-conns] li, .tui-combos li')].every((l) => {"
  .. " const r = l.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.height > 0; })"
local heads = "[...document.querySelectorAll('.tui-h2')].map((h) => h.textContent.trim())"
-- every neighbour on this site is linked to its page in the TUI skin
local tui_links = "[...document.querySelectorAll('[data-tui-conns] [data-conn] > a:first-child')]"
  .. ".map((a) => new URL(a.href).pathname).filter((p) => p.startsWith('/wkd/'))"
  .. ".every((p) => p.startsWith('/wkd/tui/'))"

return {
  id = "wkd.tui-connections",
  title = "wkd: the TUI page of a plugin and an app shows its connections and combos and fits a phone and a tablet",
  task = "wkd/tui-skin-connections-und-combos-auf-der-repo-seite",
  engine = "browser",
  app = "site",
  sizes = { { cols = 375, rows = 800 }, { cols = 768, rows = 1024 } },
  steps = {
    { open = "${link}/tui/p/ui/", note = "the TUI page of ui.nvim" },
    { wait = "!!document.querySelector('[data-tui-conns]')", note = "its connections" },
    { expect = heads .. ".includes('connections')" },
    { expect = heads .. ".includes('combos')", note = "and its combos" },
    {
      expect = "document.querySelectorAll('[data-tui-conns] [data-conn]').length > 3",
      note = "the plugins it uses and that use it, one line each",
    },
    { expect = tui_links, note = "a name leads to the TUI page of the neighbour" },
    { expect = inside, note = "every line wraps inside the screen" },
    { expect = fits, note = "the page is no wider than the screen" },
    { shot = "ui-tui" },

    { open = "${link}/tui/apps/pult/", note = "an app: connections, no combos" },
    { wait = "!!document.querySelector('[data-tui-conns]')" },
    { expect = "!" .. heads .. ".includes('combos')" },
    { expect = inside },
    { expect = fits },
    { shot = "pult-tui" },
  },
  judge = {
    "uses and used by read as two short lists under one heading, each line a name, what it does here, [repo]",
    "a wrapped line keeps its text under the first word, not under the bullet",
    "a combo shows its name, its blurb and the other members, separated by commas without a space before",
  },
}
