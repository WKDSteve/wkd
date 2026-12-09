// The page profile (.wkd.json, src/lib/profile.ts) in a browser: a build of its own from the fixture repositories in
// test/fixtures/profile-repos (a plugin and an app, each with a profile), served like GitHub Pages, both skins, wide and
// narrow, with and without script. The fixtures stand in for the real checkouts so that no other repository needs a
// profile for this test, and the real build of dist/ stays what it is.
//
//   pnpm test:browser     (this file and site.browser.mjs)
//
// Needs a Chrome on this machine (or $CHROME); without one the checks are skipped, unless WKD_BROWSER_REQUIRED is set.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { chromePath, launch, serve } from './chrome.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const fixtures = join(root, 'test', 'fixtures', 'profile-repos');
const out = join(root, 'node_modules', '.wkd-profile', 'dist');
const skip = chromePath() ? false : 'no Chrome on this machine';

/** @type {Awaited<ReturnType<typeof launch>>} */
let p;
/** @type {{ url: string, close: () => Promise<void> } | undefined} */
let server;
let tmp = '';
let B = '';
let buildLog = '';

const $ = (sel) => `document.querySelector(${JSON.stringify(sel)})`;

/** The blocks of a modern repository page in the order shown, each with whether it is highlighted. */
const modernBlocks = `JSON.stringify((() => {
  const names = { Install: 'install', 'Get it': 'install', Status: 'install', Documentation: 'docs',
    'Also as': 'variants', Variants: 'variants', 'Recent commits': 'commits', Combos: 'combos', Connections: 'connections',
    Diagrams: 'diagrams' };
  const out = [];
  for (const e of document.querySelectorAll('article.m-plugin h2, article.m-plugin .m-demo, article.m-plugin .m-shots, article.m-plugin .m-banner, article.m-plugin .m-tiles')) {
    const name = e.matches('h2') ? names[e.textContent.trim()] ?? e.textContent.trim()
      : e.matches('.m-demo') ? 'demo' : e.matches('.m-shots') ? 'shots' : e.matches('.m-tiles') ? 'tiles' : 'banner';
    if (out.at(-1)?.name === name) continue;
    out.push({ name, highlight: !!e.closest('[data-highlight]') });
  }
  return out.map((b) => (b.highlight ? '!' : '') + b.name);
})())`;

/** The blocks of a TUI repository page in the order shown, by their headings. */
const tuiBlocks = `JSON.stringify([...document.querySelectorAll('h2.tui-h2, dl.tui-tiles')].map((h) =>
  (h.hasAttribute('data-highlight') ? '!' : '') + (h.matches('dl') ? 'tiles' : h.textContent.trim())))`;

/** The tiles of the page, as "label=value". */
const tiles = `JSON.stringify([...document.querySelectorAll('[data-tile]')].map((t) =>
  t.querySelector('dt').textContent.trim() + '=' + t.querySelector('dd').textContent.trim()))`;

const text = `document.body.innerText`;
const fits = `document.documentElement.scrollWidth <= window.innerWidth`;

// Where the checks gate a deploy, a skip must not pass for a green run.
test('the profile checks can run here', { skip: !process.env.WKD_BROWSER_REQUIRED }, () => {
  assert.equal(skip, false);
});

describe('a page profile in the browser', { skip }, () => {
  before(
    async () => {
      tmp = mkdtempSync(join(tmpdir(), 'wkd-profile-'));
      const repos = join(tmp, 'repos');
      cpSync(fixtures, repos, { recursive: true });
      // The loader takes a folder with .git as a checkout; git itself then finds no commits, which the loader allows.
      for (const name of readdirSync(repos)) mkdirSync(join(repos, name, '.git'));
      // Astro moves its files into the output by renaming them, which works on one drive only: the output stays below
      // the checkout (node_modules is ignored), the fixtures may live anywhere.
      rmSync(out, { recursive: true, force: true });
      try {
        const built = await promisify(execFile)(
          process.execPath,
          [join(root, 'node_modules', 'astro', 'bin', 'astro.mjs'), 'build', '--outDir', out],
          {
            cwd: root,
            // Without the cache of the drawn diagrams: the warnings of a file that cannot be drawn come every time.
            env: { ...process.env, PLUGINS_DIR: repos, WKD_DIAGRAM_CACHE: '0' },
            maxBuffer: 64 * 1024 * 1024,
            windowsHide: true,
          },
        );
        buildLog = `${built.stdout}\n${built.stderr}`;
      } catch (e) {
        throw new Error(`the build of the fixtures failed: ${e.stderr || e.message}`);
      }
      server = await serve(out);
      B = server.url;
      p = await launch();
    },
    { timeout: 10 * 60 * 1000 },
  );
  after(async () => {
    await p?.close();
    await server?.close();
    if (tmp) rmSync(tmp, { recursive: true, force: true });
    rmSync(out, { recursive: true, force: true });
  });

  test('the plugin page follows its profile in the modern skin', async () => {
    await p.goto(`${B}/p/cascade/`);
    const blocks = JSON.parse(await p.eval(modernBlocks));
    // The deploy has the recordings (demo-assets), a local build may not: the profile puts the demo last either way.
    // cascade is in a combo of src/data/combos.json: that block keeps its own place before the commits.
    assert.deepEqual(
      blocks.filter((b) => b !== 'demo'),
      ['!install', 'docs', 'tiles', 'diagrams', 'combos', 'commits'],
    );
    if (blocks.includes('demo')) assert.equal(blocks.at(-1), 'demo');
    assert.equal(await p.eval(`!!${$('.m-banner')}`), false, 'the banner is hidden');
    assert.equal(
      await p.eval(`!!${$('a[data-nav="p/cascade/help"]')}`),
      false,
      'the :help link is hidden',
    );
    assert.equal(await p.eval(`${text}.includes('this sentence is the status note')`), false);
    assert.deepEqual(
      JSON.parse(
        await p.eval(
          `JSON.stringify([...document.querySelectorAll('a[href*="/blob/HEAD/docs/"]')].map((a) => a.textContent))`,
        ),
      ),
      ['docs/quickstart.md', 'docs/api.md'],
      'internal files left out, the way in first',
    );
  });

  test('the plugin page follows the same profile in the TUI skin', async () => {
    await p.goto(`${B}/tui/p/cascade/`);
    const blocks = JSON.parse(await p.eval(tuiBlocks)).filter((b) => b !== 'demo');
    // The same blocks as the modern page, combos included (before the commits, as there).
    assert.deepEqual(blocks, ['!install', 'docs/', 'tiles', 'diagrams', 'combos', 'git log']);
    assert.equal(await p.eval(`!!${$('pre.banner')}`), false, 'the banner is hidden');
    assert.equal(
      await p.eval(`!!${$('a[data-nav="p/cascade/help"]')}`),
      false,
      'the :help row is hidden',
    );
    assert.equal(await p.eval(`${text}.includes('this sentence is the status note')`), false);
    assert.equal(
      await p.eval(`getComputedStyle(${$('h2[data-highlight]')}, '::after').content.includes('*')`),
      true,
      'the highlighted heading carries its mark',
    );
  });

  test('the app page follows its profile in both skins', async () => {
    await p.goto(`${B}/apps/pult/`);
    const modern = JSON.parse(await p.eval(modernBlocks));
    // pult has screenshots in this repository (public/shots/pult): the profile sends them to the end.
    assert.deepEqual(modern, ['!docs', 'install', 'tiles', 'commits', 'shots']);
    assert.equal(
      await p.eval(`${text}.includes('PHASE-0')`),
      false,
      'excluded files are not listed',
    );
    assert.equal(await p.eval(`${text}.includes('this sentence is the status note')`), false);
    await p.goto(`${B}/tui/apps/pult/`);
    assert.deepEqual(JSON.parse(await p.eval(tuiBlocks)), [
      '!docs/',
      'install',
      'tiles',
      'git log',
      'screenshots',
    ]);
  });

  test('the tiles show what the profile chose, else the default of the kind, in both skins', async () => {
    // cascade chooses features, help topics and "builds on it"; nothing in the fixture build uses it, so that one is
    // left out. pult has no choice: the default of an app, of which only the platform has a value here.
    for (const skin of ['', 'tui/']) {
      await p.goto(`${B}/${skin}p/cascade/`);
      assert.deepEqual(
        JSON.parse(await p.eval(tiles)),
        ['features=2', 'help topics=2'],
        `${skin}p/cascade`,
      );
      await p.goto(`${B}/${skin}apps/pult/`);
      assert.deepEqual(JSON.parse(await p.eval(tiles)), ['runs on=Windows'], `${skin}apps/pult`);
    }
  });

  test('the tiles fold on a phone and need no script', async () => {
    try {
      await p.noScript(true);
      await p.viewport(375, 800, true);
      for (const url of ['/p/cascade/', '/tui/p/cascade/']) {
        await p.goto(`${B}${url}`);
        const box = JSON.parse(
          await p.eval(`JSON.stringify([...document.querySelectorAll('[data-tile]')].map((t) => {
            const r = t.getBoundingClientRect();
            return { left: Math.round(r.left), right: Math.round(r.right), h: Math.round(r.height) };
          }))`),
        );
        assert.equal(box.length, 2, `${url}: both tiles there without script`);
        for (const b of box) {
          assert.ok(
            b.left >= 0 && b.right <= 375 && b.h > 0,
            `${url}: a tile inside the screen: ${JSON.stringify(b)}`,
          );
        }
        assert.equal(await p.eval(fits), true, `${url}: nothing sticks out sideways`);
      }
    } finally {
      await p.noScript(false);
      await p.viewport(1280, 900, false);
    }
  });

  test('a highlighted block spans the page and is marked, also on a phone and without script', async () => {
    try {
      await p.noScript(true);
      await p.viewport(375, 800, true);
      for (const url of ['/p/cascade/', '/apps/pult/']) {
        await p.goto(`${B}${url}`);
        const hl = JSON.parse(
          await p.eval(`JSON.stringify((() => {
            const e = ${$('article [data-highlight]')};
            const article = ${$('article.m-plugin')};
            const cs = getComputedStyle(article);
            const inner = article.clientWidth - parseFloat(cs.paddingInlineStart) - parseFloat(cs.paddingInlineEnd);
            const r = e.getBoundingClientRect();
            return { edge: getComputedStyle(e).borderInlineStartWidth, full: Math.abs(r.width - inner) < 2 };
          })())`),
        );
        assert.deepEqual(hl, { edge: '8px', full: true }, `${url}: highlighted across the column`);
        assert.equal(await p.eval(fits), true, `${url}: nothing sticks out sideways`);
      }
    } finally {
      await p.noScript(false);
      await p.viewport(1280, 900, false);
    }
  });

  // What the profile of the cascade fixture says about its two diagrams (test/fixtures/profile-repos/cascade.nvim).
  const ALTS = [
    'A keypress goes through the keymap into the queue and the runner; a cached result is used, else a worker makes one, and the statusline shows it.',
    'The api calls the core, the core keeps its data in the store.',
  ];
  /** Per figure of the page: its text alternative as the labelled svg (and the TUI text) announce it, and what is wrong with its picture. */
  const figures = `JSON.stringify([...document.querySelectorAll('figure[data-diagram]')].map((f) => {
    const named = (e) => e ? (e.getAttribute('aria-labelledby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent.trim() ?? '').join(' ') : null;
    const svg = f.querySelector('svg');
    const pre = f.querySelector('pre[role="img"]');
    const all = svg ? [svg, ...svg.querySelectorAll('*')] : [];
    return {
      role: svg?.getAttribute('role') ?? null,
      svgAlt: named(svg),
      textAlt: pre ? named(pre) : null,
      text: pre ? pre.textContent.includes('┌') : null,
      style: all.filter((e) => e.hasAttribute('style') || e.localName === 'style').length,
      handlers: all.filter((e) => [...e.getAttributeNames()].some((a) => a.startsWith('on'))).length,
      ids: all.filter((e) => e.id && !e.id.startsWith(f.dataset.diagram + '-')).length,
    };
  }))`;

  test('the diagrams of a profile: a figure with its text alternative and a clean picture, in both skins', async () => {
    await p.goto(`${B}/p/cascade/`);
    assert.deepEqual(
      JSON.parse(await p.eval(figures)),
      ALTS.map((alt) => ({
        role: 'img',
        svgAlt: alt,
        textAlt: null,
        text: null,
        style: 0,
        handlers: 0,
        ids: 0,
      })),
    );
    assert.equal(
      await p.eval(`${text}.includes('How a keypress becomes a result')`),
      true,
      'the caption',
    );
    // The colours are the page's: a node label is drawn in the ink of the page (an unset variable would leave it
    // black, which the ink of neither theme is; edge labels are drawn in the muted colour).
    const [fill, ink] = JSON.parse(
      await p.eval(`JSON.stringify((() => {
        const t = [...document.querySelectorAll('figure[data-diagram] svg text')].find((e) => e.textContent.trim() === 'keymap');
        return [t ? getComputedStyle(t).fill : null, getComputedStyle(${$('.m-diagram-cap')}).color];
      })())`),
    );
    assert.equal(fill, ink, 'the picture takes the colour of the page');
    assert.notEqual(fill, 'rgb(0, 0, 0)');
    await p.goto(`${B}/tui/p/cascade/`);
    assert.deepEqual(
      JSON.parse(await p.eval(figures)),
      ALTS.map((alt) => ({
        role: 'img',
        svgAlt: alt,
        textAlt: alt,
        text: true,
        style: 0,
        handlers: 0,
        ids: 0,
      })),
    );
    assert.equal(
      await p.eval(`${$('figure[data-diagram] details')}.open`),
      false,
      'the picture waits behind [picture]',
    );
  });

  test('a wide diagram scrolls in its own box on a phone and widens no page, without script', async () => {
    try {
      await p.noScript(true);
      await p.viewport(375, 800, true);
      for (const url of ['/p/cascade/', '/tui/p/cascade/']) {
        await p.goto(`${B}${url}`);
        // The TUI skin shows the text; its picture waits behind [picture]: open that too.
        await p.eval(
          `document.querySelectorAll('figure[data-diagram] details').forEach((d) => { d.open = true; })`,
        );
        assert.equal(await p.eval(fits), true, `${url}: nothing sticks out sideways`);
        const boxes = JSON.parse(
          await p.eval(`JSON.stringify([...document.querySelectorAll('figure[data-diagram]')].map((f) => {
            const r = f.getBoundingClientRect();
            const box = f.querySelector('.m-diagram-box, .tui-diagram-box');
            const svg = box.querySelector('svg').getBoundingClientRect();
            return { left: Math.round(r.left), right: Math.round(r.right), svg: Math.round(svg.width),
              scrolls: box.scrollWidth > box.clientWidth };
          }))`),
        );
        assert.equal(boxes.length, 2, `${url}: both figures there without script`);
        for (const b of boxes)
          assert.ok(
            b.left >= 0 && b.right <= 375,
            `${url}: a figure inside the screen: ${JSON.stringify(b)}`,
          );
        if (url === '/p/cascade/') {
          // The wide one keeps a readable size and scrolls; the narrow one fits.
          assert.ok(
            boxes[0].svg > 375 && boxes[0].scrolls,
            `the wide diagram scrolls: ${JSON.stringify(boxes[0])}`,
          );
          assert.equal(boxes[1].scrolls, false, 'the narrow diagram fits');
          assert.equal(
            await p.eval(`${$('.m-diagram-box--wide')}.tabIndex`),
            0,
            'a keyboard can scroll it',
          );
        }
      }
    } finally {
      await p.noScript(false);
      await p.viewport(1280, 900, false);
    }
  });

  test('a diagram file that is missing or cannot be drawn costs its diagram, not the page', async () => {
    // pult names a missing file and one that is no Mermaid: the build warned and went on, the page has no block.
    assert.match(buildLog, /docs\/diagrams\/missing\.mmd is not there/);
    assert.match(buildLog, /dg-pult-2 not drawn/);
    for (const url of ['/apps/pult/', '/tui/apps/pult/']) {
      await p.goto(`${B}${url}`);
      assert.equal(
        await p.eval(`document.querySelectorAll('figure[data-diagram]').length`),
        0,
        url,
      );
      assert.equal(await p.eval(`${text}.includes('Cannot be drawn')`), false, url);
    }
  });

  test('nothing was reported to the console: no error, no CSP violation', () => {
    const bad = p.logs.filter((l) => /^(error|exception)|Content Security Policy/i.test(l));
    assert.deepEqual(bad, []);
  });
});
