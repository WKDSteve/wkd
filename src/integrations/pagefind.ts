// Static search index. After `astro build` Pagefind indexes dist/ (only pages
// carrying data-pagefind-body) and writes dist/pagefind/. In dev the same
// bundle is served from dist/ if a build exists, so search can be tried
// without deploying; otherwise the client shows a hint.

import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';
import * as pagefind from 'pagefind';
import { assertPagefindEntry } from '../lib/pagefind-entry.ts';

const UNUSED_UI = [
  'pagefind-ui.js',
  'pagefind-ui.css',
  'pagefind-modular-ui.js',
  'pagefind-modular-ui.css',
  'pagefind-component-ui.js',
  'pagefind-component-ui.css',
  'pagefind-highlight.js',
];

const TYPES: Record<string, string> = {
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.wasm': 'application/wasm',
  '.json': 'application/json',
  '.css': 'text/css',
};

/** The part of the Pagefind node API the build uses; a test passes its own to reach the checks after writeFiles. */
export type PagefindEngine = Pick<typeof pagefind, 'createIndex' | 'close'>;

export function pagefindIntegration(engine: PagefindEngine = pagefind): AstroIntegration {
  let base = '/';
  let outDir = '';

  return {
    name: 'wkd-pagefind',
    hooks: {
      'astro:config:done': ({ config }) => {
        base = config.base.replace(/\/?$/, '/');
        outDir = fileURLToPath(config.outDir);
      },

      'astro:server:setup': ({ server, logger }) => {
        const prefix = `${base}pagefind/`;
        const bundle = join(outDir, 'pagefind');
        if (!existsSync(bundle)) {
          logger.warn(`no ${bundle} -- run \`pnpm build\` once to try search in dev`);
        }
        server.middlewares.use((req, res, next) => {
          const url = (req.url ?? '').split('?')[0] ?? '';
          if (!url.startsWith(prefix)) return next();
          let rel: string;
          try {
            rel = normalize(decodeURIComponent(url.slice(prefix.length)));
          } catch {
            return next(); // malformed percent-encoding
          }
          if (rel.startsWith('..') || rel.includes('\0')) return next();
          const file = join(bundle, rel);
          readFile(file).then(
            (buf) => {
              res.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream');
              res.setHeader('Cache-Control', 'no-store');
              res.end(buf);
            },
            () => next(),
          );
        });
      },

      'astro:build:done': async ({ dir, logger }) => {
        const site = fileURLToPath(dir);
        const { index, errors } = await engine.createIndex({});
        if (!index) throw new Error(`pagefind: ${errors.join('; ')}`);
        const added = await index.addDirectory({ path: site });
        // The bundle comes back in memory and is written here, not by writeFiles: the
        // Pagefind binary writes through tokio without flushing, so it answers while
        // the last bytes are still on a background thread, and close() kills it right
        // after. Under load that left files at 0 bytes (2 of 30 runs on a busy Windows
        // machine), pagefind-entry.json among them.
        const bundle = await index.getFiles();
        await engine.close();
        const problems = [...added.errors, ...bundle.errors];
        if (problems.length) throw new Error(`pagefind: ${problems.join('; ')}`);
        const outputPath = join(site, 'pagefind');
        await rm(outputPath, { recursive: true, force: true });
        // The site talks to the core API only; the prebuilt UI bundles are ~420 KB
        // of dead weight in every deploy artifact.
        const files = bundle.files.filter((f) => !UNUSED_UI.includes(f.path));
        await Promise.all(
          files.map(async (f) => {
            const file = join(outputPath, f.path);
            await mkdir(dirname(file), { recursive: true });
            await writeFile(file, f.content);
          }),
        );
        await assertPagefindEntry(outputPath);
        logger.info(`indexed ${added.page_count} pages -> ${outputPath}`);
      },
    },
  };
}
