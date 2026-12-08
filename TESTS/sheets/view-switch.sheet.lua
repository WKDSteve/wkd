-- T14 of the live list: switching the plugin area between Grid, Tree and Orbit and back to Grid. Nothing jumps (the
-- switcher and the top of the shown view stay where they are, before, during and after the switch, and the layout
-- shifts the browser reports stay under a bound), and the view that goes away is gone at once: from the first frame
-- after the click no point of the page hits it and Tab does not land in it, also while the new view still fades in
-- (180 ms). "Soft" stays a judgement on the shots.
--   testing sheets step view-switch --headed

-- A recorder, set up once: the layout shifts of the page, and per switch a sampler that runs for 600 ms of frames
-- from the click on. Each frame it notes how far the switcher and the top of the shown view are from where they were
-- before, and whether a point of the page hits an element of a view that is not shown.
local recorder = [[(() => {
  const views = { grid: ['.m-filter', '.roster'], tree: ['.home-tree'], orbit: ['.home-orbit'] };
  const all = Object.values(views).flat();
  const r = (window.__vs = { shifts: [] });
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) r.shifts.push({ value: e.value, recent: e.hadRecentInput, t: e.startTime });
  }).observe({ type: 'layout-shift' });
  // positions in the document, not the window: Tab may scroll a link into view, a scroll is no jump
  const top = (sel) => document.querySelector(sel).getBoundingClientRect().top + scrollY;
  // the first element of the views that is laid out: the top of what is shown
  const shownTop = () => {
    const el = all.map((s) => document.querySelector(s)).find((e) => e.getClientRects().length > 0);
    return el ? el.getBoundingClientRect().top + scrollY : NaN;
  };
  r.arm = (to) => {
    const hidden = all.filter((s) => !views[to].includes(s));
    const s = (r.switch = { to, hidden, from: r.shifts.length, base: [top('.view-switch'), shownTop(), scrollY],
      drift: 0, parts: [0, 0, 0], hits: [], frames: 0, done: false });
    const radio = document.getElementById('view-' + to);
    let start = null;
    const sample = (now) => {
      // the frames before the click (the sheet clicks after arming) show the old view: not counted
      if (!radio.checked) return requestAnimationFrame(sample);
      if (start === null) s.clickedAt = start = now; // shifts before this frame are not the switch's
      s.frames++;
      const now3 = [top('.view-switch'), shownTop(), scrollY];
      for (let k = 0; k < 3; k++) s.parts[k] = Math.max(s.parts[k], Math.abs(now3[k] - s.base[k]));
      s.drift = Math.max(s.parts[0], s.parts[1]);
      // a grid of points over the window below the switcher
      const y0 = Math.max(0, document.querySelector('.view-switch').getBoundingClientRect().bottom);
      for (let i = 1; i < 8; i++) for (let j = 1; j < 8; j++) {
        const el = document.elementFromPoint((innerWidth * i) / 8, y0 + ((innerHeight - y0) * j) / 8);
        const sel = el && hidden.find((h) => el.closest(h));
        if (sel && !s.hits.includes(sel)) s.hits.push(sel);
      }
      if (now - start < 600) requestAnimationFrame(sample);
      else s.done = true;
    };
    requestAnimationFrame(sample);
    return true;
  };
  return true;
})()]]

local steps = {
  { open = "${link}/nvim/", note = "the plugin area, Grid first" },
  { wait = "!!document.querySelector('.roster .m-card')", timeout = 8000, note = "the tiles" },
  { expect = recorder, note = "the recorder of shifts and of each switch" },
  {
    expect = "(scrollTo(0, scrollY + document.querySelector('.view-switch').getBoundingClientRect().top - 100), true)",
    note = "scroll the switcher near the top, as a visitor does before using it",
  },
  {
    wait = "document.querySelector('.view-switch').getBoundingClientRect().top < innerHeight / 2",
    note = "the switcher is in the upper half of the window, where a jump below it would show",
  },
}

local function append(more)
  for i = 1, #more do
    steps[#steps + 1] = more[i]
  end
end

-- the views in the order of the live list, and where Tab from the switcher must land in each
local order = {
  { "tree", ".home-tree" },
  { "orbit", ".home-orbit" },
  { "grid", ".m-filter" },
}
for i = 1, #order do
  local to, first = order[i][1], order[i][2]
  append({
    { expect = ("__vs.arm(%q)"):format(to), note = "note where things are, then watch each frame" },
    { click = ("label[for=view-%s]"):format(to), note = "switch to " .. to },
    { focus = "#view-" .. to, note = "the radio of the view, as a keyboard user has it" },
    { press = "Tab", note = "Tab, while the view still fades in" },
    {
      expect = ("document.activeElement.closest(%q) !== null"):format(first),
      note = "Tab lands in the shown view (" .. first .. "), not in one that went away",
    },
    { shot = to .. "-fading" },
    { wait = "__vs.switch.done", timeout = 3000, note = "600 ms of frames watched" },
    {
      expect = "__vs.switch.frames >= 3",
      note = "frames were watched after the click",
    },
    {
      expect = "__vs.switch.hits.length === 0",
      note = "no frame had a point of the page hit a view that is not shown",
    },
    {
      measure = "__vs.switch.parts[2]",
      name = "page scrolled by the switch to " .. to,
      unit = "px",
    },
    {
      measure = "__vs.switch.parts[0]",
      name = "how far the switcher moved (" .. to .. ")",
      unit = "px",
      max = 1,
    },
    {
      measure = "__vs.switch.parts[1]",
      name = "how far the top of the shown view moved (" .. to .. ")",
      unit = "px",
      max = 1,
    },
    {
      -- The bound (agreed 2026-12-08): measured 0 for all three switches (1280x900, 600 ms from the click); 0.01 is a
      -- tenth of what CLS calls good (0.1). The position is checked hard above (1 px), and the positive check at the
      -- end proves the recorder sees a jump. A hidden view left in place is caught by Tab and elementFromPoint.
      measure = "__vs.shifts.slice(__vs.switch.from).filter((e) => !e.recent && e.t >= __vs.switch.clickedAt - 1)"
        .. ".reduce((a, e) => a + e.value, 0)",
      name = "layout shift of the switch to " .. to .. " (not after input)",
      max = 0.01,
    },
    {
      measure = "__vs.shifts.slice(__vs.switch.from).filter((e) => e.t >= __vs.switch.clickedAt - 1)"
        .. ".reduce((a, e) => a + e.value, 0)",
      name = "layout shift of the switch to " .. to .. " (all)",
    },
    { blur = true },
    { shot = to },
  })
end

-- The recorder is worth its zeros only if it sees a jump: one made here, away from any input, must show.
append({
  { expect = "(window.__quiet = performance.now(), window.__n = __vs.shifts.length, true)" },
  { wait = "performance.now() - __quiet > 700", note = "away from the last input (500 ms)" },
  {
    expect = "(() => { const d = document.createElement('div'); d.style.height = '300px';"
      .. " document.querySelector('.view-switch').before(d); return true; })()",
    note = "a block of 300 px pushes everything below it down",
  },
  {
    wait = "__vs.shifts.slice(__n).some((e) => !e.recent && e.value > 0)",
    timeout = 2000,
    note = "the recorder sees that shift (so its zeros above mean something)",
  },
})

return {
  id = "wkd.view-switch",
  title = "wkd: Grid, Tree and Orbit switch without a jump, and the hidden view takes no click and no focus",
  task = "wkd/testblatt-ansichtswechsel-grid-tree-orbit-ohne-sprung-und",
  engine = "browser",
  app = "site",
  sizes = { { cols = 1280, rows = 900 } },
  steps = steps,
  judge = {
    "tree-fading, orbit-fading, grid-fading: the new view fades in softly (Grid has no fade, it appears at once)",
    "tree, orbit, grid: each view stands where the one before it stood, under the same switcher",
  },
  manual = {
    "on a real screen the fade feels soft, not like a flicker",
  },
}
