import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { sitemapFilter } from '../src/lib/sitemap.ts';

const SITE = 'https://example.org/wkd/';
const page = (head = '') =>
  `<!doctype html><html><head><meta charset="utf-8">${head}</head><body></body></html>`;

test('a page that says noindex is no sitemap entry; an indexable page is', async () => {
  const dist = await mkdtemp(join(tmpdir(), 'wkd-sitemap-'));
  try {
    const files: Record<string, string> = {
      'index.html': page('<link rel="canonical" href="https://example.org/wkd/">'),
      'nvim/index.html': page(),
      'tui/404/index.html': page('<meta name="robots" content="noindex">'),
      'stack/index.html': page(
        '<meta name="robots" content="noindex"><meta http-equiv="refresh" content="0; url=/wkd/nvim/stack/">',
      ),
      'p/pult/index.html': page('<meta name="robots" content="noindex, nofollow">'),
    };
    for (const [rel, html] of Object.entries(files)) {
      await mkdir(dirname(join(dist, rel)), { recursive: true });
      await writeFile(join(dist, rel), html);
    }
    const keep = sitemapFilter(dist, '/wkd');
    assert.equal(keep(SITE), true, 'start page');
    assert.equal(keep(`${SITE}nvim/`), true, 'area page');
    assert.equal(keep(`${SITE}tui/404/`), false, 'the TUI 404');
    assert.equal(keep(`${SITE}stack/`), false, 'a moved address');
    assert.equal(keep(`${SITE}p/pult/`), false, 'a moved entry page');
  } finally {
    await rm(dist, { recursive: true, force: true });
  }
});
