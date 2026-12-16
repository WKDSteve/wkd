-- Two players in one online match: the invitation and the reply code go from one page to the other, both
-- pick a fighter, the match runs on both sides, and Escape on one side ends it there and is "connection lost"
-- on the other. One browser holds both players: the steps open robots.txt of the site (a page of the same
-- origin without the CSP of the site pages, whose frame-src 'none' would refuse a frame) and put /play/ into
-- it twice. Each frame is a page of its own with its own WebRTC connection, as on two devices; the codes are
-- handed over by a step in the window, as a person copies them from one device to the other. The connection
-- runs over this machine, so two devices in one network stay a manual point.
--   testing sheets step fight-online-pair --headed
local function frame_doc(id)
  return "document.querySelector('#" .. id .. "').contentDocument"
end
local function q(id, sel)
  return frame_doc(id) .. ".querySelector('" .. sel .. "')"
end
local function status(id)
  return q(id, "[data-fight-online-status]") .. ".textContent"
end
local function shown(id, sel)
  return "!" .. q(id, sel) .. ".hidden"
end
-- hands the code shown in one frame to the field of the other, as pasting it there
local function hand_over(from, to)
  return "("
    .. q(to, "[data-fight-code-in]")
    .. ".value = "
    .. q(from, "[data-fight-code-out]")
    .. ".value, "
    .. q(to, "[data-fight-code-in]")
    .. ".value.length > 20)"
end

-- (a sheet loads without the table library, so the text is joined by hand)
local place = "(() => {"
  .. " const play = location.pathname.replace(/robots[.]txt$/, 'play/');"
  .. " document.body.textContent = '';"
  .. " document.body.style.margin = '0';"
  .. " for (const id of ['host', 'guest']) {"
  .. "  const f = document.createElement('iframe');"
  .. "  f.id = id;"
  .. "  f.title = id;"
  .. "  f.src = play;"
  .. "  f.style.cssText = 'width: 49vw; height: 98vh; border: 0';"
  .. "  document.body.append(f);"
  .. " }"
  .. " return true;"
  .. "})()"

local both_loaded = shown("host", "[data-fight-online]")
  .. " && "
  .. shown("guest", "[data-fight-online]")

return {
  id = "wkd.fight-online-pair",
  title = "wkd: two players connect by their codes, fight one match, and Escape on one side reaches the other",
  task = "wkd/abnahme-runde-wkd-in-der-echten-app-im-browser-und-an-echten",
  engine = "browser",
  app = "site",
  sizes = { { cols = 1600, rows = 900 } },
  steps = {
    { open = "${link}/robots.txt", note = "a page of the site's origin without its CSP" },
    { expect = place, note = "the play page twice, host on the left, guest on the right" },
    {
      wait = "(() => { try { return " .. both_loaded .. " } catch { return false } })()",
      timeout = 15000,
      note = "both offer online play",
    },

    { frame = "#host" },
    { click = "[data-fight-invite]", note = "host: Invite a friend" },
    { frame = false },
    {
      wait = q("host", "[data-fight-code-out]") .. ".value.length > 20",
      timeout = 20000,
      note = "the invitation code is there",
    },

    { frame = "#guest" },
    { click = "[data-fight-join]", note = "guest: Join with a code" },
    { frame = false },
    { wait = shown("guest", "[data-fight-code-in-step]"), timeout = 8000 },
    { expect = hand_over("host", "guest"), note = "the invitation goes to the guest" },
    { frame = "#guest" },
    { click = "[data-fight-code-submit]", note = "guest: Create reply" },
    { frame = false },
    {
      wait = q("guest", "[data-fight-code-out]") .. ".value.length > 20",
      timeout = 20000,
      note = "the reply code is there",
    },
    {
      expect = "("
        .. q("host", "[data-fight-code-in]")
        .. ".value = "
        .. q("guest", "[data-fight-code-out]")
        .. ".value.slice(0, -9) + 'x' + "
        .. q("guest", "[data-fight-code-out]")
        .. ".value.slice(-8), true)",
      note = "a typo first: the reply with one character changed",
    },
    { frame = "#host" },
    { click = "[data-fight-code-submit]", note = "host: Connect" },
    { frame = false },
    {
      wait = status("host") .. ".includes('not valid') && !" .. q(
        "host",
        "[data-fight-code-submit]"
      ) .. ".disabled",
      timeout = 8000,
      note = "it is not valid, and Connect can be pressed again",
    },
    { expect = hand_over("guest", "host"), note = "now the right reply goes back to the host" },
    { frame = "#host" },
    { click = "[data-fight-code-submit]", note = "host: Connect" },
    { frame = false },
    {
      wait = status("host")
        .. ".includes('Pick your fighter') && "
        .. status("guest")
        .. ".includes('Pick your fighter')",
      timeout = 20000,
      note = "after the typo the right code connects: both are asked to pick",
    },
    { shot = "connected" },
    {
      wait = "(window.__since ??= Date.now(), Date.now() - window.__since > 61000)",
      timeout = 70000,
      note = "a minute on the fighter cards (the pings keep the line, SILENCE_MS is 10 s)",
    },
    {
      expect = status("host")
        .. ".includes('Pick your fighter') && "
        .. status("guest")
        .. ".includes('Pick your fighter')",
      note = "both are still connected after the pause",
    },

    { frame = "#host" },
    { click = "[data-fighter]", note = "host picks the first fighter" },
    { frame = false },
    {
      wait = status("host") .. ".includes('Waiting for your friend')",
      timeout = 5000,
      note = "the host waits for the guest",
    },
    { frame = "#guest" },
    { click = "[data-fighter]", note = "guest picks too" },
    { frame = false },
    {
      wait = shown("host", "[data-fight-arena]") .. " && " .. shown("guest", "[data-fight-arena]"),
      timeout = 10000,
      note = "the match runs on both sides",
    },
    {
      expect = q("host", '[data-fight-name="0"]')
        .. ".textContent.startsWith('You') && !"
        .. q("host", '[data-fight-name="1"]')
        .. ".textContent.startsWith('You') && "
        .. q("guest", '[data-fight-name="1"]')
        .. ".textContent.startsWith('You') && !"
        .. q("guest", '[data-fight-name="0"]')
        .. ".textContent.startsWith('You')",
      note = "'You' is over the own bar: the host's on the left, the guest's on the right",
    },
    { shot = "match" },

    { frame = "#host" },
    {
      click = "[data-fight-arena]",
      note = "the keys go to the host now (a click moves the focus into its frame)",
    },
    { frame = false },
    { press = "Escape", note = "host: Escape in the match" },
    {
      wait = shown("host", "[data-fight-select]"),
      timeout = 5000,
      note = "the host is back at the fighter cards",
    },
    {
      wait = shown("host", "[data-fight-online-menu]"),
      timeout = 5000,
      note = "and out of the online session",
    },
    {
      wait = status("guest") .. ".includes('connection to your friend was lost')",
      timeout = 15000,
      note = "the guest is told the connection was lost",
    },
    {
      wait = shown("guest", "[data-fight-select]"),
      timeout = 5000,
      note = "and is back at the fighter cards",
    },
    { shot = "left" },
  },
  -- What needs the end of a match, a hidden tab, a real network or a person's eye (the online points of the live
  -- list of 2026-09-29, F7 and after the review).
  manual = {
    "F7: two real devices in one network (not this machine) connect with the codes as here",
    "F7: after a K.O. both sides show the same result; Rematch (both click) starts the next match, and clicking"
      .. " Rematch twice does not arm the one after it",
    "F7: one device closes its tab: the other falls back to the fighter cards",
    "bad line: one side hides its tab for more than 1 s, the other shows 'waiting for your friend'; after 30 s"
      .. " without game packets the connection ends; with Wi-Fi dropouts (or flight mode for a moment) both sides"
      .. " end with the same result",
    "hit sparks online at 100 ms+ latency: hits that only come from a corrected prediction show sparks and sound"
      .. " too, and a predicted hit that is taken back stays reported",
    "long pause on the result screen, then Rematch: the connection stays; the guest's tab in the background at the"
      .. " start: the match waits, the host shows 'waiting for your friend', and on return it starts with the"
      .. " FIGHT! banner and sound",
    "F7 balance: Samurai Mack against Kenji, both holding attack: does Kenji get a turn (stun lock)? Leave it or"
      .. " even it out (evening out is a task of its own)",
  },
}
