import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  BLOCKS,
  COMMITS_FIELDS,
  CORE_FIELDS,
  DIAGRAM_FIELDS,
  DOCS_FIELDS,
  EXCERPT_FIELDS,
  HEAD_FIELDS,
  PROFILE_FIELDS,
  PROFILE_SCHEMA_PATH,
  PROFILE_SCHEMA_URL,
  PROFILE_VERSION,
  TILES,
  validateProfile,
} from '../src/lib/profile.ts';
import { profileSchema } from '../src/lib/profile-schema.ts';

type Schema = Record<string, unknown>;
const schema = profileSchema();
const props = schema.properties as Record<string, Schema>;
const sub = (field: string): Record<string, Schema> =>
  props[field]?.properties as Record<string, Schema>;

/**
 * The keywords the profile schema uses, checked the way JSON Schema 2020-12
 * defines them; a keyword it does not know fails, so the schema cannot grow a
 * rule this test silently skips.
 */
function valid(s: Schema, v: unknown): boolean {
  const known = new Set([
    '$schema',
    '$id',
    'title',
    'description',
    'type',
    'const',
    'enum',
    'items',
    'uniqueItems',
    'minItems',
    'maxItems',
    'maxLength',
    'minimum',
    'maximum',
    'pattern',
    'properties',
    'required',
    'additionalProperties',
  ]);
  for (const k of Object.keys(s))
    assert.ok(known.has(k), `schema keyword ${k} is not checked here`);
  const isObj = typeof v === 'object' && v !== null && !Array.isArray(v);
  switch (s.type) {
    case 'object':
      if (!isObj) return false;
      break;
    case 'array':
      if (!Array.isArray(v)) return false;
      break;
    case 'string':
      if (typeof v !== 'string') return false;
      break;
    case 'boolean':
      if (typeof v !== 'boolean') return false;
      break;
    case 'integer':
      if (!Number.isInteger(v)) return false;
      break;
    case undefined:
      break;
    default:
      throw new Error(`type ${String(s.type)}`);
  }
  if ('const' in s && JSON.stringify(s.const) !== JSON.stringify(v)) return false;
  if (s.enum && !(s.enum as unknown[]).includes(v)) return false;
  if (typeof s.pattern === 'string' && !new RegExp(s.pattern, 'u').test(v as string)) return false;
  // maxLength counts code points, as JSON Schema and validateProfile do.
  if (typeof s.maxLength === 'number' && [...(v as string)].length > s.maxLength) return false;
  if (typeof s.minimum === 'number' && (v as number) < s.minimum) return false;
  if (typeof s.maximum === 'number' && (v as number) > s.maximum) return false;
  if (Array.isArray(v)) {
    if (typeof s.minItems === 'number' && v.length < s.minItems) return false;
    if (typeof s.maxItems === 'number' && v.length > s.maxItems) return false;
    if (s.uniqueItems && new Set(v.map((x) => JSON.stringify(x))).size !== v.length) return false;
    if (s.items && !v.every((x) => valid(s.items as Schema, x))) return false;
  }
  if (isObj) {
    const o = v as Record<string, unknown>;
    const p = (s.properties ?? {}) as Record<string, Schema>;
    for (const r of (s.required ?? []) as string[]) if (!(r in o)) return false;
    for (const [k, x] of Object.entries(o)) {
      if (p[k]) {
        if (!valid(p[k], x)) return false;
      } else if (s.additionalProperties === false) return false;
    }
  }
  return true;
}

const accepts = (raw: unknown): string[] =>
  (['plugin', 'app'] as const).filter((kind) => {
    try {
      validateProfile(raw, kind, 'x/.wkd.json');
      return true;
    } catch {
      return false;
    }
  });

test('the schema names the fields, blocks and tiles of validateProfile', () => {
  assert.equal(schema.$id, PROFILE_SCHEMA_URL);
  assert.ok(PROFILE_SCHEMA_URL.endsWith(`/${PROFILE_SCHEMA_PATH}`));
  assert.ok(
    PROFILE_SCHEMA_PATH.includes(`.v${PROFILE_VERSION}.`),
    'the file name carries the version',
  );
  assert.deepEqual(Object.keys(props), [...PROFILE_FIELDS]);
  assert.deepEqual(Object.keys(sub('head')), [...HEAD_FIELDS]);
  assert.deepEqual(Object.keys(sub('commits')), [...COMMITS_FIELDS]);
  assert.deepEqual(Object.keys(sub('docs')), [...DOCS_FIELDS]);
  assert.deepEqual(Object.keys(sub('core')), [...CORE_FIELDS]);
  assert.deepEqual(Object.keys(sub('excerpt')), [...EXCERPT_FIELDS]);
  const diagramItem = props.diagrams?.items as Schema;
  assert.deepEqual(Object.keys(diagramItem.properties as Schema), [...DIAGRAM_FIELDS]);
  assert.deepEqual(diagramItem.required, [...DIAGRAM_FIELDS]);
  for (const f of ['order', 'end', 'hide', 'highlight']) {
    assert.deepEqual((props[f]?.items as Schema | undefined)?.enum, [...BLOCKS], f);
  }
  assert.deepEqual((props.tiles?.items as Schema | undefined)?.enum, [...TILES]);
  assert.equal(props.version?.const, PROFILE_VERSION);
});

// Profiles on both sides of every rule. The schema cannot know the kind of the
// repository, so it accepts a profile that some kind takes (a plugin-only tile)
// and refuses one that no kind takes.
const CASES: unknown[] = [
  { version: 1 },
  { $schema: PROFILE_SCHEMA_URL, version: 1 },
  { $schema: 'https://example.org/other.json', version: 1 },
  { $schema: 1, version: 1 },
  { version: 2 },
  {},
  [],
  'x',
  { version: 1, extra: true },
  { version: 1, order: ['install', 'docs'], end: ['commits'], hide: ['banner'] },
  { version: 1, order: ['instal'] },
  { version: 1, order: ['core'] },
  { version: 1, order: ['docs', 'docs'] },
  { version: 1, order: 'docs' },
  { version: 1, highlight: ['demo'] },
  { version: 1, tiles: ['version', 'tests', 'usedBy'] },
  { version: 1, tiles: ['help'] },
  { version: 1, tiles: ['platforms'] },
  { version: 1, tiles: [] },
  { version: 1, tiles: ['nope'] },
  { version: 1, head: { statusNote: false, help: true } },
  { version: 1, head: { statusNote: 'no' } },
  { version: 1, head: { other: true } },
  { version: 1, commits: { limit: 5, types: ['feat', 'fix'] } },
  { version: 1, commits: { limit: 0 } },
  { version: 1, commits: { limit: 13 } },
  { version: 1, commits: { limit: 2.5 } },
  { version: 1, commits: { types: [] } },
  { version: 1, commits: { types: ['Feat'] } },
  { version: 1, docs: { exclude: ['PHASE-*', 'BINDINGS.md'], first: ['quickstart.md'] } },
  { version: 1, docs: { exclude: ['a/b.md'] } },
  { version: 1, docs: { first: ['quickstart.txt'] } },
  { version: 1, docs: { first: ['a.md', 'a.md'] } },
  { version: 1, docs: 'x' },
  { version: 1, diagrams: [{ file: 'docs/diagrams/flow.mmd', title: 'Flow', alt: 'A -> B.' }] },
  { version: 1, diagrams: [] },
  { version: 1, diagrams: 'flow.mmd' },
  { version: 1, diagrams: ['flow.mmd'] },
  {
    version: 1,
    diagrams: ['a', 'b', 'c', 'd'].map((n) => ({ file: `${n}.mmd`, title: n, alt: n })),
  },
  { version: 1, diagrams: [{ file: 'a.mmd', title: 'A' }] },
  { version: 1, diagrams: [{ file: 'a.mmd', title: 'A', alt: 'B', width: 1 }] },
  { version: 1, diagrams: [{ file: '../a.mmd', title: 'A', alt: 'B' }] },
  { version: 1, diagrams: [{ file: '/a.mmd', title: 'A', alt: 'B' }] },
  { version: 1, diagrams: [{ file: '.git/a.mmd', title: 'A', alt: 'B' }] },
  { version: 1, diagrams: [{ file: 'a\\b.mmd', title: 'A', alt: 'B' }] },
  { version: 1, diagrams: [{ file: 'a.md', title: 'A', alt: 'B' }] },
  { version: 1, diagrams: [{ file: `${'a'.repeat(197)}.mmd`, title: 'A', alt: 'B' }] },
  { version: 1, diagrams: [{ file: `${'a'.repeat(196)}.mmd`, title: 'A', alt: 'B' }] },
  { version: 1, diagrams: [{ file: 'a.mmd', title: '', alt: 'B' }] },
  { version: 1, diagrams: [{ file: 'a.mmd', title: ' A', alt: 'B' }] },
  { version: 1, diagrams: [{ file: 'a.mmd', title: 'A\nB', alt: 'B' }] },
  { version: 1, diagrams: [{ file: 'a.mmd', title: '<i>A</i>', alt: 'B' }] },
  { version: 1, diagrams: [{ file: 'a.mmd', title: 'x'.repeat(80), alt: 'B' }] },
  { version: 1, diagrams: [{ file: 'a.mmd', title: 'x'.repeat(81), alt: 'B' }] },
  { version: 1, diagrams: [{ file: 'a.mmd', title: `${'x'.repeat(79)}😀`, alt: 'B' }] },
  { version: 1, diagrams: [{ file: 'a.mmd', title: 'A', alt: 'y'.repeat(401) }] },
  { version: 1, core: {} },
  { version: 1, core: { command: ':File-new' } },
  { version: 1, core: { command: 'Git' } },
  { version: 1, core: { command: ':Git', other: 1 } },
  { version: 1, core: true },
  { version: 1, order: ['commands', 'open'], highlight: ['core'] },
  { version: 1, excerpt: { section: 'Why no bundled rules' } },
  { version: 1, excerpt: {} },
  { version: 1, excerpt: { section: '<b>Why</b>' } },
  { version: 1, excerpt: { section: 'x'.repeat(121) } },
  { version: 1, excerpt: { section: 'Why', level: 2 } },
  { version: 1, related: ['tasks-desktop', 'mdview.nvim'] },
  { version: 1, related: [] },
  { version: 1, related: ['a', 'a'] },
  { version: 1, related: ['../a'] },
  { version: 1, related: Array.from({ length: 9 }, (_, i) => `r${i}`) },
  { version: 1, order: ['highlight'] },
];

for (const raw of CASES) {
  test(`schema and validateProfile agree on ${JSON.stringify(raw)}`, () => {
    assert.equal(valid(schema, raw), accepts(raw).length > 0);
  });
}

// Rules that tie two fields together, which the schema does not express: it
// takes these, the build refuses them for every kind. A rule the schema learns
// moves its case up to CASES.
const BUILD_ONLY: unknown[] = [
  { version: 1, order: ['docs'], end: ['docs'] },
  { version: 1, hide: ['docs'], highlight: ['docs'] },
  { version: 1, hide: ['tiles'], tiles: ['updated'] },
  { version: 1, docs: { exclude: ['a*'], first: ['a.md'] } },
  { version: 1, highlight: ['demo'], tiles: ['platforms'] },
  {
    version: 1,
    diagrams: [
      { file: 'a.mmd', title: 'A', alt: 'B' },
      { file: 'a.mmd', title: 'C', alt: 'D' },
    ],
  },
  { version: 1, hide: ['diagrams'], diagrams: [{ file: 'a.mmd', title: 'A', alt: 'B' }] },
  { version: 1, order: ['excerpt'] },
  { version: 1, end: ['related'] },
  { version: 1, hide: ['core'], core: {} },
  { version: 1, hide: ['excerpt'], excerpt: { section: 'Why' } },
  { version: 1, hide: ['related'], related: ['pult'] },
];

for (const raw of BUILD_ONLY) {
  test(`only the build refuses ${JSON.stringify(raw)}`, () => {
    assert.ok(valid(schema, raw));
    assert.deepEqual(accepts(raw), []);
  });
}

test('the patterns of the schema mean the same with and without the u flag', () => {
  // An editor may compile a pattern without it; \p{…} would then stand for the letters p, C, c and braces.
  const patterns: string[] = [];
  const collect = (s: unknown): void => {
    if (typeof s !== 'object' || s === null) return;
    for (const [k, v] of Object.entries(s)) {
      if (k === 'pattern' && typeof v === 'string') patterns.push(v);
      else collect(v);
    }
  };
  collect(schema);
  assert.ok(patterns.length >= 5, `patterns: ${patterns.length}`);
  const samples = [
    'Check a commit',
    'pCc{}',
    'a\tb',
    ' x',
    'x ',
    '<b>',
    'ok.mmd',
    'docs/flow.mmd',
    '\u0085x',
    'ä ü',
  ];
  for (const p of patterns) {
    for (const s of samples) {
      assert.equal(
        new RegExp(p).test(s),
        new RegExp(p, 'u').test(s),
        `${p} on ${JSON.stringify(s)}`,
      );
    }
  }
});

test('the example profiles validate against the schema', () => {
  const dir = fileURLToPath(new URL('./fixtures/profile-repos/', import.meta.url));
  // A fixture without a profile (tasks-web) has nothing to validate.
  const files = readdirSync(dir)
    .map((r) => join(dir, r, '.wkd.json'))
    .filter((f) => existsSync(f));
  assert.ok(files.length >= 3);
  for (const f of files) assert.ok(valid(schema, JSON.parse(readFileSync(f, 'utf8'))), f);
});

test('the README shows the $schema line with the published address', () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  assert.ok(readme.includes(`"$schema": "${PROFILE_SCHEMA_URL}"`));
});
