// A word that must not appear anywhere in the built site: `node scripts/dist-words.mjs [dist]` (CI: after the build).
// The pages are rendered from texts of the repositories (READMEs, help files), so a private project named there
// would reach the site unnoticed. A hit names the file, the line and the text around it, and fails the run.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

/** The words that must not be in `dist/` (compared without regard to case). */
export const FORBIDDEN = ['casedesk'];

/** Every file below `dir` as a path relative to it, with `/` as the separator. */
function listFiles(dir, rel = '') {
  return readdirSync(join(dir, rel), { withFileTypes: true }).flatMap((e) => {
    const sub = rel ? `${rel}/${e.name}` : e.name;
    return e.isDirectory() ? listFiles(dir, sub) : [sub];
  });
}

/** The text of a file; the Pagefind index files are gzip under their own extensions, so those are unpacked. */
function textOf(path) {
  const raw = readFileSync(path);
  if (raw[0] === 0x1f && raw[1] === 0x8b) {
    try {
      return gunzipSync(raw).toString('latin1');
    } catch {
      // not valid gzip after all: read it as it is
    }
  }
  return raw.toString('latin1');
}

/** The places in `dist` that hold one of `words`, as sentences: file, line and the text around the hit. */
export function findWords(dist, words = FORBIDDEN) {
  const out = [];
  for (const file of listFiles(dist)) {
    const lines = textOf(join(dist, file)).split('\n');
    lines.forEach((line, i) => {
      const lower = line.toLowerCase();
      for (const word of words) {
        const at = lower.indexOf(word.toLowerCase());
        if (at < 0) continue;
        const around = line.slice(Math.max(0, at - 30), at + word.length + 30).replace(/\s+/g, ' ');
        out.push(`${file}:${i + 1}: "${word}" in …${around}…`);
      }
    });
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const dist = process.argv[2] ?? join(root, 'dist');
  const hits = findWords(dist);
  for (const h of hits) console.error(`dist-words: ${h}`);
  if (hits.length > 0) process.exit(1);
  console.log(`dist-words: none of ${FORBIDDEN.length} word(s) in ${relative(root, dist) || dist}`);
}
