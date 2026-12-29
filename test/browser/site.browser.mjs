// Browser checks against the built site: what the unit tests cannot see
// (focus, keys, :has() filters, the strict CSP, layout width).
//
//   pnpm build && pnpm test:browser               against dist/
//   WKD_BASE=https://wkdsteve.github.io/wkd pnpm test:browser   against the live site
//
// Needs a Chrome on this machine (or $CHROME); without one every check is skipped,
// unless WKD_BROWSER_REQUIRED is set (the deploy workflow): then that is a failure.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromePath, launch, serve } from './chrome.mjs';

const dist = fileURLToPath(new URL('../../dist', import.meta.url));
const live = process.env.WKD_BASE?.replace(/\/$/, '');
const skip = chromePath()
  ? !live && !existsSync(dist) && 'no dist/ folder: run pnpm build first'
  : 'no Chrome on this machine';

/** @type {Awaited<ReturnType<typeof launch>>} */
let p;
/** @type {{ url: string, close: () => Promise<void> } | undefined} */
let server;
let B = live ?? '';

/** Every page of the build as its address below the base ("tui/play/"), from its index.html files. */
function indexPages(dir, rel = '') {
  return readdirSync(join(dir, rel), { withFileTypes: true }).flatMap((e) => {
    const sub = `${rel}${e.name}`;
    if (e.isDirectory()) return indexPages(dir, `${sub}/`);
    return e.name === 'index.html' ? [rel] : [];
  });
}

const $ = (sel) => `document.querySelector(${JSON.stringify(sel)})`;
const shown = (sel) => `(() => { const e = ${$(sel)}; return !!e && !e.hidden; })()`;
const fight = `JSON.stringify({
  select: !${$('[data-fight-select]')}.hidden,
  arena: !${$('[data-fight-arena]')}.hidden,
})`;

async function startMatch(query = '') {
  await p.goto(`${B}/play/${query}`);
  await p.until($('[data-fighter]'), 'a fighter card');
  await p.eval(`${$('[data-fighter]')}.click()`);
  await p.until(shown('[data-fight-arena]'), 'the arena');
}

async function search(q) {
  // Mark what the last search left, so the wait below ends on the new result
  // and not on the old one (the live site answers slower than dist/).
  await p.eval(`(() => {
    for (const l of document.querySelectorAll('[data-results] li')) l.dataset.old = '1';
    ${$('[data-status]')}.textContent = '';
    const i = ${$('#search-q')};
    i.focus();
    i.value = ${JSON.stringify(q)};
    i.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await p.until(
    `${$('[data-status]')}.textContent.trim() && !${$('[data-results] li[data-old]')}`,
    `search results for ${q}`,
    15000,
  );
  return JSON.parse(
    await p.eval(`JSON.stringify({
      status: ${$('[data-status]')}.textContent,
      hits: [...document.querySelectorAll('[data-results] li a')].map(
        (a) => a.querySelector('.s-cat')?.textContent ?? '',
      ),
    })`),
  );
}

/** Opens the command line of the TUI skin, types a command and submits it. */
async function command(text) {
  await p.key(':', { code: 'Semicolon', text: ':' });
  await p.until(`${$('form[data-search]')}.dataset.mode === 'cmd'`, 'the command line');
  await p.type(text);
  await p.sleep(150);
  await p.eval(`${$('form[data-search]')}.requestSubmit()`);
}

const areasShown = `JSON.stringify([...new Set([...document.querySelectorAll('li[data-area]')]
  .filter((l) => getComputedStyle(l).display !== 'none').map((l) => l.dataset.area))].sort())`;

// Where the checks gate a deploy, a skip must not pass for a green run.
test('the browser checks can run here', { skip: !process.env.WKD_BROWSER_REQUIRED }, () => {
  assert.equal(skip, false);
});

describe('the built site in a browser', { skip }, () => {
  before(async () => {
    if (!live) {
      server = await serve(dist);
      B = server.url;
    }
    p = await launch();
  });
  after(async () => {
    await p?.close();
    await server?.close();
  });

  test('the start page has its two doors and the play strip', async () => {
    await p.goto(`${B}/`);
    assert.equal(await p.eval(`document.querySelectorAll('.m-door').length`), 2);
    assert.ok(await p.eval(`!!${$('.m-strip a[href$="/play/"]')}`));
  });

  test('both skins link to the documentation site after the areas, a presence does not', async () => {
    const links = (nav) =>
      p.eval(
        `[...document.querySelectorAll('${nav} a[href^="https://"]')].map((a) => a.textContent.trim().replace(/^▸\\s*/, '') + ' ' + a.href).join()`,
      );
    for (const page of ['/', '/apps/']) {
      await p.goto(`${B}${page}`);
      assert.equal(await links('.m-nav'), 'Documentation https://wkdsteve.github.io/', page);
      await p.goto(`${B}/tui${page}`);
      assert.equal(await links('.tui-side'), 'docs/ https://wkdsteve.github.io/', page);
    }
    await p.goto(`${B}/native/`);
    assert.equal(await links('.m-nav'), '');
    await p.goto(`${B}/tui/native/`);
    assert.equal(await links('.tui-side'), '');
  });

  test('the header fits at every width: the navigation takes its own row before it is cut off', async () => {
    try {
      for (const width of [375, 780, 900, 1024, 1120, 1280]) {
        await p.viewport(width, 800, false);
        for (const page of ['/', '/native/']) {
          await p.goto(`${B}${page}`);
          const over = await p.eval(
            `Math.max(...[...document.querySelectorAll('.m-header, .m-nav > *')].map((e) => Math.ceil(e.getBoundingClientRect().right))) - document.documentElement.clientWidth`,
          );
          assert.ok(over <= 0, `${page} at ${width} px: ${over} px too wide`);
        }
      }
    } finally {
      await p.viewport(1280, 900, false);
    }
  });

  test('every plugin shows its icon on the roster and on its page, and the file is served as a PNG', async () => {
    await p.goto(`${B}/nvim/`);
    const tiles = JSON.parse(
      await p.eval(`JSON.stringify([...document.querySelectorAll('.roster .m-card')].map((t) => ({
        slug: t.dataset.nav.replace('p/', ''),
        src: t.querySelector('.m-app-icon')?.getAttribute('src') ?? null,
      })))`),
    );
    assert.ok(tiles.length > 30, 'the roster lists the plugins');
    assert.deepEqual(
      tiles.filter((t) => !t.src?.endsWith(`/app-icons/${t.slug}.png`)).map((t) => t.slug),
      [],
    );
    // The lazy images of a tile far down are not loaded yet, so the files are asked for directly.
    const served = JSON.parse(
      await p.eval(`Promise.all([...document.querySelectorAll('.roster .m-app-icon')].map(async (i) => {
        const r = await fetch(i.src);
        return r.ok && r.headers.get('content-type') === 'image/png' && (await r.arrayBuffer()).byteLength > 200;
      })).then((all) => JSON.stringify(all.filter((ok) => !ok).length))`),
    );
    assert.equal(served, 0, 'every icon is a PNG that is served');
    await p.goto(`${B}/p/hover/`);
    await p.until(
      `!!${$('.m-apppage-icon')} && ${$('.m-apppage-icon')}.naturalWidth > 0`,
      'the icon of the plugin page',
    );
  });

  test('the pictures of the connections are served as PNGs: the overviews', async () => {
    const served = async (url, selector) => {
      await p.goto(`${B}${url}`);
      return JSON.parse(
        await p.eval(`Promise.all([...document.querySelectorAll(${JSON.stringify(selector)})].map(async (i) => {
          const r = await fetch(i.src);
          return {
            ok: r.ok,
            type: r.headers.get('content-type'),
            bytes: (await r.arrayBuffer()).byteLength,
            alt: i.alt.length > 20,
            // on a phone the picture is shrunk to a quarter: it opens on its own at full size
            linked: i.closest('a')?.href === i.src,
            hint: !!i.closest('section').querySelector('.m-graph-hint'),
          };
        })).then((all) => JSON.stringify(all))`),
      );
    };
    // The start page shows two: the matrix of the families and the map of everything. The page of a repository shows
    // its connections as cards (the test after the next), the picture only behind a link.
    const cases = [
      ['/', '.m-graph img', 2],
      ['/nvim/', '.m-graph img', 1],
      ['/apps/', '.m-graph img', 1],
    ];
    for (const [url, selector, count] of cases) {
      const found = await served(url, selector);
      assert.equal(found.length, count, `${url} has ${count} picture(s) of connections`);
      for (const [n, picture] of found.entries()) {
        assert.deepEqual(
          [
            picture.ok,
            picture.type,
            picture.bytes > 5000,
            picture.alt,
            picture.linked,
            picture.hint,
          ],
          [true, 'image/png', true, true, true, true],
          `${url}, picture ${n + 1}`,
        );
      }
    }
  });

  test('on a phone the picture of the connections is drawn across the column, not shrunk to nothing', async () => {
    // Served is not yet shown: the picture sits in a link and loads lazily, so check it is drawn at phone width.
    try {
      await p.viewport(375, 800, true);
      for (const url of ['/nvim/', '/apps/']) {
        await p.goto(`${B}${url}`);
        await p.eval(`document.querySelector('.m-graph img').scrollIntoView({ block: 'center' })`);
        const width = await p.until(
          `(() => { const i = document.querySelector('.m-graph img'); return i.naturalWidth > 0 && Math.round(i.getBoundingClientRect().width); })()`,
          `the picture on ${url} loads and has a width`,
        );
        assert.ok(width > 300, `${url}: drawn ${width} px wide`);
        const hint = await p.eval(
          `getComputedStyle(document.querySelector('.m-graph-hint')).display`,
        );
        assert.equal(hint, 'block', `${url}: the phone is told to tap it`);
      }
    } finally {
      await p.send('Emulation.clearDeviceMetricsOverride');
    }
  });

  test('without script the start page shows its content', async () => {
    await p.noScript(true);
    try {
      await p.goto(`${B}/`);
      // Script is off, so the page cannot be asked; the DOM can.
      const { root } = (await p.send('DOM.getDocument', { depth: 0 })).result;
      const found = await p.send('DOM.querySelectorAll', {
        nodeId: root.nodeId,
        selector: '.m-door',
      });
      assert.equal(found.result.nodeIds.length, 2);
      const box = await p.send('DOM.getBoxModel', { nodeId: found.result.nodeIds[0] });
      assert.ok(box.result.model.height > 50, 'the door has a size without script');
    } finally {
      await p.noScript(false);
    }
  });

  // Every link of the page but the button to all projects, as paths.
  const ownLinks = `JSON.stringify([...document.querySelectorAll('a[href]')]
    .filter((a) => !a.hasAttribute('data-all-projects'))
    .map((a) => new URL(a.getAttribute('href'), location.href).pathname))`;

  test('a presence shows only its own repositories: no plugin among the apps, no app among the plugins', async () => {
    for (const skin of ['', '/tui']) {
      for (const art of ['native', 'desktop', 'mobile', 'web']) {
        await p.goto(`${B}${skin}/${art}/`);
        const links = JSON.parse(await p.eval(ownLinks));
        const entries = links.filter((h) => /\/apps\/[^/]+\/$/.test(h));
        assert.ok(entries.length > 0, `${skin}/${art}/ lists its entries`);
        assert.deepEqual(
          // its own activity (/<art>/activity/) is part of it; the one of the workshop is not
          links.filter(
            (h) => /\/wkd\/(tui\/)?(p|nvim|activity|play)\//.test(h) || /\/wkd\/(tui\/)?$/.test(h),
          ),
          [],
          `${skin}/${art}/ links to nothing of the rest but by its button`,
        );
        if (art === 'web')
          assert.ok(
            entries.every((h) => /-web\/$/.test(h)),
            entries.join(' '),
          );
        if (art === 'mobile')
          assert.ok(
            entries.every((h) => /-mobile\/$/.test(h)),
            entries.join(' '),
          );
        if (art === 'desktop') {
          assert.deepEqual(
            entries.filter((h) => /-(web|mobile)\/$/.test(h)),
            [],
            'the desktop has no web variant and no phone app',
          );
        }
        const all = JSON.parse(
          await p.eval(
            `JSON.stringify([...document.querySelectorAll('a[data-all-projects]')].map((a) => new URL(a.getAttribute('href'), location.href).pathname))`,
          ),
        );
        assert.deepEqual(all, [`/wkd${skin}/`], `${skin}/${art}/ has one button to all projects`);
      }
      await p.goto(`${B}${skin}/nvim/`);
      const links = JSON.parse(await p.eval(ownLinks));
      assert.ok(
        links.some((h) => /\/p\/[^/]+\/$/.test(h)),
        'the plugins are listed',
      );
      assert.deepEqual(
        links.filter((h) => /\/apps\//.test(h)),
        [],
        `${skin}/nvim/ links to no app`,
      );
    }
    // appkit and lib.nvim are the foundation of their art, in a section of its own at the end.
    await p.goto(`${B}/desktop/`);
    assert.equal(
      await p.eval(
        `[...document.querySelectorAll('[data-section]')].map((s) => s.dataset.section).join(' ')`,
      ),
      'main foundation',
    );
    assert.ok(await p.eval(`!!${$('[data-section=foundation] a[href$="/apps/appkit/"]')}`));
    await p.goto(`${B}/nvim/`);
    assert.ok(await p.eval(`!!${$('[data-section=foundation] a[href$="/p/lib/"]')}`));
  });

  test('without script the button of a presence leads to all projects', async () => {
    await p.noScript(true);
    try {
      await p.goto(`${B}/native/`);
      const { root } = (await p.send('DOM.getDocument', { depth: 0 })).result;
      const found = await p.send('DOM.querySelector', {
        nodeId: root.nodeId,
        selector: 'header a[data-all-projects]',
      });
      assert.ok(found.result.nodeId, 'the button is there');
      const attrs = (await p.send('DOM.getAttributes', { nodeId: found.result.nodeId })).result
        .attributes;
      assert.equal(attrs[attrs.indexOf('href') + 1], '/wkd/');
      const box = await p.send('DOM.getBoxModel', { nodeId: found.result.nodeId });
      assert.ok(box.result.model.height >= 24, 'and has a size');
    } finally {
      await p.noScript(false);
    }
  });

  // The addresses the hits of the last search lead to.
  const hitPaths = `JSON.stringify([...document.querySelectorAll('[data-results] li a')]
    .map((a) => new URL(a.getAttribute('href'), location.href).pathname))`;

  test('the search of a presence finds only its repositories', async () => {
    // the whole workshop: plugins and apps
    await p.goto(`${B}/`);
    await search('tasks');
    const all = JSON.parse(await p.eval(hitPaths));
    assert.ok(
      all.some((h) => /\/p\//.test(h)) && all.some((h) => /\/apps\//.test(h)),
      all.join(' '),
    );
    // no presence page is a hit: the lists are no second copy of the repositories
    assert.deepEqual(
      all.filter((h) => /\/wkd\/(tui\/)?(native|desktop|mobile|web)\//.test(h)),
      [],
    );
    await p.escape();
    await p.goto(`${B}/desktop/`);
    const r = await search('tasks');
    const desktop = JSON.parse(await p.eval(hitPaths));
    assert.ok(desktop.length > 0, r.status);
    assert.match(r.status, /in desktop/);
    for (const h of desktop)
      assert.match(h, /\/apps\/(?![^/]*-(web|mobile)\/)/, `/desktop/ finds ${h}`);
    await p.escape();
    await p.goto(`${B}/nvim/`);
    await search('tasks');
    const nvim = JSON.parse(await p.eval(hitPaths));
    assert.ok(nvim.length > 0);
    for (const h of nvim) assert.match(h, /\/p\//, `/nvim/ finds ${h}`);
    await p.escape();
    // the TUI skin runs the same search, with the same scope on its form
    for (const art of ['desktop', 'nvim']) {
      await p.goto(`${B}/tui/${art}/`);
      assert.equal(await p.eval(`${$('form[data-search]')}.dataset.scope`), art);
    }
  });

  test('the activity and the ticker of a presence show only the commits of its repositories', async () => {
    const repoLinks = (sel) =>
      `JSON.stringify([...document.querySelectorAll(${JSON.stringify(sel)})]
        .map((a) => new URL(a.getAttribute('href'), location.href).pathname))`;
    await p.goto(`${B}/activity/`);
    const whole = JSON.parse(await p.eval(repoLinks('a.cplug')));
    assert.ok(whole.some((h) => /\/p\//.test(h)) && whole.some((h) => /\/apps\//.test(h)));
    for (const skin of ['', '/tui']) {
      await p.goto(`${B}${skin}/desktop/activity/`);
      const desktop = JSON.parse(await p.eval(repoLinks('a.cplug')));
      assert.ok(desktop.length > 0, `${skin}/desktop/activity/ has commits`);
      for (const h of desktop) assert.match(h, /\/apps\/(?![^/]*-(web|mobile)\/)/, h);
      await p.goto(`${B}${skin}/nvim/activity/`);
      const nvim = JSON.parse(await p.eval(repoLinks('a.cplug')));
      assert.ok(nvim.length > 0, `${skin}/nvim/activity/ has commits`);
      for (const h of nvim) assert.match(h, /\/p\//, h);
    }
    // the ticker runs on the activity page of a presence, the folded recent commits are on its start page
    await p.goto(`${B}/desktop/activity/`);
    const ticker = JSON.parse(await p.eval(repoLinks('.ticker a')));
    assert.ok(ticker.length > 0, 'the activity of the desktop has a ticker');
    await p.goto(`${B}/desktop/`);
    const folded = JSON.parse(await p.eval(repoLinks('details[data-fold] a.cplug')));
    assert.ok(folded.length > 0, 'the desktop folds its recent commits');
    for (const h of [...ticker, ...folded]) assert.match(h, /\/apps\/(?![^/]*-(web|mobile)\/)/, h);
  });

  // The pages that lead with what the tools do: no ticker, no commit count, and the recent commits closed until a
  // click. Which of them exist depends on the checkouts of the build; the start pages always do.
  const FOLDED = [
    '/',
    '/tui/',
    '/nvim/',
    '/tui/nvim/',
    '/desktop/',
    '/tui/desktop/',
    '/p/hover/',
    '/tui/p/hover/',
    // An app whose profile keeps every type of commit: one that keeps only feat and fix may have none to fold.
    '/apps/streamtap/',
    '/tui/apps/streamtap/',
  ];

  /** Whether the build read any commit: a build without the checkouts has none, and then no page has a fold. */
  async function hasCommits() {
    await p.goto(`${B}/activity/`);
    if (await p.eval(`!!${$('.m-list li')}`)) return true;
    if (process.env.WKD_BROWSER_REQUIRED) assert.fail('no commits in the build');
    console.log('n/a  the build read no commits, so there is nothing to fold');
    return false;
  }

  test('the recent commits of a page stay folded until a click, and no figure or ticker shows them', async () => {
    if (!(await hasCommits())) return;
    const seen = [];
    let checked = 0;
    for (const path of FOLDED) {
      if (!live && !existsSync(join(dist, path, 'index.html'))) continue;
      await p.goto(`${B}${path}`);
      const state = JSON.parse(
        await p.eval(`JSON.stringify((() => {
          const fold = document.querySelector('details[data-fold="changes"]');
          const line = fold?.querySelector('li');
          // The text a visitor sees before any click: the main column without the closed fold.
          const main = document.querySelector('main').cloneNode(true);
          main.querySelector('details[data-fold]')?.remove();
          return {
            fold: !!fold,
            open: !!fold?.open,
            lines: fold ? fold.querySelectorAll('li').length : 0,
            visible: !!line && line.checkVisibility(),
            ticker: !!document.querySelector('.ticker'),
            counted: /\\b[0-9][0-9,.]*\\+? commits\\b/i.test(main.textContent),
            figure: [...document.querySelectorAll('.m-stats dt, .tui-kv dt, .m-tiles dt, .tui-tiles dt')]
              .some((d) => /commit/i.test(d.textContent)),
          };
        })())`),
      );
      checked++;
      const bad = [];
      if (!state.fold) bad.push('no fold');
      if (state.open) bad.push('open');
      if (state.lines === 0) bad.push('no commits in the fold');
      if (state.visible) bad.push('a commit visible before the click');
      if (state.ticker) bad.push('a ticker');
      if (state.counted) bad.push('a commit count outside the fold');
      if (state.figure) bad.push('a commit figure');
      if (bad.length === 0) {
        // A click on the toggle opens it, and its commits show.
        await p.eval(`${$('details[data-fold] > summary')}.click()`);
        const after = await p.eval(
          `${$('details[data-fold]')}.open && ${$('details[data-fold] li')}.checkVisibility()`,
        );
        if (!after) bad.push('the click does not show the commits');
      }
      if (bad.length) seen.push(`${path}: ${bad.join(', ')}`);
    }
    assert.ok(checked >= 4, `at least the start pages and the presences are checked (${checked})`);
    assert.deepEqual(seen, []);
  });

  test('the fold of the recent commits opens by keyboard, without script', async () => {
    if (!(await hasCommits())) return;
    await p.goto(`${B}/`);
    await p.key('Shift', { code: 'ShiftLeft', vk: 16 });
    await p.eval(`${$('details[data-fold] > summary')}.focus()`);
    assert.equal(
      await p.eval(`document.activeElement === ${$('details[data-fold] > summary')}`),
      true,
    );
    await p.key('Enter', { code: 'Enter', vk: 13, text: '\r' });
    await p.until(`${$('details[data-fold]')}.open`, 'the fold open after Enter');
    // The fold is plain HTML: the page without its scripts has it closed and with its commits.
    const html = await (await fetch(`${B}/`)).text();
    assert.match(html, /<details[^>]*data-fold="changes"(?![^>]*\sopen)[^>]*>/);
  });

  // What the tools do (Showcase.astro): a card per tool with a picture, its sentence and one link to its page.
  const showCards = `JSON.stringify([...document.querySelectorAll('[data-showcase] article')].map((a) => {
    const img = a.querySelector('img');
    const links = a.querySelectorAll('a');
    const box = img?.getBoundingClientRect();
    img?.scrollIntoView({ block: 'center' });
    const at = img && document.elementFromPoint(...(() => {
      const r = img.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    })());
    return {
      first: a.firstElementChild === img,
      lazy: img?.getAttribute('loading') ?? '',
      alt: img?.alt ?? '',
      sized: !!img && Number(img.getAttribute('width')) > 0 && Number(img.getAttribute('height')) > 0,
      wide: box ? Math.round(box.width) : 0,
      links: links.length,
      href: links[0]?.getAttribute('href') ?? '',
      name: links[0]?.textContent.trim() ?? '',
      picture: !!at && at.closest('a') === links[0],
      tag: a.querySelector('p')?.textContent.trim() ?? '',
    };
  }))`;

  test('the start page shows what the tools do: a picture of each, its sentence and a link to its page', async () => {
    const names = {};
    for (const skin of ['', '/tui']) {
      await p.goto(`${B}${skin}/`);
      const cards = JSON.parse(await p.eval(showCards));
      if (cards.length === 0 && !process.env.WKD_BROWSER_REQUIRED) {
        console.log(`n/a  ${skin}/: the build has no tool with a picture (no checkouts)`);
        return;
      }
      assert.ok(cards.length >= 4, `${skin}/: ${cards.length} tools shown`);
      const bad = [];
      for (const c of cards) {
        const why = [];
        if (!c.first) why.push('the picture is not first');
        if (c.lazy !== 'lazy') why.push('the picture is not lazy');
        if (!c.alt.startsWith(`${c.name}: `) || c.alt.length < c.name.length + 6)
          why.push('no alt text');
        if (!c.sized) why.push('no size up front');
        if (c.links !== 1) why.push(`${c.links} links`);
        if (!new RegExp(`^/wkd${skin}/(p|apps)/[^/]+/$`).test(c.href)) why.push(`link ${c.href}`);
        else if ((await fetch(`${B}${c.href.replace(/^\/wkd/, '')}`)).status !== 200)
          why.push(`${c.href} not found`);
        if (!c.picture) why.push('a click on the picture does not open the page');
        if (c.tag.length < 10) why.push('no sentence');
        if (why.length) bad.push(`${skin}/ ${c.name}: ${why.join(', ')}`);
      }
      assert.deepEqual(bad, []);
      names[skin || '/'] = cards.map((c) => c.name);
    }
    // One selection, both skins.
    assert.deepEqual(names['/tui'], names['/']);
    // Plain HTML: the page without its scripts has the cards, their pictures lazy.
    const html = await (await fetch(`${B}/`)).text();
    assert.match(html, /<section[^>]*data-showcase[^>]*>[\s\S]*?<img[^>]*loading="lazy"/);
  });

  test('on a phone the cards of the tools keep inside the column, and no placeholder height stands in for them', async () => {
    try {
      await p.viewport(375, 800, true);
      const wide = [];
      for (const skin of ['', '/tui']) {
        await p.goto(`${B}${skin}/`);
        // The cards stand near the top of the page: no placeholder height may stand in for them until they are
        // laid out (content-visibility: auto, as the days of the activity page have), or the page jumps when
        // they are (Lighthouse measured a layout shift of 0.133 on /tui/ once, the limit is 0.1).
        const lazy = await p.eval(
          `getComputedStyle(document.querySelector('[data-showcase]')).contentVisibility`,
        );
        if (lazy === 'auto') wide.push(`${skin}/ laid out late (content-visibility: auto)`);
        const cards = JSON.parse(await p.eval(showCards));
        const scroll = await p.eval('document.documentElement.scrollWidth');
        if (scroll > 375) wide.push(`${skin}/ scrolls ${scroll}`);
        for (const c of cards)
          if (c.wide > 375 || c.wide < 200) wide.push(`${skin}/ ${c.name} ${c.wide}px`);
      }
      assert.deepEqual(wide, []);
    } finally {
      await p.send('Emulation.clearDeviceMetricsOverride');
    }
  });

  // The families of the registry with two entries or more on the site under
  // test, each with the pages of its entries (p/<slug>/ or apps/<slug>/). A
  // build without some checkouts has no page for their entries.
  const families = () => {
    const reg = JSON.parse(
      readFileSync(new URL('../../src/data/registry.json', import.meta.url), 'utf8'),
    );
    const by = new Map();
    for (const e of reg.plugins) {
      if (!e.family) continue;
      const slug = e.name.replace(/\.nvim$/, '');
      const page = (e.kind ?? 'plugin') === 'plugin' ? `p/${slug}/` : `apps/${slug}/`;
      if (!live && !existsSync(join(dist, page, 'index.html'))) continue;
      by.set(e.family, [...(by.get(e.family) ?? []), page]);
    }
    return [...by].filter(([, pages]) => pages.length >= 2);
  };

  test('the presence of a family shows exactly its repositories, in both skins', async () => {
    const fams = families();
    assert.ok(
      fams.some(([f]) => f === 'tasks'),
      fams.map(([f]) => f).join(' '),
    );
    for (const [family, pages] of fams) {
      for (const skin of ['', '/tui']) {
        await p.goto(`${B}${skin}/${family}/`);
        const shown = JSON.parse(await p.eval(ownLinks))
          .map((h) => h.replace(/^\/wkd\/(tui\/)?/, ''))
          .filter((h) => /^(p|apps)\/[^/]+\/$/.test(h));
        assert.deepEqual([...new Set(shown)].sort(), [...pages].sort(), `${skin}/${family}/`);
        assert.equal(
          await p.eval(`document.querySelectorAll('a[data-all-projects]').length`),
          1,
          `${skin}/${family}/ has its button to all projects`,
        );
        await p.goto(`${B}${skin}/${family}/activity/`);
        for (const h of JSON.parse(
          await p.eval(`JSON.stringify([...document.querySelectorAll('a.cplug')]
            .map((a) => new URL(a.getAttribute('href'), location.href).pathname))`),
        )) {
          assert.ok(pages.includes(h.replace(/^\/wkd\/(tui\/)?/, '')), `${family} activity: ${h}`);
        }
      }
    }
    // the search of a family finds only its entries
    await p.goto(`${B}/tasks/`);
    const r = await search('tasks');
    const hits = JSON.parse(await p.eval(hitPaths)).map((h) => h.replace(/^\/wkd\//, ''));
    assert.ok(hits.length > 0, r.status);
    const tasks = new Map(fams).get('tasks');
    for (const h of hits)
      assert.ok(
        tasks.some((pg) => h.startsWith(pg)),
        `/tasks/ finds ${h}`,
      );
    await p.escape();
    // casedesk is private: no presence, no word of it on the pages of the families
    assert.equal((await fetch(`${B}/casedesk/`)).status, 404);
    for (const [family] of fams) {
      assert.doesNotMatch(await (await fetch(`${B}/${family}/`)).text(), /casedesk/i, family);
    }
  });

  test('every page of a presence is in the sitemap once, and names the modern page as canonical', async () => {
    const here = (url) => `${new URL(B).origin}${new URL(url).pathname}`;
    const index = await (await fetch(`${B}/sitemap-index.xml`)).text();
    const locs = [];
    for (const [, part] of index.matchAll(/<loc>([^<]+)<\/loc>/g)) {
      const text = await (await fetch(here(part))).text();
      locs.push(...[...text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname));
    }
    assert.equal(new Set(locs).size, locs.length, 'no address twice in the sitemap');
    for (const art of [
      ...['native', 'desktop', 'mobile', 'web', 'nvim'],
      ...families().map(([f]) => f),
    ]) {
      for (const page of [`${art}/`, `${art}/activity/`]) {
        for (const skin of ['', 'tui/']) {
          const path = `/wkd/${skin}${page}`;
          assert.equal(locs.filter((l) => l === path).length, 1, `${path} once in the sitemap`);
          const html = await (await fetch(here(`${B}/${skin}${page}`))).text();
          const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
          assert.equal(canonical && new URL(canonical).pathname, `/wkd/${page}`, path);
          assert.doesNotMatch(
            html,
            /data-pagefind-body/,
            `${path} is no second copy in the search`,
          );
        }
      }
    }
  });

  test('a web variant says how to open it, a kit how to use it, and neither offers a download', async () => {
    const text = `document.querySelector('main').textContent.replace(/\\s+/g, ' ')`;
    for (const skin of ['', 'tui/']) {
      for (const [slug, says] of [
        ['tasks-web', /Open file:\/\/\/\S+\/tasks\.html in Chrome/],
        ['testing-web', /Open file:\/\/\/\S+\/testing\.html in Chrome/],
        ['appkit', /appkit-hub = \{ git = "https:\/\/github\.com\/WKDSteve\/appkit", tag = /],
      ]) {
        await p.goto(`${B}/${skin}apps/${slug}/`);
        const t = await p.eval(text);
        assert.doesNotMatch(t, /No build to download/, `${skin}${slug}: no download promised`);
        assert.match(t, says, `${skin}${slug}: says how, from its README`);
        if (slug.endsWith('-web'))
          assert.match(
            t,
            new RegExp(`git clone https://github.com/WKDSteve/${slug}`),
            `${skin}${slug}: clone`,
          );
      }
      // The code boxes of an app page carry no lazy.nvim label: that is the plugin page's.
      await p.goto(`${B}/${skin}apps/pult/`);
      assert.equal(
        await p.eval(
          `[...document.querySelectorAll('pre')].some((e) => getComputedStyle(e, '::before').content.includes('lazy'))`,
        ),
        false,
        `${skin}pult: no lazy.nvim label`,
      );
    }
    // tasks-desktop says "Status: in use": the kicker (modern) and the status line (TUI) show it.
    await p.goto(`${B}/apps/tasks-desktop/`);
    assert.equal(
      await p.eval(`document.querySelector('.m-kicker .m-status')?.textContent`),
      'in use',
    );
    await p.goto(`${B}/tui/apps/tasks-desktop/`);
    assert.match(
      await p.eval(
        `[...document.querySelectorAll('.tui-kv dt')].find((d) => d.textContent === 'status')?.nextElementSibling.textContent`,
      ),
      /^in use/,
    );
  });

  test('a TUI repository page shows its connections and combos, without script, narrow and wide', async () => {
    const facts = `JSON.stringify({
      heads: [...document.querySelectorAll('.tui-h2')].map((h) => h.textContent.trim()),
      conns: [...document.querySelectorAll('[data-tui-conns] [data-conn] > a:first-child')].map((a) => [a.textContent.trim(), new URL(a.href).pathname]),
      sides: [...document.querySelectorAll('[data-tui-conns] [data-side]')].map((s) => s.dataset.side),
      combos: [...document.querySelectorAll('.tui-combos [data-combo]')].map((c) => c.querySelectorAll('a').length),
      combosText: [...document.querySelectorAll('.tui-combos [data-combo]')].map((c) => c.textContent.replace(/\\s+/g, ' ')),
      picture: document.querySelector('[data-tui-conns] p a')?.getAttribute('href') ?? null,
      inside: [...document.querySelectorAll('[data-tui-conns] li, .tui-combos li')].every((l) => l.getBoundingClientRect().right <= innerWidth),
      wide: document.documentElement.scrollWidth > innerWidth,
    })`;
    try {
      await p.noScript(true);
      for (const [width, mobile] of [
        [375, true],
        [1280, false],
      ]) {
        await p.viewport(width, 800, mobile);
        await p.goto(`${B}/tui/p/ui/`);
        const ui = JSON.parse(await p.eval(facts));
        assert.ok(ui.heads.includes('connections'), `${width}px: ui has connections`);
        assert.ok(ui.heads.includes('combos'), `${width}px: ui has combos`);
        assert.ok(ui.conns.length > 0, 'the neighbours are listed');
        for (const [name, path] of ui.conns) {
          if (path.startsWith('/wkd/'))
            assert.match(path, /^\/wkd\/tui\//, `${name} stays in the TUI skin`);
        }
        assert.ok(
          ui.combos.length > 0 && ui.combos.every((n) => n > 0),
          'each combo names its other members',
        );
        for (const t of ui.combosText) assert.doesNotMatch(t, / ,/, 'no space before a comma');
        assert.equal(ui.inside, true, `${width}px: every line inside the screen`);
        assert.equal(ui.wide, false, `${width}px: the page is no wider than the screen`);

        await p.goto(`${B}/tui/apps/pult/`);
        const app = JSON.parse(await p.eval(facts));
        assert.ok(app.heads.includes('connections'), 'an app page has connections');
        assert.ok(!app.heads.includes('combos'), 'an app page has no combos');
        assert.equal(app.wide, false, `${width}px: the app page is no wider than the screen`);

        // lib.nvim lists every plugin on one line: its page links the picture instead.
        await p.goto(`${B}/tui/p/lib/`);
        const lib = JSON.parse(await p.eval(facts));
        assert.ok(lib.heads.includes('connections'));
        assert.match(lib.picture ?? '', /\.(png|svg|webp)$/, 'lib.nvim links the picture');
      }
    } finally {
      await p.noScript(false);
      await p.send('Emulation.clearDeviceMetricsOverride');
    }
  });

  test('no page scrolls sideways on a phone or a tablet', async () => {
    const paths = [
      '/',
      '/nvim/',
      '/nvim/stack/',
      '/apps/',
      '/apps/pult/',
      '/p/ui/',
      '/play/',
      '/activity/',
      '/tui/',
      '/tui/apps/',
      '/tui/p/ui/',
      '/tui/apps/pult/',
      // a long path in the statusline
      '/tui/apps/tasks-desktop/',
      // the presences: an art, a family, the activity of one, in both skins
      '/desktop/',
      '/tasks/',
      '/desktop/activity/',
      '/tui/desktop/',
      '/tui/tasks/',
    ];
    try {
      const wide = [];
      // A phone emulated with `mobile` widens its layout viewport to a page that is wider than the screen (innerWidth
      // grows with it), so the page is measured against the width that was set, and 375 px also without the phone
      // emulation (as a narrow desktop window and the Playwright engine of the sheets see it).
      for (const [width, mobile] of [
        [375, true],
        [375, false],
        [768, false],
      ]) {
        await p.viewport(width, 800, mobile);
        for (const path of paths) {
          await p.goto(`${B}${path}`);
          const [scroll, inner] = JSON.parse(
            await p.eval(`JSON.stringify([document.documentElement.scrollWidth, innerWidth])`),
          );
          if (scroll > width || inner !== width)
            wide.push(`${width}px${mobile ? ' mobile' : ''} ${path} ${scroll}/${inner}`);
        }
      }
      assert.deepEqual(wide, []);
    } finally {
      await p.send('Emulation.clearDeviceMetricsOverride');
    }
  });

  // The fixed list above takes one page of a kind; the text of a plugin or an app page comes from its repository (a
  // status note, the sentence of a connection, a docs name), so a long run without a space shows on one page only
  // (gitsuite: require("diff").run("target=git:HEAD") in a connection). Every one of them is measured, in both skins.
  // The icon of the name goes above it only where not even the longest word of the name fits beside it.
  const iconPlace = `(() => {
    const t = document.querySelector('.m-apppage-title');
    const icon = t?.querySelector('.m-apppage-icon');
    if (!icon) return null;
    const h1 = t.querySelector('h1');
    const probe = h1.cloneNode(true);
    probe.style.cssText = 'position: absolute; visibility: hidden; inline-size: min-content; flex: none';
    t.append(probe);
    const word = probe.getBoundingClientRect().width;
    probe.remove();
    const gap = parseFloat(getComputedStyle(t).columnGap) || 0;
    const fits = icon.getBoundingClientRect().width + gap + word <= t.clientWidth + 0.5;
    const beside = icon.getBoundingClientRect().right <= h1.getBoundingClientRect().left;
    return beside === fits ? null : (beside ? 'beside, though the word does not fit' : 'above, though the word fits');
  })()`;
  test('no plugin or app page scrolls sideways on a phone, and its icon stays beside a name that can wrap', {
    skip: live && 'needs the built dist',
  }, async () => {
    const pages = indexPages(dist)
      .filter((a) => /^(tui\/)?(p|apps)\/[^/]+\/$/.test(a))
      .sort();
    if (process.env.WKD_BROWSER_REQUIRED)
      assert.ok(
        pages.some((a) => a.startsWith('p/')),
        'plugin pages in the build',
      );
    try {
      await p.viewport(375, 800, true);
      const wide = [];
      for (const a of pages) {
        await p.goto(`${B}/${a}`);
        const [scroll, inner] = JSON.parse(
          await p.eval(`JSON.stringify([document.documentElement.scrollWidth, innerWidth])`),
        );
        if (scroll > 375 || inner !== 375) wide.push(`/${a} ${scroll}/${inner}`);
        const place = await p.eval(iconPlace);
        if (place) wide.push(`/${a} icon ${place}`);
      }
      assert.deepEqual(wide, []);
    } finally {
      await p.send('Emulation.clearDeviceMetricsOverride');
    }
  });

  test('on a phone the subject of a commit has the width of its line, not a column one word wide', async () => {
    try {
      await p.viewport(375, 800, true);
      const narrow = [];
      for (const path of ['/', '/nvim/', '/activity/']) {
        await p.goto(`${B}${path}`);
        // The recent commits of the start pages are folded: open them, as a visitor does, to measure their lines.
        await p.eval(
          `document.querySelectorAll('details[data-fold]').forEach((d) => { d.open = true; })`,
        );
        const rows = JSON.parse(
          await p.eval(`JSON.stringify([...document.querySelectorAll('.m-list li')]
            .filter((l) => l.querySelector('.cplug') && l.querySelector('.csubj'))
            .slice(0, 12)
            .map((l) => {
              const s = l.querySelector('.csubj').getBoundingClientRect();
              const line = l.getBoundingClientRect();
              return [s.left - line.left, s.top - l.querySelector('time').getBoundingClientRect().bottom];
            }))`),
        );
        assert.ok(rows.length > 0, `${path} lists commits with their repository`);
        // The subject is a flex item as wide as its text, so a short one is
        // narrow anywhere. What says it has the line: it starts at the left
        // edge, below the date, instead of to the right of date, mark and name.
        for (const [indent, below] of rows) {
          if (indent > 2 || below < 0) narrow.push(`${path} indent ${Math.round(indent)}`);
        }
      }
      assert.deepEqual(narrow, []);
    } finally {
      await p.send('Emulation.clearDeviceMetricsOverride');
    }
  });

  test('the activity filter shows one area, by click and by address', async () => {
    await p.goto(`${B}/activity/`);
    assert.deepEqual(JSON.parse(await p.eval(areasShown)), ['apps', 'plugins']);
    await p.eval(`${$('label[for=area-apps]')}.click()`);
    assert.deepEqual(JSON.parse(await p.eval(areasShown)), ['apps']);
    await p.eval(`location.hash = '#area-plugins'`);
    await p.until(`${$('input[name=area]:checked')}.id === 'area-plugins'`, 'the hash to apply');
    assert.deepEqual(JSON.parse(await p.eval(areasShown)), ['plugins']);
    await p.goto(`${B}/`);
    await p.goto(`${B}/activity/#area-apps`);
    assert.deepEqual(JSON.parse(await p.eval(areasShown)), ['apps']);
  });

  test('a search hit says what it is, and a prefix keeps the search in one area', async () => {
    await p.goto(`${B}/`);
    const all = await search('tasks');
    assert.ok(all.hits.length > 1, all.status);
    assert.ok(
      all.hits.some((h) => h.startsWith('app')),
      `an app among: ${all.hits.join(' | ')}`,
    );
    assert.ok(
      all.hits.some((h) => !h.startsWith('app')),
      'and something that is none',
    );
    const apps = await search('app: tasks');
    assert.ok(apps.hits.length > 0, apps.status);
    for (const h of apps.hits) assert.match(h, /^(app|web|phone app|foundation)/);
    const none = await search('app: zzzzqqq');
    assert.equal(none.hits.length, 0);
    await p.escape();
  });

  test('picking a fighter opens the arena, Escape ends the match', async () => {
    await startMatch();
    assert.deepEqual(JSON.parse(await p.eval(fight)), { select: false, arena: true });
    assert.match(await p.eval(`${$('[data-fight-timer]')}.textContent`), /^\d+$/);
    await p.eval(`document.activeElement?.blur()`);
    await p.escape();
    await p.until(shown('[data-fight-select]'), 'the fighter select after Escape');
    assert.deepEqual(JSON.parse(await p.eval(fight)), { select: true, arena: false });
  });

  test('Escape on a focused search result closes the search and leaves the match', async () => {
    await startMatch();
    const found = await search('tasks');
    assert.ok(found.hits.length > 0);
    await p.eval(`${$('[data-results] a')}.focus()`);
    await p.escape();
    await p.sleep(300);
    assert.deepEqual(JSON.parse(await p.eval(fight)), { select: false, arena: true });
  });

  test('?sim=wasm runs the match on the WebAssembly core', async () => {
    await startMatch('?sim=wasm');
    await p.until(
      `/WebAssembly/.test(${$('[data-fight-core]')}.textContent)`,
      'the legend to name the WebAssembly core',
    );
  });

  test('four fighters to pick; a match starts with full bars and a running clock', async () => {
    await p.goto(`${B}/play/`);
    await p.until($('[data-fighter]'), 'a fighter card');
    assert.equal(await p.eval(`document.querySelectorAll('[data-fighter]').length`), 4);
    await startMatch();
    const bars = JSON.parse(
      await p.eval(`JSON.stringify(['player', 'enemy'].map((who) => {
        const bar = document.querySelector('[data-fight-health="' + who + '"]');
        return Math.round((bar.getBoundingClientRect().width / bar.parentElement.getBoundingClientRect().width) * 100);
      }))`),
    );
    assert.deepEqual(bars, [100, 100]);
    // The bars scale (compositor), they do not animate their width; reduced motion makes them jump.
    const bar = $('[data-fight-health="player"]');
    const motion = () =>
      p.eval(
        `JSON.stringify([getComputedStyle(${bar}).transitionProperty, getComputedStyle(${bar}).transitionDuration])`,
      );
    const [prop, dur] = JSON.parse(await motion());
    assert.equal(prop, 'transform');
    assert.notEqual(dur, '0s');
    await p.send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
    });
    assert.equal(JSON.parse(await motion())[1], '0s', 'no transition under reduced motion');
    await p.send('Emulation.setEmulatedMedia', { features: [] });
    const start = Number(await p.eval(`${$('[data-fight-timer]')}.textContent`));
    assert.equal(start, 60);
    await p.until(`Number(${$('[data-fight-timer]')}.textContent) < 60`, 'the clock to run');
  });

  test('text fields are 16px or more, so iOS does not zoom into them on focus', async () => {
    for (const page of ['/', '/tui/']) {
      await p.goto(`${B}${page}`);
      const px = Number(await p.eval(`parseFloat(getComputedStyle(${$('#search-q')}).fontSize)`));
      assert.ok(px >= 16, `${page} search field is ${px}px`);
    }
    await p.goto(`${B}/play/`);
    const area = Number(
      await p.eval(`parseFloat(getComputedStyle(${$('[data-fight-code-in]')}).fontSize)`),
    );
    assert.ok(area >= 16, `the code field is ${area}px`);
  });

  test('numbers that change are set in tabular figures, and the door titles balance their lines', async () => {
    await p.goto(`${B}/play/`);
    for (const sel of ['.fight-timer', '.fight-record']) {
      assert.match(
        await p.eval(`getComputedStyle(${$(sel)}).fontVariantNumeric`),
        /tabular-nums/,
        sel,
      );
    }
    await p.goto(`${B}/`);
    assert.match(
      await p.eval(`getComputedStyle(${$('.search-status')}).fontVariantNumeric`),
      /tabular-nums/,
    );
    // text-wrap is progressive: where the browser knows it, the title uses it.
    if (await p.eval(`CSS.supports('text-wrap', 'balance')`)) {
      assert.equal(
        await p.eval(`getComputedStyle(${$('.m-door-title')}).textWrapStyle`),
        'balance',
      );
    }
  });

  test('code, keys and names are not translated by a page translator', async () => {
    // HTMLElement.translate reflects the attribute with its inheritance: false inside translate="no".
    const pages = live
      ? ['/', '/tui/', '/play/', '/nvim/stack/', '/tui/nvim/stack/']
      : indexPages(dist).map((f) => `/${f}`);
    const seen = [];
    for (const page of pages) {
      await p.goto(`${B}${page}`);
      const bad = JSON.parse(
        await p.eval(`JSON.stringify([...document.querySelectorAll(
          'code, kbd, pre:not(.vd-text), var, .m-card-name, .display--name, .tui-list .name, [data-vimdoc]'
        )].filter((e) => e.translate).map((e) => e.tagName + '.' + e.className))`),
      );
      if (bad.length) seen.push(`${page}: ${bad.slice(0, 4).join(', ')}`);
    }
    assert.deepEqual(seen, []);
  });

  test('a list with nothing in it says so, in both skins', async () => {
    // The build here has no repositories to read, so these lists are really empty. With content they are not.
    for (const [page, what] of [
      ['/nvim/', 'plugins'],
      ['/tui/nvim/', 'plugins'],
      ['/apps/', 'apps'],
      ['/tui/apps/', 'apps'],
      ['/activity/', 'commits'],
      ['/tui/activity/', 'commits'],
    ]) {
      await p.goto(`${B}${page}`);
      const empty = await p.eval(
        `!${$('.roster .m-card, .tui-table a, .m-list li, .tui-list li')}`,
      );
      if (!empty) continue;
      assert.match(
        await p.eval(`${$('p.empty')}?.textContent ?? ''`),
        new RegExp(`No ${what} yet`),
        page,
      );
    }
  });

  test('the page keeps clear of a notch, and taps act at once', async () => {
    for (const page of ['/', '/tui/']) {
      await p.goto(`${B}${page}`);
      assert.match(await p.eval(`${$('meta[name=viewport]')}.content`), /viewport-fit=cover/);
      assert.equal(
        await p.eval(`getComputedStyle(${$('a[href]')}).touchAction`),
        'manipulation',
        page,
      );
      assert.match(
        await p.eval(
          `getComputedStyle(${$('a[href]')}).getPropertyValue('-webkit-tap-highlight-color')`,
        ),
        /^color\(srgb [\d. ]+ \/ 0\.35\)$/,
        `${page}: the tap colour is the skin's accent at 35%`,
      );
      // A notch: Chrome can fake the insets of a device (where it knows the command).
      const faked = await p.send('Emulation.setSafeAreaInsetsOverride', {
        insets: { top: 40, left: 20, right: 20, bottom: 30 },
      });
      assert.equal(faked.error, undefined, 'this Chrome fakes insets');
      {
        const pad = JSON.parse(
          await p.eval(
            `JSON.stringify((({ paddingTop, paddingRight, paddingBottom, paddingLeft }) => [paddingTop, paddingRight, paddingBottom, paddingLeft])(getComputedStyle(document.body)))`,
          ),
        );
        assert.deepEqual(
          pad,
          ['40px', '20px', '30px', '20px'],
          `${page} body padding follows the insets`,
        );
        assert.equal(
          await p.eval(
            `document.documentElement.scrollWidth <= document.documentElement.clientWidth`,
          ),
          true,
          'no sideways scroll with insets',
        );
        await p.send('Emulation.setSafeAreaInsetsOverride', {
          insets: { top: 0, left: 0, right: 0, bottom: 0 },
        });
      }
    }
    // The match pads keep their own touch-action (none: the finger is the controller).
    await startMatch();
    assert.equal(
      await p.eval(`getComputedStyle(${$('.fight-touch-move button')}).touchAction`),
      'none',
    );
  });

  test('everything that is pressed is at least 24px, and 44px on a touch screen', async () => {
    // Links inside a sentence (a paragraph or list item with other text around the link, however short: "Also as ai.nvim"),
    // the skip link (seen only on keyboard focus) and the radio or checkbox
    // that a label carries (the label is the target) are not counted.
    const measure = `JSON.stringify([...document.querySelectorAll(
      'a[href], button, select, input, textarea, summary, label[for], [tabindex="0"]'
    )].flatMap((e) => {
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden' || e.closest('[hidden]')) return [];
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height) return [];
      if (e.matches('.skip-link, .visually-hidden, [tabindex="-1"]')) return [];
      if (e.matches('input[type=radio], input[type=checkbox]') && e.closest('label, .filter')) return [];
      const host = e.parentElement;
      // The body of a help page (.vd-body) carries tags, references and addresses as links inside its text and headings.
      if (e.matches('a') && e.closest('.vd-body')) return [];
      if (e.matches('a') && host?.matches('p, li, dd, figcaption') && host.textContent.trim().length > e.textContent.trim().length) return [];
      return [[e.tagName.toLowerCase() + '.' + String(e.className).split(' ')[0] + ' ' + e.textContent.trim().slice(0, 20), Math.round(r.width), Math.round(r.height)]];
    }))`;
    // Besides the fixed pages, pages of every kind that real content brings: a plugin, an app, a help page, in both
    // skins (the first and the last of each kind, so a long name and a short one are both measured). The kinds exist
    // only where the checkouts do (PLUGINS_DIR; always in the deploy build): there the guard below insists on them.
    const pages = [
      '/',
      '/tui/',
      '/play/',
      '/tui/play/',
      '/nvim/',
      '/apps/',
      '/activity/',
      '/tui/nvim/',
      '/tui/activity/',
      // the presences: their header with the button to all projects, an art and a family
      '/desktop/',
      '/tui/desktop/',
      '/tasks/',
      '/tui/tasks/',
      // the 404 page in both skins, by its own address, so the browser logs no 404 (see the 404 tests below)
      '/404.html',
      '/tui/404/',
    ];
    if (!live) {
      const addresses = indexPages(dist);
      const KINDS = {
        plugin: /^(tui\/)?p\/[^/]+\/$/,
        app: /^(tui\/)?apps\/[^/]+\/$/,
        help: /^(tui\/)?p\/[^/]+\/help\/(.+\/)?$/,
      };
      const missing = [];
      for (const [kind, re] of Object.entries(KINDS)) {
        const of = addresses.filter((a) => re.test(a)).sort();
        if (of.length === 0) missing.push(kind);
        for (const a of new Set([of[0], of.at(-1)])) if (a !== undefined) pages.push(`/${a}`);
      }
      // One plugin page measured by name, whatever the alphabet brings: testing has a diagram (its [picture]
      // toggle) and a short name in its docs list (CI.md). The guard below checks that it still has both.
      for (const a of ['p/testing/', 'tui/p/testing/'])
        if (addresses.includes(a)) pages.push(`/${a}`);
      if (process.env.WKD_BROWSER_REQUIRED)
        assert.ok(addresses.includes('tui/p/testing/'), 'the testing page in the build');
      // The deploy build has the content of every repository; a build without it measures what it has.
      if (process.env.WKD_BROWSER_REQUIRED)
        assert.deepEqual(missing, [], 'page kinds in the build');
    }
    for (const [label, min] of [
      ['pointer', 24],
      ['touch', 44],
    ]) {
      if (label === 'touch') {
        await p.viewport(390, 844, true);
        await p.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      }
      const small = new Set();
      for (const page of pages) {
        await p.goto(`${B}${page}`);
        if (label === 'touch')
          assert.equal(await p.eval(`matchMedia('(pointer: coarse)').matches`), true);
        // The fixed plugin page measures what it is there for: a diagram toggle and a docs link of a short name.
        if (page === '/tui/p/testing/')
          assert.equal(
            await p.eval(`!!document.querySelector('.tui-diagram-pic summary') &&
              [...document.querySelectorAll('.tui-list li > a:only-child')].some((a) => a.textContent.trim().length <= 6)`),
            true,
            'the testing page has a diagram and a short docs name',
          );
        for (const [what, w, h] of JSON.parse(await p.eval(measure)))
          if (w < min || h < min) small.add(`${page} ${what} ${w}x${h}`);
      }
      if (label === 'touch') {
        await p.send('Emulation.setTouchEmulationEnabled', { enabled: false });
        await p.viewport(1280, 900, false);
      }
      assert.deepEqual([...small], [], `${label}: targets under ${min}px`);
    }
  });

  test('the graph pictures arrive as AVIF or WebP, a fraction of the PNG, with the PNG as fallback and link', async () => {
    await p.goto(`${B}/`);
    await p.eval(`${$('.m-graph img')}.scrollIntoView()`);
    const pic = JSON.parse(
      await p.eval(`JSON.stringify([...document.querySelectorAll('.m-graph picture')].map((pic) => {
        const img = pic.querySelector('img');
        return {
          types: [...pic.querySelectorAll('source')].map((s) => s.type),
          png: img.getAttribute('src').endsWith('.png'),
          link: pic.parentElement.getAttribute('href') === img.getAttribute('src'),
        };
      }))`),
    );
    assert.ok(pic.length >= 2, 'the start page has graph pictures');
    for (const g of pic) {
      assert.deepEqual(g.types, ['image/avif', 'image/webp']);
      assert.ok(g.png && g.link, 'the img is the PNG and the link opens the PNG');
    }
    await p.until(
      `[...document.querySelectorAll('.m-graph img')].every((i) => i.complete && i.currentSrc)`,
      'the graphs',
    );
    const loaded = JSON.parse(
      await p.eval(
        `JSON.stringify([...document.querySelectorAll('.m-graph img')].map((i) => i.currentSrc.split('.').pop()))`,
      ),
    );
    assert.ok(
      loaded.every((ext) => ext === 'avif' || ext === 'webp'),
      loaded.join(','),
    );
  });

  test('a bad pairing code is flagged on its own field, not only in the status line', async () => {
    await p.goto(`${B}/play/`);
    await p.until(`!${$('[data-fight-online]')}.hidden`, 'the online block (WebRTC)');
    await p.eval(`${$('[data-fight-join]')}.click()`);
    await p.until(shown('[data-fight-code-in-step]'), 'the code field');
    const field = $('[data-fight-code-in]');
    assert.equal(await p.eval(`${field}.getAttribute('aria-invalid')`), null);
    await p.eval(`${field}.value = 'not a code'; ${$('[data-fight-code-submit]')}.click()`);
    await p.until(`${field}.getAttribute('aria-invalid') === 'true'`, 'the field flagged invalid');
    const target = await p.eval(
      `document.getElementById(${field}.getAttribute('aria-describedby'))?.hasAttribute('data-fight-online-status')`,
    );
    assert.equal(
      target,
      true,
      'the field is described by the status line that carries the message',
    );
    assert.equal(
      await p.eval(`document.activeElement === ${field}`),
      true,
      'focus returns to the field',
    );
    // Typing again clears the flag.
    await p.eval(`${field}.dispatchEvent(new Event('input'))`);
    assert.equal(await p.eval(`${field}.getAttribute('aria-invalid')`), null);
  });

  test('P pauses a match against the AI: the clock stands, Resume goes on', async () => {
    await startMatch();
    await p.until(`Number(${$('[data-fight-timer]')}.textContent) < 60`, 'the intro to end');
    await p.eval(`document.activeElement?.blur()`);
    await p.key('p', { code: 'KeyP', vk: 80 });
    await p.until(shown('[data-fight-paused]'), 'the pause panel');
    const at = await p.eval(`${$('[data-fight-timer]')}.textContent`);
    await p.sleep(2200);
    assert.equal(await p.eval(`${$('[data-fight-timer]')}.textContent`), at);
    await p.eval(`${$('[data-fight-resume]')}.click()`);
    await p.until(`${$('[data-fight-paused]')}.hidden`, 'the pause panel to close');
    await p.until(
      `Number(${$('[data-fight-timer]')}.textContent) < ${Number(at)}`,
      'the clock to run again',
    );
  });

  test('difficulty and music are remembered over a reload', async () => {
    const state = `JSON.stringify({
      hard: ${$('[data-fight-difficulty="hard"]')}.getAttribute('aria-pressed'),
      music: ${$('[data-fight-music]')}.getAttribute('aria-pressed'),
    })`;
    await p.goto(`${B}/play/`);
    await p.until(`${$('[data-fight-music]')}.hasAttribute('aria-pressed')`, 'the fight script');
    const before = JSON.parse(await p.eval(state));
    await p.eval(
      `${$('[data-fight-difficulty="hard"]')}.click(); ${$('[data-fight-music]')}.click()`,
    );
    const want = { hard: 'true', music: String(before.music !== 'true') };
    assert.deepEqual(JSON.parse(await p.eval(state)), want);
    await p.goto(`${B}/play/`);
    await p.until(`${$('[data-fight-music]')}.hasAttribute('aria-pressed')`, 'the fight script');
    assert.deepEqual(JSON.parse(await p.eval(state)), want);
    // Back to what a fresh visitor has, for the checks that follow.
    await p.eval(
      `${$('[data-fight-difficulty="normal"]')}.click(); ${$('[data-fight-music]')}.click()`,
    );
  });

  test('?net=loopback plays through the rollback netcode and says so', async () => {
    await startMatch('?net=loopback&lag=100');
    await p.until(
      `!${$('[data-fight-net]')}.hidden && /rollback/i.test(${$('[data-fight-net]')}.textContent)`,
      'the status line of the netcode',
    );
  });

  test(':log apps opens the activity on the apps and closes the command line', async () => {
    await p.goto(`${B}/tui/activity/`);
    await command('log apps');
    await p.until(`${$('input[name=area]:checked')}.id === 'area-apps'`, 'the apps filter');
    assert.equal(await p.eval(`${$('form[data-search]')}.dataset.mode ?? ''`), '');
    assert.deepEqual(JSON.parse(await p.eval(areasShown)), ['apps']);
  });

  test(':play opens the play area of the TUI skin', async () => {
    await p.goto(`${B}/tui/`);
    await command('play');
    await p.until(`location.pathname.endsWith('/tui/play/')`, 'the play page');
  });

  test('every picture has a size, and none of them is both lazy and fetched with high priority', async () => {
    // One page of each kind, in both skins: a start page, an area, a plugin, an app with
    // screenshots, an app with a picture of its connections, a page of its own.
    const pages = [
      '/',
      '/nvim/',
      '/apps/',
      '/activity/',
      '/play/',
      '/p/hover/',
      '/p/ui/',
      '/p/lib/',
    ];
    pages.push('/apps/tasks-desktop/', '/apps/hub-desktop/', '/apps/pult/');
    const urls = pages.flatMap((u) => [u, `/tui${u}`]);
    for (const url of urls) {
      await p.goto(`${B}${url}`);
      const bad = JSON.parse(
        await p.eval(`JSON.stringify([...document.images].flatMap((i) => {
          const why = [];
          if (!i.getAttribute('width') || !i.getAttribute('height')) why.push('no width/height');
          if (i.getAttribute('fetchpriority') === 'high' && i.getAttribute('loading') === 'lazy') why.push('high and lazy');
          return why.map((w) => i.getAttribute('src') + ': ' + w);
        }))`),
      );
      assert.deepEqual(bad, [], url);
      const high = await p.eval(`document.querySelectorAll('img[fetchpriority="high"]').length`);
      assert.ok(high <= 2, `${url}: ${high} pictures with fetchpriority=high`);
    }
  });

  test('where a picture is the largest paint of the page, it is fetched with high priority and not lazy', async () => {
    // Measured on the built site (a PerformanceObserver for largest-contentful-paint): the first
    // screenshot of an app page and the picture of the connections of an app without screenshots.
    // The text pages have no picture to prioritise, so they are not part of this.
    const lcp = `new Promise((resolve) => {
      new PerformanceObserver((list) => {
        const e = list.getEntries().at(-1);
        const i = e?.element;
        resolve(JSON.stringify({
          tag: i?.tagName ?? '',
          src: i?.getAttribute('src') ?? '',
          priority: i?.getAttribute('fetchpriority') ?? '',
          loading: i?.getAttribute('loading') ?? '',
        }));
      }).observe({ type: 'largest-contentful-paint', buffered: true });
    })`;
    for (const skin of ['', '/tui']) {
      await p.goto(`${B}${skin}/apps/tasks-desktop/`);
      const shot = JSON.parse(await p.eval(lcp));
      assert.equal(
        shot.tag,
        'IMG',
        `${skin}/apps/tasks-desktop/: the largest paint is a screenshot`,
      );
      assert.equal(shot.priority, 'high', shot.src);
      assert.notEqual(shot.loading, 'lazy', shot.src);
    }
  });

  test('the demo at the top of a plugin page is not lazy and its poster is in the first HTML', async () => {
    // The poster of the first recording is the largest paint of a plugin page with demos (Lighthouse, CI run
    // 47923892381). It is found early as long as it stands in the HTML the server sends and the video is not lazy.
    // A preload with fetchpriority=high was measured and made the simulated LCP worse (it went ahead of the
    // stylesheet), so the page has none. The first <video> is checked, not the largest-paint entry: on a cold first
    // visit that entry can still be text. The demos come from the demo-assets branch: a build without them has none.
    for (const skin of ['', '/tui']) {
      const url = `${skin}/p/hover/`;
      await p.goto(`${B}${url}`);
      if (!(await p.eval(`!!document.querySelector('video[poster]')`))) {
        if (process.env.WKD_BROWSER_REQUIRED)
          assert.fail(`${url}: no demo with a poster in the build`);
        console.log(`n/a  ${url}: no demo recordings in this build (scripts/pull-demos.sh)`);
        return;
      }
      const video = JSON.parse(
        await p.eval(`(() => {
          const v = document.querySelector('main video');
          return JSON.stringify({ poster: v.getAttribute('poster') ?? '', loading: v.getAttribute('loading') ?? '' });
        })()`),
      );
      assert.notEqual(video.loading, 'lazy', `${url}: the demo video is lazy`);
      const sent = await p.eval(
        `fetch(location.href, { cache: 'no-store' }).then((r) => r.text())`,
      );
      const first = sent.match(/<video\b[^>]*>/)?.[0] ?? '';
      assert.ok(video.poster !== '', `${url}: the first video has no poster`);
      assert.ok(
        first.includes(`poster="${video.poster}"`),
        `${url}: the poster ${video.poster} is not in the first <video> of the HTML`,
      );
    }
  });

  test('on a phone an app page fetches the narrow variants of its screenshots, not the full files', async () => {
    // The first screenshot is the largest paint; the lazy ones below it start at once on a phone and share the line
    // with it, so in the simulated mobile run of Lighthouse their bytes count towards its time. The cache is off:
    // Chrome would otherwise take a wider file an earlier test has already fetched.
    await p.send('Network.enable');
    await p.send('Network.setCacheDisabled', { cacheDisabled: true });
    try {
      await p.viewport(412, 823, true);
      for (const skin of ['', '/tui']) {
        const url = `${skin}/apps/tasks-desktop/`;
        await p.goto(`${B}${url}`);
        await p.until(
          `document.querySelector('.shots img')?.complete`,
          `the first screenshot on ${url}`,
        );
        const fetched = JSON.parse(
          await p.eval(`JSON.stringify(performance.getEntriesByType('resource')
            .map((e) => new URL(e.name).pathname).filter((n) => n.includes('/shots/')))`),
        );
        assert.ok(fetched.length > 0, `${url}: no screenshot fetched`);
        assert.deepEqual(
          fetched.filter((n) => !/-800\.webp$/.test(n)),
          [],
          `${url}: full-size screenshots on a phone`,
        );
      }
    } finally {
      await p.send('Emulation.clearDeviceMetricsOverride');
      await p.send('Network.setCacheDisabled', { cacheDisabled: false });
      await p.send('Network.disable');
    }
  });

  /** The first of these pages that shows its connections as cards (they exist only where the checkouts do). */
  async function connectionsPage() {
    for (const url of [
      '/apps/streamtap/',
      '/apps/tasks-desktop/',
      '/apps/hub-desktop/',
      '/p/hover/',
    ]) {
      await p.goto(`${B}${url}`);
      if (await p.eval(`!!${$('.m-conn')}`)) return url;
    }
    if (process.env.WKD_BROWSER_REQUIRED) assert.fail('no page with connection cards in the build');
    return null;
  }

  test('a connection card leads to the page of its repository on this site, by a click anywhere on it', async () => {
    const url = await connectionsPage();
    if (!url) return;
    const card = JSON.parse(
      await p.eval(`(() => {
        const c = ${$('.m-conn')};
        c.scrollIntoView({ block: 'center' });
        const r = c.getBoundingClientRect();
        // a point in the card that is not the name: its sentence
        const t = c.querySelector('.m-conn-text').getBoundingClientRect();
        const hit = document.elementFromPoint(t.left + t.width / 2, t.top + t.height / 2);
        const link = c.querySelector('.m-conn-link');
        return JSON.stringify({
          href: link.getAttribute('href'),
          hit: hit === link,
          cursor: getComputedStyle(hit).cursor,
          wide: r.width > 200,
        });
      })()`),
    );
    assert.match(card.href, /\/(apps|p)\/[^/]+\/$/, `${url}: the card leads to a page of the site`);
    assert.equal(card.hit, true, `${url}: a click on the sentence is a click on the card's link`);
    assert.equal(card.cursor, 'pointer', `${url}: the pointer shows the card is a link`);
    assert.ok(card.wide, `${url}: the card has room for its sentence`);
  });

  test('a right click on a connection card opens its menu at the pointer; Escape closes it', async () => {
    const url = await connectionsPage();
    if (!url) return;
    const at = JSON.parse(
      await p.eval(`(() => {
        const c = ${$('.m-conn')};
        c.scrollIntoView({ block: 'center' });
        const t = c.querySelector('.m-conn-text').getBoundingClientRect();
        return JSON.stringify({ x: Math.round(t.left + 10), y: Math.round(t.top + 5) });
      })()`),
    );
    for (const type of ['mousePressed', 'mouseReleased']) {
      await p.send('Input.dispatchMouseEvent', {
        type,
        x: at.x,
        y: at.y,
        button: 'right',
        clickCount: 1,
      });
    }
    const menu = JSON.parse(
      await p.until(
        `(() => {
          const d = document.querySelector('.m-conn-menu[open]');
          if (!d) return '';
          const r = d.querySelector('ul').getBoundingClientRect();
          return JSON.stringify({
            at: d.dataset.at,
            near: Math.abs(r.left - ${at.x}) < 2 && Math.abs(r.top - ${at.y}) < 2,
            items: [...d.querySelectorAll('a')].map((a) => a.textContent.trim()),
            focus: document.activeElement?.closest('.m-conn-menu') === d,
          });
        })()`,
        'the menu of the card',
      ),
    );
    assert.equal(menu.at, 'pointer');
    assert.ok(menu.near, `${url}: the menu opens where the pointer is`);
    assert.ok(menu.items.includes('Repository on GitHub'), menu.items.join(', '));
    assert.equal(menu.items[0], 'Page on wkd');
    assert.ok(menu.focus, 'the first entry of the menu has the focus');
    await p.escape();
    await p.until(`!document.querySelector('.m-conn-menu[open]')`, 'the menu closed by Escape');
  });

  test('a menu opened by its ⋯ button lies over the cards below it, their buttons included', async () => {
    const url = await connectionsPage();
    if (!url) return;
    // The first card of a side with a card below it: its menu drops towards the next card, whose ⋯ button comes later
    // in the page and so would be drawn over the menu at the same stacking level.
    const found = JSON.parse(
      await p.eval(`(() => {
        const list = [...document.querySelectorAll('.m-conns-list')].find((l) => l.children.length > 1);
        if (!list) return 'null';
        const s = list.querySelector('.m-conn-menu summary');
        s.scrollIntoView({ block: 'center' });
        s.click();
        const [open, next] = list.querySelectorAll('.m-conn-menu');
        return JSON.stringify({
          covered: [...open.querySelectorAll('a')].map((a) => {
            const r = a.getBoundingClientRect();
            return document.elementFromPoint(r.left + r.width - 4, r.top + r.height / 2) === a;
          }),
          open: Number(getComputedStyle(open).zIndex),
          next: Number(getComputedStyle(next).zIndex),
        });
      })()`),
    );
    if (found === null) return;
    assert.ok(found.covered.length > 0, `${url}: the menu opened`);
    assert.ok(
      found.covered.every(Boolean),
      `${url}: every entry of the menu is on top: ${found.covered}`,
    );
    assert.ok(
      found.open > found.next,
      `${url}: the open menu is stacked above the next card's button (${found.open} > ${found.next})`,
    );
    await p.escape();
  });

  test('on a phone the connection cards stack across the column, each with its menu button', async () => {
    try {
      await p.viewport(375, 800, true);
      const url = await connectionsPage();
      if (!url) return;
      const phone = JSON.parse(
        await p.eval(`JSON.stringify({
          hub: getComputedStyle(${$('.m-conns-hub')}).display,
          widths: [...document.querySelectorAll('.m-conn')].map((c) => Math.round(c.getBoundingClientRect().width)),
          button: Math.round(${$('.m-conn-menu summary')}.getBoundingClientRect().height),
          // the target size of the page here (44px on a touch screen, 24px with a fine pointer)
          target: (() => {
            const probe = document.createElement('div');
            probe.style.blockSize = 'var(--target-size)';
            document.querySelector('.m-conns').append(probe);
            const h = Math.round(probe.getBoundingClientRect().height);
            probe.remove();
            return h;
          })(),
        })`),
      );
      assert.equal(phone.hub, 'none', `${url}: no middle on a phone`);
      assert.ok(
        phone.widths.every((w) => w > 300),
        `${url}: cards across the column: ${phone.widths}`,
      );
      assert.ok(phone.target >= 24, `${url}: the page has a target size (${phone.target}px)`);
      assert.ok(
        phone.button >= phone.target,
        `${url}: the menu button is ${phone.button}px high, the target size ${phone.target}px`,
      );
    } finally {
      await p.send('Emulation.clearDeviceMetricsOverride');
    }
  });

  test('on a touch phone a tap on the sentence of a connection card opens the page of its repository', async () => {
    try {
      await p.viewport(375, 800, true);
      await p.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      const url = await connectionsPage();
      if (!url) return;
      const card = JSON.parse(
        await p.eval(`(() => {
          const c = ${$('.m-conn')};
          c.scrollIntoView({ block: 'center' });
          const t = c.querySelector('.m-conn-text').getBoundingClientRect();
          return JSON.stringify({
            href: new URL(c.querySelector('.m-conn-link').getAttribute('href'), location.href).pathname,
            x: Math.round(t.left + t.width / 2),
            y: Math.round(t.top + t.height / 2),
          });
        })()`),
      );
      // a tap as a finger gives it: touchStart and touchEnd at one point, no mouse event of our own
      const point = [{ x: card.x, y: card.y }];
      await p.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point });
      await p.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await p.until(
        `location.pathname === ${JSON.stringify(card.href)}`,
        `${url}: the tap opened ${card.href}`,
      );
      // The tap is a navigation from inside the page, so the new page comes in with a view transition; the viewport
      // reset below would abort it while it captures (an uncaught InvalidStateError, "Viewport size changed").
      await p.revealed();
    } finally {
      await p.send('Emulation.setTouchEmulationEnabled', { enabled: false });
      await p.send('Emulation.clearDeviceMetricsOverride');
    }
  });

  test('the pause box of the ticker is a visible native checkbox: focus ring, Space toggles, the band stops', async () => {
    // The ticker runs on the activity page only.
    await p.goto(`${B}/activity/`);
    if (!(await p.eval(`!!${$('.ticker')}`))) {
      if (process.env.WKD_BROWSER_REQUIRED) assert.fail('no ticker on /activity/');
      console.log('n/a  the build read no commits, so /activity/ has no ticker');
      return;
    }
    const box = `${$('#ticker-pause')}`;
    const seen = JSON.parse(
      await p.eval(`(() => {
        const e = ${box}, r = e.getBoundingClientRect(), c = getComputedStyle(e);
        return JSON.stringify({ type: e.type, opacity: c.opacity, w: r.width, h: r.height, appearance: c.appearance, accent: c.accentColor });
      })()`),
    );
    assert.equal(seen.type, 'checkbox');
    assert.notEqual(seen.opacity, '0', 'the box is not hidden by opacity');
    assert.ok(seen.w >= 12 && seen.h >= 12, 'the box has a size');
    assert.notEqual(seen.accent, 'auto', 'it is coloured with accent-color');
    const state = () =>
      p.eval(`JSON.stringify({
      on: ${box}.checked,
      play: getComputedStyle(${$('.ticker-track')}).animationPlayState,
      ring: getComputedStyle(${$('.ticker-pause')}).outlineStyle,
    })`);
    // The band pauses itself while it is off screen (prefs.ts), so bring it on screen first.
    await p.eval(`${$('.ticker')}.scrollIntoView()`);
    await p.until(`!${$('.ticker-track')}.classList.contains('is-off')`, 'the band on screen');
    assert.equal(JSON.parse(await state()).play, 'running', 'the band runs by default');
    // A key before the focus, so that :focus-visible applies as it does for a keyboard user.
    await p.key('Shift', { code: 'ShiftLeft', vk: 16 });
    await p.eval(`${box}.focus()`);
    assert.deepEqual(JSON.parse(await state()), { on: false, play: 'paused', ring: 'solid' });
    await p.key(' ', { code: 'Space', vk: 32, text: ' ' });
    await p.eval(`${box}.blur()`);
    assert.deepEqual(JSON.parse(await state()), { on: true, play: 'paused', ring: 'none' });
    await p.eval(`${box}.focus()`);
    await p.key(' ', { code: 'Space', vk: 32, text: ' ' });
    await p.eval(`${box}.blur()`);
    assert.deepEqual(JSON.parse(await state()), { on: false, play: 'running', ring: 'none' });
  });

  test('the figures rotate only while they may: a pause button, a hidden tab and reduced motion stop them', async () => {
    // The swap delay is 4 to 8 s: make it a tenth of a second, and count what the tiles do.
    const hook = await p.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `(() => {
        const set = window.setTimeout.bind(window);
        window.setTimeout = (f, d, ...a) => set(f, d >= 4000 && d <= 8000 ? d / 40 : d, ...a);
        window.__swaps = 0;
        document.addEventListener('DOMContentLoaded', () => {
          const dl = document.querySelector('.m-stats');
          if (dl) new MutationObserver(() => { window.__swaps++; }).observe(dl, { childList: true, characterData: true, subtree: true });
        });
      })()`,
    });
    const swaps = () => p.eval('window.__swaps');
    const settle = async () => {
      await p.sleep(900);
      const before = await swaps();
      await p.sleep(900);
      return (await swaps()) - before;
    };
    try {
      await p.goto(`${B}/`);
      const btn = $('.m-stats-toggle');
      assert.ok(await p.eval(`!!${btn}`), 'the pause button exists');
      assert.ok((await settle()) > 0, 'the figures rotate by default');
      // Hidden tab: no timer runs, and it goes on when the tab is back.
      await p.eval(`(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
        document.dispatchEvent(new Event('visibilitychange'));
      })()`);
      assert.equal(await settle(), 0, 'a hidden tab does not rotate');
      await p.eval(`(() => {
        delete document.hidden;
        document.dispatchEvent(new Event('visibilitychange'));
      })()`);
      assert.ok((await settle()) > 0, 'a visible tab rotates again');
      // The button stops it and starts it again.
      await p.eval(`${btn}.click()`);
      assert.equal(await settle(), 0, 'paused by the button');
      assert.match(await p.eval(`${btn}.textContent`), /Rotate/);
      await p.eval(`${btn}.click()`);
      assert.ok((await settle()) > 0, 'resumed by the button');
      // Reduced motion: static until asked for.
      await p.send('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
      });
      await p.goto(`${B}/`);
      assert.equal(await settle(), 0, 'reduced motion starts still');
      await p.eval(`${btn}.click()`);
      assert.ok((await settle()) > 0, 'and rotates once asked');
    } finally {
      await p.send('Emulation.setEmulatedMedia', { features: [] });
      await p.send('Page.removeScriptToEvaluateOnNewDocument', {
        identifier: hook.result.identifier,
      });
    }
  });

  test('every page opens with the charset, then the CSP, then the referrer policy, before any style or preload', async () => {
    // Every page type of the build (both skins, the moved addresses included); the live site: the fixed pages.
    const pages = live
      ? ['/', '/tui/', '/play/', '/tui/play/', '/nvim/', '/apps/', '/activity/', '/stack/']
      : indexPages(dist).map((f) => `/${f}`);
    assert.ok(pages.length >= 8, 'the build has its pages');
    const bad = [];
    for (const page of pages) {
      const html = await (await fetch(`${B}${page}`)).text();
      const head = html.slice(html.indexOf('<head>') + 6, html.indexOf('</head>'));
      const first = [...head.matchAll(/<(meta|link|style|script|title)\b[^>]*>/gi)]
        .slice(0, 3)
        .map((m) => m[0].toLowerCase().replace(/ content=.*$/, '>'));
      const ok =
        /^<meta charset=/.test(first[0] ?? '') &&
        /^<meta http-equiv="content-security-policy">/.test(first[1] ?? '') &&
        /^<meta name="referrer">/.test(first[2] ?? '');
      const csp = /<meta http-equiv="content-security-policy" content="([^"]*)"/i.exec(head)?.[1];
      if (!ok || !csp?.includes("require-trusted-types-for 'script'")) bad.push(page);
    }
    assert.deepEqual(bad, []);
  });

  test('the dates of the commit lines are not in the search index', async () => {
    // A <time> inside an indexed page would put "Nov 21, 2026" into the text a search matches (the lines of
    // the latest commits are on the plugin and app pages); the search finds names and words, not dates.
    const pages = live
      ? ['/p/hover/', '/apps/tasks-desktop/']
      : indexPages(dist).map((f) => `/${f}`);
    const bad = [];
    let indexed = 0;
    for (const page of pages) {
      const html = await (await fetch(`${B}${page}`)).text();
      if (!html.includes('data-pagefind-body')) continue;
      const times = [...html.matchAll(/<time[\s>][^>]*>/g)].map((m) => m[0]);
      indexed += times.length;
      if (times.some((t) => !t.includes('data-pagefind-ignore'))) bad.push(page);
    }
    assert.deepEqual(bad, []);
    if (process.env.WKD_BROWSER_REQUIRED) assert.ok(indexed > 0, 'indexed pages have commit lines');
  });

  test('robots.txt allows every crawler and names the sitemap, which lists both skins and no 404 or moved page', async () => {
    const res = await fetch(`${B}/robots.txt`);
    assert.equal(res.status, 200);
    const text = await res.text();
    assert.match(text, /^User-agent: \*$/m);
    assert.match(text, /^Allow: \/$/m);
    const named = text.match(/^Sitemap: (\S+)$/m)?.[1];
    assert.ok(named, 'robots.txt names a sitemap');
    // The sitemap names the published addresses; read them from the site under test.
    const here = (url) => `${new URL(B).origin}${new URL(url).pathname}`;
    const index = await fetch(here(named));
    assert.equal(index.status, 200, `${named} is served`);
    const parts = [...(await index.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    assert.ok(parts.length > 0, 'the sitemap index names a sitemap');
    const locs = [];
    for (const part of parts) {
      const r = await fetch(here(part));
      assert.equal(r.status, 200, `${part} is served`);
      locs.push(...[...(await r.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]));
    }
    const base = new URL(`${B}/`).pathname;
    const pages = locs.map((l) => new URL(l).pathname.slice(base.length));
    for (const want of [
      '',
      'tui/',
      'nvim/',
      'tui/nvim/',
      'apps/',
      'tui/apps/',
      'play/',
      'tui/play/',
    ]) {
      assert.ok(pages.includes(want), `the sitemap lists /${want}`);
    }
    for (const never of ['404/', 'tui/404/', '404.html', 'stack/', 'tui/stack/']) {
      assert.ok(!pages.includes(never), `the sitemap leaves out /${never}`);
    }
    for (const pg of pages) {
      const html = await (await fetch(here(new URL(pg, `${B}/`).href))).text();
      assert.doesNotMatch(
        html,
        /<meta name="robots" content="noindex">/,
        `/${pg} in the sitemap is indexable`,
      );
      assert.doesNotMatch(
        html,
        /http-equiv="refresh"/,
        `/${pg} in the sitemap is no moved address`,
      );
    }
  });

  test('a missing address gets the 404 page, in the modern and in the TUI skin, with a way back', async () => {
    const res = await fetch(`${B}/there/is/no/such/page/`);
    assert.equal(res.status, 404);
    for (const [url, twin, h1] of [
      [`${B}/404.html`, `${B}/tui/404/`, 'Page not found'],
      [`${B}/tui/404/`, `${B}/404.html`, 'E404: page not found'],
    ]) {
      const html = await (await fetch(url)).text();
      assert.ok(html.includes(h1), `${url} says what happened`);
      assert.match(html, /<meta name="robots" content="noindex">/, `${url} is not indexed`);
      assert.doesNotMatch(html, /rel="canonical"/, `${url} has no canonical address`);
      assert.ok(html.includes(`href="${new URL(twin).pathname}"`), `${url} links to its twin`);
      assert.match(html, /data-nav="nvim"/, `${url} leads back to content`);
    }
    // The page that answers a missing address is the modern one.
    assert.ok((await res.text()).includes('Page not found'));
  });

  test('a missing address shows the TUI 404 to a visitor who chose the TUI skin, the modern one to everybody else', async () => {
    const base = new URL(`${B}/`).pathname;
    const missing = `${B}/there/is/no/such/page/`;
    // The page a missing address gets (the test above); opened by its own address, so the browser logs no 404.
    const page = `${B}/404.html`;
    const h1 = `${$('h1')}?.textContent ?? ''`;
    const stays = async (why) => {
      await p.goto(page);
      await p.until(`(${h1}).includes('Page not found')`, why);
      await p.until('document.readyState === "complete"', 'the page loaded');
      assert.equal(await p.eval('location.pathname'), `${base}404.html`, why);
    };
    try {
      await stays('the modern 404 without a stored choice');
      // A value written by another github.io project is not a choice.
      await p.eval(`localStorage.setItem('wkd:skin', 'TUI')`);
      await stays('the modern 404 for a foreign value');
      // The TUI skin chosen: the page sends on to its TUI twin.
      await p.eval(`localStorage.setItem('wkd:skin', 'tui')`);
      await p.goto(page);
      await p.until(`location.pathname === ${JSON.stringify(`${base}tui/404/`)}`, 'the TUI 404');
      await p.until(`(${h1}).includes('E404')`, 'the TUI 404 heading');
    } finally {
      // Back to what a fresh visitor has, for the checks that follow.
      await p.eval(`localStorage.removeItem('wkd:skin')`);
    }
    // Without script the switch does nothing: the served 404 is the modern page, and the switch is one inline
    // script in its head.
    const html = await (await fetch(missing)).text();
    assert.ok(html.includes('Page not found'));
    const head = html.slice(0, html.indexOf('</head>'));
    assert.match(
      head,
      /<script>try\{if\(localStorage\.getItem\("wkd:skin"\)==="tui"\)location\.replace\(/,
    );
  });

  test('a moved address sends the browser on to its new page, in both skins', async () => {
    // The build check (test/nav.test.ts) reads the refresh of every moved page in the output; this follows it in a
    // browser, as a visitor does, and lands on a page that is not the 404.
    const base = new URL(`${B}/`).pathname;
    for (const [from, to] of [
      ['stack/', 'nvim/stack/'],
      ['tui/stack/', 'tui/nvim/stack/'],
      ['p/pult/', 'apps/pult/'],
      ['p/tasks-desktop/', 'apps/tasks-desktop/'],
      ['p/appkit/', 'apps/appkit/'],
      ['tui/p/streamtap/', 'tui/apps/streamtap/'],
    ]) {
      await p.goto(`${B}/${from}`);
      await p.until(
        `location.pathname === ${JSON.stringify(base + to)}`,
        `${from} to send on to ${to}`,
      );
      await p.until(`document.querySelector('h1') !== null`, `${to} to show its page`);
      const h1 = await p.eval(`document.querySelector('h1').textContent`);
      assert.doesNotMatch(h1, /not found|E404/i, `${from} lands on a page, not the 404`);
    }
  });

  test('every page names a favicon.ico besides the svg, and the file is an icon', async () => {
    await p.goto(`${B}/`);
    assert.deepEqual(
      JSON.parse(
        await p.eval(`JSON.stringify([...document.querySelectorAll('link[rel="icon"]')]
        .map((l) => l.getAttribute('href').split('/').pop()))`),
      ),
      ['favicon.ico', 'favicon.svg'],
    );
    const ico = new Uint8Array(await (await fetch(`${B}/favicon.ico`)).arrayBuffer());
    assert.deepEqual([...ico.slice(0, 4)], [0, 0, 1, 0], 'the signature of an icon file');
  });

  test('every page has one h1 and no heading that skips a level, a skip link to the main content, a language and a theme colour', async () => {
    const pages = live
      ? ['/', '/tui/', '/play/', '/tui/play/', '/nvim/', '/apps/', '/activity/', '/tui/activity/']
      : indexPages(dist).map((f) => `/${f}`);
    const bad = [];
    for (const page of pages) {
      const html = await (await fetch(`${B}${page}`)).text();
      if (/<meta http-equiv="refresh"/.test(html)) continue; // an address that moved: no content of its own
      const levels = [...html.matchAll(/<h([1-6])[\s>]/g)].map((m) => Number(m[1]));
      const jumps = levels.filter((l, i) => l > (levels[i - 1] ?? 0) + 1);
      const skip =
        /<a class="skip-link" href="#main">/.test(html) && /<main[^>]* id="main"/.test(html);
      const lang = /<html lang="[a-z-]+"/.test(html);
      const theme = /<meta name="theme-color" content="#/.test(html);
      if (levels.filter((l) => l === 1).length !== 1 || jumps.length || !skip || !lang || !theme) {
        bad.push(
          `${page}: h1=${levels.filter((l) => l === 1).length} jumps=${jumps} skip=${skip} lang=${lang} theme=${theme}`,
        );
      }
    }
    assert.deepEqual(bad, []);
  });

  test('under Trusted Types the page works: search and the fight load, and no string reaches a script or HTML sink', async () => {
    await p.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `window.__csp = [];
        document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));`,
    });
    await p.goto(`${B}/`);
    const result = await search('workshop');
    assert.ok(result.hits.length > 0, 'the search answers, with its worker and its excerpts');
    const reported = JSON.parse(await p.eval(`JSON.stringify(window.__csp)`));
    await startMatch();
    reported.push(...JSON.parse(await p.eval(`JSON.stringify(window.__csp)`)));
    // The browser enforces the directive: a string in an HTML sink and a foreign script URL are refused.
    // The refusals are logged by the browser; they are this test's own probes, not a report about the page.
    const probed = p.logs.length;
    assert.equal(
      await p.eval(
        `(() => { try { document.body.innerHTML = 'x'; return 'allowed'; } catch (e) { return e.name; } })()`,
      ),
      'TypeError',
    );
    assert.equal(
      await p.eval(
        `(() => { try { new Worker('https://example.com/w.js'); return 'allowed'; } catch (e) { return e.name; } })()`,
      ),
      'TypeError',
    );
    p.logs.splice(probed);
    assert.deepEqual(reported, [], 'nothing the page itself did was reported');
  });

  test('nothing was reported to the console: no error, no CSP violation', () => {
    const bad = p.logs.filter((l) => /^(error|exception)|Content Security Policy/i.test(l));
    assert.deepEqual(bad, []);
  });
});
