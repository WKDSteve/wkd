import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import sharp from 'sharp';
import { convert, shotsBelow } from '../scripts/shot-images.mjs';
import {
  isShotVariant,
  SHOT_SMALL_WIDTH,
  shotSrcset,
  shotVariant,
} from '../src/lib/shot-sources.ts';

const url = (f: string): string => `/wkd/shots/a/${f}`;

test('the name of the narrow variant, and the srcset a screenshot gets', () => {
  assert.equal(shotVariant('list.webp'), `list-${SHOT_SMALL_WIDTH}.webp`);
  assert.equal(shotVariant('a.b.png'), `a.b-${SHOT_SMALL_WIDTH}.webp`);
  assert.ok(isShotVariant(shotVariant('list.webp')));
  assert.ok(!isShotVariant('list.webp'));
  assert.equal(
    shotSrcset('list.webp', 1600, url, () => true),
    `/wkd/shots/a/list-${SHOT_SMALL_WIDTH}.webp ${SHOT_SMALL_WIDTH}w, /wkd/shots/a/list.webp 1600w`,
  );
  // Not wider than the variant, or no variant there: the plain src is the whole picture.
  assert.equal(
    shotSrcset('list.webp', SHOT_SMALL_WIDTH, url, () => true),
    undefined,
  );
  assert.equal(
    shotSrcset('list.webp', 1600, url, () => false),
    undefined,
  );
});

test('the converter writes a narrow, smaller WebP once, and none for a narrow screenshot', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'wkd-shots-'));
  try {
    mkdirSync(join(dir, 'app'));
    const wide = join(dir, 'app', 'wide.webp');
    const narrow = join(dir, 'app', 'narrow.png');
    // Noise, so the encoder cannot make both files equally tiny.
    const noise = (w: number, h: number) =>
      sharp(Buffer.from(Array.from({ length: w * h * 3 }, (_, i) => (i * 7919) % 251)), {
        raw: { width: w, height: h, channels: 3 },
      });
    await noise(1600, 1000).webp().toFile(wide);
    await noise(600, 400).png().toFile(narrow);

    assert.deepEqual(shotsBelow(dir).sort(), [narrow, wide].sort());
    assert.equal(await convert(wide), true);
    assert.equal(await convert(narrow), false);
    const out = join(dir, 'app', shotVariant('wide.webp'));
    assert.equal((await sharp(out).metadata()).width, SHOT_SMALL_WIDTH);
    assert.ok(statSync(out).size < statSync(wide).size);
    assert.ok(!existsSync(join(dir, 'app', shotVariant('narrow.png'))));
    // The variant is not a screenshot of its own, and a second run leaves it alone.
    assert.deepEqual(shotsBelow(dir).sort(), [narrow, wide].sort());
    assert.equal(await convert(wide), false);
  } finally {
    // Windows may still hold a freshly written image for a moment; a leftover in tmp is no failure.
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
    } catch {}
  }
});
