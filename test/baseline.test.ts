// The CSS of the site against its browser target: Biome's useBaseline (the override for **/*.css in biome.json)
// checks every feature; these tests hold what the rule cannot see itself. Its target is the repository's
// (.mwgrc), each exception it is given has its fallback next to it or a reason that ends, and the rule does find
// a feature outside the target (a lint that checks nothing would pass as well).
//
// The exceptions, by kind:
// - a prefix stands right before the property, with the same value: user-select, line-clamp, text-size-adjust,
//   background-clip: text (without the prefix the text of a clipped gradient would be transparent);
// - the first name of a font list: ui-monospace, the next name takes over where it is unknown;
// - a selector or an at-rule a browser does not know drops only that one rule, and the page stays as it is without
//   it (::selection, :fullscreen, @starting-style, @view-transition); the rule does not honour @supports selector()
//   or an at-rule inside @supports, so they stand as exceptions instead;
// - light-dark() and subgrid are Baseline widely available (since 2026-11-13 and 2026-03-15), but the data of
//   Biome 2.5 is older; they go when Biome is lifted to 2.6 (which knows them), a test below says when.
//
//   pnpm lint:css        (biome lint with useBaseline only, then this file)

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(readFileSync(join(root, 'biome.json'), 'utf8'));

interface BaselineOptions {
  available: string;
  allowProperties?: string[];
  allowPropertyValues?: Record<string, string[]>;
  allowFunctions?: string[];
  allowSelectors?: string[];
  allowAtRules?: string[];
}

/** The useBaseline rule of the override for CSS files. */
function rule(): { level: string; options: BaselineOptions } {
  const css = config.overrides.filter(
    (o: { includes?: string[] }) => o.includes?.length === 1 && o.includes[0] === '**/*.css',
  );
  assert.equal(css.length, 1, 'one override for **/*.css');
  return css[0].linter.rules.nursery.useBaseline;
}

/** Every CSS file of src/ with its lines. */
function sheets(): { file: string; lines: string[] }[] {
  const out: { file: string; lines: string[] }[] = [];
  const walk = (dir: string): void => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, e.name);
      if (e.isDirectory()) walk(path);
      else if (e.name.endsWith('.css'))
        out.push({ file: path, lines: readFileSync(path, 'utf8').split(/\r?\n/) });
    }
  };
  walk(join(root, 'src'));
  return out;
}

test('useBaseline checks the CSS against the target of .mwgrc, as an error', () => {
  const target = JSON.parse(readFileSync(join(root, '.mwgrc'), 'utf8')).baseline;
  assert.equal(target, 'widely');
  const r = rule();
  assert.equal(r.level, 'error');
  assert.equal(r.options.available, target);
});

test('the exceptions are the ones the header of this file gives a reason for, and no more', () => {
  const o = rule().options;
  assert.deepEqual(o.allowProperties, ['user-select', 'line-clamp', 'text-size-adjust']);
  assert.deepEqual(o.allowPropertyValues, {
    'font-family': ['ui-monospace'],
    'background-clip': ['text'],
    'grid-template-columns': ['subgrid'],
  });
  assert.deepEqual(o.allowFunctions, ['light-dark']);
  assert.deepEqual(o.allowSelectors, ['selection', 'fullscreen']);
  assert.deepEqual(o.allowAtRules, ['starting-style', 'view-transition']);
});

test('a property allowed for its prefix has the prefix right before it, with the same value', () => {
  const missing: string[] = [];
  const seen: Record<string, number> = {};
  const prefixed = /^\s*(user-select|line-clamp|text-size-adjust|background-clip):\s*([^;]+);/;
  for (const { file, lines } of sheets()) {
    lines.forEach((line, i) => {
      const m = line.match(prefixed);
      if (!m) return;
      // both groups are not optional, so a match has them
      const prop = m[1] as string;
      const value = m[2] as string;
      // background-clip is allowed for one value only; any other value is the rule's to judge
      if (prop === 'background-clip' && value !== 'text') return;
      seen[prop] = (seen[prop] ?? 0) + 1;
      if (lines[i - 1]?.trim() !== `-webkit-${prop}: ${value};`)
        missing.push(`${file}:${i + 1} ${prop}`);
    });
  }
  for (const prop of ['user-select', 'line-clamp', 'text-size-adjust', 'background-clip']) {
    assert.ok(
      (seen[prop] ?? 0) > 0,
      `no ${prop} found: the walk reads nothing, or the exception can go`,
    );
  }
  assert.deepEqual(missing, []);
});

test('ui-monospace is never the last name of a font list', () => {
  const last: string[] = [];
  for (const { file, lines } of sheets()) {
    lines.forEach((line, i) => {
      if (/ui-monospace\s*;/.test(line)) last.push(`${file}:${i + 1}`);
    });
  }
  assert.deepEqual(last, []);
});

test('the exceptions for the old Baseline data of Biome stand only while Biome is 2.5', () => {
  const pkg = createRequire(join(root, 'package.json'))('@biomejs/biome/package.json');
  assert.match(
    pkg.version,
    /^2\.5\./,
    `Biome ${pkg.version} knows light-dark() and subgrid as widely available: take them out of biome.json and this file`,
  );
  // the version in package.json is exact, so the lock file cannot move it under the test
  assert.equal(
    JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).devDependencies['@biomejs/biome'],
    pkg.version,
  );
});

test('useBaseline finds what is outside the target, not inside @supports or an exception', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'wkd-baseline-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'src'));
  writeFileSync(
    join(dir, 'biome.json'),
    JSON.stringify({
      vcs: { enabled: false },
      formatter: { enabled: false },
      assist: { enabled: false },
      linter: { enabled: true, rules: { recommended: false, nursery: { useBaseline: rule() } } },
    }),
  );
  writeFileSync(
    join(dir, 'src', 'probe.css'),
    [
      'a { backdrop-filter: blur(4px); }',
      '@supports (resize: both) { a { resize: both; } }',
      'b { -webkit-user-select: none; user-select: none; font-family: ui-monospace, monospace; }',
      'c { color: light-dark(#000, #fff); }',
      '',
    ].join('\n'),
  );
  const biome = createRequire(join(root, 'package.json')).resolve('@biomejs/biome/bin/biome');
  const run = spawnSync(
    process.execPath,
    [
      biome,
      'lint',
      `--config-path=${join(dir, 'biome.json')}`,
      '--reporter=json',
      join(dir, 'src'),
    ],
    { encoding: 'utf8' },
  );
  assert.equal(run.status, 1, `errors found make the step red: ${run.stderr}`);
  const found = JSON.parse(run.stdout).diagnostics.map(
    (d: { category: string; message: string }) => `${d.category} ${d.message}`,
  );
  assert.deepEqual(found, [
    "lint/nursery/useBaseline CSS property backdrop-filter isn't part of the chosen Baseline.",
  ]);
});
