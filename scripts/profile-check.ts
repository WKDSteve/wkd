// `pnpm profile <repo>`: checks the page profile (.wkd.json) and the diagrams of another repository with the code of
// the build, before that repository commits them. See HELP below and the README ("The page profile of a repository").
//
// Nothing here is a second implementation: the facts are read by src/lib/repo-profile.ts (the content loader calls
// the same functions), the profile is checked by validateProfile() and checkProfileAgainst() (src/lib/profile.ts),
// the diagrams are drawn by drawDiagram() (src/lib/diagrams.ts), and the width limit is DIAGRAM_WIDE, which the page
// reads too. The checked repository is only read; the pictures go to a folder of wkd.

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DIAGRAM_WIDE, drawDiagram, type PageDiagram } from '../src/lib/diagrams.ts';
import { PROFILE_FILE, type Profile } from '../src/lib/profile.ts';
import { type Entry, type RawRegistry, validateRegistry } from '../src/lib/registry.ts';
import { entryDir, readProfile, readRepoBasics } from '../src/lib/repo-profile.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
/** The folder the pictures go to by default: one folder per entry below it, ignored by git. */
export const OUT_ROOT = '.profile-check';
/** Marks a folder this command wrote, so it may empty it again and nothing else. */
const MARK = '.written-by-pnpm-profile';

export const HELP = `Usage: pnpm profile <repo> [--name=<entry>] [--out=<folder>]

Checks the page profile (${PROFILE_FILE}) and the diagrams of the repository checked out at <repo> with the code of
the wkd build, and writes each diagram as SVG and as text to a folder of wkd. The repository is only read.

  <repo>          the checkout of the repository (its root)
  --name=<entry>  its name in the registry (src/data/registry.json); default: the folder name of <repo>.
                  An entry in a folder of another repository (testing-mobile in testing-desktop) is
                  named here and read from that folder
  --out=<folder>  where the pictures go; default: ${OUT_ROOT}/<entry> in wkd. Emptied first if this
                  command wrote it before; a folder with other files, or one inside <repo>, is refused

The kind of the repository (plugin, app, web, mobile, kit) comes from the registry: it decides which
blocks and tiles the profile may name. The profile is checked as the build checks it (every field, the
blocks of the kind, docs.first, core.command, excerpt.section, related). Each diagram is drawn as the
build draws it; the command prints the width of the SVG and of the text form and writes
<n>-<file>.svg (the page's SVG, in the colours of the modern skin) and <n>-<file>.txt (the text form).

Exit code: 0 the profile is valid and every diagram was drawn (also without a profile);
1 the profile is wrong or a diagram is missing or cannot be drawn (the build would fail, or show the
page without that diagram); 2 wrong use (no such folder, a name the registry does not know).
A diagram wider than ${DIAGRAM_WIDE} px is a warning: it scrolls sideways on the page, the exit code stays 0.

Example: pnpm profile ../pult
         pnpm profile E:/repos/testing-desktop --name=testing-mobile --out=../check`;

/** What one run reports: the lines it printed and its exit code. */
export interface CheckResult {
  code: 0 | 1 | 2;
  out: string;
}

interface Args {
  repo: string | null;
  name: string | null;
  out: string | null;
  help: boolean;
  bad: string | null;
}

function parseArgs(argv: readonly string[]): Args {
  const args: Args = { repo: null, name: null, out: null, help: false, bad: null };
  for (const a of argv) {
    if (a === '-h' || a === '--help') args.help = true;
    else if (a.startsWith('--name=')) args.name = a.slice('--name='.length);
    else if (a.startsWith('--out=')) args.out = a.slice('--out='.length);
    else if (a.startsWith('-')) args.bad = `unknown option ${a}`;
    else if (args.repo === null) args.repo = a;
    else args.bad = `one repository at a time (${args.repo}, ${a})`;
  }
  return args;
}

/** The registry the build reads, checked the way the build checks it. */
export function loadRegistry(): Entry[] {
  const file = join(ROOT, 'src', 'data', 'registry.json');
  return validateRegistry(JSON.parse(readFileSync(file, 'utf8')) as RawRegistry);
}

/** The width of the text form: its longest line, in characters. */
export function textColumns(text: string): number {
  return Math.max(0, ...text.split('\n').map((l) => [...l].length));
}

/**
 * The colours the modern skin gives a diagram (the `--_…` variables of `.m-diagram` and the page colours they read),
 * taken from its CSS, as a <style> for an SVG viewed on its own. Null where the CSS does not have them.
 */
export function viewStyle(css: string): string | null {
  const page = ['--ink', '--paper', '--muted'].map((v) =>
    new RegExp(`\\s(${v}):\\s*([^;]+);`).exec(css),
  );
  const block = /\.m-diagram\s*\{([^}]*)\}/.exec(css)?.[1];
  const vars = block?.match(/--_[\w-]+:\s*[^;]+;/g);
  if (page.some((m) => !m) || !vars) return null;
  const decls = [
    ...page.map((m) => `${m?.[1]}: ${m?.[2]};`),
    ...vars,
    'background: var(--_bg);',
    'font-family: system-ui, sans-serif;',
  ];
  return `<style>svg { color-scheme: light dark; ${decls.join(' ')} }</style>`;
}

/** The SVG of a diagram as a file of its own: the page's markup, with the colours of the modern skin. */
export function viewSvg(svg: string, style: string | null): string {
  const withNs = /\sxmlns=/.test(svg)
    ? svg
    : svg.replace(/^<svg\b/, '<svg xmlns="http://www.w3.org/2000/svg"');
  return `${style ? withNs.replace(/^(<svg\b[^>]*>)/, `$1${style}`) : withNs}\n`;
}

/** Empties `out` when this command wrote it before; refuses a folder with other files. */
function prepareOut(out: string): string | null {
  if (existsSync(out)) {
    const files = readdirSync(out);
    if (files.length > 0 && !files.includes(MARK)) {
      return `${out} has files this command did not write; give an empty or new folder`;
    }
    rmSync(out, { recursive: true, force: true });
  }
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, MARK), 'Written by `pnpm profile` (wkd); emptied on its next run.\n');
  return null;
}

function inside(child: string, parent: string): boolean {
  const rel = relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

/** Runs the check for `argv` (without node and script) from the folder `cwd`. */
export async function runProfileCheck(argv: readonly string[], cwd: string): Promise<CheckResult> {
  const lines: string[] = [];
  const say = (l = ''): void => {
    lines.push(l);
  };
  const done = (code: 0 | 1 | 2): CheckResult => ({ code, out: `${lines.join('\n')}\n` });

  const args = parseArgs(argv);
  if (args.help) {
    say(HELP);
    return done(0);
  }
  if (args.bad || args.repo === null) {
    say(`error: ${args.bad ?? 'which repository? give the path of its checkout'}`);
    say();
    say(HELP);
    return done(2);
  }
  const repoDir = resolve(cwd, args.repo);
  if (!existsSync(repoDir)) {
    say(`error: ${repoDir} does not exist`);
    return done(2);
  }
  const name = args.name ?? basename(repoDir);
  const entries = loadRegistry();
  const entry = entries.find((e) => e.name === name);
  if (!entry) {
    say(
      `error: "${name}" is not in the registry (src/data/registry.json), so its kind is unknown.`,
    );
    say('       A checkout under another folder name: --name=<its name in the registry>.');
    return done(2);
  }
  const outDir = resolve(cwd, args.out ?? join(ROOT, OUT_ROOT, entry.name));
  if (inside(outDir, repoDir)) {
    say(`error: ${outDir} lies inside the checked repository, which this command only reads`);
    return done(2);
  }

  say(`${entry.name} (${entry.kind}, from the registry) at ${repoDir}`);
  if (!existsSync(entryDir(repoDir, entry))) {
    say(`error: ${entry.repo} has no folder ${entry.dir}`);
    return done(1);
  }
  const basics = readRepoBasics(repoDir, entry);
  let profile: Profile | null;
  try {
    profile = readProfile(
      basics,
      entry,
      entries.map((e) => e.name),
    );
  } catch (e) {
    say(`error: ${(e as Error).message}`);
    say('the build would fail on this profile');
    return done(1);
  }
  if (!profile) {
    say(`no ${PROFILE_FILE} in ${basics.dir}: the page every ${entry.kind} gets; nothing to check`);
    return done(0);
  }
  say(
    `profile ${entry.name}/${PROFILE_FILE}: valid (read against ${basics.docs.length} files of docs/, ` +
      `${basics.commands.length} commands, the README headings and ${entries.length} registry names)`,
  );
  if (profile.diagrams.length === 0) {
    say('no diagrams');
    return done(0);
  }

  const refused = prepareOut(outDir);
  if (refused) {
    say(`error: ${refused}`);
    return done(2);
  }
  const style = viewStyle(readFileSync(join(ROOT, 'src', 'styles', 'modern.css'), 'utf8'));
  let errors = 0;
  let warnings = 0;
  for (const [i, want] of profile.diagrams.entries()) {
    const n = i + 1;
    say();
    say(`diagram ${n}: ${want.file} "${want.title}"`);
    const why: string[] = [];
    const d: PageDiagram | null = await drawDiagram(basics.dir, entry.slug, n, want, (m) =>
      why.push(m),
    );
    if (!d) {
      errors++;
      for (const m of why) say(`  error: ${m}`);
      say('  the page would show no diagram for it');
      continue;
    }
    const stem = `${n}-${basename(want.file, '.mmd')}`;
    writeFileSync(join(outDir, `${stem}.svg`), viewSvg(d.svg, style));
    writeFileSync(join(outDir, `${stem}.txt`), `${d.text}\n`);
    const cols = textColumns(d.text);
    say(
      `  svg ${d.width} x ${d.height} px, text ${cols} columns x ${d.text.split('\n').length} lines`,
    );
    if (d.width > DIAGRAM_WIDE) {
      warnings++;
      say(
        `  warning: wider than ${DIAGRAM_WIDE} px, it scrolls sideways on the page (flowchart TD and short labels keep it narrow)`,
      );
    }
    say(`  -> ${join(outDir, `${stem}.svg`)}, ${stem}.txt`);
  }
  say();
  const warned = warnings > 0 ? ` (${warnings} warning${warnings > 1 ? 's' : ''})` : '';
  say(
    errors > 0
      ? `${errors} diagram${errors > 1 ? 's' : ''} not drawn${warned}`
      : profile.diagrams.length === 1
        ? `the diagram drawn${warned}`
        : `all ${profile.diagrams.length} diagrams drawn${warned}`,
  );
  return done(errors > 0 ? 1 : 0);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // pnpm runs a script in the package root; INIT_CWD is where it was called, so a relative <repo> means what it says.
  const r = await runProfileCheck(process.argv.slice(2), process.env.INIT_CWD ?? process.cwd());
  process.stdout.write(r.out);
  process.exitCode = r.code;
}
