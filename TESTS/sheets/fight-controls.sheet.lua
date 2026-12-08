-- The way from a key or a touch button to the sim, read through the match's own reading of itself
-- (`data-fight-state` on the canvas: position, facing, state of each fighter and the level; src/lib/fight-engine/
-- observe.ts). The rules of the sim are checked by test/fight-sim.test.ts; this sheet checks the wiring: the key map,
-- the input latch, held keys, the hidden page, a tap during the intro, the search field, the facing of a fighter
-- whose pictures look left, and the random level of each match. Held keys are a keydown without its keyup, sent in
-- the page (the handler takes them like real ones); a hidden page is `document.hidden` overridden plus the event.
--   testing sheets step fight-controls --headed
local q = "document.querySelector"
local hidden = function(sel)
  return q .. ("(%q).hidden"):format(sel)
end
local shown = function(sel)
  return "!" .. hidden(sel)
end
local running = shown("[data-fight-arena]")
  .. " && "
  .. hidden("[data-fight-result]")
  .. " && "
  .. hidden("[data-fight-paused]")
local timer = "Number(" .. q .. "('[data-fight-timer]').textContent)"

-- The reading and a log of every change of the own fighter, with helpers the steps below use:
-- __p(i) the fighter now, __mark() a point in the log, __since() the entries after it, __entered(state) how often
-- the own fighter went into a state since the mark, __key(key, down) a key event on the window.
local setup = [[(() => {
  const canvas = document.querySelector('[data-fight-canvas]');
  const read = () => JSON.parse(canvas.dataset.fightState);
  window.__read = read;
  window.__p = (i = 0) => read().fighters[i];
  window.__log = [];
  new MutationObserver(() => {
    const p = window.__p(0);
    __log.push({ t: performance.now(), state: p.state, x: p.x, y: p.y });
  }).observe(canvas, { attributes: true, attributeFilter: ['data-fight-state'] });
  window.__mark = () => {
    window.__from = __log.length;
    window.__at = window.__p(0);
    window.__t = performance.now();
    return true;
  };
  window.__since = () => __log.slice(window.__from);
  window.__entered = (state) => __since().filter((e, i, a) =>
    e.state === state && (i === 0 ? window.__at.state : a[i - 1].state) !== state).length;
  window.__key = (key, down) => {
    window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { key }));
    return true;
  };
  return true;
})()]]

-- A fighter that is being hit drops a tapped key: until the own fighter went into `state`, the key goes in again.
local retry = function(state, key)
  return ("(__entered(%q) >= 1 || (__key(%q, true) && __key(%q, false) && false))"):format(
    state,
    key,
    key
  )
end
local after = function(ms)
  return ("performance.now() - __t > %d"):format(ms)
end
-- the own fighter did nothing of its own since the mark (a blow of the opponent aside)
local still = "__since().every((e) => e.state === 'idle' || e.state === 'hit')"
  .. " && (__p(0).state === 'hit' || Math.abs(__p(0).x - __at.x) <= 1)"

local steps = {
  { open = "${link}/play/", note = "the play area" },
  { wait = "!!" .. q .. "('[data-fighter]')", timeout = 8000, note = "the fighter cards" },
  { click = "[data-fight-difficulty=easy]", note = "an opponent that leaves time" },
  { click = "[data-fighter=samurai-mack]", note = "Samurai Mack" },
  { wait = running, timeout = 8000, note = "the match runs" },
  { expect = setup, note = "read the match and log every change of the own fighter" },
  {
    expect = "(() => { const r = __read(); return ['day', 'dusk', 'night'].includes(r.level)"
      .. " && r.fighters[0].state === 'idle' && r.fighters[0].x < r.fighters[1].x; })()",
    note = "the reading: a level, the own fighter idle on the left",
  },
  { expect = "(window.__ground = __p(0).y, true)", note = "where the ground is" },
  { wait = timer .. " < 60", timeout = 4000, note = "the intro is over" },
  { focus = "[data-fight-canvas]", note = "the keys go to the match" },

  -- moving and stopping
  { expect = "__mark() && __key('ArrowRight', true)", note = "hold the right arrow" },
  { wait = "__p(0).x > __at.x + 30", timeout = 2000, note = "the fighter runs right" },
  { expect = "__key('ArrowRight', false) && __mark()", note = "let go" },
  { wait = after(300), note = "a moment later" },
  { expect = still, note = "it stopped: no more running, x stays" },
  { expect = "__mark() && __key('ArrowLeft', true)", note = "hold the left arrow" },
  { wait = "__p(0).x < __at.x - 30", timeout = 2000, note = "the fighter runs left" },
  { expect = "__key('ArrowLeft', false) && __mark()", note = "let go" },
  { wait = after(300), note = "a moment later" },
  { expect = still, note = "it stopped again" },

  -- jumping: once, not again in the air, again after landing while held
  { expect = "__mark()" },
  { press = "ArrowUp", note = "the up arrow, tapped" },
  {
    -- tapped again only on the ground (a blow may have swallowed the tap), never in the air
    wait = "(__since().some((e) => e.y < __ground - 40)"
      .. " || (__p(0).y === __ground && __key('ArrowUp', true) && __key('ArrowUp', false) && false))",
    timeout = 3000,
    note = "the fighter jumps: 40 px off the ground",
  },
  {
    wait = "__p(0).state === 'fall'",
    timeout = 2000,
    note = "it falls (a jump in the air would now be a new rise, seen as a second jump)",
  },
  { expect = "__mark()" },
  { press = "ArrowUp", note = "up again, in the air" },
  { wait = "__p(0).y === __ground && " .. after(600), timeout = 3000, note = "it lands" },
  {
    expect = "__entered('jump') === 0",
    note = "one jump: the second press in the air did nothing",
  },
  { expect = "__mark() && __key('ArrowUp', true)", note = "hold the up arrow" },
  { wait = "__entered('jump') >= 2", timeout = 4000, note = "held, it jumps again after landing" },
  { expect = "__key('ArrowUp', false)", note = "let go" },
  { wait = "__p(0).y === __ground", timeout = 3000, note = "back on the ground" },

  -- attacks end, and a held key attacks again
  { expect = "__mark()" },
  { press = "Space", note = "the light attack" },
  { wait = retry("attack1", " "), timeout = 2000, note = "the fighter attacks" },
  {
    wait = "!['attack1', 'attack2'].includes(__p(0).state)",
    timeout = 2000,
    note = "and comes out of it, not stuck (idle, run, or hit by the opponent)",
  },
  { expect = "__mark()" },
  {
    wait = after(500),
    note = "the light attack has cooled down (27 frames): a key before is dropped by the sim",
  },
  { press = "x", note = "the heavy attack" },
  { wait = retry("attack2", "x"), timeout = 2000, note = "the fighter attacks" },
  {
    wait = "!['attack1', 'attack2'].includes(__p(0).state)",
    timeout = 2000,
    note = "and comes out of it, not stuck (idle, run, or hit by the opponent)",
  },
  { expect = "__mark() && __key(' ', true)", note = "hold Space" },
  { wait = "__entered('attack1') >= 3", timeout = 3000, note = "held, it attacks again and again" },
  { expect = "__key(' ', false)", note = "let go" },
  {
    wait = "!['attack1', 'attack2'].includes(__p(0).state)",
    timeout = 2000,
    note = "out of the attack again",
  },

  -- a held arrow, the page hidden, the key let go while hidden, the page back: the fighter stands
  { expect = "__mark() && __key('ArrowRight', true)", note = "hold the right arrow" },
  { wait = "__p(0).state === 'run'", timeout = 1000, note = "it runs" },
  {
    expect = "(Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }),"
      .. " document.dispatchEvent(new Event('visibilitychange')), true)",
    note = "the page is hidden: the match pauses",
  },
  { expect = "__key('ArrowRight', false)", note = "the key is let go while nobody looks" },
  {
    expect = "(delete document.hidden, document.dispatchEvent(new Event('visibilitychange')),"
      .. " document.hidden === false)",
    note = "the page is shown again: the match goes on",
  },
  { expect = "__mark()" },
  { wait = after(400), note = "a moment later" },
  { expect = still, note = "the fighter stands, it does not run on by itself" },

  -- keys in the search field move nothing
  { expect = "__mark()" },
  { focus = "#search-q", note = "into the search field" },
  { press = "ArrowRight" },
  { press = "ArrowUp" },
  { press = "Space" },
  { press = "x" },
  { expect = "(window.__t = performance.now(), true)" },
  { wait = after(400), note = "a moment later" },
  { expect = still, note = "the fighter did not move, jump or attack" },
  { blur = true },

  -- a tap on the touch jump during the FIGHT! intro jumps once the intro is over
  {
    expect = "(() => { document.querySelector('[data-fighter=samurai-mack]').click();"
      .. " window.__launch = performance.now();"
      .. " const b = document.querySelector('[data-fight-action=jump]');"
      .. " b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));"
      .. " b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));"
      .. " return __mark(); })()",
    note = "a new match, and at once a tap on the touch jump",
  },
  {
    wait = "__p(0).y < __ground - 10",
    timeout = 3000,
    note = "the fighter jumps",
  },
  {
    expect = "performance.now() - __launch > 800",
    note = "after the intro (54 frames), not during it",
  },
  { expect = "__entered('jump') === 1", note = "once" },

  -- Kenji's pictures look left: as the player he is mirrored to look right, as the opponent he looks left
  {
    expect = "(document.querySelector('[data-fighter=kenji]').click(), true)",
    note = "Kenji as the player",
  },
  {
    expect = "__p(0).facing === 'right' && __p(0).sprite === 'right'",
    note = "he looks right, at the opponent",
  },
  {
    expect = [[(() => {
  for (let i = 0; i < 30; i++) {
    document.querySelector('[data-fighter=samurai-mack]').click();
    if (document.querySelector('[data-fight-name="1"]').textContent === 'Kenji') return true;
  }
  return false;
})()]],
    note = "Kenji as the opponent (picked at random: at most 30 matches)",
  },
  {
    expect = "__p(1).facing === 'left' && __p(1).sprite === 'left'",
    note = "he looks left, at the player",
  },

  -- each match picks a level at random: over a few, all three come up
  {
    expect = [[(() => {
  const seen = new Set();
  for (let i = 0; i < 30 && seen.size < 3; i++) {
    document.querySelector('[data-fight-again]').click();
    seen.add(__read().level);
  }
  return seen.size === 3;
})()]],
    note = "day, dusk and night within 30 rematches",
  },
  { press = "Escape", note = "Esc ends the match" },
  { wait = shown("[data-fight-select]"), timeout = 4000, note = "back at the fighter cards" },
}

return {
  id = "wkd.fight-controls",
  title = "wkd: keys and touch buttons reach the fighter, through the match's own reading of itself",
  task = "wkd/testblatt-fight-steuerung-ueber-eine-lesende",
  engine = "browser",
  app = "site",
  sizes = { { cols = 1280, rows = 900 } },
  steps = steps,
  manual = {
    "the animations match what the reading says (run, jump, attack, back to idle) and Kenji is drawn the right way",
    "the levels look different from each other (day, dusk, night)",
    "on a real phone, holding a touch button keeps the fighter moving, sliding off it stops him",
  },
}
