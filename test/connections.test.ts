import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pagesUrl, parseConnections, textParts } from '../src/lib/connections.ts';

const block = (body: string, eol = '\n') =>
  [
    '# demo',
    '',
    'Text.',
    '',
    '<!-- connections:begin (written by the app-icons tool of the workshop; change integrations.json there, not this block) -->',
    '## Connections',
    '',
    '![demo: what it uses and what uses it](assets/graphs/demo.png)',
    body,
    '<!-- connections:end -->',
    '',
  ].join(eol);

const STREAMTAP = `
**Uses**

- [appkit](https://github.com/WKDSteve/appkit): The sink pairs phones with the one-time code of \`appkit-core\`. ([picture](assets/graphs/pair/streamtap--appkit.png))

**Used by**

- [hub-desktop](https://github.com/WKDSteve/hub-desktop): hub-desktop shows streamtap as a tile. ([picture](assets/graphs/pair/hub-desktop--streamtap.png))
- [takt](https://github.com/WKDSteve/takt): takes its sources from it`;

test('the Connections block gives what a repository uses and what uses it, each with its sentence', () => {
  assert.deepEqual(parseConnections(block(STREAMTAP)), {
    uses: [
      { name: 'appkit', text: 'The sink pairs phones with the one-time code of `appkit-core`.' },
    ],
    usedBy: [
      { name: 'hub-desktop', text: 'hub-desktop shows streamtap as a tile.' },
      { name: 'takt', text: 'takes its sources from it' },
    ],
  });
});

test('a README with Windows line endings reads the same', () => {
  assert.deepEqual(parseConnections(block(STREAMTAP, '\r\n')), parseConnections(block(STREAMTAP)));
});

test('without a block, with a line that is not one neighbour, or with no neighbour, the page keeps the picture', () => {
  assert.equal(parseConnections('# demo\n\nNo block.\n'), null);
  // lib.nvim: every plugin that stands on it on one line
  const lib = `
**Used by**

- every plugin that stands on it (2): [a.nvim](https://github.com/WKDSteve/a.nvim), [b.nvim](https://github.com/WKDSteve/b.nvim)`;
  assert.equal(parseConnections(block(lib)), null);
  assert.equal(parseConnections(block('')), null);
  // a link text that is not the repository it points at is not trusted
  const odd = '\n**Uses**\n\n- [nice name](https://github.com/WKDSteve/other): text';
  assert.equal(parseConnections(block(odd)), null);
});

test('a sentence comes in plain and code pieces', () => {
  assert.deepEqual(textParts('the code of `appkit-core` and `x`.'), [
    { code: false, text: 'the code of ' },
    { code: true, text: 'appkit-core' },
    { code: false, text: ' and ' },
    { code: true, text: 'x' },
    { code: false, text: '.' },
  ]);
});

test('a repository has a GitHub Pages site by its workflow or its gh-pages branch', () => {
  const root = mkdtempSync(join(tmpdir(), 'wkd-pages-'));
  try {
    const repo = (name: string) => {
      const dir = join(root, name);
      mkdirSync(join(dir, '.git', 'refs', 'heads'), { recursive: true });
      return dir;
    };
    const none = repo('none');
    mkdirSync(join(none, '.github', 'workflows'), { recursive: true });
    writeFileSync(join(none, '.github', 'workflows', 'ci.yml'), 'jobs: {}\n');
    assert.equal(pagesUrl(none, 'WKDSteve', 'none'), null);

    const flow = repo('flow.nvim');
    mkdirSync(join(flow, '.github', 'workflows'), { recursive: true });
    writeFileSync(
      join(flow, '.github', 'workflows', 'pages.yml'),
      '- uses: actions/deploy-pages@v4\n',
    );
    assert.equal(pagesUrl(flow, 'WKDSteve', 'flow.nvim'), 'https://wkdsteve.github.io/flow.nvim/');

    const branch = repo('branch');
    writeFileSync(join(branch, '.git', 'refs', 'heads', 'gh-pages'), 'abc\n');
    assert.equal(pagesUrl(branch, 'WKDSteve', 'branch'), 'https://wkdsteve.github.io/branch/');

    const packed = repo('packed');
    writeFileSync(join(packed, '.git', 'packed-refs'), 'abc refs/remotes/origin/gh-pages\n');
    assert.equal(pagesUrl(packed, 'WKDSteve', 'packed'), 'https://wkdsteve.github.io/packed/');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
