import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { type RawRegistry, validateRegistry } from '../src/lib/registry.ts';
import {
  ARTS,
  allScopes,
  BUILD_NAMES,
  familyScopes,
  inScope,
  type Scope,
  type ScopeItem,
  scopeById,
  scopeClashes,
  scopeLinks,
  scopeMembers,
  scopeSections,
  scopesOf,
  takenBy,
} from '../src/lib/scopes.ts';

const item = (
  name: string,
  kind: ScopeItem['kind'],
  extra: Partial<ScopeItem> = {},
): ScopeItem => ({
  slug: name.replace(/\.nvim$/, ''),
  name,
  kind,
  category: kind === 'plugin' ? 'edit' : 'tooling',
  family: null,
  ...extra,
});

const ITEMS: ScopeItem[] = [
  item('tasks.nvim', 'plugin', { family: 'tasks' }),
  item('cascade.nvim', 'plugin'),
  item('lib.nvim', 'plugin', { category: 'foundation' }),
  item('tasks-desktop', 'app', { family: 'tasks' }),
  item('pult', 'app'),
  item('tasks-web', 'web', { family: 'tasks' }),
  item('tasks-mobile', 'mobile', { family: 'tasks' }),
  item('appkit', 'kit'),
];

const art = (id: string): Scope => {
  const s = scopeById(ARTS, id);
  assert.ok(s, `no art ${id}`);
  return s;
};
const slugs = (list: readonly ScopeItem[]): string[] => list.map((i) => i.slug);

test('there are the five arts Stefan named, under the addresses he named', () => {
  assert.deepEqual(
    ARTS.map((a) => a.id),
    ['native', 'desktop', 'mobile', 'web', 'nvim'],
  );
  for (const a of ARTS) assert.equal(a.kind, 'art');
});

test('native is desktop and mobile together, with appkit as its foundation', () => {
  const m = scopeMembers(ITEMS, art('native'));
  assert.deepEqual(slugs(m.main), ['pult', 'tasks-desktop', 'tasks-mobile']);
  assert.deepEqual(slugs(m.foundation), ['appkit']);
});

test('desktop has the apps and appkit, mobile the phone apps, web the web variants', () => {
  const d = scopeMembers(ITEMS, art('desktop'));
  assert.deepEqual(slugs(d.main), ['pult', 'tasks-desktop']);
  assert.deepEqual(slugs(d.foundation), ['appkit']);
  assert.deepEqual(slugs(scopeMembers(ITEMS, art('mobile')).main), ['tasks-mobile']);
  assert.deepEqual(slugs(inScope(ITEMS, art('web'))), ['tasks-web']);
});

test('nvim has the plugins, lib.nvim as its foundation at the end, and nothing else', () => {
  const n = scopeMembers(ITEMS, art('nvim'));
  assert.deepEqual(slugs(n.main), ['cascade', 'tasks']);
  assert.deepEqual(slugs(n.foundation), ['lib']);
  assert.deepEqual(
    scopeSections(ITEMS, art('nvim')).map((s) => [s.id, slugs(s.items)]),
    [
      ['main', ['cascade', 'tasks']],
      ['foundation', ['lib']],
    ],
  );
});

test('an art without a foundation has no section for one', () => {
  assert.deepEqual(
    scopeSections(ITEMS, art('web')).map((s) => s.id),
    ['main'],
  );
});

test('every entry belongs to exactly one art, and the web variant only to web', () => {
  // native is desktop + mobile; leave it out to count the arts an entry is in.
  const arts = ARTS.filter((a) => a.id !== 'native');
  for (const i of ITEMS) {
    assert.equal(scopesOf(i, arts).length, 1, `${i.name}: ${scopesOf(i, arts).join(', ')}`);
  }
  assert.deepEqual(scopesOf(item('tasks-web', 'web', { family: 'tasks' }), ARTS), ['web']);
  assert.deepEqual(scopesOf(item('appkit', 'kit'), ARTS), ['native', 'desktop']);
});

test('the navigation of a presence is its own start page, the stack for nvim, and its activity', () => {
  assert.deepEqual(scopeLinks(art('desktop')), [
    { page: 'desktop', label: 'Desktop apps' },
    { page: 'desktop/activity', label: 'Activity' },
  ]);
  assert.deepEqual(
    scopeLinks(art('nvim')).map((l) => l.page),
    ['nvim', 'nvim/stack', 'nvim/activity'],
  );
});

// ---- names that would cover an address ---------------------------------------

test('a page file takes the first segment of its address; a dynamic one takes none', () => {
  assert.equal(takenBy('../pages/play.astro'), 'play');
  assert.equal(takenBy('../pages/apps/[id].astro'), 'apps');
  assert.equal(takenBy('../pages/index.astro'), null);
  assert.equal(takenBy('../pages/[scope]/index.astro'), null);
  assert.equal(takenBy('E:\\wkd\\src\\pages\\activity.astro'), 'activity');
});

test('a presence named like an address of the site fails, with the address', () => {
  const fam = (id: string): Scope => ({ id, kind: 'family', title: id, lede: '', family: id });
  assert.deepEqual(scopeClashes([...ARTS, fam('tasks')], ['apps', 'p', 'play', 'nvim']), []);
  assert.deepEqual(scopeClashes([fam('apps')], ['apps']), [
    'the family "apps" would cover the address /apps/ that the site already has',
  ]);
  // nvim is the art with a page of its own; a family of that name covers it
  assert.deepEqual(scopeClashes([...ARTS, fam('nvim')], ['nvim']), [
    'the family "nvim" has the name of the art "nvim": both would be /nvim/',
  ]);
  assert.match(scopeClashes([fam('web')], ['web'])[0] ?? '', /would cover the address \/web\//);
});

test('no presence of the real registry covers an address of the real site', () => {
  const real = JSON.parse(
    readFileSync(new URL('../src/data/registry.json', import.meta.url), 'utf8'),
  ) as RawRegistry;
  const pagesDir = fileURLToPath(new URL('../src/pages', import.meta.url));
  const files: string[] = [];
  const walk = (d: string): void => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) walk(join(d, e.name));
      else if (e.name.endsWith('.astro')) files.push(relative(pagesDir, join(d, e.name)));
    }
  };
  walk(pagesDir);
  const taken = [
    ...files.map((f) => takenBy(`pages/${f}`)).filter((n): n is string => n !== null),
    ...readdirSync(fileURLToPath(new URL('../public', import.meta.url))),
    ...BUILD_NAMES,
  ];
  assert.ok(taken.includes('apps') && taken.includes('nvim') && taken.includes('tui'));
  assert.deepEqual(scopeClashes(allScopes(validateRegistry(real)), taken), []);
});

// ---- families -----------------------------------------------------------------

test('a family of two entries or more has a presence of its own name; a family of one has none', () => {
  const items = [...ITEMS, item('docmap.nvim', 'plugin', { family: 'docmap' })];
  const fams = familyScopes(items);
  assert.deepEqual(
    fams.map((f) => [f.id, f.kind, f.title, f.family]),
    [['tasks', 'family', 'tasks', 'tasks']],
  );
  const tasks = fams[0] as Scope;
  assert.deepEqual(slugs(inScope(items, tasks)).sort(), [
    'tasks',
    'tasks-desktop',
    'tasks-mobile',
    'tasks-web',
  ]);
  assert.deepEqual(scopesOf(item('tasks-web', 'web', { family: 'tasks' }), allScopes(items)), [
    'web',
    'tasks',
  ]);
});

test('the page of a family groups its entries by kind and has no foundation part', () => {
  const tasks = familyScopes(ITEMS)[0] as Scope;
  assert.deepEqual(
    scopeSections(ITEMS, tasks).map((s) => [s.id, slugs(s.items)]),
    [
      ['plugin', ['tasks']],
      ['app', ['tasks-desktop']],
      ['web', ['tasks-web']],
      ['mobile', ['tasks-mobile']],
    ],
  );
});

test('the families of the real registry are the ones with two entries, and casedesk is none', () => {
  const real = JSON.parse(
    readFileSync(new URL('../src/data/registry.json', import.meta.url), 'utf8'),
  ) as RawRegistry;
  const ids = familyScopes(validateRegistry(real)).map((f) => f.id);
  assert.deepEqual([...ids].sort(), ['ai', 'docmap', 'rules', 'tasks', 'testing']);
  assert.ok(
    !JSON.stringify(real).toLowerCase().includes('casedesk'),
    'casedesk is in the registry',
  );
});
