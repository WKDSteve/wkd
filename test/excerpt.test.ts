import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  EXCERPT_CHARS_MAX,
  EXCERPT_PARTS_MAX,
  readmeExcerpt,
  readmeHeadings,
} from '../src/lib/excerpt.ts';

const README = [
  '# x.nvim',
  '',
  'The pitch.',
  '',
  '## It syncs **both** ways',
  '',
  'Most previews are a [mirror](docs/a.md). This one <b>is</b> not.',
  'Second line of the paragraph.',
  '',
  '![shot](a.png)',
  '<p align="center"><img src="x.png"></p>',
  '<!-- a comment',
  'over lines -->',
  '',
  '- one `:X edit`',
  '  goes on',
  '* two',
  '1. three',
  '',
  '> A quote.',
  '',
  '| Left | Right |',
  '|---|:---:|',
  '| a | b |',
  '',
  '---',
  '',
  '### Under it',
  '',
  '```lua',
  'require("x").setup()',
  '## not a heading',
  '```',
  '',
  '## Install',
  '',
  'Use lazy.',
].join('\n');

test('the headings of a README as plain text; a # in a code block is none', () => {
  assert.deepEqual(readmeHeadings(README), ['x.nvim', 'It syncs both ways', 'Under it', 'Install']);
});

test('a section down to the next heading of its level, as plain text parts', () => {
  const x = readmeExcerpt(README, 'It syncs both ways');
  assert.deepEqual(x, {
    section: 'It syncs both ways',
    more: false,
    parts: [
      {
        kind: 'p',
        text: 'Most previews are a mirror. This one is not. Second line of the paragraph.',
      },
      { kind: 'li', text: 'one `:X edit` goes on' },
      { kind: 'li', text: 'two' },
      { kind: 'li', text: 'three' },
      { kind: 'p', text: 'A quote.' },
      { kind: 'li', text: 'Left · Right' },
      { kind: 'li', text: 'a · b' },
      { kind: 'h', text: 'Under it' },
      { kind: 'code', text: 'require("x").setup()\n## not a heading' },
    ],
  });
  assert.deepEqual(readmeExcerpt(README, 'Install')?.parts, [{ kind: 'p', text: 'Use lazy.' }]);
  assert.equal(readmeExcerpt(README, 'install'), null);
  assert.equal(readmeExcerpt(README, 'not a heading'), null);
});

test('no markup of the README is in the text', () => {
  const x = readmeExcerpt(
    '## S\n\n<script>alert(1)</script>\n\nText <img src=x onerror=alert(1)> and <a href="j">link</a>.\n',
    'S',
  );
  assert.deepEqual(x?.parts, [{ kind: 'p', text: 'Text and link.' }]);
});

test('an excerpt is short: the rest is a link away', () => {
  const many = `## S\n\n${Array.from({ length: 20 }, (_, i) => `Para ${i}.`).join('\n\n')}\n`;
  const x = readmeExcerpt(many, 'S');
  assert.equal(x?.parts.length, EXCERPT_PARTS_MAX);
  assert.equal(x?.more, true);
  const huge = `## S\n\n${'word '.repeat(EXCERPT_CHARS_MAX)}\n`;
  const h = readmeExcerpt(huge, 'S');
  assert.equal(h?.parts.length, 1);
  assert.ok((h?.parts[0]?.text.length ?? 0) <= EXCERPT_CHARS_MAX + 1);
  assert.ok(h?.parts[0]?.text.endsWith('…'));
  assert.equal(h?.more, true, 'a cut part leaves the rest a link away');
});

test('a key in a code span is no HTML tag: it stays, in the text and in a heading', () => {
  const md =
    '## The `<leader>` keys\n\nPress `<leader>ff` or `:Git <path>`, <b>not</b> <!-- no --> more.\n';
  assert.deepEqual(readmeHeadings(md), ['The <leader> keys']);
  assert.deepEqual(readmeExcerpt(md, 'The <leader> keys')?.parts, [
    { kind: 'p', text: 'Press `<leader>ff` or `:Git <path>`, not more.' },
  ]);
});
