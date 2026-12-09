import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { findWords } from '../scripts/dist-words.mjs';

function site(files: Record<string, string | Buffer>): string {
  const dist = mkdtempSync(join(tmpdir(), 'wkd-words-'));
  for (const [name, body] of Object.entries(files)) {
    mkdirSync(join(dist, name, '..'), { recursive: true });
    writeFileSync(join(dist, name), body);
  }
  return dist;
}

test('a page, a json file and a packed index that name the word are reported with file and line', () => {
  const dist = site({
    'p/x/help/index.html': '<p>fine</p>\n<p>see CaseDesk.nvim here</p>',
    'data/a.json': '{"t":"the casedesk plugin"}',
    'pagefind/fragment/en_1.pf_fragment': gzipSync('{"content":"casedesk"}'),
    'index.html': '<p>clean</p>',
  });
  try {
    const hits = findWords(dist);
    assert.equal(hits.length, 3);
    assert.ok(hits.some((h) => h.startsWith('p/x/help/index.html:2: "casedesk"')));
    assert.ok(hits.some((h) => h.startsWith('data/a.json:1:')));
    assert.ok(hits.some((h) => h.startsWith('pagefind/fragment/en_1.pf_fragment:1:')));
  } finally {
    rmSync(dist, { recursive: true, force: true });
  }
});

test('a site without the word has no hits', () => {
  const dist = site({ 'index.html': '<p>hello</p>', 'a/b.xml': '<x/>' });
  try {
    assert.deepEqual(findWords(dist), []);
  } finally {
    rmSync(dist, { recursive: true, force: true });
  }
});
