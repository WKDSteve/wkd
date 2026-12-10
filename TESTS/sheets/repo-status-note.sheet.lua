-- The status note of a plugin page: the status quote most plugin READMEs share word for word ("Beta stage — active
-- development. ...", from the README template of the plugins) is no note, the status word above the title stays; a
-- status sentence of the plugin's own is still shown. On the real build: terminal.nvim carries the shared quote,
-- rules.nvim its own ("Alpha — small, working surface. ..."). Both skins, a phone and a tablet. Needs the build with
-- the plugin checkouts (PLUGINS_DIR).
--   testing sheets step repo-status-note --headed
local standard = "Beta stage — active development"
local text = "document.body.textContent"
local fits = "document.documentElement.scrollWidth <= innerWidth"
-- The note of the modern skin stands under the install snippet; the TUI skin puts it after the status word.
local modern_note = [[document.querySelector('pre.code + p.m-kicker')]]
local tui_note = [[document.querySelector('dd .tui-dim')]]

return {
  id = "wkd.repo-status-note",
  title = "wkd: the shared status quote of the plugins is no status note, an own sentence is",
  task = "wkd/standard-statussatz-der-plugins-nicht-als-status-zeigen",
  engine = "browser",
  app = "site",
  sizes = { { cols = 375, rows = 800 }, { cols = 768, rows = 1024 } },
  steps = {
    {
      open = "${link}/p/terminal/",
      note = "terminal.nvim: its README opens with the shared quote",
    },
    { wait = "!!document.querySelector('.m-status')" },
    {
      expect = "document.querySelector('.m-status').textContent.trim() === 'beta'",
      note = "the status word above the title stays",
    },
    {
      expect = ("!%s.includes('%s')"):format(text, standard),
      note = "the shared quote is nowhere on the page",
    },
    { expect = "!" .. modern_note, note = "no note under the install snippet" },
    { expect = fits },
    { shot = "terminal-status-modern" },

    { open = "${link}/tui/p/terminal/", note = "the same page in the TUI skin" },
    { wait = "!!document.querySelector('dd')" },
    { expect = ("!%s.includes('%s')"):format(text, standard) },
    { expect = "!" .. tui_note, note = "the status is the word alone" },
    { expect = fits },

    { open = "${link}/p/rules/", note = "rules.nvim: a status sentence of its own" },
    { wait = "!!" .. modern_note },
    {
      expect = modern_note .. ".textContent.includes('small, working surface')",
      note = "its own sentence is the note",
    },
    { expect = fits },
    { shot = "rules-status-modern" },

    { open = "${link}/tui/p/rules/" },
    { wait = "!!" .. tui_note },
    { expect = tui_note .. ".textContent.includes('small, working surface')" },
    { expect = fits },
    { shot = "rules-status-tui" },
  },
  judge = {
    "the page of terminal.nvim says beta once, above the title, and no paragraph about the beta stage",
    "the page of rules.nvim shows its own status sentence, readable,"
      .. " under the install snippet (modern) or after the status word (TUI)",
  },
}
