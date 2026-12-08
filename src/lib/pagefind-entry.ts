// Guard for the search bundle. Two local Windows builds left pagefind-entry.json at
// 0 bytes while reporting success, and the search then failed in the browser
// ("Unexpected end of JSON input"). The cause was Pagefind's writeFiles answering
// before its unflushed writes landed, then close() killing it; the build now takes
// the bundle with getFiles and writes it itself (src/integrations/pagefind.ts). The
// check stays: the build fails instead of shipping an index the client cannot load.

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export const ENTRY_FILE = 'pagefind-entry.json';

/** Throws unless `<bundleDir>/pagefind-entry.json` is JSON naming at least one language index. */
export async function assertPagefindEntry(bundleDir: string): Promise<void> {
  const file = join(bundleDir, ENTRY_FILE);
  let text: string;
  try {
    text = await readFile(file, 'utf8');
  } catch (err) {
    throw new Error(`pagefind: ${file} is missing (${(err as Error).message})`);
  }
  let entry: unknown;
  try {
    entry = JSON.parse(text);
  } catch (err) {
    throw new Error(
      `pagefind: ${file} is not valid JSON (${text.length} bytes: ${(err as Error).message}); the search index would not load`,
    );
  }
  const languages = (entry as { languages?: unknown } | null)?.languages;
  const indexes =
    languages && typeof languages === 'object'
      ? Object.values(languages).filter(
          (l) => l && typeof l === 'object' && typeof (l as { hash?: unknown }).hash === 'string',
        )
      : [];
  if (indexes.length === 0) {
    throw new Error(`pagefind: ${file} names no language index; the search would find nothing`);
  }
}
