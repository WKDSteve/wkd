-- The block "core" of a plugin page (src/components/Core.astro): the one command of the plugin, read from its vimdoc,
-- with its sentence and a link to its place in :help. Opens the fixture plugin cascade.nvim (its profile names
-- `"core": { "command": ":Cascade" }`) in the modern and the TUI skin on a phone and a tablet, follows the link and
-- checks that the help page has the anchor. Runs on the fixture build (app `fixtures`, scripts/serve-fixtures.mjs)
-- until a real repository asks for the block.
--   testing sheets step block-core --headed
local block = "document.querySelector('[data-block=\"core\"]')"
local fits = "document.documentElement.scrollWidth <= innerWidth"
local inside = "((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; })("
  .. block
  .. ")"

local function page(prefix, skin)
  return {
    {
      open = "${link}" .. prefix .. "/p/cascade/",
      note = "cascade.nvim in the " .. skin .. " skin",
    },
    { wait = "!!" .. block, note = "the block core" },
    {
      expect = block .. ".textContent.includes(':Cascade {action} [args]')",
      note = "the usage of the command",
    },
    {
      expect = block .. ".textContent.includes('Runs one step of the cascade')",
      note = "its sentence from the vimdoc",
    },
    {
      expect = block .. ".querySelector('code').textContent === ':Cascade {action} [args]'",
      note = "the usage is code",
    },
    { expect = inside, note = "the block stays inside the screen" },
    { expect = fits, note = "the page is no wider than the screen" },
    { shot = "core-" .. skin },
    { click = '[data-block="core"] a[href*="help"]', note = "follow :help :Cascade" },
    { wait = "location.hash === '#%3ACascade'", note = "the help page, at the command" },
    { expect = "!!document.getElementById(':Cascade')", note = "the anchor is there" },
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
  id = "wkd.block-core",
  title = "wkd: the block core shows the command of a plugin with its sentence and links its :help, in both skins",
  task = "wkd/neue-bloecke-der-repo-seite-kernfunktion-readme-hoehepunkt",
  engine = "browser",
  app = "fixtures",
  sizes = { { cols = 375, rows = 800 }, { cols = 768, rows = 1024 } },
  steps = steps,
  judge = {
    "the command stands out as the one thing to remember about the plugin, and its sentence reads as a sentence",
  },
}
