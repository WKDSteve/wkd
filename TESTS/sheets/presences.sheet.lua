-- The presences (src/lib/scopes.ts) on a phone and a tablet: an art (/desktop/) and a family (/tasks/), in both skins.
-- Each shows only its own repositories and one button to all projects, which is inside the screen and big enough to
-- tap; nothing of the page is wider than the screen, the controls of the header do not overlap when it wraps, and
-- nothing of the main column reaches past the screen unless a box of its own clips or scrolls it. How
-- the header and the groups read stays a judgement on the shots. Needs the build with the plugin checkouts
-- (PLUGINS_DIR). Part of the phone round (wkd/abnahme-runde-wkd-am-echten-handy): what a real touch phone adds is
-- left there.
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
-- whether a box from the element up to its region (header or main, itself included) clips or scrolls it sideways
local held = " const held = (e, top) => {"
  .. " for (let p = e.parentElement; p && p !== top.parentElement; p = p.parentElement)"
  .. " if (getComputedStyle(p).overflowX !== 'visible') return true; return false; };"
-- the controls of the header (links, fields, buttons): none overlaps another, and each is inside the screen or in a
-- box that scrolls (the statusline of the TUI skin scrolls sideways on a phone, as a statusline does)
local header = "(() => { const top = document.querySelector('header');"
  .. held
  .. " const els = [...document.querySelectorAll('header a, header select, header input,"
  .. " header button')].filter((e) => e.getClientRects().length > 0);"
  .. " const r = els.map((e) => e.getBoundingClientRect());"
  .. " for (let i = 0; i < r.length; i++) {"
  .. " if ((r[i].left < -0.5 || r[i].right > innerWidth + 0.5) && !held(els[i], top)) return false;"
  .. " for (let j = i + 1; j < r.length; j++) { if (els[i].contains(els[j]) || els[j].contains(els[i])) continue;"
  .. " const w = Math.min(r[i].right, r[j].right) - Math.max(r[i].left, r[j].left);"
  .. " const h = Math.min(r[i].bottom, r[j].bottom) - Math.max(r[i].top, r[j].top);"
  .. " if (w > 1 && h > 1) return false; } } return els.length >= 2; })()"
-- nothing in the main column ends past the right edge, unless a box between it and main clips or scrolls it
local column = "(() => { const main = document.querySelector('main');"
  .. held
  .. " return [...main.querySelectorAll('*')].every((e) => e.getClientRects().length === 0"
  .. " || e.getBoundingClientRect().right <= innerWidth + 0.5 || held(e, main)); })()"
-- the addresses of the repository links of the page, below /wkd/ (or /wkd/tui/)
local entries = "[...new Set([...document.querySelectorAll('a[href]')]"
  .. ".map((a) => new URL(a.getAttribute('href'), location.href).pathname.replace(/^\\/wkd\\/(tui\\/)?/, ''))"
  .. ".filter((h) => /^(p|apps)\\/[^/]+\\/$/.test(h)))]"

return {
  id = "wkd.presences",
  title = "wkd: a presence of an art and one of a family show only their repositories and fit a phone and a tablet",
  task = "wkd/abnahme-runde-wkd-am-echten-handy",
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
    { expect = header, note = "the controls of the header do not overlap" },
    { expect = column, note = "the cards and the folded commits keep inside the column" },
    { shot = "desktop-modern" },

    { open = "${link}/tui/desktop/", note = "the same presence in the TUI skin" },
    { wait = "!!document.querySelector('[data-section=main]')" },
    { expect = entries .. ".every((h) => h.startsWith('apps/'))" },
    { expect = button, note = "one button to all projects, inside the screen" },
    { expect = fits, note = "the page is no wider than the screen" },
    { expect = header, note = "the controls of the header do not overlap" },
    { expect = column, note = "the cards and the folded commits keep inside the column" },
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
    { expect = header },
    { expect = column },
    { shot = "tasks-modern" },

    { open = "${link}/tui/tasks/", note = "the family in the TUI skin" },
    { wait = "!!document.querySelector('[data-section=plugin]')" },
    { expect = button },
    { expect = fits },
    { expect = header },
    { expect = column },
    { shot = "tasks-tui" },
  },
  judge = {
    "the header of a presence reads as its own site: wkd/<name>, its links, the button All projects apart",
    "on the phone the wrapped header still reads as one line of a site (that nothing overlaps is measured)",
    "TUI on the phone: the statusline scrolls sideways; is the colorscheme at its end found by swiping it?",
    "the page of a family reads as one tool in its forms: plugin, desktop app, web, phone, each under its heading",
  },
}
