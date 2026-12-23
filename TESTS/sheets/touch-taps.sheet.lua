-- The pages on a touch screen (390 x 844, Chromium with `touch = true` answers `(pointer: coarse)`), asked of the built
-- site: the targets a thumb must hit are 44 px (the card links and the ⋯ button of the connections, the short docs link
-- `CI.md` and the [picture] toggle of the tui page of testing), a tap opens and closes the ⋯ menu and the diagram, the
-- search field is read at 16 px (iOS Safari zooms into a smaller one) and the names are not translated. test/browser
-- measures every page for 44 px as well; this sheet adds the taps. Safe-area, iOS zoom, the thumb itself and the
-- translator of a real browser stay with a person.
--   testing sheets step touch-taps --headed
local function smallest(sel)
  return (
    "Math.min(...[...document.querySelectorAll(%q)].map((e) => { const r = e.getBoundingClientRect();"
    .. " return Math.min(r.width, r.height); }))"
  ):format(sel)
end

return {
  id = "wkd.touch-taps",
  title = "wkd: targets are 44 px on a touch screen, the menu and the diagram open and close by tap, fields 16 px",
  task = "wkd/abnahme-runde-wkd-am-echten-handy",
  engine = "browser",
  app = "site",
  touch = true,
  sizes = { { cols = 390, rows = 844 } },
  steps = {
    { open = "${link}/apps/streamtap/", note = "an app page with connections" },
    {
      expect = "matchMedia('(pointer: coarse)').matches",
      note = "the page runs on a touch screen",
    },
    {
      expect = "document.querySelectorAll('[data-conn]').length >= 2",
      note = "the connections are there, the measures below do not run empty",
    },
    -- the link of a card is stretched over the whole card (::after, inset 0): the card is what a thumb hits
    {
      measure = smallest("[data-conn]"),
      name = "smallest connection card side",
      unit = "px",
      min = 43.5,
    },
    {
      measure = smallest(".m-conn-menu summary"),
      name = "smallest menu button side",
      unit = "px",
      min = 43.5,
    },
    { expect = "!document.querySelector('.m-conn-menu').open", note = "the menu is closed" },
    { tap = ".m-conn-menu summary", note = "a tap on the three dots" },
    { expect = "document.querySelector('.m-conn-menu').open", note = "the menu opens" },
    { tap = ".m-conn-menu summary", note = "a second tap" },
    { expect = "!document.querySelector('.m-conn-menu').open", note = "the menu closes again" },
    {
      expect = "[...document.querySelectorAll('.m-conn-name')].every((e) => e.translate === false)",
      note = "the names of the neighbours are not translated",
    },

    { open = "${link}/tui/p/testing/", note = "the tui page of testing.nvim" },
    { expect = "matchMedia('(pointer: coarse)').matches" },
    {
      expect = "[...document.querySelectorAll('.tui-list li > a:only-child')].some((a) => a.textContent.trim().length <= 6)",
      note = "a short docs link (CI.md) is there",
    },
    {
      measure = "Math.min(...[...document.querySelectorAll('.tui-list li > a:only-child')]"
        .. ".filter((a) => a.textContent.trim().length <= 6).map((a) => { const r = a.getBoundingClientRect();"
        .. " return Math.min(r.width, r.height); }))",
      name = "smallest short docs link side",
      unit = "px",
      min = 43.5,
    },
    {
      measure = smallest(".tui-diagram-pic summary"),
      name = "picture toggle side",
      unit = "px",
      min = 43.5,
    },
    { expect = "!document.querySelector('.tui-diagram-pic').open", note = "the diagram is closed" },
    { tap = ".tui-diagram-pic summary", note = "a tap on [picture]" },
    { expect = "document.querySelector('.tui-diagram-pic').open", note = "the diagram opens" },
    { tap = ".tui-diagram-pic summary" },
    {
      expect = "!document.querySelector('.tui-diagram-pic').open",
      note = "the diagram closes again",
    },

    { open = "${link}/nvim/", note = "the plugin area with its search" },
    {
      measure = "Math.min(...[...document.querySelectorAll('input[type=search], input[type=text]')]"
        .. ".map((e) => parseFloat(getComputedStyle(e).fontSize)))",
      name = "search field text",
      unit = "px",
      min = 16,
    },
  },
  judge = {
    "the connection cards lie readable one under the other and the menu does not cover the next card",
  },
  manual = {
    "on a real touch phone a thumb hits the links, the dots and [picture]; Safe-Area and iOS zoom",
  },
}
