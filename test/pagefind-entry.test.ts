import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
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

// The build hook itself, with a stand-in engine that behaves like Pagefind 1.5: writeFiles creates each file
// at once but its bytes follow on a background thread, and close() kills the backend, so whatever has not
// landed by then stays at 0 bytes (reproduced with the real binary under load, 2 of 30 runs); getFiles hands
// the bundle over in memory. Without the check in src/integrations/pagefind.ts an empty entry would pass, and
// with writeFiles instead of getFiles every entry here would come out empty.
const ENTRY = '{"version":"1.5.2","languages":{"en":{"hash":"en_1","wasm":"en","page_count":1}}}';

async function runBuildDone(entry: string): Promise<Record<string, string>> {
  const site = await mkdtemp(join(tmpdir(), 'wkd-pagefind-build-'));
  const bundle = {
    [ENTRY_FILE]: entry,
    'pagefind.js': 'export {}',
    'fragment/en_1.pf_fragment': 'x',
    'pagefind-ui.js': 'ui',
  };
  const pending: NodeJS.Timeout[] = [];
  const engine = {
    createIndex: async () => ({
      errors: [],
      index: {
        addDirectory: async () => ({ errors: [], page_count: 1 }),
        writeFiles: async ({ outputPath }: { outputPath: string }) => {
          for (const [path, content] of Object.entries(bundle)) {
            const file = join(outputPath, path);
            await mkdir(dirname(file), { recursive: true });
            await writeFile(file, '');
            pending.push(setTimeout(() => writeFileSync(file, content), 50));
          }
          return { errors: [], outputPath };
        },
        getFiles: async () => ({
          errors: [],
          files: Object.entries(bundle).map(([path, content]) => ({
            path,
            content: new TextEncoder().encode(content),
          })),
        }),
      },
    }),
    close: async () => {
      for (const t of pending) clearTimeout(t);
    },
  } as unknown as PagefindEngine;
  const hook = pagefindIntegration(engine).hooks['astro:build:done'] as unknown as (o: {
    dir: URL;
    logger: { info: (m: string) => void };
  }) => Promise<void>;
  try {
    await hook({ dir: pathToFileURL(`${site}/`), logger: { info: () => {} } });
    const out = join(site, 'pagefind');
    const files: Record<string, string> = {};
    for (const f of await readdir(out, { recursive: true, withFileTypes: true })) {
      if (!f.isFile()) continue;
      const p = join(f.parentPath, f.name);
      files[relative(out, p).replace(/\\/g, '/')] = await readFile(p, 'utf8');
    }
    return files;
  } finally {
    for (const t of pending) clearTimeout(t);
    await rm(site, { recursive: true, force: true });
  }
}

test('the build hook fails when Pagefind wrote an empty pagefind-entry.json', async () => {
  await assert.rejects(runBuildDone(''), /not valid JSON \(0 bytes/);
});

test('the build hook writes the whole bundle even when Pagefind is closed mid-write', async () => {
  const files = await runBuildDone(ENTRY);
  assert.deepEqual(files, {
    [ENTRY_FILE]: ENTRY,
    'pagefind.js': 'export {}',
    'fragment/en_1.pf_fragment': 'x',
  });
});
