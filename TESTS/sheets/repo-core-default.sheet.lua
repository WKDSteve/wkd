-- The block "core" on a plugin page without a profile: a plugin whose vimdoc has a command shows its core command
-- right under the head, one without a command shows none. On the real build: hover.nvim has no .wkd.json and the
-- command :Hover; filetree.nvim has neither a profile nor a command. Both skins, a phone and a tablet. Needs the
-- build with the plugin checkouts (PLUGINS_DIR).
--   testing sheets step repo-core-default --headed
local block = [[document.querySelector('[data-block="core"]')]]
local fits = "document.documentElement.scrollWidth <= innerWidth"
-- The core stands before the first heading of the page's blocks: right under the head.
local function first(heading)
  return (
    [[(() => { const c = %s, h = document.querySelector('%s');]]
    .. [[ return !!c && !!h && !!(c.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING); })()]]
  ):format(block, heading)
end

return {
  id = "wkd.repo-core-default",
  title = "wkd: a plugin page shows its core command without a profile",
  task = "wkd/core-im-standardprofil-der-plugins-von-selbst-zeigen",
  engine = "browser",
  app = "site",
  sizes = { { cols = 375, rows = 800 }, { cols = 768, rows = 1024 } },
  steps = {
    { open = "${link}/p/hover/", note = "hover.nvim: a plugin without a profile" },
    { wait = "!!" .. block, note = "the block core" },
    { expect = block .. ".textContent.includes(':Hover')", note = "its command from the vimdoc" },
    { expect = first(".m-h2"), note = "right under the head, before the other blocks" },
    {
      expect = block .. [[.querySelector('a[href*="help"]') !== null]],
      note = "linked to its place in :help",
    },
    { expect = fits, note = "the page is no wider than the screen" },
    { shot = "hover-core-modern" },

    { open = "${link}/tui/p/hover/", note = "the same page in the TUI skin" },
    { wait = "!!" .. block },
    { expect = block .. ".textContent.includes(':Hover')" },
    {
      expect = "document.querySelector('.tui-h2').textContent.trim() === 'core'",
      note = "the first heading of the page is the core (the TUI skin sets it above the block)",
    },
    { expect = fits },
    { shot = "hover-core-tui" },

    { open = "${link}/p/filetree/", note = "filetree.nvim: no command in its vimdoc" },
    { wait = "!!document.querySelector('.m-h2')" },
    { expect = "!" .. block, note = "no core block" },
    { open = "${link}/tui/p/filetree/" },
    { wait = "!!document.querySelector('.tui-h2')" },
    { expect = "!" .. block },
  },
  judge = {
    "under the head of hover.nvim stands one line with :Hover, how it is called and its sentence",
    "the line reads as part of the head, not as a block of its own far down the page",
  },
}
