import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { assertPagefindEntry, ENTRY_FILE } from '../src/lib/pagefind-entry.ts';

async function withEntry(content: string | null, fn: (dir: string) => Promise<void>) {
  const dir = await mkdtemp(join(tmpdir(), 'wkd-pagefind-'));
  try {
    if (content !== null) await writeFile(join(dir, ENTRY_FILE), content);
    await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test('an empty pagefind-entry.json fails the build', async () => {
  await withEntry('', async (dir) => {
    await assert.rejects(assertPagefindEntry(dir), /not valid JSON \(0 bytes/);
  });
});

test('a missing pagefind-entry.json fails the build', async () => {
  await withEntry(null, async (dir) => {
    await assert.rejects(assertPagefindEntry(dir), /is missing/);
  });
});

test('an entry without a language index fails the build', async () => {
  await withEntry('{"version":"1.5.2","languages":{}}', async (dir) => {
    await assert.rejects(assertPagefindEntry(dir), /names no language index/);
  });
  await withEntry('null', async (dir) => {
    await assert.rejects(assertPagefindEntry(dir), /names no language index/);
  });
});

test('an entry naming an index passes', async () => {
  const entry = {
    version: '1.5.2',
    languages: { en: { hash: 'en_94aae019bb', wasm: 'en', page_count: 111 } },
  };
  await withEntry(JSON.stringify(entry), async (dir) => {
    await assertPagefindEntry(dir);
  });
});
