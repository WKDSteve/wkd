import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  type Entry,
  familyOf,
  type RawRegistry,
  slugOf,
  validateRegistry,
} from '../src/lib/registry.ts';

const base = (plugins: RawRegistry['plugins']): RawRegistry => ({
  owner: 'someone',
  categories: { edit: 'Editing', foundation: 'Foundation' },
  appCategories: { tooling: 'Tooling', media: 'Media' },
  plugins,
});

const bySlug = (entries: Entry[], slug: string): Entry => {
  const e = entries.find((x) => x.slug === slug);
  assert.ok(e, `no entry ${slug}`);
  return e;
};

test('an entry without a kind is a plugin, with every field decided', () => {
  const [e] = validateRegistry(base([{ name: 'cascade.nvim', category: 'edit' }]));
  assert.deepEqual(e, {
    name: 'cascade.nvim',
    slug: 'cascade',
    kind: 'plugin',
    category: 'edit',
    family: null,
    variantOf: null,
    platforms: [],
    stage: null,
    repo: 'cascade.nvim',
    dir: null,
    readme: null,
  });
});

test('an app states where it stands; nothing else carries a stage', () => {
  const [e] = validateRegistry(
    base([{ name: 'pult', kind: 'app', category: 'media', stage: 'showcase' }]),
  );
  assert.equal(e?.stage, 'showcase');
  assert.throws(
    () => validateRegistry(base([{ name: 'pult', kind: 'app', category: 'media' }])),
    /pult \(app\) needs a stage: showcase, companion, building; has ""/,
  );
  assert.throws(
    () => validateRegistry(base([{ name: 'pult', kind: 'app', category: 'media', stage: 'done' }])),
    /pult \(app\) needs a stage: showcase, companion, building; has "done"/,
  );
  assert.throws(
    () => validateRegistry(base([{ name: 'a.nvim', category: 'edit', stage: 'showcase' }])),
    /a\.nvim has a stage but is no app/,
  );
});

test('the slug drops .nvim and nothing else', () => {
  assert.equal(slugOf('lib.nvim'), 'lib');
  assert.equal(slugOf('tasks-desktop'), 'tasks-desktop');
  assert.equal(slugOf('color_my_ascii.nvim'), 'color_my_ascii');
});

test('an unknown kind fails, the old word "desktop" included', () => {
  assert.throws(
    () => validateRegistry(base([{ name: 'x-desktop', kind: 'desktop', category: 'tooling' }])),
    /x-desktop has unknown kind "desktop"/,
  );
});

test('a plugin takes its category from the plugins, an app from the apps', () => {
  assert.throws(
    () => validateRegistry(base([{ name: 'a.nvim', category: 'tooling' }])),
    /a\.nvim \(plugin\) has category "tooling", not in categories/,
  );
  assert.throws(
    () => validateRegistry(base([{ name: 'a-desktop', kind: 'app', category: 'edit' }])),
    /a-desktop \(app\) has category "edit", not in appCategories/,
  );
  assert.throws(
    () => validateRegistry(base([{ name: 'a-desktop', kind: 'app' }])),
    /a-desktop \(app\) has no category/,
  );
});

test('a kit may use a category of either list', () => {
  const entries = validateRegistry(
    base([
      { name: 'lib.nvim', kind: 'kit', category: 'foundation' },
      { name: 'appkit', kind: 'kit', category: 'tooling' },
    ]),
  );
  assert.equal(bySlug(entries, 'lib').category, 'foundation');
  assert.equal(bySlug(entries, 'appkit').category, 'tooling');
});

test('one id in both category lists fails: the filter could not tell them apart', () => {
  const reg = base([]);
  reg.appCategories = { edit: 'Editing apps' };
  assert.throws(() => validateRegistry(reg), /category "edit" is in both/);
});

test('a web variant names its app and takes its category', () => {
  const entries = validateRegistry(
    base([
      { name: 'tasks-web', kind: 'web', variantOf: 'tasks-desktop', family: 'tasks' },
      {
        name: 'tasks-desktop',
        kind: 'app',
        category: 'tooling',
        family: 'tasks',
        stage: 'companion',
      },
    ]),
  );
  const web = bySlug(entries, 'tasks-web');
  assert.equal(web.variantOf, 'tasks-desktop');
  assert.equal(web.category, 'tooling');
});

test('a web variant may state its own category, from the apps', () => {
  const entries = validateRegistry(
    base([
      { name: 'a-desktop', kind: 'app', category: 'tooling', stage: 'showcase' },
      { name: 'a-web', kind: 'web', variantOf: 'a-desktop', category: 'media' },
    ]),
  );
  assert.equal(bySlug(entries, 'a-web').category, 'media');
});

test('variantOf must name an app of this registry', () => {
  const app = { name: 'a-desktop', kind: 'app', category: 'tooling', stage: 'showcase' };
  assert.throws(
    () => validateRegistry(base([app, { name: 'a-web', kind: 'web', variantOf: 'b-desktop' }])),
    /a-web is a variant of "b-desktop", which is no app here/,
  );
  assert.throws(
    () =>
      validateRegistry(
        base([
          { name: 'a.nvim', category: 'edit' },
          { name: 'a-web', kind: 'web', variantOf: 'a.nvim' },
        ]),
      ),
    /which is no app here/,
  );
  assert.throws(
    () => validateRegistry(base([{ name: 'a-web', kind: 'web', variantOf: 'a-web' }])),
    /which is no app here/,
  );
  assert.throws(
    () => validateRegistry(base([app, { name: 'a-web', kind: 'web' }])),
    /a-web \(web\) does not say which app/,
  );
});

test('variantOf on anything but a web variant fails', () => {
  assert.throws(
    () =>
      validateRegistry(
        base([
          { name: 'a-desktop', kind: 'app', category: 'tooling', stage: 'showcase' },
          { name: 'b-desktop', kind: 'app', category: 'tooling', variantOf: 'a-desktop' },
        ]),
      ),
    /b-desktop has variantOf but is not of kind "web" or "mobile"/,
  );
});

test('a name listed twice, or two names with one slug, fail', () => {
  assert.throws(
    () =>
      validateRegistry(
        base([
          { name: 'a.nvim', category: 'edit' },
          { name: 'a.nvim', category: 'edit' },
        ]),
      ),
    /a\.nvim is listed twice/,
  );
  assert.throws(
    () =>
      validateRegistry(
        base([
          { name: 'a.nvim', category: 'edit' },
          { name: 'a', kind: 'app', category: 'tooling' },
        ]),
      ),
    /shares its slug "a"/,
  );
});

test('a name that is no repository name fails', () => {
  for (const name of ['..', '.nvim', 'a/b', 'a b', '']) {
    assert.throws(
      () => validateRegistry(base([{ name, category: 'edit' }])),
      /is not a repository name/,
      name,
    );
  }
});

test('platforms are a known word each, once, and only for what is not a plugin', () => {
  const [e] = validateRegistry(
    base([
      {
        name: 'p',
        kind: 'app',
        category: 'media',
        platforms: ['windows', 'linux', 'windows'],
        stage: 'showcase',
      },
    ]),
  );
  assert.deepEqual(e?.platforms, ['windows', 'linux']);
  assert.throws(
    () =>
      validateRegistry(base([{ name: 'p', kind: 'app', category: 'media', platforms: ['win'] }])),
    /p has unknown platform "win"/,
  );
  assert.throws(
    () => validateRegistry(base([{ name: 'a.nvim', category: 'edit', platforms: ['linux'] }])),
    /a\.nvim is a plugin, platforms are for apps/,
  );
});

test('a family is a lower-case word', () => {
  assert.throws(
    () => validateRegistry(base([{ name: 'a.nvim', category: 'edit', family: 'Tasks App' }])),
    /a\.nvim has family "Tasks App"/,
  );
});

test('familyOf lists the other members in registry order, and nothing for a loner', () => {
  const entries = validateRegistry(
    base([
      { name: 'tasks.nvim', category: 'edit', family: 'tasks' },
      { name: 'cascade.nvim', category: 'edit' },
      {
        name: 'tasks-desktop',
        kind: 'app',
        category: 'tooling',
        family: 'tasks',
        stage: 'companion',
      },
      { name: 'tasks-web', kind: 'web', variantOf: 'tasks-desktop', family: 'tasks' },
      { name: 'solo.nvim', category: 'edit', family: 'solo' },
    ]),
  );
  assert.deepEqual(
    familyOf(entries, bySlug(entries, 'tasks-desktop')).map((e) => e.slug),
    ['tasks', 'tasks-web'],
  );
  assert.deepEqual(familyOf(entries, bySlug(entries, 'cascade')), []);
  assert.deepEqual(familyOf(entries, bySlug(entries, 'solo')), []);
});

test('the real registry is valid and has no entry of the retired kind', () => {
  const real = JSON.parse(
    readFileSync(new URL('../src/data/registry.json', import.meta.url), 'utf8'),
  ) as RawRegistry;
  const entries = validateRegistry(real);
  assert.equal(entries.length, real.plugins.length);
  assert.ok(entries.some((e) => e.kind === 'app'));
  for (const e of entries) {
    assert.match(e.slug, /^[\w.-]+$/);
    if (e.kind === 'app') assert.ok(real.appCategories?.[e.category], `${e.name}: ${e.category}`);
    if (e.kind === 'plugin') assert.ok(real.categories[e.category], `${e.name}: ${e.category}`);
  }
});

test('every category of the real registry has its rule in filter.css', () => {
  const real = JSON.parse(
    readFileSync(new URL('../src/data/registry.json', import.meta.url), 'utf8'),
  ) as RawRegistry;
  const css = readFileSync(new URL('../src/styles/filter.css', import.meta.url), 'utf8');
  for (const id of [...Object.keys(real.categories), ...Object.keys(real.appCategories ?? {})]) {
    assert.ok(css.includes(`#cat-${id}:checked`), `filter.css has no rule for "${id}"`);
  }
});

// ---- phone apps and entries in a folder of another repository ----------------

const desktop = {
  name: 'a-desktop',
  kind: 'app',
  category: 'tooling',
  family: 'a',
  stage: 'companion',
  platforms: ['windows'],
};

test('a phone app may name its desktop app, takes its category and runs on a phone', () => {
  const entries = validateRegistry(
    base([
      desktop,
      { name: 'a-mobile', kind: 'mobile', variantOf: 'a-desktop', platforms: ['android'] },
    ]),
  );
  const m = bySlug(entries, 'a-mobile');
  assert.equal(m.kind, 'mobile');
  assert.equal(m.variantOf, 'a-desktop');
  assert.equal(m.category, 'tooling');
  assert.equal(m.stage, null);
  assert.deepEqual(m.platforms, ['android']);
  // one of its own, with a category of the apps
  const [solo] = validateRegistry(
    base([{ name: 'b-mobile', kind: 'mobile', category: 'media', platforms: ['ios'] }]),
  );
  assert.equal(solo?.variantOf, null);
});

test('a phone app runs on a phone, an app on a desktop', () => {
  assert.throws(
    () =>
      validateRegistry(
        base([{ name: 'm', kind: 'mobile', category: 'media', platforms: ['windows'] }]),
      ),
    /m is a phone app, "windows" is no phone platform/,
  );
  assert.throws(
    () => validateRegistry(base([{ ...desktop, platforms: ['android'] }])),
    /a-desktop \(app\) runs on "android", which is for phone apps/,
  );
  assert.throws(
    () =>
      validateRegistry(base([{ name: 'm', kind: 'mobile', category: 'media', stage: 'showcase' }])),
    /m has a stage but is no app/,
  );
});

test('an entry in a folder of another repository is read from there', () => {
  const entries = validateRegistry(
    base([
      desktop,
      {
        name: 'a-mobile',
        kind: 'mobile',
        variantOf: 'a-desktop',
        in: 'a-desktop',
        dir: 'mobile',
        readme: 'docs/MOBILE.md',
      },
      { name: 'b-mobile', kind: 'mobile', category: 'media', in: 'a-desktop', dir: 'apps/b' },
    ]),
  );
  const a = bySlug(entries, 'a-mobile');
  assert.equal(a.repo, 'a-desktop');
  assert.equal(a.dir, 'mobile');
  assert.equal(a.readme, 'docs/MOBILE.md');
  // without a readme of its own the README of its folder
  assert.equal(bySlug(entries, 'b-mobile').readme, 'apps/b/README.md');
  // the repository itself is still read from its own root
  const host = bySlug(entries, 'a-desktop');
  assert.deepEqual([host.repo, host.dir, host.readme], ['a-desktop', null, null]);
});

test('the folder of an entry must be in a repository of this registry, inside it', () => {
  const sub = (extra: Record<string, string>) =>
    validateRegistry(base([desktop, { name: 'm', kind: 'mobile', category: 'media', ...extra }]));
  assert.throws(
    () => sub({ in: 'nowhere', dir: 'm' }),
    /m is in "nowhere", which is no repository/,
  );
  assert.throws(() => sub({ in: 'm', dir: 'm' }), /m is in "m", which is no repository/);
  assert.throws(() => sub({ dir: 'mobile' }), /m is in "", which is no repository/);
  assert.throws(() => sub({ in: 'a-desktop' }), /m is in a-desktop but names no folder/);
  for (const dir of ['..', '../x', 'a/../b', '/abs', 'a\b', 'a//b', '.']) {
    assert.throws(() => sub({ in: 'a-desktop', dir }), /names no folder/, dir);
  }
  assert.throws(
    () => sub({ in: 'a-desktop', dir: 'm', readme: '../README.md' }),
    /m has readme "\.\.\/README\.md", no path in its repository/,
  );
  // a folder of a folder is not a repository either
  assert.throws(
    () =>
      validateRegistry(
        base([
          desktop,
          { name: 'm', kind: 'mobile', category: 'media', in: 'a-desktop', dir: 'm' },
          { name: 'n', kind: 'mobile', category: 'media', in: 'm', dir: 'n' },
        ]),
      ),
    /n is in "m", which is no repository/,
  );
});

test('the real registry has the phone apps, testing mobil in a folder of testing-desktop', () => {
  const real = JSON.parse(
    readFileSync(new URL('../src/data/registry.json', import.meta.url), 'utf8'),
  ) as RawRegistry;
  const entries = validateRegistry(real);
  const phone = entries.filter((e) => e.kind === 'mobile').map((e) => e.slug);
  assert.deepEqual(phone.sort(), ['tasks-mobile', 'testing-mobile']);
  const t = bySlug(entries, 'testing-mobile');
  assert.deepEqual([t.repo, t.dir, t.variantOf], ['testing-desktop', 'mobile', 'testing-desktop']);
  assert.equal(bySlug(entries, 'tasks-mobile').repo, 'tasks-mobile');
});
