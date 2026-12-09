-- The block "excerpt" (src/components/Excerpt.astro): a README section the profile names, shown as text. Opens the
-- fixture plugin cascade.nvim (section "Why a cascade", with bold text, a link, an <img onerror> line, a list and a
-- long code line) and the fixture app pult (section "Legal note") in the modern and the TUI skin on a phone and a
-- tablet. Nothing of the README's markup reaches the page, the section ends at the next heading, and the long code
-- line scrolls in its own box, which a keyboard reaches. Runs on the fixture build (app `fixtures`,
-- scripts/serve-fixtures.mjs) until a real repository asks for the block.
--   testing sheets step block-excerpt --headed
local block = "document.querySelector('[data-block=\"excerpt\"]')"
local fits = "document.documentElement.scrollWidth <= innerWidth"
local no_markup = block
  .. ".querySelectorAll('img, script, strong, b, [onerror], [style]').length === 0"

local function cascade(prefix, skin)
  return {
    {
      open = "${link}" .. prefix .. "/p/cascade/",
      note = "cascade.nvim in the " .. skin .. " skin",
    },
    { wait = "!!" .. block, note = "the block excerpt" },
    {
      expect = block .. ".textContent.includes('Each step hands its result to the next')",
      note = "the text of the section",
    },
    { expect = no_markup, note = "no image, script, bold or handler of the README on the page" },
    {
      expect = "!" .. block .. ".textContent.includes('Not part of the excerpt')",
      note = "the section ends at the next heading",
    },
    {
      expect = block .. ".querySelector('pre').tabIndex === 0",
      note = "the code block is a stop of the keyboard",
    },
    { expect = fits, note = "the long code line widens no page" },
    { shot = "excerpt-cascade-" .. skin },
  }
end

local function pult(prefix, skin)
  return {
    {
      open = "${link}" .. prefix .. "/apps/pult/",
      note = "pult in the " .. skin .. " skin",
    },
    { wait = "!!" .. block, note = "the block excerpt of an app" },
    {
      expect = block .. ".textContent.includes('The fixture plays no sound of its own')",
      note = "the section Legal note",
    },
    { expect = fits, note = "the page is no wider than the screen" },
  }
end

local steps = {}
local function add(list)
  for i = 1, #list do
    steps[#steps + 1] = list[i]
  end
end
add(cascade("", "modern"))
add(cascade("/tui", "tui"))
add(pult("", "modern"))
add(pult("/tui", "tui"))

return {
  id = "wkd.block-excerpt",
  title = "wkd: the block excerpt shows a README section as plain text, short and inside the screen, in both skins",
  task = "wkd/neue-bloecke-der-repo-seite-kernfunktion-readme-hoehepunkt",
  engine = "browser",
  app = "fixtures",
  sizes = { { cols = 375, rows = 800 }, { cols = 768, rows = 1024 } },
  steps = steps,
  judge = {
    "the section reads like the README: paragraphs, a list, code; the link to the README is easy to find",
  },
}
