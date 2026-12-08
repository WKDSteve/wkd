-- The block that says how to get an entry, for the kinds that are no download (src/pages/apps/[id].astro and its TUI
-- twin): a web variant says how to open its page from disk, a kit how to depend on it, each read from its README;
-- tasks-desktop shows the status its README gives. On a phone and a tablet, in both skins. Needs the build with the
-- plugin checkouts (PLUGINS_DIR).
--   testing sheets step get-it-block --headed
local fits = "document.documentElement.scrollWidth <= innerWidth"
local main = "document.querySelector('main').textContent.replace(/\\s+/g, ' ')"
local no_download = "!" .. main .. ".includes('No build to download')"
local open_step = "/Open file:\\/\\/\\/\\S+\\/tasks\\.html in Chrome/.test(" .. main .. ")"
local clone = main .. ".includes('git clone https://github.com/WKDSteve/tasks-web')"
local depend = "/appkit-hub = \\{ git = /.test(" .. main .. ")"

return {
  id = "wkd.get-it-block",
  title = "wkd: a web variant says how to open it, a kit how to use it, tasks-desktop shows its status",
  task = "wkd/statusblock-der-web-varianten-und-von-appkit-sagt",
  engine = "browser",
  app = "site",
  sizes = { { cols = 375, rows = 800 }, { cols = 768, rows = 1024 } },
  steps = {
    { open = "${link}/apps/tasks-web/", note = "the web variant of tasks" },
    { wait = "!!document.querySelector('[data-open-step]')", note = "Open it" },
    { expect = no_download, note = "no download promised" },
    { expect = clone, note = "the clone command of its README" },
    { expect = open_step, note = "the step of its README that opens tasks.html" },
    { expect = fits },
    { shot = "tasks-web-modern" },

    { open = "${link}/tui/apps/tasks-web/", note = "the same in the TUI skin" },
    { wait = "!!document.querySelector('[data-open-step]')" },
    { expect = no_download },
    { expect = open_step },
    { expect = fits },
    { shot = "tasks-web-tui" },

    { open = "${link}/apps/appkit/", note = "a kit: how an app depends on it" },
    { wait = "!!document.querySelector('pre')" },
    { expect = no_download },
    { expect = depend },
    { expect = fits },
    { shot = "appkit-modern" },

    { open = "${link}/tui/apps/appkit/" },
    { wait = "!!document.querySelector('pre')" },
    { expect = no_download },
    { expect = depend },
    { expect = fits },

    { open = "${link}/apps/tasks-desktop/", note = "the status in the README's own words" },
    { wait = "!!document.querySelector('.m-kicker')" },
    { expect = "document.querySelector('.m-kicker .m-status')?.textContent === 'in use'" },
  },
  judge = {
    "the block of a web variant reads as: clone it, then open the file in Chrome; nothing about a build or a download",
    "the dependency lines of appkit stay readable on a phone (the code box scrolls in itself)",
  },
}
