import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { type PagefindEngine, pagefindIntegration } from '../src/integrations/pagefind.ts';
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

// The build hook itself: a stand-in engine writes the bundle the way Pagefind does, so the test reaches the check
// after writeFiles. Without the call in src/integrations/pagefind.ts an empty entry file would pass the build.
async function runBuildDone(entry: string): Promise<void> {
  const site = await mkdtemp(join(tmpdir(), 'wkd-pagefind-build-'));
  const engine = {
    createIndex: async () => ({
      errors: [],
      index: {
        addDirectory: async () => ({ errors: [], page_count: 1 }),
        writeFiles: async ({ outputPath }: { outputPath: string }) => {
          await mkdir(outputPath, { recursive: true });
          await writeFile(join(outputPath, ENTRY_FILE), entry);
          return { errors: [], outputPath };
        },
      },
    }),
    close: async () => {},
  } as unknown as PagefindEngine;
  const hook = pagefindIntegration(engine).hooks['astro:build:done'] as unknown as (o: {
    dir: URL;
    logger: { info: (m: string) => void };
  }) => Promise<void>;
  try {
    await hook({ dir: pathToFileURL(`${site}/`), logger: { info: () => {} } });
  } finally {
    await rm(site, { recursive: true, force: true });
  }
}

test('the build hook fails when Pagefind wrote an empty pagefind-entry.json', async () => {
  await assert.rejects(runBuildDone(''), /not valid JSON \(0 bytes/);
});

test('the build hook passes a bundle whose entry names an index', async () => {
  await runBuildDone(
    '{"version":"1.5.2","languages":{"en":{"hash":"en_1","wasm":"en","page_count":1}}}',
  );
});
