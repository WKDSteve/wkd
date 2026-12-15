-- Three real app pages follow their page profile (.wkd.json, src/lib/profile.ts) in the modern and the TUI skin:
-- pult (order with the diagrams, docs.first USAGE.md, docs.exclude PROCESSES.md), testing-desktop (order,
-- docs.first, docs.exclude PROCESSES.md and RELEASING.md, commits.types feat and fix) and takt (order with the docs
-- before install, docs.exclude PROCESSES.md and PHASE-*). The values below are those of the profiles on origin/main;
-- test/browser/app-profiles.browser.mjs reads the profiles themselves and checks every app page, in the CI too. Needs
-- the build with the plugin checkouts (PLUGINS_DIR).
--   testing sheets step app-profiles --headed

-- the blocks of the page in the order shown, as test/browser/app-profiles.browser.mjs reads them
local modern_blocks = "(() => { const names = { Connections: 'connections', Diagrams: 'diagrams',"
  .. " 'Get it': 'install', 'Open it': 'install', 'Use it': 'install', Status: 'install', Variants: 'variants',"
  .. " Documentation: 'docs', 'Recent commits': 'commits' }; const out = [];"
  .. " for (const e of document.querySelectorAll('article.m-plugin :is(.m-tiles, .m-shots, [data-block], h2.m-h2)')) {"
  .. " if (e.matches('h2') && e.closest('[data-block]')) continue;"
  .. " const name = e.matches('.m-tiles') ? 'tiles' : e.matches('.m-shots') ? 'shots'"
  .. " : e.dataset.block ?? names[e.textContent.trim()] ?? '?' + e.textContent.trim();"
  .. " if (out.at(-1) !== name) out.push(name); } return out; })()"
local tui_blocks = "(() => { const names = { screenshots: 'shots', connections: 'connections',"
  .. " diagrams: 'diagrams', install: 'install', open: 'install', use: 'install', variants: 'variants',"
  .. " 'docs/': 'docs', 'git log': 'commits' };"
  .. " return [...document.querySelectorAll('dl.tui-tiles, h2.tui-h2')].map((e) => e.matches('dl') ? 'tiles'"
  .. " : e.nextElementSibling?.dataset.block ?? names[e.textContent.trim()] ?? '?' + e.textContent.trim()); })()"

-- the list of a block, found by its heading: the modern section, the TUI list after it
local function list(skin, heading)
  if skin == "modern" then
    return "[...document.querySelectorAll('article.m-plugin h2.m-h2')].find((h) => h.textContent.trim() === '"
      .. heading
      .. "')?.closest('section')"
  end
  return "[...document.querySelectorAll('h2.tui-h2')].find((h) => h.textContent.trim() === '"
    .. heading
    .. "')?.nextElementSibling"
end

local function docs(skin)
  return "[...("
    .. list(skin, skin == "modern" and "Documentation" or "docs/")
    .. "?.querySelectorAll("
    .. "'a[href*=\"/blob/HEAD/docs/\"]') ?? [])].map((a) => decodeURIComponent(a.href.split('/docs/').pop()))"
end

local function types(skin)
  return "[...("
    .. list(skin, skin == "modern" and "Recent commits" or "git log")
    .. "?.querySelectorAll('.ctype[data-type]') ?? [])].map((t) => t.dataset.type)"
end

-- a JS array literal of strings
local function js_list(items)
  local s = ""
  for i = 1, #items do
    s = s .. (i > 1 and ", " or "") .. "'" .. items[i] .. "'"
  end
  return "[" .. s .. "]"
end

local fits = "document.documentElement.scrollWidth <= innerWidth"

local function page(skin, app)
  local path = (skin == "tui" and "/tui" or "") .. "/apps/" .. app.name .. "/"
  local blocks = skin == "modern" and modern_blocks or tui_blocks
  local steps = {
    {
      open = "${link}" .. path,
      note = "the page of " .. app.name .. " in the " .. skin .. " skin",
    },
    { wait = "document.querySelectorAll('h2').length > 0", note = "its blocks" },
    {
      -- a block the page has nothing for is left out (takt has no screenshots; the TUI skin has no install block
      -- without an install command), so the blocks of order that the page shows open it, at least two of them
      expect = "((s) => { const o = "
        .. js_list(app.order)
        .. ".filter((b) => s.includes(b));"
        .. " return o.length >= 2 && JSON.stringify(s.slice(0, o.length)) === JSON.stringify(o); })("
        .. blocks
        .. ")",
      note = "the blocks of order that the page shows open it in that order: "
        .. js_list(app.order),
    },
    {
      expect = "!" .. blocks .. ".some((b) => b.startsWith('?'))",
      note = "every block is known",
    },
    {
      expect = docs(skin)
        .. ".length > 0 && !"
        .. docs(skin)
        .. ".some((f) => "
        .. app.excluded
        .. ")",
      note = "the docs list links no file of docs.exclude",
    },
  }
  if app.first then
    steps[#steps + 1] = {
      expect = docs(skin) .. "[0] === '" .. app.first .. "'",
      note = "docs.first leads the docs list: " .. app.first,
    }
  end
  if app.types then
    local allowed = js_list(app.types)
    steps[#steps + 1] = {
      expect = types(skin)
        .. ".length > 0 && "
        .. types(skin)
        .. ".every((t) => "
        .. allowed
        .. ".includes(t))",
      note = "the recent commits are only of commits.types",
    }
  end
  steps[#steps + 1] = { expect = fits, note = "the page is no wider than the screen" }
  steps[#steps + 1] = { shot = app.name .. "-" .. skin }
  return steps
end

local apps = {
  {
    name = "pult",
    order = { "shots", "tiles", "install", "diagrams" },
    excluded = "f === 'PROCESSES.md'",
    first = "USAGE.md",
  },
  {
    name = "testing-desktop",
    order = { "shots", "tiles", "install" },
    excluded = "f === 'PROCESSES.md' || f === 'RELEASING.md'",
    first = "USAGE.md",
    types = { "feat", "fix" },
  },
  {
    name = "takt",
    order = { "shots", "tiles", "docs", "install" },
    excluded = "f === 'PROCESSES.md' || f.startsWith('PHASE-')",
  },
}

-- plain index loops: a sheet uses no globals (no ipairs, next or table)
local steps = {}
local function add(items)
  for i = 1, #items do
    steps[#steps + 1] = items[i]
  end
end
for i = 1, #apps do
  add(page("modern", apps[i]))
  add(page("tui", apps[i]))
end

return {
  id = "wkd.app-profiles",
  title = "wkd: three real app pages follow their page profile in both skins (blocks, docs, commits)",
  task = "wkd/testblatt-die-echten-app-seiten-folgen-ihrem-seitenprofil",
  engine = "browser",
  app = "site",
  sizes = { { cols = 375, rows = 800 }, { cols = 1280, rows = 900 } },
  steps = steps,
  judge = {
    "the blocks the profile places first (screenshots, tiles, then how to get the app) open the page below its head",
  },
}
