-- The block "related" (src/components/Related.astro): registry entries the profile names as belonging with this one
-- without a code connection. The fixture plugin cascade.nvim names pult, the fixture app pult names cascade.nvim;
-- each page links the other with its tagline, in the modern and the TUI skin on a phone and a tablet, and the link
-- leads there in the same skin. Runs on the fixture build (app `fixtures`, scripts/serve-fixtures.mjs) until a real
-- repository asks for the block.
--   testing sheets step block-related --headed
local block = "document.querySelector('[data-block=\"related\"]')"
local fits = "document.documentElement.scrollWidth <= innerWidth"

local function page(prefix, skin)
  return {
    {
      open = "${link}" .. prefix .. "/p/cascade/",
      note = "cascade.nvim in the " .. skin .. " skin",
    },
    { wait = "!!" .. block, note = "the block related" },
    {
      expect = block
        .. ".querySelectorAll('a').length === 1 && "
        .. block
        .. ".textContent.includes('pult')",
      note = "pult, the one name of the profile",
    },
    {
      expect = block
        .. ".textContent.includes('an app whose profile puts its documentation first')",
      note = "with its tagline",
    },
    { expect = fits, note = "the page is no wider than the screen" },
    { shot = "related-" .. skin },
    { click = '[data-block="related"] a', note = "follow it" },
    {
      wait = "location.pathname.endsWith('" .. prefix .. "/apps/pult/')",
      note = "the page of pult, in the same skin",
    },
    {
      expect = block .. ".textContent.includes('cascade.nvim')",
      note = "pult names cascade.nvim in turn",
    },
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
  id = "wkd.block-related",
  title = "wkd: the block related links the entries a profile names, with their taglines, in both skins",
  task = "wkd/neue-bloecke-der-repo-seite-kernfunktion-readme-hoehepunkt",
  engine = "browser",
  app = "fixtures",
  sizes = { { cols = 375, rows = 800 }, { cols = 768, rows = 1024 } },
  steps = steps,
  judge = {
    "the related entries read as pointers to look at next, clearly apart from the code connections",
  },
}
