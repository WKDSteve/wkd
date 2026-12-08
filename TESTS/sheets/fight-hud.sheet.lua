-- The HUD of a match, read from the DOM only (no hook into the game): the names over the health bars and the special
-- move of each side for all four fighters, the FIGHT! banner at the start and again on a rematch, the special move
-- cooling down after C, the bar that starts to blink at 25 % before it is empty, the jolt of a hit, and the K.O.
-- banner some 80 frames before the result. Plus the frame rate of a running match, as a measure without a bound.
-- Observers set up at the start keep the moments (MutationObserver, animationstart), so a check never depends on
-- polling at the right millisecond.
--   testing sheets step fight-hud --headed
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
local ready = q .. "('[data-fight-move=\"0\"]').hasAttribute('data-ready')"
local sleep = "await new Promise((r) => setTimeout(r, 10))"

-- the fighters with the name of their special move (src/lib/fight.ts)
local fighters = {
  { "samurai-mack", "Samurai Mack", "Ground wave" },
  { "martial-hero", "Martial Hero", "Spirit orb" },
  { "kenji", "Kenji", "Shadow step" },
  { "ronin", "Ronin", "Pistol" },
}
local roster = "["
for i = 1, #fighters do
  roster = roster .. (i > 1 and ", " or "") .. ("[%q, %q]"):format(fighters[i][2], fighters[i][3])
end
roster = roster .. "]"

-- What the page did, with its time: the banner's animation starts and texts, the special move's ready mark, the
-- health of the own bar when it first turned low, how often a hit jolted the picture, when the result box opened.
local track = [[(() => {
  const q = (s) => document.querySelector(s);
  const h = (window.__hud = { intro: [], banner: [], ready: [], low: null, shake: 0, result: [] });
  const intro = q('[data-fight-intro]');
  intro.addEventListener('animationstart', () =>
    h.intro.push({ t: performance.now(), text: intro.textContent }));
  new MutationObserver(() => h.banner.push({ t: performance.now(), text: intro.textContent }))
    .observe(intro, { childList: true, characterData: true, subtree: true });
  const move = q('[data-fight-move="0"]');
  new MutationObserver(() => h.ready.push({ t: performance.now(), ready: move.hasAttribute('data-ready') }))
    .observe(move, { attributes: true, attributeFilter: ['data-ready'] });
  const bar = q('[data-fight-health="player"]');
  new MutationObserver(() => {
    if (h.low !== null || !bar.hasAttribute('data-low')) return;
    const m = bar.style.transform.match(/scaleX\(([^)]+)\)/);
    h.low = m ? Number(m[1]) : 1;
  }).observe(bar, { attributes: true, attributeFilter: ['data-low'] });
  new MutationObserver((records) => {
    for (const r of records) if (!(r.oldValue || '').includes('fight-shake')) h.shake++;
  }).observe(q('[data-fight-canvas]'), { attributes: true, attributeFilter: ['class'], attributeOldValue: true });
  const result = q('[data-fight-result]');
  new MutationObserver(() => { if (!result.hidden) h.result.push(performance.now()); })
    .observe(result, { attributes: true, attributeFilter: ['hidden'] });
  return true;
})()]]

-- the names over both bars after picking `f`: "You · <name>" and its move on the left, another fighter on the right
local names = function(f)
  return ([[(() => {
  const t = (s) => document.querySelector(s).textContent.trim();
  const roster = %s;
  const [n0, m0, n1, m1] = [t('[data-fight-name="0"]'), t('[data-fight-move="0"]'),
    t('[data-fight-name="1"]'), t('[data-fight-move="1"]')];
  return n0 === %q && m0 === %q && !n1.startsWith('You') && n1 !== %q
    && roster.some(([n, m]) => n === n1 && m === m1);
})()]]):format(roster, "You · " .. f[2], f[3], f[2])
end

local steps
local function append(more)
  for i = 1, #more do
    steps[#steps + 1] = more[i]
  end
end

steps = {
  { open = "${link}/play/", note = "the play area" },
  { wait = "!!" .. q .. "('[data-fighter]')", timeout = 8000, note = "the fighter cards" },
  { expect = track, note = "observers that keep the moments of the HUD" },
  { click = "[data-fight-difficulty=easy]", note = "an opponent that leaves time to look" },
}
for i = 1, #fighters do
  local f = fighters[i]
  append({
    { click = ("[data-fighter=%q]"):format(f[1]), note = "pick " .. f[2] },
    { wait = running, timeout = 8000, note = "the match runs" },
    {
      wait = ("__hud.intro.length === %d && __hud.intro.at(-1).text === 'FIGHT!'"):format(i)
        .. (" && %s('[data-fight-intro]').classList.contains('fight-intro-play')"):format(q),
      timeout = 4000,
      note = "the FIGHT! banner plays, once more for this start",
    },
    {
      expect = names(f),
      note = "You · " .. f[2] .. " and " .. f[3] .. "; the other side its own fighter",
    },
  })
  if i == 1 then
    steps[#steps + 1] = { shot = "banner-fight" }
  end
  if i < #fighters then
    append({
      { press = "Escape", note = "Esc ends the match" },
      { wait = shown("[data-fight-select]"), timeout = 4000, note = "back at the fighter cards" },
    })
  end
end
append({
  -- Ronin's match goes on: the frame rate, then the special move
  {
    wait = "performance.now() - __hud.intro.at(-1).t > 1200",
    timeout = 4000,
    note = "the intro is over (54 frames), input counts",
  },
  {
    measure = [[(async () => {
  const frame = () => new Promise(requestAnimationFrame);
  const d = [];
  let last = await frame();
  while (d.length < 120) { const t = await frame(); d.push(t - last); last = t; }
  d.sort((a, b) => a - b);
  window.__frames = d;
  return d[60];
})()]],
    name = "frame interval of a running match (median of 120)",
    unit = "ms",
    timeout = 8000,
  },
  { measure = "__frames.at(-1)", name = "slowest of those 120 frames", unit = "ms" },
  { expect = ready, note = "Pistol is ready (marked) before it is used" },
  { focus = "[data-fight-canvas]", note = "the keys go to the match" },
  { press = "c", note = "C fires the special move" },
  {
    -- A fighter that is being hit cannot fire: while the move is still ready, C goes in once more (the handler
    -- takes a synthetic key like a real one), so a blow of the opponent at the wrong moment fails nothing.
    wait = "(() => { if (!"
      .. ready
      .. ") return true; for (const type of ['keydown', 'keyup'])"
      .. " window.dispatchEvent(new KeyboardEvent(type, { key: 'c' })); return false; })()",
    timeout = 4000,
    note = "it is no longer marked ready",
  },
  {
    measure = "(async () => { while (!"
      .. ready
      .. ") "
      .. sleep
      .. "; const r = __hud.ready; return (r.at(-1).t - r.findLast((e) => !e.ready).t) / 1000; })()",
    name = "special move cooling down (C to ready again)",
    unit = "s",
    timeout = 8000,
  },
  { expect = ready, note = "and is ready again" },

  -- a strong opponent and no defence: the own bar runs low, then empty
  { press = "Escape", note = "Esc ends the match" },
  { wait = shown("[data-fight-select]"), timeout = 4000, note = "back at the fighter cards" },
  {
    click = "[data-fight-difficulty=hard]",
    note = "hard hits at full power (22 at most, so no blow jumps past 25 % to 0)",
  },
  { click = "[data-fighter=samurai-mack]", note = "pick Samurai Mack, then stand still" },
  { wait = running, timeout = 8000, note = "the match runs" },
  {
    wait = "__hud.shake > 0",
    timeout = 30000,
    note = "a hit jolts the picture (class fight-shake on the canvas)",
  },
  {
    wait = q .. "('[data-fight-health=\"player\"]').hasAttribute('data-low')",
    timeout = 60000,
    note = "the own bar is marked low",
  },
  { shot = "hud-low" },
  {
    expect = "__hud.low > 0 && __hud.low <= 0.25",
    note = "it turned low at 25 % or less, with health left",
  },
  {
    wait = "__hud.banner.some((b) => b.text === 'K.O.')",
    timeout = 60000,
    note = "the K.O. banner",
  },
  { shot = "banner-ko" },
  { wait = shown("[data-fight-result]"), timeout = 8000, note = "then the result" },
  {
    expect = "/^K\\.O\\. You lose\\.$/.test(" .. text("[data-fight-result-text]") .. ")",
    note = "a knockout, lost",
  },
  {
    measure = "(__hud.result.at(-1) - __hud.banner.findLast((b) => b.text === 'K.O.').t) / 1000",
    name = "K.O. banner to the result (outro of 80 frames)",
    unit = "s",
    min = 1,
  },

  -- the rematch starts the banner anew
  { expect = "(window.__starts = __hud.intro.length, true)" },
  { click = "[data-fight-again]", note = "Rematch" },
  { wait = running, timeout = 8000, note = "a new match runs" },
  {
    wait = "__hud.intro.length > __starts && __hud.intro.at(-1).text === 'FIGHT!'"
      .. (" && %s('[data-fight-intro]').classList.contains('fight-intro-play')"):format(q),
    timeout = 4000,
    note = "the FIGHT! banner plays again: its animation started anew",
  },
  { press = "Escape", note = "Esc ends the match" },
})

return {
  id = "wkd.fight-hud",
  title = "wkd: the fight HUD shows names, special moves, the banner, the low bar and the K.O. outro",
  task = "wkd/testblatt-fight-hud-banner-spezial-abklingen-und",
  engine = "browser",
  app = "site",
  sizes = { { cols = 1280, rows = 900 } },
  steps = steps,
  judge = {
    "banner-fight: the FIGHT! banner stands large and readable over the arena",
    "hud-low: the low bar is marked (red, blinking) and the names and moves above the bars read well",
    "banner-ko: the K.O. banner covers the fall without hiding the fighters entirely",
  },
  manual = {
    "the stinger and the hit sounds fit the picture, and the music stops at the K.O.",
    "the blink of the low bar and the jolt of a hit feel right: noticeable, not too much",
    "the K.O. outro is long enough to see the fall and not so long that one waits for the result",
    "the match feels smooth on a real screen (the frame measures are from a headless browser)",
  },
}
