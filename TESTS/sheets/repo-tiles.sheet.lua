-- The tiles at the top of a repository page (src/lib/tiles.ts) on the real build: lib.nvim, which the whole plugin
-- family builds on, and pult, an app, in both skins on a phone and a tablet. Needs the build with the plugin
-- checkouts (PLUGINS_DIR); the fixture profiles are checked by test/browser/profile.browser.mjs.
--   testing sheets step repo-tiles --headed
local fits = "document.documentElement.scrollWidth <= innerWidth"
local tile = function(name)
  return ("document.querySelector('[data-tile=%q] dd')?.textContent.trim() ?? ''"):format(name)
end
local inside = "[...document.querySelectorAll('[data-tile]')].every((t) => {"
  .. " const r = t.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.height > 0; })"

return {
  id = "wkd.repo-tiles",
  title = "wkd: the tiles of a plugin and an app page, read from the repositories, fit a phone and a tablet",
  task = "wkd/seitenprofil-kennzahl-kacheln-oben-auf-der-repo-seite",
  engine = "browser",
  app = "site",
  sizes = { { cols = 375, rows = 800 }, { cols = 768, rows = 1024 } },
  steps = {
    { open = "${link}/p/lib/", note = "the page of lib.nvim" },
    { wait = "!!document.querySelector('.m-tiles')", note = "the tiles open the page" },
    {
      expect = "Number(" .. tile("usedBy") .. ") > 30",
      note = "most of the family builds on lib.nvim, and the tile says so",
    },
    {
      expect = "Number(" .. tile("help") .. ".replace(/,/g, '')) > 0",
      note = "its help topics are counted",
    },
    { expect = inside, note = "every tile is inside the screen" },
    { expect = fits, note = "the page is no wider than the screen" },
    { shot = "lib-modern" },

    { open = "${link}/tui/p/lib/", note = "the same page in the TUI skin" },
    { wait = "!!document.querySelector('.tui-tiles')" },
    { expect = "Number(" .. tile("usedBy") .. ") > 30" },
    -- Not `fits` here: the TUI page of lib.nvim is wider than a phone already without the tiles (8dff26b), a task
    -- of its own (wkd/tui-repo-seite-auf-dem-telefon-breiter-als-der-bildschirm).
    { expect = inside, note = "every tile is inside the screen" },
    { shot = "lib-tui" },

    { open = "${link}/apps/pult/", note = "an app: the tiles follow the screenshots" },
    { wait = "!!document.querySelector('.m-tiles')" },
    { expect = tile("platforms") .. " === 'Windows'", note = "where it runs, from the registry" },
    {
      expect = "document.querySelector('.m-shots').compareDocumentPosition(document.querySelector('.m-tiles'))"
        .. " & Node.DOCUMENT_POSITION_FOLLOWING",
      note = "screenshots first, then the tiles",
    },
    { expect = inside },
    { expect = fits },
    { shot = "pult-modern" },
  },
  judge = {
    "the tiles read as figures at a glance: label small above, value large, nothing cut off or overlapping",
    "on the phone the tiles fold to two columns (or one), with hairlines that close every cell",
    "in the TUI skin each tile is one bracketed cell, value then label, and the cells wrap like words",
  },
}
