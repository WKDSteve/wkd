// `pnpm profile <repo>` (scripts/profile-check.ts): checks the page profile and the diagrams of another repository
// with the code of the build. A valid profile with a wide diagram passes with a warning, a wrong profile and a diagram
// that cannot be drawn fail, the checked repository stays as it was, and build and command share one implementation.
import assert from 'node:assert/strict';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

process.env.WKD_DIAGRAM_CACHE = '0';
const { DIAGRAM_WIDE } = await import('../src/lib/diagrams.ts');
const { HELP, runProfileCheck, textColumns, viewStyle } = await import(
  '../scripts/profile-check.ts'
);

const root = fileURLToPath(new URL('..', import.meta.url));
const repos = join(root, 'test', 'fixtures', 'profile-repos');
const broken = join(root, 'test', 'fixtures', 'profile-check');
const tmp = mkdtempSync(join(tmpdir(), 'wkd-profile-check-'));
after(() => rmSync(tmp, { recursive: true, force: true }));

let n = 0;
/** A copy of a fixture repository under `name`, optionally with another profile. */
function copyRepo(fixture: string, name = fixture, profile?: string): string {
  const dir = join(tmp, `r${++n}`, name);
  cpSync(join(repos, fixture), dir, { recursive: true });
  if (profile) cpSync(join(broken, profile), join(dir, '.wkd.json'));
  return dir;
}
const outDir = (): string => join(tmp, `out${++n}`);

/** Every file below `dir` with its size and content, to see that nothing changed. */
function snapshot(dir: string): string {
  const files: string[] = [];
  const walk = (d: string): void => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else files.push(`${relative(dir, p)} ${statSync(p).size} ${readFileSync(p, 'base64')}`);
    }
  };
  walk(dir);
  return files.sort().join('\n');
}

test('a valid profile: every diagram drawn to SVG and text, the wide one warned about, exit code 0', async () => {
  const repo = copyRepo('cascade.nvim');
  const before = snapshot(repo);
  const out = outDir();
  const r = await runProfileCheck([repo, `--out=${out}`], tmp);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /cascade\.nvim \(plugin, from the registry\)/);
  assert.match(r.out, /profile cascade\.nvim\/\.wkd\.json: valid/);
  assert.match(r.out, /all 2 diagrams drawn \(1 warning\)/);
  // flow.mmd runs left to right and is wider than the limit of the page; layers.mmd is not.
  const flow = /diagram 1: docs\/diagrams\/flow\.mmd[\s\S]*?(?=\n\n)/.exec(r.out)?.[0] ?? '';
  const layers = /diagram 2: docs\/diagrams\/layers\.mmd[\s\S]*?(?=\n\n)/.exec(r.out)?.[0] ?? '';
  const width = (s: string): number => Number(/svg (\d+) x \d+ px/.exec(s)?.[1]);
  assert.ok(width(flow) > DIAGRAM_WIDE, flow);
  assert.match(flow, new RegExp(`warning: wider than ${DIAGRAM_WIDE} px`));
  assert.ok(width(layers) > 0 && width(layers) <= DIAGRAM_WIDE, layers);
  assert.doesNotMatch(layers, /warning/);
  for (const f of ['1-flow.svg', '1-flow.txt', '2-layers.svg', '2-layers.txt']) {
    assert.ok(existsSync(join(out, f)), `${f} written`);
  }
  const svg = readFileSync(join(out, '1-flow.svg'), 'utf8');
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(svg, /<style>svg \{ color-scheme: light dark; --ink: [^;]+;.*--_node-fill: /);
  assert.match(svg, /id="dg-cascade-1-/);
  // The text form says how wide it is, in characters.
  const text = readFileSync(join(out, '1-flow.txt'), 'utf8').trimEnd();
  assert.match(
    flow,
    new RegExp(`text ${textColumns(text)} columns x ${text.split('\n').length} lines`),
  );
  // The checked repository is only read.
  assert.equal(snapshot(repo), before);
});

test('a profile without "version" fails with the file and the field, exit code 1', async () => {
  const repo = copyRepo('cascade.nvim', 'cascade.nvim', 'no-version.wkd.json');
  const r = await runProfileCheck([repo, `--out=${outDir()}`], tmp);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /error: cascade\.nvim\/\.wkd\.json: version: must be 1, is null/);
  assert.match(r.out, /the build would fail on this profile/);
  assert.doesNotMatch(r.out, /diagram 1/);
});

test('a profile that points at a command the vimdoc does not have fails, exit code 1', async () => {
  const repo = copyRepo('cascade.nvim', 'cascade.nvim', 'unknown-command.wkd.json');
  const r = await runProfileCheck([repo, `--out=${outDir()}`], tmp);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /core\.command: the vimdoc has no command tag \*:Cascad\*/);
});

test('a diagram that is missing or cannot be drawn is an error with its reason, exit code 1', async () => {
  const r = await runProfileCheck([copyRepo('pult'), `--out=${outDir()}`], tmp);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /pult \(app, from the registry\)/);
  assert.match(r.out, /docs\/diagrams\/missing\.mmd is not there/);
  assert.match(r.out, /dg-pult-2 not drawn \(Invalid mermaid header/);
  assert.match(r.out, /2 diagrams not drawn/);
});

test('the kind comes from the registry: another folder name needs --name, an unknown one is refused', async () => {
  const clone = copyRepo('cascade.nvim', 'my-clone');
  const unknown = await runProfileCheck([clone], tmp);
  assert.equal(unknown.code, 2);
  assert.match(unknown.out, /"my-clone" is not in the registry/);
  const named = await runProfileCheck([clone, '--name=cascade.nvim', `--out=${outDir()}`], tmp);
  assert.equal(named.code, 0, named.out);
  // The same files as an app: a plugin's block is refused, as the build refuses it.
  const asApp = await runProfileCheck([clone, '--name=pult', `--out=${outDir()}`], tmp);
  assert.equal(asApp.code, 1, asApp.out);
  assert.match(asApp.out, /pult\/\.wkd\.json: .*the page of an app has no block/);
});

test('one diagram is "the diagram", not "all 1 diagrams"', async () => {
  const repo = copyRepo('cascade.nvim');
  const profile = JSON.parse(readFileSync(join(repo, '.wkd.json'), 'utf8'));
  profile.diagrams = profile.diagrams.slice(1);
  writeFileSync(join(repo, '.wkd.json'), JSON.stringify(profile));
  const r = await runProfileCheck([repo, `--out=${outDir()}`], tmp);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /\nthe diagram drawn\n$/);
});

test('without a profile there is nothing to check, exit code 0', async () => {
  const repo = copyRepo('cascade.nvim');
  rmSync(join(repo, '.wkd.json'));
  const r = await runProfileCheck([repo], tmp);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /no \.wkd\.json in .*: the page every plugin gets/);
});

test('the output folder: never inside the repository, never one with foreign files, emptied on the next run', async () => {
  const repo = copyRepo('cascade.nvim');
  const insideRepo = await runProfileCheck([repo, `--out=${join(repo, 'pictures')}`], tmp);
  assert.equal(insideRepo.code, 2);
  assert.match(insideRepo.out, /lies inside the checked repository/);
  assert.equal(existsSync(join(repo, 'pictures')), false);

  const foreign = outDir();
  mkdirSync(foreign);
  writeFileSync(join(foreign, 'keep.txt'), 'mine');
  const refused = await runProfileCheck([repo, `--out=${foreign}`], tmp);
  assert.equal(refused.code, 2);
  assert.match(refused.out, /has files this command did not write/);
  assert.equal(readFileSync(join(foreign, 'keep.txt'), 'utf8'), 'mine');

  const out = outDir();
  assert.equal((await runProfileCheck([repo, `--out=${out}`], tmp)).code, 0);
  writeFileSync(join(out, 'old.svg'), '<svg/>');
  assert.equal((await runProfileCheck([repo, `--out=${out}`], tmp)).code, 0);
  assert.equal(existsSync(join(out, 'old.svg')), false);
  assert.ok(existsSync(join(out, '1-flow.svg')));
});

test('wrong use: no repository, an unknown option, a folder that is not there; --help says the exit codes', async () => {
  assert.equal((await runProfileCheck([], tmp)).code, 2);
  assert.equal((await runProfileCheck([copyRepo('pult'), '--fast'], tmp)).code, 2);
  assert.equal((await runProfileCheck([join(tmp, 'nothing-here')], tmp)).code, 2);
  const help = await runProfileCheck(['--help'], tmp);
  assert.equal(help.code, 0);
  assert.equal(help.out.trimEnd(), HELP);
  assert.match(HELP, /Exit code: 0 .*\n1 .*\n.*2 wrong use/);
  assert.match(HELP, new RegExp(`wider than ${DIAGRAM_WIDE} px is a warning`));
});

test('the colours of a viewed SVG are read from the modern skin', () => {
  const css = readFileSync(join(root, 'src', 'styles', 'modern.css'), 'utf8');
  const style = viewStyle(css);
  assert.ok(style, 'modern.css has --ink, --paper, --muted and the .m-diagram variables');
  assert.match(style, /--_node-fill: color-mix/);
  assert.equal(viewStyle('.x { --ink: red; }'), null);
});

test('build and command share the code: the loader reads facts and profile through src/lib/repo-profile.ts', () => {
  const loader = readFileSync(join(root, 'src', 'loaders', 'repos.ts'), 'utf8');
  assert.match(loader, /from '\.\.\/lib\/repo-profile'/);
  assert.match(loader, /readRepoBasics\(repoDir, entry\)/);
  assert.match(loader, /readProfile\(basics, entry, ENTRY_NAMES\)/);
  assert.doesNotMatch(loader, /parseProfile|checkProfileAgainst|PROFILE_MAX_BYTES/);
  // The width limit of the page is the one the command warns about.
  const page = readFileSync(join(root, 'src', 'components', 'Diagrams.astro'), 'utf8');
  assert.match(page, /import \{ DIAGRAM_WIDE \} from '\.\.\/lib\/diagrams'/);
  assert.match(page, /d\.width > DIAGRAM_WIDE/);
  assert.doesNotMatch(page, /\b720\b/);
});
