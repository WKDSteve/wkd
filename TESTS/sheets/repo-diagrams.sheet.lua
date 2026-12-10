-- The diagrams of a repository page (the `diagrams` block of a `.wkd.json`, src/components/Diagrams.astro and
-- TuiDiagrams.astro) on the real build: tasks-desktop and pult, two apps, and testing.nvim, a plugin, each in the
-- modern and the TUI skin, on a phone and a tablet. Each figure has a picture with a text alternative, the TUI skin
-- also the drawing as text; the cleaned SVG carries no style, no <style> and no handler; the page fits the screen.
-- Needs the build with the plugin checkouts (PLUGINS_DIR); test/browser/profile.browser.mjs checks the same on
-- fixtures.
--   testing sheets step repo-diagrams --headed
local figs = "[...document.querySelectorAll('figure[data-diagram]')]"
-- the text an element announces through aria-labelledby (every id it names, joined)
local named = "((e) => !!e && (e.getAttribute('aria-labelledby') || '').split(' ')"
  .. ".map((id) => document.getElementById(id)?.textContent.trim() || '').join(' ').trim().length > 0)"
local has_figure = figs .. ".length > 0"
local svg_named = figs
  .. ".every((f) => { const s = f.querySelector('svg'); return !!s"
  .. " && s.getAttribute('role') === 'img' && "
  .. named
  .. "(s); })"
local text_named = figs .. ".every((f) => " .. named .. "(f.querySelector('pre[role=\"img\"]')))"
local clean = figs
  .. ".every((f) => { const s = f.querySelector('svg');"
  .. " return [s, ...s.querySelectorAll('*')].every((e) => !e.hasAttribute('style') && e.localName !== 'style'"
  .. " && !e.getAttributeNames().some((a) => a.startsWith('on'))); })"
local fits = "document.documentElement.scrollWidth <= innerWidth"
-- the least size of a target here (tokens.css: 24px for a pointer, 44px on a touch screen), rounded like the
-- touch test of test/browser/site.browser.mjs
local target =
  "parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--target-size'))"
local toggles_sized = "[...document.querySelectorAll('figure[data-diagram] summary')].every((s) => "
  .. "Math.round(s.getBoundingClientRect().height) >= "
  .. target
  .. ")"
-- a docs link of a short name (CI.md) is as wide as a target, not only as tall
local docs_sized = "[...document.querySelectorAll('.tui-list li > a:only-child')].every((a) => { "
  .. "const r = a.getBoundingClientRect(); return Math.round(r.width) >= "
  .. target
  .. " && Math.round(r.height) >= "
  .. target
  .. "; })"

local function modern(path, name)
  return {
    { open = "${link}" .. path, note = "the page of " .. name .. " in the modern skin" },
    { wait = has_figure, note = "its diagram" },
    { expect = svg_named, note = "the picture is an image with a text alternative" },
    { expect = clean, note = "no style, no <style>, no on… handler in the SVG" },
    { expect = toggles_sized, note = "the toggle As text is at least as tall as a target" },
    { expect = fits, note = "the page is no wider than the screen" },
    { shot = name .. "-modern" },
  }
end

local function tui(path, name)
  return {
    { open = "${link}/tui" .. path, note = "the page of " .. name .. " in the TUI skin" },
    { wait = has_figure, note = "its diagram" },
    { expect = svg_named, note = "the picture is an image with a text alternative" },
    { expect = text_named, note = "the drawing as text has its text alternative too" },
    { expect = clean, note = "no style, no <style>, no on… handler in the SVG" },
    { expect = toggles_sized, note = "the toggle [picture] is at least as tall as a target" },
    {
      expect = docs_sized,
      note = "every docs link, a short name too, is at least a target wide and tall",
    },
    { expect = fits, note = "the page is no wider than the screen" },
    { shot = name .. "-tui" },
  }
end

local pages = {
  { "/apps/tasks-desktop/", "tasks-desktop" },
  { "/p/testing/", "testing" },
  { "/apps/pult/", "pult" },
}
-- plain index loops: a sheet uses no globals (no ipairs, next or table)
local steps = {}
local function add(list)
  for i = 1, #list do
    steps[#steps + 1] = list[i]
  end
end
for i = 1, #pages do
  add(modern(pages[i][1], pages[i][2]))
  add(tui(pages[i][1], pages[i][2]))
end

return {
  id = "wkd.repo-diagrams",
  title = "wkd: the diagrams of three repository pages show with a text alternative and a clean SVG in both skins",
  task = "wkd/testblatt-diagramme-auf-den-echten-repo-seiten",
  engine = "browser",
  app = "site",
  sizes = { { cols = 375, rows = 800 }, { cols = 768, rows = 1024 } },
  steps = steps,
  judge = {
    "the diagram reads at the width of the screen: boxes and arrows are not cut off, the labels fit their boxes",
    "in the TUI skin the drawing as text lines up: corners and edges of the boxes meet",
  },
}
