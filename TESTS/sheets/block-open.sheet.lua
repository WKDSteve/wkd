-- The block "open" (src/components/Open.astro): the GitHub Pages site of a repository as a link, and for a web variant
-- the clone and the step that opens it from disk. Opens the fixture plugin cascade.nvim (it has a workflow that
-- deploys Pages, its profile places the block in `order`), the fixture app pult (its profile asks for the block too,
-- but pult has no site and is no web variant), the fixture web variant testing-web (its profile asks for the block:
-- clone and step stand in it) and tasks-web (no profile: they stay in the install block) in the modern and the TUI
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
    {
      open = "${link}" .. prefix .. "/apps/testing-web/",
      note = "the web variant testing-web in the "
        .. skin
        .. " skin: its profile asks for the block",
    },
    { wait = "!!" .. block, note = "the block open" },
    {
      expect = block
        .. ".querySelector('[data-open-step]')?.textContent.includes('testing.html') === true",
      note = "the step that opens the page from disk, inside the block",
    },
    {
      expect = block .. ".querySelector('pre code')?.textContent.startsWith('git clone') === true",
      note = "the clone line, inside the block",
    },
    { expect = fits, note = "the page is no wider than the screen" },
    { shot = "open-web-" .. skin },
    {
      open = "${link}" .. prefix .. "/apps/tasks-web/",
      note = "tasks-web in the "
        .. skin
        .. " skin: no profile, the step stays in the install block",
    },
    { wait = "!!document.querySelector('[data-open-step]')", note = "the step is there" },
    { expect = "!" .. block, note = "no block open" },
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
