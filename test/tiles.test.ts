import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_TILES, TILES, validateProfile } from '../src/lib/profile.ts';
import { pageTiles, type TileItem, usedBy } from '../src/lib/tiles.ts';

const item = (over: Partial<TileItem> & { name: string }): TileItem => ({
  slug: over.name.replace(/\.nvim$/, ''),
  kind: 'plugin',
  platforms: [],
  tech: [],
  release: null,
  featureCount: 0,
  testFiles: 0,
  helpTagCount: 0,
  commitCount: 0,
  lastCommit: null,
  nvimMin: null,
  uses: [],
  connections: null,
  ...over,
});

const lib = item({ name: 'lib.nvim' });
const ui = item({ name: 'ui.nvim', uses: ['lib'] });
const cascade = item({
  name: 'cascade.nvim',
  uses: ['lib', 'ui'],
  featureCount: 12,
  testFiles: 1234,
  helpTagCount: 40,
  commitCount: 300,
  lastCommit: '2026-11-24T10:00:00+01:00',
  nvimMin: '0.10',
  release: { tag: 'v1.2.0' },
});
const app = item({
  name: 'pult',
  kind: 'app',
  platforms: ['windows', 'linux'],
  tech: ['Rust', 'egui'],
  connections: {
    uses: [{ name: 'ui.nvim' }],
    usedBy: [{ name: 'hub-desktop' }, { name: 'nowhere' }],
  },
});
const hub = item({ name: 'hub-desktop', kind: 'app' });
const items = [lib, ui, cascade, app, hub];

const shown = (self: TileItem, profile: unknown = null) =>
  pageTiles(
    self,
    items,
    profile === null ? null : validateProfile(profile, self.kind, `${self.name}/.wkd.json`),
  ).map((t) => `${t.label}=${t.value}`);

test('every kind has a default set of tiles, all of them known', () => {
  for (const kind of ['plugin', 'app', 'web', 'kit'] as const) {
    assert.ok(DEFAULT_TILES[kind].length > 0, kind);
    for (const t of DEFAULT_TILES[kind]) assert.ok((TILES as readonly string[]).includes(t), t);
  }
});

test('the default tiles of a plugin, read from what the loader found', () => {
  assert.deepEqual(shown(cascade), [
    'features=12',
    'help topics=40',
    'test files=1,234',
    'last change=Nov 24, 2026',
  ]);
});

test('a tile without a value is left out, so a bare repository shows no tile at all', () => {
  assert.deepEqual(shown(item({ name: 'bare.nvim' })), []);
});

test('the profile chooses the tiles and their order', () => {
  assert.deepEqual(shown(cascade, { version: 1, tiles: ['version', 'neovim', 'commits'] }), [
    'version=v1.2.0',
    'Neovim=0.10+',
    'commits=300',
  ]);
});

test('the default tiles of an app', () => {
  assert.deepEqual(shown(app), ['runs on=Windows · Linux', 'built with=Rust · egui']);
});

test('used by: the Lua code that loads it and both sides of the Connections blocks, each once', () => {
  assert.equal(usedBy(items, lib), 2); // ui and cascade load it
  assert.equal(usedBy(items, ui), 2); // cascade loads it, pult's Connections block uses it
  // pult's own block names hub-desktop as a user; "nowhere" is no entry of the registry.
  assert.equal(usedBy(items, app), 1);
  assert.equal(usedBy(items, cascade), 0);
  assert.deepEqual(shown(lib, { version: 1, tiles: ['usedBy'] }), ['repositories build on it=2']);
  assert.deepEqual(shown(app, { version: 1, tiles: ['usedBy'] }), ['repository builds on it=1']);
});

test('the date of the last change keeps its machine-readable form', () => {
  const [t] = pageTiles(
    cascade,
    items,
    validateProfile({ version: 1, tiles: ['updated'] }, 'plugin', 'x'),
  );
  assert.equal(t?.datetime, '2026-11-24T10:00:00+01:00');
});
