import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { FORBIDDEN } from '../scripts/dist-words.mjs';
import { isPublicTitle, publicCommits } from '../src/lib/public-commits.ts';

test('a title with a word the deploy refuses is not public, whatever its case or place', () => {
  assert.ok(FORBIDDEN.length > 0);
  for (const word of FORBIDDEN) {
    assert.equal(isPublicTitle(`feat(x): keep ${word}.nvim's copies`), false);
    assert.equal(isPublicTitle(`fix(${word.toUpperCase()}): a scope counts too`), false);
  }
  assert.equal(isPublicTitle('feat(x): keep the copies'), true);
});

test('such a commit leaves the list, the order stays and an older commit fills the gap', () => {
  const titles = ['fix: c', `feat: ${FORBIDDEN[0]} b`, 'fix: a', 'chore: older', 'chore: oldest'];
  assert.deepEqual(
    publicCommits(titles, (t) => t, 3),
    ['fix: c', 'fix: a', 'chore: older'],
  );
});

test('the loader builds its commit list through the filter', () => {
  const loader = readFileSync(new URL('../src/loaders/repos.ts', import.meta.url), 'utf8');
  assert.match(loader, /commits = publicCommits\(/);
});
