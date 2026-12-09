-- The block "open" (src/components/Open.astro): the GitHub Pages site of a repository as a link. Opens the fixture
-- plugin cascade.nvim (it has a workflow that deploys Pages, its profile places the block in `order`) and the fixture
-- app pult (its profile asks for the block too, but pult has no site and is no web variant) in the modern and the TUI
-- skin on a phone and a tablet. Runs on the fixture build (app `fixtures`, scripts/serve-fixtures.mjs) until a real
-- repository asks for the block.
--   testing sheets step block-open --headed
local block = "document.querySelector('[data-block=\"open\"]')"
local fits = "document.documentElement.scrollWidth <= innerWidth"

local function page(prefix, skin)
  return {
    {
      open = "${link}" .. prefix .. "/p/cascade/",
      note = "cascade.nvim in the " .. skin .. " skin",
    },
    { wait = "!!" .. block, note = "the block open" },
    {
      expect = block .. ".querySelector('a').href === 'https://wkdsteve.github.io/cascade.nvim/'",
      note = "the link to its site",
    },
    { expect = fits, note = "the page is no wider than the screen" },
    { shot = "open-" .. skin },
    {
      open = "${link}" .. prefix .. "/apps/pult/",
      note = "pult in the " .. skin .. " skin: no site to open",
    },
    { wait = "!!document.querySelector('[data-block=\"excerpt\"]')", note = "the page is there" },
    { expect = "!" .. block, note = "a block with nothing to open is left out" },
  }
end

local steps = {}
local function add(list)
  for i = 1, #list do
    steps[#steps + 1] = list[i]
  end
end
add(page("", "modern"))
add(page("/tui", "tui"))

return {
  id = "wkd.block-open",
  title = "wkd: the block open links the GitHub Pages site and is left out without one, in both skins",
  task = "wkd/neue-bloecke-der-repo-seite-kernfunktion-readme-hoehepunkt",
  engine = "browser",
  app = "fixtures",
  sizes = { { cols = 375, rows = 800 }, { cols = 768, rows = 1024 } },
  steps = steps,
  judge = {
    "the way to the site reads as the thing to click, not as one link among many",
  },
}
