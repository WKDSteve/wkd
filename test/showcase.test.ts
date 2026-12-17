import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type ShowItem, showcase, showPicture } from '../src/lib/start.ts';

const SHOT = { file: 'list.webp', width: 1600, height: 900, caption: 'the list' };
const POSTER = { tape: 'x', poster: 'webp', title: 'jump' };

const item = (name: string, over: Partial<ShowItem> = {}): ShowItem => ({
  name,
  slug: name.replace(/\.nvim$/, ''),
  tagline: `${name} does one thing.`,
  kind: 'plugin',
  stage: null,
  status: 'unknown',
  commitCount: 0,
  featureCount: 0,
  helpTagCount: 0,
  testFiles: 0,
  release: null,
  shots: [],
  demos: [],
  ...over,
});

const ITEMS = [
  item('hover.nvim', { featureCount: 30, demos: [POSTER] }),
  item('tasks.nvim', { featureCount: 40, shots: [SHOT] }),
  item('lib.nvim', { featureCount: 99 }), // no picture: not shown
  item('cascade.nvim', { featureCount: 12, demos: [{ tape: 'c', poster: null, title: null }] }), // no poster
  item('ui.nvim', { featureCount: 5, demos: [POSTER] }),
  item('pult', { kind: 'app', stage: 'showcase', featureCount: 8, shots: [SHOT] }),
  item('streamtap', { kind: 'app', stage: 'showcase', featureCount: 20, shots: [SHOT] }),
  item('takt', { kind: 'app', stage: 'building', featureCount: 50, shots: [SHOT] }), // not ready
  item('tasks-web', { kind: 'web', shots: [SHOT] }),
  item('appkit', { kind: 'kit', shots: [SHOT] }),
];

test('a tool shows its first screenshot, else the poster of a recording, else nothing', () => {
  assert.deepEqual(showPicture(item('a', { shots: [SHOT], demos: [POSTER] })), {
    kind: 'shot',
    shot: SHOT,
  });
  assert.deepEqual(
    showPicture(item('a', { demos: [{ tape: 'n', poster: null, title: null }, POSTER] })),
    { kind: 'poster', tape: 'x', ext: 'webp', title: 'jump' },
  );
  assert.equal(showPicture(item('a')), null);
});

test('the showcase takes turns between apps ready to show and plugins, most features first', () => {
  assert.deepEqual(
    showcase(ITEMS).map((i) => i.name),
    ['streamtap', 'tasks.nvim', 'pult', 'hover.nvim', 'ui.nvim'],
  );
});

test('no tool without a picture, no app before it is ready to show, no web variant or kit', () => {
  const names = showcase(ITEMS, 20).map((i) => i.name);
  for (const left of ['lib.nvim', 'cascade.nvim', 'takt', 'tasks-web', 'appkit']) {
    assert.ok(!names.includes(left), left);
  }
});

test('when one kind has too few, the other fills up to the number shown', () => {
  const plugins = ['a', 'b', 'c', 'd', 'e', 'f'].map((n) => item(`${n}.nvim`, { shots: [SHOT] }));
  const one = [item('pult', { kind: 'app', stage: 'showcase', shots: [SHOT] }), ...plugins];
  assert.deepEqual(
    showcase(one, 4).map((i) => i.name),
    ['pult', 'a.nvim', 'b.nvim', 'c.nvim'],
  );
  assert.equal(showcase(plugins, 4).length, 4);
  assert.deepEqual(showcase([]), []);
});

test('equal feature counts fall back to the name, so two builds agree', () => {
  const tie = [item('b.nvim', { shots: [SHOT] }), item('a.nvim', { shots: [SHOT] })];
  assert.deepEqual(
    showcase(tie).map((i) => i.name),
    ['a.nvim', 'b.nvim'],
  );
});
