import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// engines.node of package.json is the Node a contributor needs. It must not lie below what a package of the lockfile
// asks for (sitemap@10, under @astrojs/sitemap, wants >= 22.22.1: an older Node builds with a warning only), nor below
// the Node that strips types by itself (22.18: `node --test "test/*.test.ts"`, and scripts/shot-images.mjs imports a
// .ts module).

type Version = [number, number, number];

const parse = (v: string): Version => {
  const [a = 0, b = 0, c = 0] = v
    .replace(/^v/, '')
    .split('.')
    .map((p) => (/^\d+$/.test(p) ? Number(p) : 0));
  return [a, b, c];
};
const cmp = (x: Version, y: Version): number => x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
const show = (v: Version): string => v.join('.');

/**
 * The lowest Node a semver range of `engines` lets in: the least of its `||` alternatives, each the highest of its
 * lower bounds (`>=`, `>`, `^`, `~`, `=`, a bare version, the left end of `a - b`; `<` and `<=` bound nothing below).
 */
function floor(range: string): Version {
  return range
    .split('||')
    .map((alt) => {
      const parts = alt
        .trim()
        .replace(/(>=|<=|>|<|=|\^|~)\s+/g, '$1')
        .split(/\s+/);
      let low: Version = [0, 0, 0];
      for (const [i, part] of parts.entries()) {
        if (part === '-' || parts[i - 1] === '-' || /^</.test(part) || part === '') continue;
        const v = parse(part.replace(/^(>=|>|=|\^|~)/, ''));
        if (cmp(v, low) > 0) low = v;
      }
      return low;
    })
    .reduce((a, b) => (cmp(a, b) <= 0 ? a : b));
}

/** Every package of pnpm-lock.yaml with engines.node: its key and its range. */
function lockEngines(): [string, string][] {
  const out: [string, string][] = [];
  let key = '';
  for (const line of readFileSync(new URL('../pnpm-lock.yaml', import.meta.url), 'utf8').split(
    '\n',
  )) {
    const pkg = /^ {2}'?([^\s']+?)'?:$/.exec(line);
    if (pkg) key = pkg[1] ?? '';
    const node = /^ {4}engines: \{node: ('[^']*'|[^,}]*)/.exec(line);
    if (node) out.push([key, (node[1] ?? '').replace(/^'|'$/g, '')]);
  }
  return out;
}

const own = (): string => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  return pkg.engines.node;
};

test('floor reads the lower bound of the ranges the lockfile has', () => {
  assert.deepEqual(floor('>=22.22.1'), [22, 22, 1]);
  assert.deepEqual(floor('>= 0.8'), [0, 8, 0]);
  assert.deepEqual(floor('^20.19.0 || >=22.12.0'), [20, 19, 0]);
  assert.deepEqual(floor('>=20.19.0 <22.0.0 || >=22.12.0 <23.0.0 || >=23.2.0'), [20, 19, 0]);
  assert.deepEqual(floor('6.* || 8.* || >= 10.*'), [6, 0, 0]);
  assert.deepEqual(floor('>=16 || 14 >=14.17'), [14, 17, 0]);
  assert.deepEqual(floor('1.2.3 - 2.0.0'), [1, 2, 3]);
});

test('the lockfile is read: its packages name their Node', () => {
  const engines = lockEngines();
  assert.ok(engines.length > 100, `only ${engines.length} engines.node found in pnpm-lock.yaml`);
  assert.ok(
    engines.some(([k]) => k.startsWith('sitemap@')),
    'sitemap is among them',
  );
});

test('engines.node of package.json is no lower than any package of the lockfile asks for', () => {
  const mine = floor(own());
  const above = lockEngines()
    .filter(([, range]) => cmp(floor(range), mine) > 0)
    .map(([k, range]) => `${k} (${range})`);
  assert.deepEqual(
    above,
    [],
    `engines.node ${own()} (${show(mine)}) is below what these packages need`,
  );
});

test('engines.node lets in only a Node that runs the .ts tests and modules without a flag (>= 22.18)', () => {
  assert.ok(cmp(floor(own()), [22, 18, 0]) >= 0, `engines.node ${own()} is below 22.18.0`);
});
