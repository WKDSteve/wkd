-- The order of a plugin page without a profile (DEFAULT_ORDER in src/lib/profile.ts) and the docs list of a plugin
-- without a docs section (PLUGIN_DOCS), on the real build: hover.nvim has no .wkd.json, testing.nvim has one with a
-- docs section of its own. Both skins, a phone and a tablet. Needs the build with the plugin checkouts (PLUGINS_DIR).
--   testing sheets step repo-plugin-order --headed
local fits = "document.documentElement.scrollWidth <= innerWidth"
-- The headings of the blocks in page order; each block opens with one.
local function before(sel, a, b)
  return (
    "(() => { const h = [...document.querySelectorAll(%q)].map((e) => e.textContent.trim());"
    .. " const i = h.indexOf(%q), j = h.indexOf(%q); return i >= 0 && j >= 0 && i < j; })()"
  ):format(sel, a, b)
end
-- The files of the docs list, in order: the links that point into docs/ of the repository.
local docs = "[...document.querySelectorAll('a[href*=\"/blob/HEAD/docs/\"]')]"
  .. ".map((a) => decodeURIComponent(a.getAttribute('href').split('/docs/')[1]))"
-- `want` is a JavaScript array of file names; the sheet sandbox has no ipairs or table, so the list stays a literal.
local function first_docs(want)
  return ("((w) => JSON.stringify(%s.slice(0, w.length)) === JSON.stringify(w))(%s)"):format(
    docs,
    want
  )
end
local without = function(name)
  return ("!%s.includes(%q)"):format(docs, name)
end

return {
  id = "wkd.repo-plugin-order",
  title = "wkd: a plugin page shows install and docs before its connections, its docs list starts with the way in",
  task = "wkd/seitenprofile-der-neovim-plugins-schreiben",
  engine = "browser",
  app = "site",
  sizes = { { cols = 375, rows = 800 }, { cols = 768, rows = 1024 } },
  steps = {
    { open = "${link}/p/hover/", note = "hover.nvim: a plugin without a profile" },
    { wait = "!!document.querySelector('.m-h2')" },
    {
      expect = before(".m-h2", "Install", "Connections"),
      note = "install comes before the connections",
    },
    { expect = before(".m-h2", "Documentation", "Connections"), note = "so do the docs" },
    {
      expect = before(".m-h2", "Connections", "Recent commits"),
      note = "the recent commits close the page",
    },
    {
      expect = first_docs('["quickstart.md", "what-you-get.md"]'),
      note = "the docs list starts with the way in",
    },
    { expect = without("BINDINGS.md"), note = "the files for contributors are left out" },
    { expect = without("CONTRIBUTING.md") },
    { expect = fits, note = "the page is no wider than the screen" },
    { shot = "hover-modern" },

    { open = "${link}/tui/p/hover/", note = "the same page in the TUI skin" },
    { wait = "!!document.querySelector('.tui-h2')" },
    { expect = before(".tui-h2", "install", "connections") },
    { expect = before(".tui-h2", "docs/", "connections") },
    { expect = before(".tui-h2", "connections", "git log") },
    { expect = first_docs('["quickstart.md", "what-you-get.md"]') },
    { expect = without("BINDINGS.md") },
    { expect = fits },
    { shot = "hover-tui" },

    {
      open = "${link}/p/testing/",
      note = "testing.nvim: its own docs section replaces the default",
    },
    { wait = "!!document.querySelector('.m-h2')" },
    { expect = first_docs('["CI.md", "CLI.md", "CONFIG.md"]'), note = "the profile's way in" },
    { expect = without("BINDINGS.md"), note = "left out by the profile itself" },
    { expect = fits },
    { shot = "testing-modern" },
  },
  judge = {
    "under the pictures the page reads: install and documentation side by side, then the connections",
    "the recent commits and the combos stand at the end, above the banner",
    "the documentation list starts with quickstart.md and lists no BINDINGS.md or CONTRIBUTING.md",
  },
}
