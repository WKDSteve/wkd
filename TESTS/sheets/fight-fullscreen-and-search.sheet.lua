-- The fullscreen button of the arena and the search field next to a running match. Fullscreen: the arena becomes
-- the fullscreen element, the button says how to leave, and the touch buttons and the key legend stay inside the
-- window (the review found them pushed off the bottom once; the sizes are a desktop and a phone held sideways, the
-- tightest one). Search: keys typed into the field while a match runs land in the field (P does not pause, Space is
-- no attack, the clock runs on), and after Esc has ended the match they start nothing on the fighter cards.
-- Whether the fighter stands still meanwhile is checked by fight-controls (it reads the state of the match).
--   testing sheets step fight-fullscreen-and-search --headed
local q = "document.querySelector"
local hidden = function(sel)
  return q .. ("(%q).hidden"):format(sel)
end
local shown = function(sel)
  return "!" .. hidden(sel)
end
local text = function(sel)
  return q .. ("(%q).textContent.trim()"):format(sel)
end
local running = shown("[data-fight-arena]")
  .. " && "
  .. hidden("[data-fight-result]")
  .. " && "
  .. hidden("[data-fight-paused]")
local timer = "Number(" .. text("[data-fight-timer]") .. ")"
local field = q .. "('#search-q')"
-- the element lies entirely inside the window
local inside = function(sel)
  return ("(() => { const r = %s(%q).getBoundingClientRect(); return r.height > 0 && r.top >= 0"):format(
    q,
    sel
  ) .. " && r.left >= 0 && r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5; })()"
end

return {
  id = "wkd.fight-fullscreen-and-search",
  title = "wkd: the fight goes fullscreen with all its controls in view, and keys in the search stay there",
  task = "wkd/testblatt-fight-vollbild-und-tasten-im-suchfeld-neben-dem",
  engine = "browser",
  app = "site",
  sizes = { { cols = 1280, rows = 720 }, { cols = 844, rows = 390 } },
  steps = {
    { open = "${link}/play/", note = "the play area" },
    { wait = "!!" .. q .. "('[data-fighter]')", timeout = 8000, note = "the fighter cards" },
    { click = "[data-fight-difficulty=easy]", note = "an opponent that leaves time" },
    { click = "[data-fighter]", note = "pick the first fighter: the match starts" },
    { wait = running, timeout = 8000, note = "the match runs" },

    { click = "[data-fight-fullscreen]", note = "the fullscreen button" },
    {
      wait = "document.fullscreenElement === " .. q .. "('[data-fight-arena]')",
      timeout = 3000,
      note = "the arena is the fullscreen element (headless Chrome grants it to a click)",
    },
    {
      wait = text("[data-fight-fullscreen]") .. " === 'Exit fullscreen'",
      note = "the button says how to leave",
    },
    { expect = inside("[data-fight-canvas]"), note = "the picture is in view" },
    { expect = inside(".fight-touch-move"), note = "the move buttons are in view" },
    { expect = inside(".fight-touch-actions"), note = "the action buttons are in view" },
    { expect = inside(".fight-controls"), note = "the key legend is in view" },
    { shot = "fullscreen" },
    { click = "[data-fight-fullscreen]", note = "the button again" },
    { wait = "document.fullscreenElement === null", timeout = 3000, note = "fullscreen is left" },
    {
      wait = text("[data-fight-fullscreen]") .. " === 'Fullscreen'",
      note = "and the button says so",
    },
    { expect = running, note = "the match runs on" },

    -- keys in the search field while the match runs
    { wait = timer .. " < 60", timeout = 4000, note = "the clock runs (the intro is over)" },
    { expect = "(window.__clock = " .. timer .. ", true)" },
    { focus = "#search-q", note = "into the search field" },
    { press = "p", note = "P would pause the match" },
    { press = "Space", note = "Space would be the light attack" },
    { press = "ArrowLeft" },
    { press = "ArrowRight" },
    { press = "ArrowUp" },
    { press = "ArrowDown" },
    { expect = field .. ".value === 'p '", note = "P and Space are in the field" },
    { expect = "document.activeElement === " .. field, note = "and the focus is still there" },
    { expect = running, note = "the match neither paused nor ended" },
    { wait = timer .. " < __clock", timeout = 3000, note = "its clock runs on" },
    { shot = "search-during-match" },

    -- after Esc the keys still land in the field, and nothing starts on the fighter cards
    { blur = true },
    { press = "Escape", note = "Esc ends the match" },
    { wait = shown("[data-fight-select]"), timeout = 4000, note = "back at the fighter cards" },
    { fill = "#search-q", value = "", note = "an empty search field" },
    { focus = "#search-q" },
    { press = "p" },
    { press = "Space" },
    { press = "ArrowUp" },
    { press = "ArrowDown" },
    { expect = field .. ".value === 'p '", note = "the keys are in the field" },
    {
      expect = shown("[data-fight-select]") .. " && " .. hidden("[data-fight-arena]"),
      note = "no match started",
    },
  },
  judge = {
    "fullscreen: the arena fills the screen, the picture is as large as it fits, the buttons and the legend below it",
    "search-during-match: the typed text is in the search field, the match goes on behind it",
  },
  manual = {
    "Esc or the fullscreen key of the browser leaves fullscreen (the browser does that itself)",
    "fullscreen on a real phone: the notch and the home bar leave the touch buttons free (safe-area insets)",
  },
}
