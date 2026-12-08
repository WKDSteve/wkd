-- The presences (src/lib/scopes.ts) on a phone and a tablet: an art (/desktop/) and a family (/tasks/), in both skins.
-- Each shows only its own repositories and one button to all projects, which is inside the screen and big enough to
-- tap; nothing of the page is wider than the screen. How the header, the ticker and the groups read stays a judgement
-- on the shots. Needs the build with the plugin checkouts (PLUGINS_DIR).
--   testing sheets step presences --headed

local fits = "document.documentElement.scrollWidth <= innerWidth"
-- the one button to all projects, at least 24px high (44px is the touch rule of the site)
local one = "(() => { const b = [...document.querySelectorAll('a[data-all-projects]')];"
  .. " return b.length === 1 && Math.round(b[0].getBoundingClientRect().height) >= 24; })()"
-- and inside the screen
local button = "("
  .. one
  .. ") && (() => { const r = document.querySelector('a[data-all-projects]')"
  .. ".getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; })()"
-- the addresses of the repository links of the page, below /wkd/ (or /wkd/tui/)
local entries = "[...new Set([...document.querySelectorAll('a[href]')]"
  .. ".map((a) => new URL(a.getAttribute('href'), location.href).pathname.replace(/^\\/wkd\\/(tui\\/)?/, ''))"
  .. ".filter((h) => /^(p|apps)\\/[^/]+\\/$/.test(h)))]"

return {
  id = "wkd.presences",
  title = "wkd: a presence of an art and one of a family show only their repositories and fit a phone and a tablet",
  task = "wkd/familien-auftritt-wkd-familie-zeigt-alle-repos-einer-familie",
  engine = "browser",
  app = "site",
  sizes = { { cols = 375, rows = 800 }, { cols = 768, rows = 1024 } },
  steps = {
    { open = "${link}/desktop/", note = "the desktop apps" },
    { wait = "!!document.querySelector('[data-section=main]')" },
    {
      expect = entries .. ".every((h) => h.startsWith('apps/') && !/-(web|mobile)\\/$/.test(h))",
      note = "only desktop apps and appkit, no plugin, no web or phone variant",
    },
    {
      expect = "!!document.querySelector('[data-section=foundation] a[href$=\"/apps/appkit/\"]')",
      note = "appkit last",
    },
    { expect = button, note = "one button to all projects, inside the screen" },
    { expect = fits, note = "the page is no wider than the screen" },
    { shot = "desktop-modern" },

    { open = "${link}/tui/desktop/", note = "the same presence in the TUI skin" },
    { wait = "!!document.querySelector('[data-section=main]')" },
    { expect = entries .. ".every((h) => h.startsWith('apps/'))" },
    -- Not `button` and `fits` here: a TUI page is wider than a phone already without the presences (its sidebar,
    -- /wkd/tui/ too), a task of its own (wkd/tui-repo-seite-auf-dem-telefon-breiter-als-der-bildschirm).
    { expect = one, note = "one button to all projects" },
    { shot = "desktop-tui" },

    { open = "${link}/tasks/", note = "the family of tasks" },
    { wait = "!!document.querySelector('[data-section=plugin]')" },
    {
      expect = "JSON.stringify("
        .. entries
        .. ".sort()) === JSON.stringify(['apps/tasks-desktop/',"
        .. " 'apps/tasks-mobile/', 'apps/tasks-web/', 'p/tasks/'])",
      note = "the plugin, the desktop app, the web and the phone variant, nothing else",
    },
    { expect = button },
    { expect = fits },
    { shot = "tasks-modern" },

    { open = "${link}/tui/tasks/", note = "the family in the TUI skin" },
    { wait = "!!document.querySelector('[data-section=plugin]')" },
    { expect = one },
    { shot = "tasks-tui" },
  },
  judge = {
    "the header of a presence reads as its own site: wkd/<name>, its links, the button All projects apart",
    "on the phone the header wraps without overlapping, and the ticker and the cards keep inside the column",
    "the page of a family reads as one tool in its forms: plugin, desktop app, web, phone, each under its heading",
  },
}
