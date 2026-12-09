-- The block "commands" of a plugin page (src/components/Commands.astro): every Ex command of the vimdoc with its usage
-- and first sentence, each linked to its place in :help. Opens the fixture plugin cascade.nvim (its profile places
-- the block in `order`) in the modern and the TUI skin on a phone and a tablet and follows the second link. Runs on
-- the fixture build (app `fixtures`, scripts/serve-fixtures.mjs) until a real repository asks for the block.
--   testing sheets step block-commands --headed
local block = "document.querySelector('[data-block=\"commands\"]')"
local terms =
  "[...document.querySelectorAll('[data-block=\"commands\"] dt')].map((d) => d.textContent.trim())"
local fits = "document.documentElement.scrollWidth <= innerWidth"

local function page(prefix, skin)
  return {
    {
      open = "${link}" .. prefix .. "/p/cascade/",
      note = "cascade.nvim in the " .. skin .. " skin",
    },
    { wait = "!!" .. block, note = "the block commands" },
    {
      expect = "JSON.stringify("
        .. terms
        .. ") === JSON.stringify([':Cascade {action} [args]', ':Cascade run [file]'])",
      note = "both commands of the vimdoc, in its order",
    },
    {
      expect = block .. ".textContent.includes('Runs the whole cascade over')",
      note = "the sentence of the subcommand",
    },
    { expect = fits, note = "the page is no wider than the screen" },
    { shot = "commands-" .. skin },
    { click = '[data-block="commands"] div:nth-child(2) dt a', note = "follow :Cascade run" },
    { wait = "location.hash === '#%3ACascade-run'", note = "the help page, at the subcommand" },
    { expect = "!!document.getElementById(':Cascade-run')", note = "the anchor is there" },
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
  id = "wkd.block-commands",
  title = "wkd: the block commands lists the commands of a plugin's vimdoc, each linked to :help, in both skins",
  task = "wkd/neue-bloecke-der-repo-seite-kernfunktion-readme-hoehepunkt",
  engine = "browser",
  app = "fixtures",
  sizes = { { cols = 375, rows = 800 }, { cols = 768, rows = 1024 } },
  steps = steps,
  judge = {
    "each command and its sentence read as one entry; a long usage wraps instead of running off the screen",
  },
}
