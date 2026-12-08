import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  BLOCKS,
  type Block,
  checkProfileAgainst,
  matchName,
  PLANNED_BLOCKS,
  type Profile,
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

test('without a profile every page keeps today’s order and rows', () => {
  // What src/pages/p/[id].astro, apps/[id].astro and their TUI twins showed
  // before the profile existed, block for block.
  assert.deepEqual(rows(pageBlocks(null, 'plugin', 'modern', all('plugin'))), [
    'demo',
    'shots',
    'connections',
    '[install docs variants commits combos]',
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
    'demo',
    'shots',
    'connections',
    'install',
    'variants',
    'docs',
    'commits',
    'combos',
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
    'tiles',
    'demo',
    'shots',
    'connections',
    '[install docs variants commits combos]',
    'banner',
  ]);
  assert.deepEqual(rows(pageBlocks(null, 'app', 'modern', withTiles('app'))), [
    'shots',
    'tiles',
    'connections',
    '[install variants docs commits]',
  ]);
  assert.deepEqual(rows(pageBlocks(null, 'plugin', 'tui', withTiles('plugin'))).slice(0, 2), [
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
    'demo',
    'shots',
    'connections',
    'variants',
    'docs',
    'commits',
    'combos',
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
    'shots',
    'connections',
    '[variants commits docs]',
  ]);
  // The TUI skin follows the same profile, block for block.
  assert.deepEqual(rows(pageBlocks(p, 'plugin', 'tui', all('plugin'))), [
    '!install',
    'demo',
    'shots',
    'connections',
    'variants',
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
  assert.deepEqual(shownDocs(['a.md', 'b.md'], p), ['a.md', 'b.md']);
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
  assert.deepEqual(shownDocs(['BINDINGS.md', 'CONTRIBUTING.md', 'api.md', 'quickstart.md'], p), [
    'quickstart.md',
    'api.md',
  ]);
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
  checkProfileAgainst(p, { docs: ['quickstart.md'] }, FILE);
  assert.throws(
    () => checkProfileAgainst(p, { docs: ['api.md'] }, FILE),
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

test('a planned block is named as planned, not as unknown', () => {
  for (const b of PLANNED_BLOCKS) {
    fails({ version: 1, order: [b] }, new RegExp(`order: block "${b}" is planned, not built yet`));
  }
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
    const kind = repo.endsWith('.nvim') ? 'plugin' : 'app';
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

test('diagrams stand under the connections and span the page in both skins', () => {
  const present = new Set<Block>(['connections', 'diagrams', 'install', 'docs', 'commits']);
  assert.deepEqual(
    rows(pageBlocks(ok({ version: 1, diagrams: [D] }), 'plugin', 'modern', present)),
    ['connections', 'diagrams', '[install docs commits]'],
  );
  assert.deepEqual(rows(pageBlocks(ok({ version: 1, diagrams: [D] }), 'app', 'tui', present)), [
    'connections',
    'diagrams',
    'install',
    'docs',
    'commits',
  ]);
});
