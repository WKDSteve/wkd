import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import registry from '../src/data/registry.json' with { type: 'json' };
import { commitUrl, docUrl } from '../src/lib/github-links.ts';
import { type RawRegistry, validateRegistry } from '../src/lib/registry.ts';

const entries = validateRegistry(registry as RawRegistry);
const sha = '0123456789abcdef0123456789abcdef01234567';

test('a commit of an entry in a folder of another repository links into that repository', () => {
  const inFolder = entries.filter((e) => e.dir !== null);
  assert.ok(inFolder.length > 0, 'the registry has such an entry');
  for (const e of inFolder) {
    const url = commitUrl('o', entries, { plugin: e.slug, pluginName: e.name, sha });
    assert.equal(url, `https://github.com/o/${e.repo}/commit/0123456789ab`);
  }
});

test('the commit lines take their address from commitUrl', () => {
  const line = readFileSync(new URL('../src/components/CommitLine.astro', import.meta.url), 'utf8');
  assert.match(line, /commitUrl\(registry\.owner, ENTRIES, c\)/);
  assert.doesNotMatch(line, /\/commit\//);
});

test('a docs file of an entry in a folder is addressed inside that folder', () => {
  const host = 'https://github.com/o/host';
  assert.equal(docUrl(host, 'a b.md'), `${host}/blob/HEAD/docs/a%20b.md`);
  assert.equal(docUrl(`${host}/tree/HEAD/mobile`, 'x.md'), `${host}/blob/HEAD/mobile/docs/x.md`);
});

test('the repository pages take the address of a docs file from docUrl', () => {
  for (const page of ['p/[id]', 'apps/[id]', 'tui/p/[id]', 'tui/apps/[id]']) {
    const source = readFileSync(new URL(`../src/pages/${page}.astro`, import.meta.url), 'utf8');
    assert.match(source, /href=\{docUrl\(d\.url, f\)\}/, page);
    assert.doesNotMatch(source, /\/blob\/HEAD\/docs\//, page);
  }
});
