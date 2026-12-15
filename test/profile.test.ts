import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  ASKED_BLOCKS,
  asks,
  BLOCKS,
  type Block,
  checkProfileAgainst,
  matchName,
  type Profile,
  type ProfileFacts,
  pageBlocks,
  parseProfile,
  type Segment,
  shownCommits,
  shownDocs,
  showsHead,
  showsTuiBanner,
  validateProfile,
} from '../src/lib/profile.ts';

const FILE = 'x.nvim/.wkd.json';
const FACTS: ProfileFacts = { docs: [], commands: [], headings: [], names: [], self: 'x.nvim' };
const ok = (raw: unknown, kind: 'plugin' | 'app' | 'web' | 'kit' = 'plugin'): Profile =>
  validateProfile(raw, kind, FILE);
const fails = (
  raw: unknown,
  re: RegExp,
  kind: 'plugin' | 'app' | 'web' | 'kit' = 'plugin',
): void => {
  assert.throws(() => validateProfile(raw, kind, FILE), re);
};
/**
 * Every block the page of a kind had before the tiles: what a page without tiles to show has. Diagrams come only
 * from a profile, so a page without one has none.
 */
const all = (kind: 'plugin' | 'app'): Set<Block> =>
  new Set(
    kind === 'plugin'
      ? BLOCKS.filter((b) => b !== 'tiles' && b !== 'diagrams')
      : (['shots', 'connections', 'install', 'docs', 'variants', 'commits'] as const),
  );
const withTiles = (kind: 'plugin' | 'app'): Set<Block> => new Set([...all(kind), 'tiles']);
/** The page as a list of rows: a row of columns as "[a b]", a block across the page as its name, "!" for highlighted. */
const rows = (segs: Segment[]): string[] =>
  segs.map(
    (s) => `${s.highlight ? '!' : ''}${s.cols ? `[${s.blocks.join(' ')}]` : s.blocks.join(' ')}`,
  );

test('without a profile a plugin shows what it does and how to get it before its relations, apps keep their order', () => {
  // A plugin page: its core command under the head, recordings and pictures, then install, docs and variants side by side, then the connections,
  // then combos and the recent commits side by side, the banner last. An app page is what apps/[id].astro showed
  // before the profile existed, block for block.
  assert.deepEqual(rows(pageBlocks(null, 'plugin', 'modern', all('plugin'))), [
    'core',
    'demo',
    'shots',
    '[install docs variants]',
    'connections',
    '[combos commits]',
    'banner',
  ]);
  assert.deepEqual(rows(pageBlocks(null, 'app', 'modern', all('app'))), [
    'shots',
    'connections',
    '[install variants docs commits]',
  ]);
  for (const kind of ['web', 'kit'] as const) {
    assert.deepEqual(
      rows(pageBlocks(null, kind, 'modern', all('app'))),
      rows(pageBlocks(null, 'app', 'modern', all('app'))),
    );
  }
  // The TUI skin has the same blocks (the banner is its title art, no block), one under the other.
  assert.deepEqual(rows(pageBlocks(null, 'plugin', 'tui', all('plugin'))), [
    'core',
    'demo',
    'shots',
    'install',
    'variants',
    'docs',
    'connections',
    'combos',
    'commits',
  ]);
  assert.deepEqual(rows(pageBlocks(null, 'app', 'tui', all('app'))), [
    'shots',
    'connections',
    'install',
    'variants',
    'docs',
    'commits',
  ]);
});

test('without a profile the tiles open a plugin page and follow the screenshots of an app', () => {
  assert.deepEqual(rows(pageBlocks(null, 'plugin', 'modern', withTiles('plugin'))), [
    'core',
    'tiles',
    'demo',
    'shots',
    '[install docs variants]',
    'connections',
    '[combos commits]',
    'banner',
  ]);
  assert.deepEqual(rows(pageBlocks(null, 'app', 'modern', withTiles('app'))), [
    'shots',
    'tiles',
    'connections',
    '[install variants docs commits]',
  ]);
  assert.deepEqual(rows(pageBlocks(null, 'plugin', 'tui', withTiles('plugin'))).slice(0, 3), [
    'core',
    'tiles',
    'demo',
  ]);
  assert.deepEqual(rows(pageBlocks(null, 'kit', 'tui', withTiles('app'))).slice(0, 2), [
    'shots',
    'tiles',
  ]);
  // A profile moves them like any block.
  const p = ok({ version: 1, order: ['install'], end: ['tiles'], highlight: ['tiles'] });
  assert.deepEqual(rows(pageBlocks(p, 'plugin', 'tui', withTiles('plugin'))), [
    'install',
    'core',
    'demo',
    'shots',
    'variants',
    'docs',
    'connections',
    'combos',
    'commits',
    '!tiles',
  ]);
});

test('the tiles of a profile: known names, fit for the kind, once each', () => {
  assert.deepEqual(ok({ version: 1, tiles: ['version', 'tests'] }).tiles, ['version', 'tests']);
  assert.equal(ok({ version: 1 }).tiles, null);
  assert.deepEqual(ok({ version: 1, tiles: ['platforms', 'tech'] }, 'app').tiles, [
    'platforms',
    'tech',
  ]);
  fails({ version: 1, tiles: 'version' }, /tiles: a list of tile names/);
  fails({ version: 1, tiles: ['stars'] }, /tiles: unknown tile "stars" \(known: version, /);
  fails({ version: 1, tiles: [1] }, /tiles: unknown tile 1/);
  fails({ version: 1, tiles: ['tests', 'tests'] }, /tiles: tile "tests" is listed twice/);
  fails({ version: 1, tiles: [] }, /tiles: an empty list shows no tile/);
  fails({ version: 1, tiles: ['tests'], hide: ['tiles'] }, /tiles: the block "tiles" is hidden/);
  fails(
    { version: 1, tiles: ['platforms'] },
    /tiles: the page of a plugin has no tile "platforms"/,
  );
  fails({ version: 1, tiles: ['tech'] }, /tiles: the page of a plugin has no tile "tech"/);
  fails({ version: 1, tiles: ['help'] }, /tiles: the page of an app has no tile "help"/, 'app');
  fails({ version: 1, tiles: ['neovim'] }, /tiles: the page of a kit has no tile "neovim"/, 'kit');
});

test('a block with nothing to show is left out and opens no empty row', () => {
  const present = new Set<Block>(['install', 'docs', 'commits']);
  assert.deepEqual(rows(pageBlocks(null, 'plugin', 'modern', present)), ['[install docs commits]']);
  assert.deepEqual(rows(pageBlocks(null, 'app', 'modern', new Set<Block>(['connections']))), [
    'connections',
  ]);
});

test('a profile places blocks first and last, hides and highlights them, in both skins', () => {
  const p = ok({
    version: 1,
    order: ['install', 'demo'],
    end: ['docs'],
    hide: ['combos', 'banner'],
    highlight: ['install'],
  });
  assert.deepEqual(rows(pageBlocks(p, 'plugin', 'modern', all('plugin'))), [
    '![install]',
    'demo',
    'core',
    'shots',
    '[variants]',
    'connections',
    '[commits docs]',
  ]);
  // The TUI skin follows the same profile, block for block.
  assert.deepEqual(rows(pageBlocks(p, 'plugin', 'tui', all('plugin'))), [
    '!install',
    'demo',
    'core',
    'shots',
    'variants',
    'connections',
    'commits',
    'docs',
  ]);
  assert.equal(showsTuiBanner(p), false);
  assert.equal(showsTuiBanner(null), true);
  // A placed block the page does not have is skipped, not an empty row.
  assert.deepEqual(rows(pageBlocks(p, 'plugin', 'modern', new Set<Block>(['docs', 'commits']))), [
    '[commits docs]',
  ]);
});

test('an empty profile is the page without a profile', () => {
  const p = ok({ version: 1 });
  for (const skin of ['modern', 'tui'] as const) {
    for (const kind of ['plugin', 'app'] as const) {
      assert.deepEqual(
        pageBlocks(p, kind, skin, all(kind)),
        pageBlocks(null, kind, skin, all(kind)),
      );
    }
  }
  assert.equal(showsHead(p, 'statusNote'), true);
  assert.equal(showsHead(p, 'help'), true);
  assert.deepEqual(shownDocs(['a.md', 'b.md'], p, 'plugin'), ['a.md', 'b.md']);
});

test('a highlighted column block stands alone, the columns around it stay together', () => {
  const p = ok({ version: 1, highlight: ['docs', 'shots'] }, 'app');
  assert.deepEqual(rows(pageBlocks(p, 'app', 'modern', all('app'))), [
    '!shots',
    'connections',
    '[install variants]',
    '![docs]',
    '[commits]',
  ]);
});

test('head, commits and docs settings', () => {
  const p = ok({
    version: 1,
    head: { statusNote: false, help: false },
    commits: { limit: 2, types: ['feat', 'fix'] },
    docs: { exclude: ['BINDINGS.md', 'CONTRIB*'], first: ['quickstart.md'] },
  });
  assert.equal(showsHead(p, 'statusNote'), false);
  assert.equal(showsHead(p, 'help'), false);
  const commits = [
    { type: 'chore', n: 1 },
    { type: 'feat', n: 2 },
    { type: null, n: 3 },
    { type: 'fix', n: 4 },
    { type: 'feat', n: 5 },
  ];
  assert.deepEqual(
    shownCommits(commits, p, 8).map((c) => c.n),
    [2, 4],
  );
  assert.deepEqual(
    shownCommits(commits, null, 3).map((c) => c.n),
    [1, 2, 3],
  );
  assert.equal(shownCommits(commits, null, undefined).length, 5);
  // No limit in the profile keeps the skin's own number.
  const typesOnly = ok({ version: 1, commits: { types: ['feat'] } });
  assert.deepEqual(
    shownCommits(commits, typesOnly, 1).map((c) => c.n),
    [2],
  );
  assert.deepEqual(
    shownDocs(['BINDINGS.md', 'CONTRIBUTING.md', 'api.md', 'quickstart.md'], p, 'plugin'),
    ['quickstart.md', 'api.md'],
  );
});

test('a plugin without a docs section lists docs/ without the contributor files, the way in first', () => {
  const files = [
    'BINDINGS.md',
    'CONTRIBUTING.md',
    'README.md',
    'WORKFLOW.md',
    'api.md',
    'quickstart.md',
    'what-you-get.md',
  ];
  const plugin = ['quickstart.md', 'what-you-get.md', 'api.md'];
  assert.deepEqual(shownDocs(files, null, 'plugin'), plugin);
  assert.deepEqual(shownDocs(files, ok({ version: 1, order: ['docs'] }), 'plugin'), plugin);
  // A way in the plugin lacks is skipped, not an error.
  assert.deepEqual(shownDocs(['BINDINGS.md', 'api.md'], null, 'plugin'), ['api.md']);
  // Every other kind lists all its files.
  for (const kind of ['app', 'web', 'kit'] as const) {
    assert.deepEqual(shownDocs(files, null, kind), files);
    assert.deepEqual(shownDocs(files, ok({ version: 1 }, kind), kind), files);
  }
  // A docs section of the profile replaces the default whole: what it does not exclude stays, even an empty one.
  const own = ok({ version: 1, docs: { first: ['api.md'] } });
  assert.deepEqual(shownDocs(files, own, 'plugin'), [
    'api.md',
    'BINDINGS.md',
    'CONTRIBUTING.md',
    'README.md',
    'WORKFLOW.md',
    'quickstart.md',
    'what-you-get.md',
  ]);
  assert.deepEqual(shownDocs(files, ok({ version: 1, docs: {} }), 'plugin'), files);
  assert.equal(ok({ version: 1 }).docs, null);
});

test('docs patterns match whole names, * for any run, and nothing else is special', () => {
  assert.equal(matchName('BINDINGS.md', 'BINDINGS.md'), true);
  assert.equal(matchName('BINDINGS.md', 'XBINDINGS.md'), false);
  assert.equal(matchName('BINDINGSxmd', 'BINDINGS.md'), false);
  assert.equal(matchName('PHASE-*', 'PHASE-0.md'), true);
  assert.equal(matchName('*.md', 'a.txt'), false);
  assert.equal(matchName('*', ''), true);
  assert.equal(matchName('a*', ''), false);
  assert.equal(matchName('*AB*', 'xxABxx'), true);
  assert.equal(matchName('a*b*c', 'abbbc'), true);
  assert.equal(matchName('a*b*c', 'acb'), false);
});

test('a profile file is read with or without a byte order mark, and bad JSON names the file', () => {
  const text = '{ "version": 1, "hide": ["banner"] }';
  assert.deepEqual(parseProfile(text, 'plugin', FILE).hide, ['banner']);
  assert.deepEqual(parseProfile(`\uFEFF${text}`, 'plugin', FILE).hide, ['banner']);
  assert.throws(
    () => parseProfile('{ version: 1 }', 'plugin', FILE),
    /x\.nvim\/\.wkd\.json: not valid JSON/,
  );
});

test('a pattern of many stars does not stall the build', () => {
  // The pattern comes from another repository; a RegExp of `.*` per star took
  // seconds on this one and minutes on a slightly longer one.
  const start = performance.now();
  assert.equal(matchName(`${'*a'.repeat(8)}*b`, `${'a'.repeat(40)}.md`), false);
  assert.ok(performance.now() - start < 250, `took ${Math.round(performance.now() - start)} ms`);
});

test('a file listed first must be in docs/', () => {
  const p = ok({ version: 1, docs: { first: ['quickstart.md'] } });
  checkProfileAgainst(p, { ...FACTS, docs: ['quickstart.md'] }, FILE);
  assert.throws(
    () => checkProfileAgainst(p, { ...FACTS, docs: ['api.md'] }, FILE),
    /x\.nvim\/\.wkd\.json: docs\.first: "quickstart\.md" is not a file in docs\//,
  );
});

test('the check names the file and the field of every problem', () => {
  fails(null, /x\.nvim\/\.wkd\.json: \(top\): a profile is a JSON object/);
  fails([], /\(top\)/);
  fails({}, /version: must be 1, is null/);
  fails({ version: 2 }, /version: must be 1, is 2/);
  fails({ version: 1, colour: 'red' }, /colour: unknown field/);
  fails({ version: 1, order: 'install' }, /order: a list of block names/);
  fails({ version: 1, order: ['instal'] }, /order: unknown block "instal" \(known: tiles, demo, /);
  fails({ version: 1, hide: [3] }, /hide: 3 is no block name/);
  fails({ version: 1, end: ['docs', 'docs'] }, /end: block "docs" is listed twice/);
  fails({ version: 1, order: ['docs'], end: ['docs'] }, /end: block "docs" is in order too/);
  fails({ version: 1, hide: ['docs'], highlight: ['docs'] }, /highlight: block "docs" is hidden/);
  fails({ version: 1, hide: ['docs'], order: ['docs'] }, /order: block "docs" is hidden/);
  fails({ version: 1, head: true }, /head: an object/);
  fails({ version: 1, head: { title: 'x' } }, /head\.title: unknown field/);
  fails({ version: 1, head: { statusNote: 'no' } }, /head\.statusNote: true or false/);
  fails({ version: 1, commits: { limit: 0 } }, /commits\.limit: a whole number from 1 to 12/);
  fails({ version: 1, commits: { limit: 13 } }, /commits\.limit/);
  fails({ version: 1, commits: { limit: 2.5 } }, /commits\.limit/);
  fails({ version: 1, commits: { types: [] } }, /commits\.types: an empty list/);
  fails({ version: 1, commits: { types: ['Feat'] } }, /commits\.types: "Feat" is no commit type/);
  fails(
    { version: 1, docs: { exclude: ['../x'] } },
    /docs\.exclude: "\.\.\/x" is no file name or pattern/,
  );
  fails(
    { version: 1, docs: { first: ['a.txt'] } },
    /docs\.first: "a\.txt" is no file name of docs\//,
  );
  fails(
    { version: 1, docs: { first: ['a.md'], exclude: ['a*'] } },
    /docs\.first: "a\.md" is excluded/,
  );
});

test('no text and no markup get in: a value is a name, a number or a switch', () => {
  fails({ version: 1, order: ['<script>'] }, /unknown block "<script>"/);
  fails({ version: 1, commits: { types: ['<b>'] } }, /commits\.types/);
  fails({ version: 1, docs: { exclude: ['<img src=x>'] } }, /docs\.exclude/);
  fails({ version: 1, docs: { first: ['a b.md'] } }, /docs\.first/);
});

test('the README section is the block "excerpt": "highlight" names the field, not a block', () => {
  fails(
    { version: 1, order: ['highlight'] },
    /order: there is no block "highlight"; the README section is the block "excerpt"/,
  );
  // An object key named like a prototype member is no renamed block.
  fails({ version: 1, order: ['constructor'] }, /order: unknown block "constructor"/);
});

test('a block the kind of page does not have is refused', () => {
  for (const kind of ['app', 'web', 'kit'] as const) {
    for (const b of ['demo', 'combos', 'banner']) {
      fails(
        { version: 1, hide: [b] },
        new RegExp(`hide: the page of an? ${kind} has no block "${b}"`),
        kind,
      );
    }
  }
  fails({ version: 1, head: { help: false } }, /head\.help: only a plugin has :help/, 'app');
  ok({ version: 1, hide: ['shots', 'connections'] }, 'app');
});

test('the example profiles of the fixtures are valid', () => {
  const dir = fileURLToPath(new URL('./fixtures/profile-repos/', import.meta.url));
  const found: string[] = [];
  for (const repo of readdirSync(dir)) {
    const file = join(dir, repo, '.wkd.json');
    // tasks-web has no profile on purpose: it shows what a page without one does.
    if (!existsSync(file)) continue;
    const kind = repo.endsWith('.nvim') ? 'plugin' : repo.endsWith('-web') ? 'web' : 'app';
    found.push(repo);
    validateProfile(JSON.parse(readFileSync(file, 'utf8')), kind, `${repo}/.wkd.json`);
  }
  assert.ok(found.length >= 2, `fixtures: ${found.join(', ')}`);
});

const D = {
  file: 'docs/diagrams/flow.mmd',
  title: 'How a commit is checked',
  alt: 'A commit goes to the queue.',
};

test('diagrams: a list of Mermaid files with caption and text alternative, kept in order', () => {
  assert.deepEqual(ok({ version: 1 }).diagrams, []);
  const two = [D, { file: 'a.mmd', title: 'A', alt: 'B -> C, with "quotes" & more.' }];
  assert.deepEqual(ok({ version: 1, diagrams: two }).diagrams, two);
  assert.deepEqual(ok({ version: 1, diagrams: [D] }, 'app').diagrams, [D]);
  // The block takes a place like any other.
  ok({ version: 1, order: ['diagrams'], highlight: ['diagrams'], diagrams: [D] });
  ok({ version: 1, end: ['diagrams'], diagrams: [D] }, 'app');
});

test('diagrams: a path that could leave the repository is refused', () => {
  for (const file of [
    '../x.mmd',
    'docs/../../x.mmd',
    '/etc/x.mmd',
    'C:/x.mmd',
    'docs\\x.mmd',
    '.hidden/x.mmd',
    'docs/./x.mmd',
    'docs//x.mmd',
    'docs/x.md',
    'docs/x.mmd/',
    'x .mmd',
    `${'a/'.repeat(100)}x.mmd`,
  ]) {
    fails(
      { version: 1, diagrams: [{ ...D, file }] },
      /diagrams\[0\]\.file: a \.mmd file below the folder/,
    );
  }
  ok({ version: 1, diagrams: [{ ...D, file: 'docs/diagrams/check-flow.v2.mmd' }] });
});

test('diagrams: caption and text alternative are one line of plain text', () => {
  for (const [field, value] of [
    ['title', ''],
    ['title', ' padded'],
    ['title', 'two\nlines'],
    ['title', '<b>bold</b>'],
    ['title', 'x'.repeat(81)],
    ['alt', 'tab\there'],
    ['alt', 'ends with a line break\n'],
    ['alt', 'x'.repeat(401)],
    ['alt', 3],
  ] as const) {
    fails(
      { version: 1, diagrams: [{ ...D, [field]: value }] },
      new RegExp(`diagrams\\[0\\]\\.${field}: one line`),
    );
  }
  fails(
    { version: 1, diagrams: [{ file: D.file, title: D.title }] },
    /diagrams\[0\]\.alt: one line .* is null/,
  );
});

test('diagrams: the list itself', () => {
  fails({ version: 1, diagrams: D }, /diagrams: a list of diagrams/);
  fails({ version: 1, diagrams: [] }, /diagrams: an empty list shows no diagram/);
  fails(
    { version: 1, diagrams: ['a', 'b', 'c', 'd'].map((n) => ({ ...D, file: `${n}.mmd` })) },
    /diagrams: at most 3/,
  );
  fails({ version: 1, diagrams: ['flow.mmd'] }, /diagrams\[0\]: an object/);
  fails(
    { version: 1, diagrams: [{ ...D, width: 3 }] },
    /diagrams\[0\]\.width: unknown field \(known: file, title, alt\)/,
  );
  fails(
    { version: 1, diagrams: [D, { ...D, title: 'again' }] },
    /diagrams\[1\]\.file: "docs\/diagrams\/flow\.mmd" is listed twice/,
  );
  fails(
    { version: 1, hide: ['diagrams'], diagrams: [D] },
    /diagrams: the block "diagrams" is hidden/,
  );
});

test('diagrams stand above install on a plugin, under the connections on an app, and span the page', () => {
  const present = new Set<Block>(['connections', 'diagrams', 'install', 'docs', 'commits']);
  assert.deepEqual(
    rows(pageBlocks(ok({ version: 1, diagrams: [D] }), 'plugin', 'modern', present)),
    ['diagrams', '[install docs]', 'connections', '[commits]'],
  );
  assert.deepEqual(rows(pageBlocks(ok({ version: 1, diagrams: [D] }), 'app', 'tui', present)), [
    'connections',
    'diagrams',
    'install',
    'docs',
    'commits',
  ]);
});

test('a plugin page shows its core without a profile; a profile hides it or picks the command', () => {
  const has = (p: Profile | null, kind: 'plugin' | 'app' = 'plugin') =>
    pageBlocks(p, kind, 'modern', new Set<Block>(['core', 'install'])).flatMap((s) => s.blocks);
  // Without a profile, and with one that does not name it, the core stands right under the head.
  assert.equal(asks(null, 'core'), true);
  assert.deepEqual(has(null), ['core', 'install']);
  assert.deepEqual(has(ok({ version: 1 })), ['core', 'install']);
  assert.deepEqual(has(ok({ version: 1, order: ['docs'] })), ['core', 'install']);
  assert.ok(!ASKED_BLOCKS.includes('core'));
  // An app page has no core block, whatever it was handed.
  assert.deepEqual(has(null, 'app'), ['install']);
  // hide takes it off; a profile without commands in the vimdoc does not fail for a core it never named.
  assert.equal(asks(ok({ version: 1, hide: ['core'] }), 'core'), false);
  assert.deepEqual(has(ok({ version: 1, hide: ['core'] })), ['install']);
  checkProfileAgainst(ok({ version: 1, order: ['docs'] }), FACTS, FILE);
  checkProfileAgainst(ok({ version: 1, hide: ['core'] }), FACTS, FILE);
  // A plugin without a command shows no core: the loader has none to hand, so the block is not present.
  assert.deepEqual(
    pageBlocks(null, 'plugin', 'modern', new Set<Block>(['install'])).flatMap((s) => s.blocks),
    ['install'],
  );
});

test('the asked blocks stay off a page whose profile does not name them', () => {
  const every = new Set<Block>(BLOCKS);
  const shown = (p: Profile | null, kind: 'plugin' | 'app' = 'plugin') =>
    pageBlocks(p, kind, 'modern', every).flatMap((s) => s.blocks);
  for (const b of ASKED_BLOCKS) {
    assert.ok(!shown(null).includes(b), `${b} without a profile`);
    assert.ok(!shown(ok({ version: 1, order: ['docs'] })).includes(b), `${b} not named`);
    assert.equal(asks(null, b), false);
  }
  assert.equal(asks(null, 'docs'), true);
  // Named in order, end or highlight, a block is asked for and takes that place.
  assert.deepEqual(shown(ok({ version: 1, order: ['commands', 'core'] })).slice(0, 3), [
    'commands',
    'core',
    'tiles',
  ]);
  assert.equal(shown(ok({ version: 1, end: ['open'] })).at(-1), 'open');
  assert.ok(shown(ok({ version: 1, highlight: ['commands'] })).includes('commands'));
  // A section asks for its block, which then stands at its own place: the core right under the head.
  assert.equal(shown(ok({ version: 1, core: {} }))[0], 'core');
  const x = ok({ version: 1, excerpt: { section: 'Why' }, related: ['a.nvim'] });
  assert.deepEqual(
    shown(x).filter((b) => ASKED_BLOCKS.includes(b)),
    ['excerpt', 'related'],
  );
  // The modern skin sets open and related in the columns, next to install and the variants.
  const present = new Set<Block>(['open', 'install', 'variants', 'related', 'excerpt']);
  const rest = { excerpt: { section: 'Why' }, related: ['a'] };
  assert.deepEqual(
    rows(pageBlocks(ok({ version: 1, order: ['open'], ...rest }), 'app', 'modern', present)),
    ['[open]', 'excerpt', '[install variants related]'],
  );
  assert.deepEqual(
    rows(pageBlocks(ok({ version: 1, end: ['open'], ...rest }), 'app', 'modern', present)),
    ['excerpt', '[install variants related open]'],
  );
  // A block that is asked for but has nothing to show (no site, nothing to open) is still left out.
  assert.deepEqual(
    pageBlocks(
      ok({ version: 1, order: ['open'] }),
      'plugin',
      'tui',
      new Set<Block>(['install']),
    ).flatMap((s) => s.blocks),
    ['install'],
  );
});

test('core and commands are plugin blocks; excerpt, open and related have both kinds', () => {
  for (const kind of ['app', 'web', 'kit'] as const) {
    for (const b of ['core', 'commands']) {
      fails(
        { version: 1, order: [b] },
        new RegExp(`order: the page of an? ${kind} has no block "${b}"`),
        kind,
      );
    }
    fails(
      { version: 1, core: {} },
      new RegExp(`core: the page of an? ${kind} has no block "core"`),
      kind,
    );
    ok(
      { version: 1, order: ['open'], excerpt: { section: 'Legal note' }, related: ['pult'] },
      kind,
    );
  }
});

test('core: an optional help tag of a command', () => {
  assert.equal(ok({ version: 1 }).core, null);
  assert.deepEqual(ok({ version: 1, core: {} }).core, { command: null });
  assert.deepEqual(ok({ version: 1, core: { command: ':File-new' } }).core, {
    command: ':File-new',
  });
  for (const command of ['Git', ':', ':1x', ':Git x', ':<b>', 3, `:${'a'.repeat(61)}`]) {
    fails({ version: 1, core: { command } }, /core\.command: the help tag of a command/);
  }
  fails({ version: 1, core: true }, /core: an object/);
  fails({ version: 1, core: { cmd: ':Git' } }, /core\.cmd: unknown field \(known: command\)/);
  fails({ version: 1, core: {}, hide: ['core'] }, /core: the block "core" is hidden/);
});

test('excerpt: the heading of a README section, one line of plain text', () => {
  assert.equal(ok({ version: 1 }).excerpt, null);
  assert.deepEqual(ok({ version: 1, excerpt: { section: 'It syncs both ways' } }).excerpt, {
    section: 'It syncs both ways',
  });
  for (const section of ['', ' Why', 'two\nlines', '<b>Why</b>', 'x'.repeat(121), 7, null]) {
    fails(
      { version: 1, excerpt: { section } },
      /excerpt\.section: the heading of a README section/,
    );
  }
  fails({ version: 1, excerpt: {} }, /excerpt\.section: .* is null/);
  fails({ version: 1, excerpt: { section: 'Why', level: 2 } }, /excerpt\.level: unknown field/);
  fails(
    { version: 1, excerpt: { section: 'Why' }, hide: ['excerpt'] },
    /excerpt: the block "excerpt" is hidden/,
  );
  // Placed without the section, it would point at nothing.
  fails({ version: 1, order: ['excerpt'] }, /order: block "excerpt" needs the section "excerpt"/);
  fails({ version: 1, highlight: ['excerpt'] }, /highlight: block "excerpt" needs the section/);
  ok({ version: 1, highlight: ['excerpt'], excerpt: { section: 'Why' } });
});

test('related: a short list of registry names', () => {
  assert.deepEqual(ok({ version: 1 }).related, []);
  assert.deepEqual(ok({ version: 1, related: ['tasks-desktop', 'mdview.nvim'] }).related, [
    'tasks-desktop',
    'mdview.nvim',
  ]);
  fails({ version: 1, related: 'pult' }, /related: a list of registry name/);
  fails({ version: 1, related: [] }, /related: an empty list shows nothing/);
  fails({ version: 1, related: ['a', 'a'] }, /related: "a" is listed twice/);
  fails({ version: 1, related: ['../x'] }, /related: "\.\.\/x" is no registry name/);
  fails({ version: 1, related: ['<a>'] }, /related: "<a>" is no registry name/);
  fails(
    { version: 1, related: Array.from({ length: 9 }, (_, i) => `r${i}`) },
    /related: at most 8 names/,
  );
  fails(
    { version: 1, related: ['a'], hide: ['related'] },
    /related: the block "related" is hidden/,
  );
  fails({ version: 1, end: ['related'] }, /end: block "related" needs the list "related"/);
});

test('the check against the repository: the command, the heading and the names must be there', () => {
  const facts: ProfileFacts = {
    docs: [],
    commands: [':Git', ':File-new'],
    headings: ['Install', 'Why no bundled rules'],
    names: ['x.nvim', 'tasks-desktop', 'mdview.nvim'],
    self: 'x.nvim',
  };
  const check = (raw: unknown, f: ProfileFacts = facts) => checkProfileAgainst(ok(raw), f, FILE);
  check({ version: 1, core: { command: ':File-new' }, order: ['commands'] });
  check({
    version: 1,
    excerpt: { section: 'Why no bundled rules' },
    related: ['mdview.nvim', 'tasks-desktop'],
  });
  assert.throws(
    () => check({ version: 1, core: { command: ':Debug' } }),
    /x\.nvim\/\.wkd\.json: core\.command: the vimdoc has no command tag \*:Debug\*/,
  );
  assert.throws(
    () => check({ version: 1, core: {} }, { ...facts, commands: [] }),
    /core: the vimdoc \(doc\/\*\.txt\) defines no command/,
  );
  assert.throws(
    () => check({ version: 1, end: ['commands'] }, { ...facts, commands: [] }),
    /commands: the vimdoc/,
  );
  assert.throws(
    () => check({ version: 1, excerpt: { section: 'why no bundled rules' } }),
    /excerpt\.section: the README has no heading "why no bundled rules"/,
  );
  assert.throws(
    () => check({ version: 1, related: ['x.nvim'] }),
    /related: "x\.nvim" is this repository itself/,
  );
  assert.throws(
    () => check({ version: 1, related: ['nosuch'] }),
    /related: "nosuch" is not in the registry/,
  );
  // A plugin without commands is fine as long as its profile does not ask for them.
  check({ version: 1, order: ['docs'] }, { ...facts, commands: [] });
});
