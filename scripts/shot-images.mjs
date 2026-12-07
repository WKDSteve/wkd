// A narrow WebP next to every screenshot in public/shots/<slug>/: `node scripts/shot-images.mjs`. Part of
// `pnpm build`. A variant that is newer than its screenshot is left alone. The name is in src/lib/shot-sources.ts,
// which is also what Shots.astro reads; the variants are made on every build and never committed (.gitignore).
import { existsSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { isShotVariant, SHOT_SMALL_WIDTH, shotVariant } from '../src/lib/shot-sources.ts';

/** Writes the narrow variant of one screenshot when it is wider than that; returns whether it wrote one. */
export async function convert(file) {
  const out = join(file, '..', shotVariant(file.split(/[\\/]/).pop()));
  if (existsSync(out) && statSync(out).mtimeMs >= statSync(file).mtimeMs) return false;
  const { width = 0 } = await sharp(file).metadata();
  if (width <= SHOT_SMALL_WIDTH) return false;
  const bytes = await sharp(file)
    .resize({ width: SHOT_SMALL_WIDTH })
    .webp({ quality: 82, effort: 5 })
    .toBuffer();
  writeFileSync(out, bytes);
  return true;
}

/** Every screenshot below `dir` (one folder per slug), without the variants. */
export function shotsBelow(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .flatMap((e) =>
      readdirSync(join(dir, e.name))
        .filter((f) => /\.(webp|png|jpe?g|avif)$/i.test(f) && !isShotVariant(f))
        .map((f) => join(dir, e.name, f)),
    );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const files = shotsBelow(join(root, 'public', 'shots'));
  let written = 0;
  for (const f of files) if (await convert(f)) written++;
  if (written > 0)
    console.log(`shot-images: wrote ${written} variant(s) for ${files.length} screenshot(s)`);
}
