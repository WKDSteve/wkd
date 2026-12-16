// The page profile (.wkd.json, src/lib/profile.ts) in a browser: a build of its own from the fixture repositories in
// test/fixtures/profile-repos (a plugin and an app, each with a profile, and two web variants), served like GitHub
// Pages, both skins, wide and narrow, with and without script. The fixtures stand in for the real checkouts so that no other repository needs a
// profile for this test, and the real build of dist/ stays what it is.
//
//   pnpm test:browser     (this file and site.browser.mjs)
//
// Needs a Chrome on this machine (or $CHROME); without one the checks are skipped, unless WKD_BROWSER_REQUIRED is set.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromePath, launch, serve } from './chrome.mjs';
import { buildProfileFixtures } from './profile-fixtures.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const out = join(root, 'node_modules', '.wkd-profile', 'dist');
const skip = chromePath() ? false : 'no Chrome on this machine';

/** @type {Awaited<ReturnType<typeof launch>>} */
let p;
/** @type {{ url: string, close: () => Promise<void> } | undefined} */
let server;
let cleanup = () => {};
let B = '';
let buildLog = '';

const $ = (sel) => `document.querySelector(${JSON.stringify(sel)})`;

/** The blocks of a modern repository page in the order shown, each with whether it is highlighted. */
const modernBlocks = `JSON.stringify((() => {
  const names = { Install: 'install', 'Get it': 'install', Status: 'install', Documentation: 'docs',
    'Also as': 'variants', Variants: 'variants', 'Recent changes': 'commits', Combos: 'combos', Connections: 'connections',
    Diagrams: 'diagrams', 'The command': 'core', Commands: 'commands', Open: 'open', Related: 'related',
    'Why a cascade': 'excerpt', 'Legal note': 'excerpt' };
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
      const built = await buildProfileFixtures(out);
      buildLog = built.log;
      cleanup = built.cleanup;
      server = await serve(out);
      B = server.url;
      p = await launch();
    },
    { timeout: 10 * 60 * 1000 },
  );
  after(async () => {
    await p?.close();
    await server?.close();
    cleanup();
  });

  test('the plugin page follows its profile in the modern skin', async () => {
    await p.goto(`${B}/p/cascade/`);
    const blocks = JSON.parse(await p.eval(modernBlocks));
    // The deploy has the recordings (demo-assets), a local build may not: the profile puts the demo last either way.
    // cascade is in a combo of src/data/combos.json: that block keeps its own place before the commits.
    assert.deepEqual(
      blocks.filter((b) => b !== 'demo'),
      [
        '!install',
        'docs',
        'commands',
        'open',
        'core',
        'tiles',
        'diagrams',
        'excerpt',
        'related',
        'combos',
        // no commits: the fixture has none (an empty .git), and an empty fold is left out
      ],
    );
    if (blocks.includes('demo')) assert.equal(blocks.at(-1), 'demo');
    assert.equal(await p.eval(`!!${$('.m-banner')}`), false, 'the banner is hidden');
    assert.equal(
      await p.eval(`!!${$('.m-actions a[data-nav="p/cascade/help"]')}`),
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
    // The same blocks as the modern page, combos included.
    assert.deepEqual(blocks, [
      '!install',
      'docs/',
      'commands',
      'open',
      'core',
      'tiles',
      'diagrams',
      'Why a cascade',
      'related',
      'combos',
      // no git log: the fixture has no commits
    ]);
    assert.equal(await p.eval(`!!${$('pre.banner')}`), false, 'the banner is hidden');
    assert.equal(
      await p.eval(`!!${$('.tui-kv a[data-nav="p/cascade/help"]')}`),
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
    // pult has screenshots in this repository (public/shots/pult): the profile sends them to the end. It asks for
    // the block open too, but has no site and is no web variant: the block is left out.
    assert.deepEqual(modern, [
      '!docs',
      'install',
      'tiles',
      'excerpt',
      'related',
      // no commits: the fixture has none; test/browser/app-profiles.browser.mjs checks where real pages put them
      'shots',
    ]);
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
      'Legal note',
      'related',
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
        ['features=2', 'help topics=5'],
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

  /** What the blocks core, commands, excerpt, open and related of a page show, by their data-block. */
  const newBlocks = `JSON.stringify((() => {
    const b = (name) => document.querySelector('[data-block="' + name + '"]');
    const links = (e) => e ? [...e.querySelectorAll('a')].map((a) => a.getAttribute('href')) : null;
    const ex = b('excerpt');
    const pre = ex?.querySelector('pre');
    return {
      core: b('core')?.textContent.replace(/\\s+/g, ' ').trim() ?? null,
      coreLinks: links(b('core')),
      commands: b('commands') ? [...b('commands').querySelectorAll('dt')].map((d) => d.textContent.trim()) : null,
      commandLinks: links(b('commands')),
      excerpt: ex ? ex.textContent.replace(/\\s+/g, ' ').trim() : null,
      excerptMarkup: ex ? ex.querySelectorAll('img, script, strong, b, [onerror]').length : null,
      excerptCode: pre ? { tab: pre.tabIndex, role: pre.getAttribute('role'), name: pre.getAttribute('aria-label') } : null,
      open: links(b('open')),
      related: links(b('related')),
    };
  })())`;

  test('the blocks core, commands, excerpt, open and related show what the repository says, in both skins', async () => {
    for (const skin of ['', 'tui/']) {
      await p.goto(`${B}/${skin}p/cascade/`);
      const x = JSON.parse(await p.eval(newBlocks));
      const help = `${new URL(B).pathname.replace(/\/$/, '')}/${skin}p/cascade/help/`;
      assert.match(x.core, /:Cascade \{action\} \[args\]/, `${skin}: the usage`);
      assert.match(x.core, /Runs one step of the cascade, with <Tab> completion of the actions\./);
      assert.deepEqual(x.coreLinks, [`${help}#%3ACascade`], `${skin}: core links its :help`);
      assert.deepEqual(x.commands, [':Cascade {action} [args]', ':Cascade run [file]']);
      assert.deepEqual(x.commandLinks, [`${help}#%3ACascade`, `${help}#%3ACascade-run`]);
      assert.match(x.excerpt, /Each step hands its result to the next/);
      assert.match(x.excerpt, /:Cascade run takes the current buffer/);
      assert.doesNotMatch(
        x.excerpt,
        /Not part of the excerpt/,
        'the section ends at the next heading',
      );
      assert.equal(x.excerptMarkup, 0, `${skin}: no markup of the README on the page`);
      assert.deepEqual(x.excerptCode, {
        tab: 0,
        role: 'region',
        name: 'Code from the README section Why a cascade',
      });
      assert.deepEqual(x.open, ['https://wkdsteve.github.io/cascade.nvim/']);
      assert.equal(x.related?.length, 1);
      assert.match(x.related[0], new RegExp(`/${skin}apps/pult/$`));
    }
    // The anchors exist on the help page.
    await p.goto(`${B}/p/cascade/help/`);
    assert.equal(
      await p.eval(
        `!!document.getElementById(':Cascade') && !!document.getElementById(':Cascade-run')`,
      ),
      true,
    );
    for (const skin of ['', 'tui/']) {
      await p.goto(`${B}/${skin}apps/pult/`);
      const x = JSON.parse(await p.eval(newBlocks));
      assert.equal(x.core, null, 'an app has no core');
      assert.equal(x.open, null, 'nothing to open: no block');
      assert.match(x.excerpt, /The fixture plays no sound of its own/);
      assert.match(x.related[0], new RegExp(`/${skin}p/cascade/$`));
    }
  });

  /** Where the clone line and the open step of a web variant stand: inside the block open, else in the page. */
  const webOpenPlace = `JSON.stringify((() => {
    const open = document.querySelector('[data-block="open"]');
    const step = document.querySelector('[data-open-step]');
    const clone = [...document.querySelectorAll('pre code')].find((c) => c.textContent.startsWith('git clone'));
    return {
      block: !!open,
      stepInBlock: !!open && !!step && open.contains(step),
      cloneInBlock: !!open && !!clone && open.contains(clone),
      step: step ? step.textContent.replace(/\\s+/g, ' ').trim() : null,
      clone: clone ? clone.textContent.trim() : null,
    };
  })())`;

  test('a web variant: clone and step in the block open when the profile asks for it, else in install, in both skins', async () => {
    for (const skin of ['', 'tui/']) {
      // testing-web: its profile puts open first.
      await p.goto(`${B}/${skin}apps/testing-web/`);
      const asked = JSON.parse(await p.eval(webOpenPlace));
      assert.equal(asked.block, true, `${skin}testing-web: the block open`);
      assert.equal(asked.stepInBlock, true, `${skin}testing-web: the step in the block open`);
      assert.equal(asked.cloneInBlock, true, `${skin}testing-web: the clone in the block open`);
      assert.equal(asked.clone, 'git clone https://github.com/WKDSteve/testing-web.git');
      assert.match(
        asked.step,
        /^Open file:\/\/\/C:\/repos\/testing-web\/testing\.html in the browser/,
      );
      const blocks = JSON.parse(await p.eval(skin ? tuiBlocks : modernBlocks));
      assert.equal(blocks[0], 'open', `${skin}testing-web: open first, as the profile says`);
      // tasks-web: no profile, so no block open; clone and step stay in the install block as before.
      await p.goto(`${B}/${skin}apps/tasks-web/`);
      const plain = JSON.parse(await p.eval(webOpenPlace));
      assert.equal(
        plain.block,
        false,
        `${skin}tasks-web: no block open without a profile that asks for it`,
      );
      assert.equal(
        plain.clone,
        'git clone https://github.com/WKDSteve/tasks-web.git',
        `${skin}tasks-web: the clone`,
      );
      assert.match(
        plain.step ?? '',
        /^Open file:\/\/\/C:\/repos\/tasks-web\/tasks\.html/,
        `${skin}tasks-web: the step`,
      );
      // The heading the step stands under: the install block, which a web variant calls "Open it" in the modern skin
      // (getTitle in src/lib/apps.ts) and open in the TUI skin (its heading; the block open would carry
      // data-block="open", which the page has not, see above).
      const heading = await p.eval(
        `document.evaluate('preceding::h2[1]', document.querySelector('[data-open-step]'), null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue?.textContent.trim()`,
      );
      assert.equal(heading, skin ? 'open' : 'Open it', `${skin}tasks-web: the step under install`);
    }
  });

  test('the new blocks fit a phone without script', async () => {
    try {
      await p.noScript(true);
      await p.viewport(375, 800, true);
      for (const url of [
        '/p/cascade/',
        '/tui/p/cascade/',
        '/apps/pult/',
        '/tui/apps/pult/',
        '/apps/testing-web/',
        '/tui/apps/testing-web/',
      ]) {
        await p.goto(`${B}${url}`);
        assert.equal(await p.eval(fits), true, `${url}: nothing sticks out sideways`);
        const out = JSON.parse(
          await p.eval(`JSON.stringify([...document.querySelectorAll('[data-block]')].map((e) => {
            const r = e.getBoundingClientRect();
            return { block: e.dataset.block, left: Math.round(r.left), right: Math.round(r.right), h: Math.round(r.height) };
          }).filter((b) => b.left < 0 || b.right > 375 || b.h === 0))`),
        );
        assert.deepEqual(out, [], `${url}: every block inside the screen`);
      }
    } finally {
      await p.noScript(false);
      await p.viewport(1280, 900, false);
    }
  });

  test('nothing was reported to the console: no error, no CSP violation', () => {
    const bad = p.logs.filter((l) => /^(error|exception)|Content Security Policy/i.test(l));
    assert.deepEqual(bad, []);
  });
});
