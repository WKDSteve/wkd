import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { tapeChapters } from '../scripts/tape-chapters.mjs';

/** The chapters of a tape written from these lines. */
function chaptersOf(lines: string[]): { t: number; title: string }[] {
  const dir = mkdtempSync(join(tmpdir(), 'wkd-tape-'));
  try {
    const tape = join(dir, 'demo.tape');
    writeFileSync(tape, `${lines.join('\n')}\n`);
    return tapeChapters(tape);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('two title starts in one Hide phase both start their chapter at the next Show, in order', () => {
  const chapters = chaptersOf([
    'Set TypingSpeed 100ms',
    'Env DEMO_TITLES "first|second|third"',
    'Show',
    'Sleep 2s',
    'Hide',
    'Ctrl+T',
    'Type "set up"', // hidden: costs nothing
    'Sleep 5s',
    'Ctrl+T',
    'Show',
    'Sleep 1.5s',
    'Type "ab"', // 2 characters at 100 ms
    'Ctrl+T',
  ]);
  assert.deepEqual(chapters, [
    { t: 2, title: 'first' },
    { t: 2, title: 'second' },
    { t: 3.7, title: 'third' },
  ]);
});

test('a typed :Demo and a title in the same Hide phase are kept too', () => {
  const chapters = chaptersOf([
    'Env DEMO_TITLES "after"',
    'Hide',
    'Type ":Demo before"',
    'Enter',
    'Ctrl+T',
    'Show',
  ]);
  assert.deepEqual(chapters, [
    { t: 0, title: 'before' },
    { t: 0, title: 'after' },
  ]);
});

test('without Hide each title starts its chapter where it is set', () => {
  const chapters = chaptersOf([
    'Set TypingSpeed 100ms',
    'Env DEMO_TITLES "first|second|third"',
    'Show',
    'Ctrl+T',
    'Sleep 1s',
    'Ctrl+T',
    'Type "abc"', // 300 ms
    'Enter', // one TypingSpeed
    'Ctrl+T',
  ]);
  assert.deepEqual(chapters, [
    { t: 0, title: 'first' },
    { t: 1, title: 'second' },
    { t: 1.4, title: 'third' },
  ]);
});
