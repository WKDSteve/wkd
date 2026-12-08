// The diagrams of a repository page (src/lib/diagrams.ts): the cleaning that makes the renderer's SVG fit the CSP and
// the page, the reading of the Mermaid file from the repository, and that a file that is missing or cannot be drawn
// costs its diagram, not the build.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

process.env.WKD_DIAGRAM_CACHE = '0';
const {
  cacheKey,
  cleanSvg,
  DIAGRAM_MAX_BYTES,
  diagramId,
  loadDiagrams,
  RENDERER,
  readDiagramSource,
  renderMermaid,
  tidyText,
  unsafePart,
} = await import('../src/lib/diagrams.ts');

const FIXTURE = fileURLToPath(new URL('./fixtures/profile-repos/cascade.nvim/', import.meta.url));

const RAW = [
  '<?xml version="1.0"?>',
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120.4 80.2" width="120.4" height="80.2" style="--bg:#fff">',
  "<style>@import url('https://fonts.googleapis.com/css2?family=Inter'); text { fill: red }</style>",
  '<!-- a comment -->',
  '<defs><marker id="arrowhead"><polygon points="0 0"/></marker></defs>',
  '<g id="commit" style="opacity:.5" data-style="solid"><rect fill="var(--_node-fill)"/></g>',
  '<polyline marker-end="url(#arrowhead)"/><use href="#commit"/>',
  '<script>alert(1)</script><foreignObject><div>x</div></foreignObject>',
  '<a href="https://example.org/" onclick="x()"><text onload=\'y()\'>t</text></a>',
  '</svg>',
].join('\n');

test('cleanSvg drops <style>, style attributes, scripts, handlers, outside links and the renderer data', () => {
  const { svg } = cleanSvg(RAW, 'dg-x');
  assert.doesNotMatch(
    svg,
    /<style|\sstyle=|fonts\.googleapis|<\?xml|<!--|<script|foreignObject|onclick|onload|example\.org|data-/,
  );
  assert.equal(unsafePart(svg), null);
  // The colours stay as var() references for the page's CSS.
  assert.match(svg, /fill="var\(--_node-fill\)"/);
  assert.match(svg, /^<svg\b/);
});

test('cleanSvg prefixes every id and every reference to one', () => {
  const { svg } = cleanSvg(RAW, 'dg-x');
  assert.match(svg, /id="dg-x-arrowhead"/);
  assert.match(svg, /id="dg-x-commit"/);
  assert.match(svg, /url\(#dg-x-arrowhead\)/);
  assert.match(svg, /href="#dg-x-commit"/);
  assert.doesNotMatch(svg, /id="(arrowhead|commit)"/);
});

test('cleanSvg reads the size from the viewBox and rounds the attributes up', () => {
  const { svg, width, height } = cleanSvg(RAW, 'dg-x');
  assert.deepEqual([width, height], [121, 81]);
  assert.match(svg, /<svg[^>]* width="121" height="81"/);
});

test('cleanSvg reads a viewBox written with commas too', () => {
  const { svg, width, height } = cleanSvg(
    '<svg viewBox="0,0,100.2,50" width="100.2" height="50"></svg>',
    'dg',
  );
  assert.deepEqual([width, height], [101, 50]);
  assert.match(svg, /<svg[^>]* width="101" height="50"/);
});

test('cleanSvg drops style in any case and quoting', () => {
  const { svg } = cleanSvg(
    `<svg viewBox="0 0 1 1"><g STYLE="a:b"/><g style='c:d'/><Style>x</Style><SCRIPT>y</SCRIPT></svg>`,
    'dg',
  );
  assert.doesNotMatch(svg, /style|script/i);
});

test('a label that carries markup is drawn as text, never as markup', async () => {
  const drawn = await renderMermaid(
    'flowchart TD\n  A["<img src=x onerror=alert(1)>"] --> B["<script>alert(2)</script>"]\n',
    'dg-evil',
    () => {},
  );
  // The renderer escapes the label: the diagram is drawn, the markup is only text in it.
  assert.ok(drawn, 'a label that only looks like markup costs no diagram');
  assert.equal(unsafePart(drawn.svg), null);
  assert.doesNotMatch(drawn.svg, /<img|<script/i);
  assert.match(drawn.svg, /&lt;img src=x onerror=alert\(1\)&gt;/);
});

test('unsafePart reads the markup, not the text of a label', () => {
  assert.equal(unsafePart('<svg><text>style= onclick= javascript:</text></svg>'), null);
  assert.notEqual(unsafePart('<svg><a xlink:href="javascript:x">t</a></svg>'), null);
  // A quoted > does not end the tag: the handler after it is still seen.
  assert.notEqual(unsafePart('<svg><text title="a>b" onload=x>t</text></svg>'), null);
});

test("cleanSvg points the renderer's --bg and --fg at the diagram's own variables", () => {
  const { svg } = cleanSvg(
    '<svg viewBox="0 0 1 1"><rect fill="var(--bg)"/><text fill="var(--fg)"/><g fill="var(--bg-alt)"/></svg>',
    'dg',
  );
  assert.match(svg, /fill="var\(--_bg\)"/);
  assert.match(svg, /fill="var\(--_text\)"/);
  assert.doesNotMatch(svg, /var\(--(bg|fg)\)/);
  // A longer name that starts the same is not the renderer's.
  assert.match(svg, /fill="var\(--bg-alt\)"/);
});

test('unsafePart finds what the cleaning must not let through', () => {
  for (const bad of [
    '<svg><script src=x>',
    '<svg><style/>',
    '<svg><g onmouseover = "x">',
    '<svg><g STYLE="x">',
    '<svg><a href="javascript:x">',
    '<svg><foreignObject>',
  ]) {
    assert.notEqual(unsafePart(bad), null, bad);
  }
  assert.equal(unsafePart('<svg><g data-style="x" font-style="italic"/></svg>'), null);
});

test('tidyText drops trailing blanks and runs of empty lines', () => {
  assert.equal(tidyText('a  \n\n\n b \n\n'), 'a\n\n b');
});

test('the cache key changes with the cleaning and the prefix, not only with the source and the renderer', async () => {
  const { createHash } = await import('node:crypto');
  const plain = createHash('sha256').update('mermaid\0v1\0src').digest('hex').slice(0, 32);
  assert.notEqual(cacheKey('mermaid', 'v1', 'dg-a-1', 'src'), plain);
  assert.notEqual(
    cacheKey('mermaid', 'v1', 'dg-a-1', 'src'),
    cacheKey('mermaid', 'v1', 'dg-b-1', 'src'),
  );
  assert.equal(
    cacheKey('mermaid', 'v1', 'dg-a-1', 'src'),
    cacheKey('mermaid', 'v1', 'dg-a-1', 'src'),
  );
});

test('the cache names the renderer version package.json pins', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(RENDERER, `beautiful-mermaid@${pkg.devDependencies['beautiful-mermaid']}`);
});

test('diagramId is safe as a prefix of ids', () => {
  assert.equal(diagramId('ui', 2), 'dg-ui-2');
  assert.equal(diagramId('a.b c', 1), 'dg-a-b-c-1');
});

test('a Mermaid file that cannot be drawn gives no diagram and a warning instead of failing the build', async () => {
  const warnings: string[] = [];
  assert.equal(await renderMermaid('this is not mermaid', 'dg-bad', (m) => warnings.push(m)), null);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0] ?? '', /dg-bad not drawn/);
});

test('the diagrams of the fixture are drawn clean, in the order of the profile', async () => {
  const warnings: string[] = [];
  const got = await loadDiagrams(
    FIXTURE,
    'cascade',
    [
      { file: 'docs/diagrams/flow.mmd', title: 'Flow', alt: 'The flow.' },
      { file: 'docs/diagrams/layers.mmd', title: 'Layers', alt: 'The layers.' },
    ],
    (m) => warnings.push(m),
  );
  assert.deepEqual(warnings, []);
  assert.deepEqual(
    got.map((d) => [d.id, d.title, d.alt]),
    [
      ['dg-cascade-1', 'Flow', 'The flow.'],
      ['dg-cascade-2', 'Layers', 'The layers.'],
    ],
  );
  for (const d of got) {
    assert.match(d.svg, /^<svg\b/);
    assert.equal(unsafePart(d.svg), null, d.id);
    assert.doesNotMatch(d.svg, /<style|\sstyle=|@import|https?:\/\/(?!www\.w3\.org)/, d.id);
    // Every id inside is the diagram's own.
    for (const m of d.svg.matchAll(/\sid="([^"]+)"/g))
      assert.ok(m[1]?.startsWith(`${d.id}-`), String(m[1]));
    assert.ok(d.width > 0 && d.height > 0);
    assert.ok(d.text.includes('┌'), 'the text form is box drawing');
  }
  // The fixture has a wide one (it must scroll on a phone, test/browser/profile.browser.mjs) and a narrow one.
  assert.ok((got[0]?.width ?? 0) > 720, `flow is ${got[0]?.width} wide`);
  assert.ok((got[1]?.width ?? 1000) < 375, `layers is ${got[1]?.width} wide`);
});

test('a missing, broken, too large or outside file costs its diagram only', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'wkd-diagrams-'));
  try {
    const repo = join(dir, 'repo');
    mkdirSync(join(repo, 'docs'), { recursive: true });
    writeFileSync(join(repo, 'docs', 'ok.mmd'), 'flowchart TD\n  a --> b\n');
    writeFileSync(join(repo, 'docs', 'broken.mmd'), 'not mermaid\n');
    writeFileSync(
      join(repo, 'docs', 'big.mmd'),
      `flowchart TD\n%% ${'x'.repeat(DIAGRAM_MAX_BYTES)}\n`,
    );
    writeFileSync(join(dir, 'outside.mmd'), 'flowchart TD\n  a --> b\n');
    mkdirSync(join(repo, 'docs', 'dir.mmd'));
    let linked = true;
    try {
      symlinkSync(join(dir, 'outside.mmd'), join(repo, 'docs', 'link.mmd'), 'file');
    } catch {
      linked = false; // Windows without the right to make links: that case is left out here.
    }
    const warnings: string[] = [];
    const warn = (m: string) => warnings.push(m);
    assert.equal(readDiagramSource(repo, 'docs/missing.mmd', warn), null);
    assert.equal(readDiagramSource(repo, 'docs/big.mmd', warn), null);
    assert.equal(readDiagramSource(repo, 'docs/dir.mmd', warn), null);
    if (linked) assert.equal(readDiagramSource(repo, 'docs/link.mmd', warn), null);
    assert.equal(warnings.length, linked ? 4 : 3, warnings.join('\n'));
    assert.match(warnings[0] ?? '', /missing\.mmd is not there/);
    assert.match(warnings[1] ?? '', /big\.mmd has \d+ bytes/);
    assert.match(warnings[2] ?? '', /dir\.mmd is no regular file/);

    const got = await loadDiagrams(
      repo,
      'r',
      ['missing', 'broken', 'ok'].map((n) => ({ file: `docs/${n}.mmd`, title: n, alt: n })),
      () => {},
    );
    // The good one keeps its place number: the ids do not shift when an earlier one is missing.
    assert.deepEqual(
      got.map((d) => [d.id, d.title]),
      [['dg-r-3', 'ok']],
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
