// The real app pages follow their page profile (.wkd.json): every page of an app, a web variant, a mobile app or a
// kit in dist/ whose checkout under PLUGINS_DIR has a profile, in both skins. Read from the profile itself, not from
// pageBlocks(), so that a change of the rules there shows here:
//   - the blocks of `order` open the page in that order, those of `end` close it, the hidden ones are not there, and
//     every other block stands in the skin's own order (DEFAULT_ORDER);
//   - the docs list links no file of `docs.exclude` and opens with the files of `docs.first` the repository has;
//   - the recent commits are only of the types of `commits.types`.
// test/browser/profile.browser.mjs checks the same rules on fixtures; this file checks the profiles the apps really
// have, so that a change in wkd or in a profile that the page no longer follows fails here.
//
//   pnpm build && pnpm test:browser      (PLUGINS_DIR as for the build)
//
// Without the plugin checkouts (or without a page of theirs in dist/) the checks are skipped, unless
// WKD_BROWSER_REQUIRED is set (the deploy workflow): then that is a failure.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { DEFAULT_ORDER, pageKind } from '../../src/lib/profile.ts';
import { validateRegistry } from '../../src/lib/registry.ts';
import { readProfile, readRepoBasics } from '../../src/lib/repo-profile.ts';
import { chromePath, launch, serve } from './chrome.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const dist = join(root, 'dist');
// the folder the build reads the checkouts from (src/loaders/repos.ts), relative to where the run starts
const plugins = resolve(process.env.PLUGINS_DIR ?? '..');
const entries = validateRegistry(
  JSON.parse(readFileSync(join(root, 'src/data/registry.json'), 'utf8')),
);
const names = entries.map((e) => e.name);

/** Every entry that is no plugin, has a checkout with a profile and a page in dist/, with what the page should follow. */
function profiledApps() {
  if (!existsSync(dist)) return [];
  return entries.flatMap((entry) => {
    if (entry.kind === 'plugin') return [];
    const repoDir = join(plugins, entry.repo);
    if (!existsSync(join(repoDir, '.git'))) return [];
    const basics = readRepoBasics(repoDir, entry);
    const profile = readProfile(basics, entry, names);
    if (!profile) return [];
    if (!existsSync(join(dist, 'apps', entry.slug, 'index.html'))) {
      throw new Error(
        `${entry.name} has a profile under ${plugins} but no page in dist/: build with the same PLUGINS_DIR`,
      );
    }
    return [{ entry, profile, docs: basics.docs }];
  });
}

const apps = profiledApps();
const skip = !chromePath()
  ? 'no Chrome on this machine'
  : apps.length === 0 && `no app page with a profile in dist/ (plugin checkouts under ${plugins})`;

/** @type {Awaited<ReturnType<typeof launch>>} */
let p;
/** @type {{ url: string, close: () => Promise<void> } | undefined} */
let server;
let B = '';

// The blocks of an app page in the order shown. A block of its own component carries data-block (excerpt, open,
// related); the others are known by their heading, the tiles and the screenshots by their element. A heading this
// does not know comes out as "?<text>", which no order allows.
const modernBlocks = `JSON.stringify((() => {
  const names = { Connections: 'connections', Diagrams: 'diagrams', 'Get it': 'install', 'Open it': 'install',
    'Use it': 'install', Status: 'install', Variants: 'variants', Documentation: 'docs', 'Recent changes': 'commits' };
  const out = [];
  for (const e of document.querySelectorAll('article.m-plugin :is(.m-tiles, .m-shots, [data-block], h2.m-h2)')) {
    if (e.matches('h2') && e.closest('[data-block]')) continue;
    const name = e.matches('.m-tiles') ? 'tiles' : e.matches('.m-shots') ? 'shots'
      : e.dataset.block ?? names[e.textContent.trim()] ?? '?' + e.textContent.trim();
    if (out.at(-1) !== name) out.push(name);
  }
  return out;
})())`;

// In the TUI skin every block but the tiles opens with its heading; the heading of a block of its own component
// is followed by the element with its data-block.
const tuiBlocks = `JSON.stringify((() => {
  const names = { screenshots: 'shots', connections: 'connections', diagrams: 'diagrams', install: 'install',
    open: 'install', use: 'install', variants: 'variants', 'docs/': 'docs', 'git log': 'commits' };
  return [...document.querySelectorAll('dl.tui-tiles, h2.tui-h2')].map((e) => e.matches('dl') ? 'tiles'
    : e.nextElementSibling?.dataset.block ?? names[e.textContent.trim()] ?? '?' + e.textContent.trim());
})())`;

/** The element that holds the list of a block, found by its heading: the modern section, the TUI list after it. */
const blockList = (skin, heading) =>
  skin === 'modern'
    ? `[...document.querySelectorAll('article.m-plugin h2.m-h2')].find((h) => h.textContent.trim() === ${JSON.stringify(heading)})?.closest('section')`
    : `[...document.querySelectorAll('h2.tui-h2')].find((h) => h.textContent.trim() === ${JSON.stringify(heading)})?.nextElementSibling`;

/** The files of docs/ the docs block links, in the order shown. */
const docsShown = (
  skin,
) => `JSON.stringify([...(${blockList(skin, skin === 'modern' ? 'Documentation' : 'docs/')}
  ?.querySelectorAll('a[href*="/blob/HEAD/docs/"]') ?? [])].map((a) => decodeURIComponent(a.href.split('/docs/').pop())))`;

/** The conventional types of the recent commits shown ("none" for a commit without one). */
const typesShown = (
  skin,
) => `JSON.stringify([...(${blockList(skin, skin === 'modern' ? 'Recent changes' : 'git log')}
  ?.querySelectorAll('.ctype[data-type]') ?? [])].map((t) => t.dataset.type))`;

/** A pattern of docs.exclude as a RegExp: the name itself, `*` for any run of characters. */
const excludeRe = (pattern) =>
  new RegExp(
    `^${pattern
      .split('*')
      .map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
      .join('.*')}$`,
  );

/** The order the page should show `shown` in: the blocks of `order` first, the skin's own order, `end` last. */
function expectedOrder(profile, kind, skin, shown) {
  const has = (b) => shown.includes(b);
  const first = profile.order.filter(has);
  const last = profile.end.filter(has);
  const rest = DEFAULT_ORDER[skin][pageKind(kind)].filter(
    (b) => has(b) && !first.includes(b) && !last.includes(b),
  );
  return [...first, ...rest, ...last];
}

// Where the checks gate a deploy, a skip must not pass for a green run.
test('the app profile checks can run here', { skip: !process.env.WKD_BROWSER_REQUIRED }, () => {
  assert.equal(skip, false);
});

describe('the app pages follow their profiles', { skip }, () => {
  before(async () => {
    server = await serve(dist);
    B = server.url;
    p = await launch();
  });
  after(async () => {
    await p?.close();
    await server?.close();
  });

  for (const { entry, profile, docs } of apps) {
    for (const skin of /** @type {const} */ (['modern', 'tui'])) {
      test(`${entry.name} in the ${skin} skin`, async () => {
        const path = skin === 'modern' ? `/apps/${entry.slug}/` : `/tui/apps/${entry.slug}/`;
        await p.goto(`${B}${path}`);
        const where = `${entry.name} (${path})`;

        const shown = JSON.parse(await p.eval(skin === 'modern' ? modernBlocks : tuiBlocks));
        assert.deepEqual(
          shown.filter((b) => b.startsWith('?')),
          [],
          `${where}: every block is known`,
        );
        assert.ok(shown.length > 0, `${where}: the page has blocks`);
        assert.deepEqual(
          shown.filter((b) => profile.hide.includes(b)),
          [],
          `${where}: no hidden block`,
        );
        assert.deepEqual(
          shown,
          expectedOrder(profile, entry.kind, skin, shown),
          `${where}: the blocks in the order of the profile (order ${JSON.stringify(profile.order)}, end ${JSON.stringify(profile.end)})`,
        );

        const listed = JSON.parse(await p.eval(docsShown(skin)));
        if (profile.hide.includes('docs')) {
          assert.deepEqual(listed, [], `${where}: the hidden docs block lists nothing`);
        } else if (profile.docs) {
          const res = profile.docs.exclude.map(excludeRe);
          assert.deepEqual(
            listed.filter((f) => res.some((re) => re.test(f))),
            [],
            `${where}: no file of docs.exclude is linked`,
          );
          const first = profile.docs.first.filter(
            (f) => docs.includes(f) && !res.some((re) => re.test(f)),
          );
          assert.deepEqual(
            listed.slice(0, first.length),
            first,
            `${where}: docs.first leads the list`,
          );
          assert.deepEqual(
            [...listed].sort(),
            docs.filter((f) => !res.some((re) => re.test(f))).sort(),
            `${where}: every other file of docs/ is listed`,
          );
        } else {
          assert.deepEqual(
            [...listed].sort(),
            [...docs].sort(),
            `${where}: all of docs/ is listed`,
          );
        }

        const types = JSON.parse(await p.eval(typesShown(skin)));
        if (profile.commits.types) {
          const allowed = profile.commits.types;
          assert.deepEqual(
            types.filter((t) => !allowed.includes(t)),
            [],
            `${where}: only commits of ${allowed.join(', ')}`,
          );
        }
        if (profile.commits.limit !== null) {
          assert.ok(
            types.length <= profile.commits.limit,
            `${where}: at most commits.limit commits`,
          );
        }
      });
    }
  }
});
