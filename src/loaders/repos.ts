// Both collections (plugins + activity) come from one scan of the plugin
// checkouts. Locally that is the sibling directory of this repo; in CI the
// deploy workflow clones every registry entry into PLUGINS_DIR first.

import { execFile } from 'node:child_process';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import type { Loader, LoaderContext } from 'astro/loaders';
import { z } from 'astro/zod';
import registry from '../data/registry.json';
import {
  detectTech,
  englishParagraph,
  ICON_MAX_BYTES,
  iconId,
  installSnippet,
  isPngIcon,
  latestVersionTag,
  leadingQuote,
  mentionsRolling,
  plainMarkdown as plain,
  shownStatusNote,
  statusParagraph,
  statusWord,
  useSnippet,
  webOpen,
} from '../lib/app-facts';
import { coreCommand, pluginCommands } from '../lib/commands';
import { pagesUrl, parseConnections } from '../lib/connections';
import { loadDiagrams } from '../lib/diagrams';
import { readmeExcerpt, readmeHeadings } from '../lib/excerpt';
import { copyGraph } from '../lib/graph-copy';
import { collectRequires } from '../lib/lua-requires';
import {
  asks,
  BLOCKS,
  checkProfileAgainst,
  PROFILE_FILE,
  PROFILE_MAX_BYTES,
  type Profile,
  type ProfileFacts,
  parseProfile,
  TILES,
} from '../lib/profile';
import {
  type Entry,
  KINDS,
  PLATFORMS,
  type RawRegistry,
  STAGES,
  validateRegistry,
} from '../lib/registry';
import { collectTags } from '../lib/vimdoc';

const OWNER = registry.owner;
const RECENT_PER_REPO = 12;
// The registry is checked once, when this module loads: an unknown kind, a
// category from the wrong list or a variant of nothing fails the build here.
const ENTRIES: Entry[] = validateRegistry(registry as RawRegistry);
/** The names a profile may list under "related". */
const ENTRY_NAMES: readonly string[] = ENTRIES.map((e) => e.name);
const CATEGORY_IDS = [
  ...Object.keys(registry.categories),
  ...Object.keys(registry.appCategories),
] as [string, ...string[]];
const UNIT_SEP = String.fromCharCode(31);

export const commitSchema = z.object({
  sha: z.string(),
  date: z.string(), // ISO 8601, kept as string so it survives the data store unchanged
  type: z.string().nullable(),
  scope: z.string().nullable(),
  breaking: z.boolean(),
  subject: z.string(),
  plugin: z.string(),
  pluginName: z.string(),
});
export type Commit = z.infer<typeof commitSchema>;

const demoSchema = z.object({
  /** demos/<tape>.tape and the base name of its files */
  tape: z.string(),
  webm: z.boolean(),
  mp4: z.boolean(),
  /**
   * Poster format, or null without one. The Record workflow writes webp; png
   * is still accepted because the demo-assets branch keeps the old posters
   * until the next weekly re-record.
   */
  poster: z.enum(['webp', 'png']).nullable(),
  /** what this tape shows, when a plugin has more than one */
  title: z.string().nullable(),
  /** plugins of the family the shown feature needs (slugs) */
  needs: z.array(z.string()),
  /** one sentence under the caption */
  note: z.string().nullable(),
  /** jump marks: second of the recording at which each feature starts */
  chapters: z.array(z.object({ t: z.number(), title: z.string() })),
});
export type DemoInfo = z.infer<typeof demoSchema>;
const chaptersSchema = z.array(z.object({ t: z.number().nonnegative(), title: z.string() }));

const manifestSchema = z.object({
  tapes: z.array(
    z.object({
      plugin: z.string(),
      tape: z.string().optional(),
      title: z.string().optional(),
      needs: z.array(z.string()).optional(),
      note: z.string().optional(),
    }),
  ),
});

/**
 * The tapes of one plugin, from demos/demos.json (the same manifest the
 * Record workflow runs), each marked with which of its files exist in
 * public/demos/. A tape whose recording is not there yet is left out rather
 * than rendered as an empty player.
 */
function readDemos(slug: string): DemoInfo[] {
  const manifestPath = resolve('demos/demos.json');
  if (!existsSync(manifestPath)) return [];
  const parsed = manifestSchema.safeParse(JSON.parse(readFileSync(manifestPath, 'utf8')));
  if (!parsed.success) throw new Error(`${manifestPath}: ${parsed.error.message}`);
  // A tape's plugin and needs become links on the page: a typo must fail the
  // build here, not ship as a 404.
  const slugs = new Set(ENTRIES.map((e) => e.slug));
  for (const t of parsed.data.tapes) {
    for (const n of [t.plugin, ...(t.needs ?? [])]) {
      if (!slugs.has(n)) {
        throw new Error(`${manifestPath}: tape ${t.tape ?? t.plugin} names unknown plugin ${n}`);
      }
    }
  }
  // public/ is where the page links, so the loader looks nowhere else.
  const demoDir = resolve('public/demos');
  const out: DemoInfo[] = [];
  for (const t of parsed.data.tapes) {
    if (t.plugin !== slug) continue;
    const tape = t.tape ?? t.plugin;
    const has = (ext: string): boolean => existsSync(join(demoDir, `${tape}.${ext}`));
    if (!has('webm') && !has('mp4')) continue;
    let chapters: DemoInfo['chapters'] = [];
    if (has('chapters.json')) {
      const raw = JSON.parse(readFileSync(join(demoDir, `${tape}.chapters.json`), 'utf8'));
      const ch = chaptersSchema.safeParse(raw);
      if (!ch.success) throw new Error(`${tape}.chapters.json: ${ch.error.message}`);
      chapters = ch.data;
    }
    out.push({
      tape,
      webm: has('webm'),
      mp4: has('mp4'),
      poster: has('webp') ? 'webp' : has('png') ? 'png' : null,
      title: t.title ?? null,
      needs: t.needs ?? [],
      note: t.note ?? null,
      chapters,
    });
  }
  return out;
}

const shotSchema = z.object({
  file: z.string(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  caption: z.string(),
});
export type Shot = z.infer<typeof shotSchema>;

const blockSchema = z.enum(BLOCKS);
/** A page profile after validateProfile() (src/lib/profile.ts); the rules live there, this only carries it. */
const profileSchema = z.object({
  order: z.array(blockSchema),
  end: z.array(blockSchema),
  hide: z.array(blockSchema),
  highlight: z.array(blockSchema),
  tiles: z.array(z.enum(TILES)).nullable(),
  head: z.object({ statusNote: z.boolean(), help: z.boolean() }),
  commits: z.object({
    limit: z.number().int().positive().nullable(),
    types: z.array(z.string()).nullable(),
  }),
  docs: z.object({ exclude: z.array(z.string()), first: z.array(z.string()) }).nullable(),
  diagrams: z.array(z.object({ file: z.string(), title: z.string(), alt: z.string() })),
  core: z.object({ command: z.string().nullable() }).nullable(),
  excerpt: z.object({ section: z.string() }).nullable(),
  related: z.array(z.string()),
});

/** A command of the vimdoc (src/lib/commands.ts). */
const commandSchema = z.object({
  tag: z.string(),
  usage: z.string(),
  text: z.string(),
  file: z.string(),
  main: z.boolean(),
});
export type Command = z.infer<typeof commandSchema>;

/** A diagram of the profile, drawn at build time (src/lib/diagrams.ts). */
const diagramSchema = z.object({
  id: z.string(),
  file: z.string(),
  title: z.string(),
  alt: z.string(),
  svg: z.string(),
  text: z.string(),
  width: z.number().int().nonnegative(),
  height: z.number().int().nonnegative(),
});
export type Diagram = z.infer<typeof diagramSchema>;

export const pluginSchema = z.object({
  name: z.string(),
  slug: z.string(),
  owner: z.string(),
  url: z.url(),
  /** where its README is read on GitHub: `<url>#readme`, or the file of an entry in a folder of another repository */
  readmeUrl: z.url(),
  kind: z.enum(KINDS),
  category: z.enum(CATEGORY_IDS),
  /** ties a plugin, its app and its web variant together; null for an entry on its own */
  family: z.string().nullable(),
  /** slug of the app this entry is the web variant of */
  variantOf: z.string().nullable(),
  /** where an app runs, as the registry says; never derived */
  platforms: z.array(z.enum(PLATFORMS)),
  /** where an app stands: the section of the apps page; null for everything else */
  stage: z.enum(STAGES).nullable(),
  /** the app's icon, copied to public/ (site-relative path); null without one */
  icon: z.string().nullable(),
  /** the picture of how the repo builds on others and is built on, copied to public/ (site-relative path); null without one */
  graph: z.string().nullable(),
  /** what it uses and what uses it, from the Connections block of the README; null where the page shows the picture */
  connections: z
    .object({
      uses: z.array(z.object({ name: z.string(), text: z.string() })),
      usedBy: z.array(z.object({ name: z.string(), text: z.string() })),
    })
    .nullable(),
  /** address of the repository's GitHub Pages site; null without one */
  pages: z.url().nullable(),
  /** what an app is built with ("Rust", "egui"), read from its build files */
  tech: z.array(z.string()),
  /** newest version tag `vX.Y.Z` of an app or a plugin (the tile "version"; an app page links it under "Get it") */
  release: z.object({ tag: z.string(), url: z.url() }).nullable(),
  /** page of the rolling pre-release `latest`, when the README points at it */
  rollingUrl: z.url().nullable(),
  /** first code block under the README's "Install" heading; of a kit, under "Using it" (how it is depended on) */
  install: z.string().nullable(),
  /** how a web variant is opened, from its README: the clone command and the step that opens its page */
  open: z.object({ clone: z.string().nullable(), step: z.string() }).nullable(),
  tagline: z.string(),
  description: z.string(),
  banner: z.string().nullable(),
  status: z.enum(['alpha', 'beta', 'stable', 'unknown']),
  statusNote: z.string().nullable(),
  /** the status in the README's own word when it is none of the stages ("in use"); null otherwise */
  statusWord: z.string().nullable(),
  nvimMin: z.string().nullable(),
  hasVimdoc: z.boolean(),
  docs: z.array(z.string()),
  commitCount: z.number().int().nonnegative(),
  lastCommit: z.string().nullable(),
  /** H2 sections across docs/FEATURES/*.md: the family's own unit of "a feature" */
  featureCount: z.number().int().nonnegative(),
  /** Lua files under TESTS/ (specs and their helpers): a rough size of the test suite */
  testFiles: z.number().int().nonnegative(),
  /** distinct `*tag*` anchors across doc/*.txt: what a user can look up with :help */
  helpTagCount: z.number().int().nonnegative(),
  recent: z.array(commitSchema),
  /** doc/*.txt files: file = basename without .txt; main = the plugin's primary help file */
  vimdocs: z.array(z.object({ file: z.string(), title: z.string(), main: z.boolean() })),
  /** slugs of other registry plugins this one require()s from its lua/ tree */
  uses: z.array(z.string()),
  /** like uses, but every place that loads it is guarded (pcall or a soft loader): an optional integration */
  usesOptional: z.array(z.string()),
  /** recordings found in public/demos/ (fetched from the demo-assets branch), in manifest order */
  demos: z.array(demoSchema),
  /** hand-picked screenshots from public/shots/<slug>/shots.json, for what a recording cannot show */
  shots: z.array(shotSchema),
  /** the page profile of the repository (`.wkd.json`), checked; null without one: the page as it always was */
  profile: profileSchema.nullable(),
  /** the diagrams the profile names, drawn; empty without (and for each one that is missing or cannot be drawn) */
  diagrams: z.array(diagramSchema),
  /** the Ex commands of the vimdoc (`*:Name*` tags), the main help file first; empty without */
  commands: z.array(commandSchema),
  /** the block "core": the command the profile names (or the first one) and its sentence; null unless the profile asks */
  core: commandSchema.nullable(),
  /** the block "excerpt": the README section the profile names, as plain text; null without */
  excerpt: z
    .object({
      section: z.string(),
      parts: z.array(z.object({ kind: z.enum(['p', 'li', 'h', 'code']), text: z.string() })),
      more: z.boolean(),
    })
    .nullable(),
});
export type PluginData = z.infer<typeof pluginSchema>;

/**
 * Screenshots a plugin page shows next to (or instead of) its recording:
 * `public/shots/<slug>/shots.json`, an ordered list of `{ file, width, height,
 * caption }` whose files sit in the same directory. Meant for features the VHS
 * recording cannot capture (images drawn into a float, a PDF page). A manifest
 * naming a file that is not there fails the build rather than shipping a
 * broken image.
 */
function readShots(slug: string): Shot[] {
  const dir = resolve('public/shots', slug);
  const manifest = join(dir, 'shots.json');
  if (!existsSync(manifest)) return [];
  const parsed = z.array(shotSchema).safeParse(JSON.parse(readFileSync(manifest, 'utf8')));
  if (!parsed.success) throw new Error(`${manifest}: ${parsed.error.message}`);
  for (const shot of parsed.data) {
    // A plain image file name only: no path segments (they would escape the
    // directory in the URL), no directories, nothing an <img> cannot show.
    if (
      !/^[\w.-]+\.(webp|png|jpe?g|avif)$/i.test(shot.file) ||
      !statSync(join(dir, shot.file), { throwIfNoEntry: false })?.isFile()
    ) {
      throw new Error(`${manifest}: ${shot.file} is not an image file in ${dir}`);
    }
  }
  return parsed.data;
}

export const vimdocSchema = z.object({
  plugin: z.string(),
  pluginName: z.string(),
  file: z.string(),
  title: z.string(),
  main: z.boolean(),
  text: z.string(),
});
export type VimdocData = z.infer<typeof vimdocSchema>;

/**
 * The page profile of a repository: `.wkd.json` at its root, checked by
 * validateProfile() and against what was read from the repository. Absent,
 * the page stays as it is. A profile that is there but wrong fails the build
 * with the file and the field. Only a regular file is read (a symlink could
 * point anywhere on the machine that builds), and only a small one.
 */
function readProfile(
  dir: string,
  entry: Entry,
  facts: Omit<ProfileFacts, 'names' | 'self'>,
): Profile | null {
  const path = join(dir, PROFILE_FILE);
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (!stat) return null;
  const file = `${entry.name}/${PROFILE_FILE}`;
  if (!stat.isFile()) throw new Error(`${file}: not a regular file`);
  if (stat.size > PROFILE_MAX_BYTES) {
    throw new Error(`${file}: ${stat.size} bytes, a profile has at most ${PROFILE_MAX_BYTES}`);
  }
  const profile = parseProfile(readFileSync(path, 'utf8'), entry.kind, file);
  checkProfileAgainst(profile, { ...facts, names: ENTRY_NAMES, self: entry.name }, file);
  return profile;
}

type Logger = LoaderContext['logger'];
interface Scanned {
  plugin: PluginData;
  commits: Commit[];
  vimdocs: VimdocData[];
}

/** First line of a help file: `*name.txt*  Description  *tag*` -> description. */
function vimdocTitle(text: string, fallback: string): string {
  const first = text.split(/\r?\n/, 1)[0] ?? '';
  const t = first
    .replace(/\*[^\s*]+\*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return t || fallback;
}

// Everything under lua/ is on the runtimepath, so every file counts: the
// family keeps its tests outside lua/, and a module named test/ or spec/
// there is a real module.
function walkLua(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) walkLua(p, out);
    else if (entry.name.endsWith('.lua')) out.push(p);
  }
  return out;
}

/** Level-2 headings (`## `) of a markdown text; a `## ` inside a code fence is an example, not a heading. */
function countH2(md: string): number {
  let n = 0;
  let inFence = false;
  for (const line of md.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    else if (!inFence && line.startsWith('## ')) n++;
  }
  return n;
}

/**
 * Features a plugin documents, one `##` section each: in docs/FEATURES/*.md
 * (README.md there is the index) or, for the smaller plugins, in a single
 * docs/FEATURES.md. Names are matched case-insensitively so a checkout counts
 * the same on every filesystem, and only regular files and directories are
 * followed -- a symlink is not read.
 */
function countFeatures(dir: string): number {
  const docsDir = join(dir, 'docs');
  if (!existsSync(docsDir)) return 0;
  let n = 0;
  for (const entry of readdirSync(docsDir, { withFileTypes: true })) {
    const name = entry.name.toLowerCase();
    const path = join(docsDir, entry.name);
    if (entry.isFile() && name === 'features.md') {
      n += countH2(readFileSync(path, 'utf8'));
    } else if (entry.isDirectory() && name === 'features') {
      for (const f of readdirSync(path, { withFileTypes: true })) {
        const fname = f.name.toLowerCase();
        if (f.isFile() && fname.endsWith('.md') && fname !== 'readme.md') {
          n += countH2(readFileSync(join(path, f.name), 'utf8'));
        }
      }
    }
  }
  return n;
}

/**
 * Lua files under TESTS/ (the family's test folder), specs and helpers alike.
 * Hidden directories (scratch space such as `.repro_tmp`, vendored `.deps`) are
 * no part of the suite: a checkout must count the same locally and in CI.
 */
function countTestFiles(dir: string): number {
  const walk = (d: string): number => {
    let n = 0;
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      if (entry.isDirectory()) n += walk(join(d, entry.name));
      else if (entry.name.endsWith('.lua')) n++;
    }
    return n;
  };
  const testsDir = join(dir, 'TESTS');
  return statSync(testsDir, { throwIfNoEntry: false })?.isDirectory() ? walk(testsDir) : 0;
}

/**
 * Module roots loaded under lua/, e.g. "lib" from require("lib.nvim.fs"),
 * mapped to whether every place that loads one is guarded (an optional
 * integration rather than a hard dependency); see src/lib/lua-requires.ts.
 */
function requiredRoots(dir: string): Map<string, boolean> {
  const roots = new Map<string, boolean>();
  for (const file of walkLua(join(dir, 'lua'))) {
    collectRequires(readFileSync(file, 'utf8'), roots);
  }
  return roots;
}

const execFileAsync = promisify(execFile);
const GIT_CONCURRENCY = 8;

async function git(dir: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync('git', ['-C', dir, ...args], {
    encoding: 'utf8',
    windowsHide: true,
  });
  return stdout.trim();
}

/** Promise.all with at most `limit` tasks in flight; results keep input order. */
async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i] as T);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

const TAGLINE_MAX = 140;

/** First sentence, or the last clause boundary before TAGLINE_MAX, or a word-boundary cut. */
function firstSentence(s: string): string {
  const sentence = s.match(/^(.{30,}?[.!?])(?:\s|$)/)?.[1];
  if (sentence && sentence.length <= TAGLINE_MAX) return sentence;
  if (s.length <= TAGLINE_MAX) return s;
  const head = s.slice(0, TAGLINE_MAX);
  const clause = Math.max(
    head.lastIndexOf(' — '),
    head.lastIndexOf(' -- '),
    head.lastIndexOf('; '),
    head.lastIndexOf(': '),
  );
  if (clause > 30) return head.slice(0, clause).trimEnd();
  return `${head.slice(0, head.lastIndexOf(' ')).trimEnd()}…`;
}

interface ReadmeFacts {
  banner: string | null;
  status: PluginData['status'];
  statusNote: string | null;
  statusWord: string | null;
  nvimMin: string | null;
  description: string;
  tagline: string;
}

/**
 * Every plugin README follows the same shape:
 *   > **Status blockquote**
 *   # name
 *   ```ascii banner```
 *   [badges]
 *   First paragraph = pitch.
 * Nothing here is guessed from a fixed line number; each part is located by
 * its own marker so a README that drops one part still parses. The status
 * quote must be the first non-blank content, though (only the icon, a lone
 * image line, may stand before it): a quote further down is prose, not status.
 *
 * The app READMEs differ in two marked ways, read by src/lib/app-facts.ts: the
 * status is a paragraph or quote that opens with a bold `Status` (the icon
 * and the heading come first there), and a README written in German carries
 * one paragraph `**English.** ...`, which is the pitch on this site.
 */
export function parseReadme(md: string): ReadmeFacts {
  const lines = md.split(/\r?\n/);

  const statusText = leadingQuote(md) ?? statusParagraph(md);
  const statusRaw = statusText ? plain(statusText) : null;
  const statusNote = shownStatusNote(md, statusRaw);
  let status: PluginData['status'] = 'unknown';
  if (statusRaw) {
    if (/\balpha\b/i.test(statusRaw)) status = 'alpha';
    else if (/\bbeta\b/i.test(statusRaw)) status = 'beta';
    else if (/\bstable\b/i.test(statusRaw)) status = 'stable';
  }

  let banner: string | null = null;
  const open = lines.findIndex((l, i) => i < 40 && /^```/.test(l));
  if (open >= 0) {
    const close = lines.findIndex((l, i) => i > open && /^```/.test(l));
    if (close > open)
      banner = lines
        .slice(open + 1, close)
        .join('\n')
        .trimEnd();
  }

  const nvimMin = md.match(/Neovim-(\d+\.\d+)/)?.[1] ?? null;

  const para: string[] = [];
  let inFence = false;
  for (const raw of lines) {
    if (/^```/.test(raw)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const l = raw.trim();
    if (para.length === 0) {
      if (!l || /^[>#|]/.test(l) || /^[[!]/.test(l) || l.startsWith('<')) continue;
      para.push(l);
    } else if (!l) break;
    else para.push(l);
  }
  const description = plain(englishParagraph(md) ?? para.join(' '));
  // Only a word the page can show: English (statusNote is null for a German README), and no stage.
  const word = status === 'unknown' && statusNote ? statusWord(statusRaw) : null;
  return {
    banner,
    status,
    statusNote,
    statusWord: word,
    nvimMin,
    description,
    tagline: firstSentence(description),
  };
}

const CONVENTIONAL = /^(\w+)(?:\(([^)]*)\))?(!)?:\s*(.+)$/;

function parseCommitLine(line: string, plugin: string, pluginName: string): Commit | null {
  const [sha, date, subjectRaw] = line.split(UNIT_SEP);
  if (!sha || !date || subjectRaw === undefined) return null;
  const m = subjectRaw.match(CONVENTIONAL);
  return {
    sha,
    date,
    type: m?.[1]?.toLowerCase() ?? null,
    scope: m?.[2] || null,
    breaking: Boolean(m?.[3]),
    subject: m?.[4] ?? subjectRaw,
    plugin,
    pluginName,
  };
}

const TECH_DEPTH = 3;
const TECH_MAX_PATHS = 4000;
const TECH_SKIP = new Set(['node_modules', 'target', 'dist', 'build', 'third_party', 'vendor']);

/**
 * The files detectTech() looks at: repository-relative paths a few levels
 * deep (a workspace keeps its manifests in crates/<name>/ or desktop/), and
 * the text of the Cargo manifests among them. Hidden directories, build
 * output and vendored code are no part of what the app is written in.
 */
function techInput(dir: string): { paths: string[]; cargoManifests: string[] } {
  const paths: string[] = [];
  const cargoManifests: string[] = [];
  const walk = (abs: string, rel: string, depth: number): void => {
    for (const entry of readdirSync(abs, { withFileTypes: true })) {
      if (paths.length >= TECH_MAX_PATHS) return;
      if (entry.name.startsWith('.') || TECH_SKIP.has(entry.name)) continue;
      const relPath = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (depth < TECH_DEPTH) walk(join(abs, entry.name), relPath, depth + 1);
      } else if (entry.isFile()) {
        paths.push(relPath);
        if (entry.name === 'Cargo.toml') {
          cargoManifests.push(readFileSync(join(abs, entry.name), 'utf8'));
        }
      }
    }
  };
  walk(dir, '', 0);
  return { paths, cargoManifests };
}

/**
 * Copies the icon of an app or a plugin (`assets/icons/<id>/png/<id>-128.png`, the
 * place every repository keeps it; `iconId` names the id) to public/app-icons/<slug>.png and returns
 * the site-relative path, or null without a usable one. The file comes from
 * a repository and ends up under the site's origin, so it must be a regular
 * file (a symlink is not followed) and a PNG of icon size by its content.
 */
function copyIcon(dir: string, entry: Entry, logger: Logger): string | null {
  const id = iconId(entry.name);
  const src = join(dir, 'assets', 'icons', id, 'png', `${id}-128.png`);
  const stat = lstatSync(src, { throwIfNoEntry: false });
  if (!stat?.isFile() || stat.size > ICON_MAX_BYTES) return null;
  const bytes = readFileSync(src);
  if (!isPngIcon(bytes)) {
    logger.warn(`${entry.name}: ${src} is not a PNG icon -- left out`);
    return null;
  }
  const outDir = resolve('public/app-icons');
  mkdirSync(outDir, { recursive: true });
  const out = join(outDir, `${entry.slug}.png`);
  // Written only when it differs: every content sync comes through here, and
  // in `astro dev` a write into public/ is a change the dev server reacts to.
  const old = lstatSync(out, { throwIfNoEntry: false })?.isFile() ? readFileSync(out) : null;
  if (!old?.equals(bytes)) writeFileSync(out, bytes);
  return `app-icons/${entry.slug}.png`;
}

/** lua/<module>/ directory name -> plugin slug, for directories unique to one plugin. */
function moduleMap(root: string): Map<string, string> {
  const owners = new Map<string, string[]>();
  for (const entry of ENTRIES) {
    const luaDir = join(root, entry.name, 'lua');
    if (!existsSync(luaDir)) continue;
    const slug = entry.slug;
    for (const d of readdirSync(luaDir, { withFileTypes: true })) {
      if (d.isDirectory()) owners.set(d.name, [...(owners.get(d.name) ?? []), slug]);
    }
  }
  const map = new Map<string, string>();
  for (const [mod, slugs] of owners) if (slugs.length === 1 && slugs[0]) map.set(mod, slugs[0]);
  return map;
}

async function scanOne(
  root: string,
  entry: Entry,
  modules: Map<string, string>,
  logger: Logger,
): Promise<Scanned | null> {
  // An entry in a folder of another repository (`in`/`dir` in the registry) is
  // read from that folder; its icon, its README and its commits from the
  // repository around it. Everything else reads its own checkout as before.
  const repoDir = join(root, entry.repo);
  const dir = entry.dir === null ? repoDir : join(repoDir, ...entry.dir.split('/'));
  if (!existsSync(join(repoDir, '.git'))) {
    logger.warn(`skip ${entry.name}: no checkout at ${repoDir}`);
    return null;
  }
  if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
    // The registry says it is there: a folder that moved must not ship as an empty page.
    throw new Error(`${entry.name}: ${entry.repo} has no folder ${entry.dir}`);
  }
  const readmePath = join(repoDir, ...(entry.readme ?? 'README.md').split('/'));
  const readme = existsSync(readmePath) ? readFileSync(readmePath, 'utf8') : '';
  const facts = parseReadme(readme);

  const slug = entry.slug;
  const docsDir = join(dir, 'docs');
  const docs = existsSync(docsDir)
    ? readdirSync(docsDir)
        .filter((f) => f.endsWith('.md') && statSync(join(docsDir, f)).isFile())
        .sort()
    : [];
  const docDir = join(dir, 'doc');
  const txtFiles = existsSync(docDir)
    ? readdirSync(docDir)
        .filter((f) => f.endsWith('.txt'))
        .sort()
    : [];
  const hasVimdoc = txtFiles.length > 0;
  // The primary help file is the one named after the plugin (cascade.txt,
  // lib.nvim.txt); otherwise the first one.
  const mainFile =
    txtFiles.find((f) => f === `${slug}.txt` || f === `${entry.name}.txt`) ?? txtFiles[0];
  const vimdocs: VimdocData[] = txtFiles.map((f) => {
    const text = readFileSync(join(docDir, f), 'utf8').replace(/\r\n/g, '\n');
    const file = f.replace(/\.txt$/, '');
    return {
      plugin: slug,
      pluginName: entry.name,
      file,
      title: vimdocTitle(text, file),
      main: f === mainFile,
      text,
    };
  });

  const demos = readDemos(slug);
  const shots = readShots(slug);
  const commands = pluginCommands(vimdocs);
  const profile = readProfile(dir, entry, {
    docs,
    commands: commands.map((c) => c.tag),
    headings: readmeHeadings(readme),
  });
  const core = asks(profile, 'core') ? coreCommand(commands, profile?.core?.command ?? null) : null;
  const excerpt = profile?.excerpt ? readmeExcerpt(readme, profile.excerpt.section) : null;
  const diagrams = profile?.diagrams.length
    ? await loadDiagrams(dir, slug, profile.diagrams, (m) => logger.warn(m))
    : [];

  const uses: string[] = [];
  const usesOptional: string[] = [];
  for (const [mod, optional] of requiredRoots(dir)) {
    const target = modules.get(mod);
    if (!target || target === slug) continue;
    (optional ? usesOptional : uses).push(target);
  }
  uses.sort();
  usesOptional.sort();

  // A folder of another repository has no repository page, no tags and no
  // releases of its own: its address is the folder on GitHub.
  const own = entry.dir === null;
  const url = own
    ? `https://github.com/${OWNER}/${entry.name}`
    : `https://github.com/${OWNER}/${entry.repo}/tree/HEAD/${entry.dir}`;
  const isApp = entry.kind === 'app' || entry.kind === 'mobile';
  // A plugin has its icon too, in the same place; a web variant and a kit show none.
  // The icons of a repository's folders sit with its own (assets/icons/<id>/).
  const icon = isApp || entry.kind === 'plugin' ? copyIcon(repoDir, entry, logger) : null;
  const graph = own ? copyGraph(dir, entry, logger, resolve('public/graphs/repo')) : null;
  const tech = isApp ? detectTech(techInput(dir)) : [];
  const install = isApp ? installSnippet(readme) : entry.kind === 'kit' ? useSnippet(readme) : null;
  const open = entry.kind === 'web' ? webOpen(readme, entry.name) : null;
  const rollingUrl = own && isApp && mentionsRolling(readme) ? `${url}/releases/tag/latest` : null;
  // git counts and lists only what touched the folder.
  const path = entry.dir === null ? [] : ['--', entry.dir];

  let commits: Commit[] = [];
  let commitCount = 0;
  let release: PluginData['release'] = null;
  try {
    const [count, log, tags] = await Promise.all([
      git(repoDir, ['rev-list', '--count', 'HEAD', ...path]),
      git(repoDir, ['log', `-n${RECENT_PER_REPO}`, '--format=%H%x1f%cI%x1f%s', ...path]),
      // A web variant or a kit gets none: its page would offer it as a download under "Get it".
      own && (isApp || entry.kind === 'plugin')
        ? git(repoDir, ['tag', '--list', 'v*'])
        : Promise.resolve(''),
    ]);
    const tag = latestVersionTag(tags.split('\n'));
    if (tag) release = { tag, url: `${url}/releases/tag/${tag}` };
    commitCount = Number(count);
    commits = log
      .split('\n')
      .map((l) => parseCommitLine(l, slug, entry.name))
      .filter((c): c is Commit => c !== null);
  } catch (e) {
    logger.warn(`git failed for ${entry.name}: ${(e as Error).message}`);
  }

  return {
    plugin: {
      name: entry.name,
      slug,
      owner: OWNER,
      url,
      readmeUrl:
        entry.readme === null
          ? `${url}#readme`
          : `https://github.com/${OWNER}/${entry.repo}/blob/HEAD/${entry.readme}`,
      kind: entry.kind,
      category: entry.category,
      family: entry.family,
      variantOf: entry.variantOf,
      platforms: entry.platforms,
      stage: entry.stage,
      icon,
      graph,
      connections: parseConnections(readme),
      pages: own ? pagesUrl(dir, OWNER, entry.name) : null,
      tech,
      release,
      rollingUrl,
      install,
      open,
      tagline: facts.tagline,
      description: facts.description,
      banner: facts.banner,
      status: facts.status,
      statusNote: facts.statusNote,
      statusWord: facts.statusWord,
      nvimMin: facts.nvimMin,
      hasVimdoc,
      docs,
      commitCount,
      lastCommit: commits[0]?.date ?? null,
      featureCount: countFeatures(dir),
      testFiles: countTestFiles(dir),
      helpTagCount: new Set(vimdocs.flatMap((d) => collectTags(d.text))).size,
      recent: commits,
      vimdocs: vimdocs.map(({ file, title, main }) => ({ file, title, main })),
      uses,
      usesOptional,
      demos,
      shots,
      profile,
      diagrams,
      commands,
      core,
      excerpt,
    },
    commits,
    vimdocs,
  };
}

// Both loaders of one content sync share a scan; in dev a later refresh (a
// README edit, a new commit) rescans instead of serving the process-old copy.
const CACHE_MS = 5000;
let cache: { at: number; result: Promise<Scanned[]> } | null = null;

async function scanAll(logger: Logger): Promise<Scanned[]> {
  const root = resolve(process.env.PLUGINS_DIR ?? '..');
  const modules = moduleMap(root);
  const scanned = await mapLimit(ENTRIES, GIT_CONCURRENCY, (entry) =>
    scanOne(root, entry, modules, logger),
  );
  const out = scanned.filter((s): s is Scanned => s !== null);
  logger.info(`scanned ${out.length}/${ENTRIES.length} repositories under ${root}`);
  // A missing repo is skipped on purpose (see deploy.yml), but nothing at all
  // means the checkout step failed -- never publish an empty site from CI.
  if (process.env.CI && out.length === 0) {
    throw new Error(`no plugin checkouts found under ${root} -- refusing to build an empty site`);
  }
  return out;
}

/** One scan per build (per sync in dev), shared by both collections; git runs in parallel. */
export function scanRepos(logger: Logger): Promise<Scanned[]> {
  const now = Date.now();
  if (!cache || (import.meta.env.DEV && now - cache.at > CACHE_MS)) {
    cache = { at: now, result: scanAll(logger) };
  }
  return cache.result;
}

export function pluginsLoader(): Loader {
  return {
    name: 'wkd-plugins',
    async load({ store, parseData, generateDigest, logger }) {
      store.clear();
      for (const { plugin } of await scanRepos(logger)) {
        const data = await parseData({ id: plugin.slug, data: plugin });
        store.set({ id: plugin.slug, data, digest: generateDigest(data) });
      }
    },
  };
}

export function vimdocsLoader(): Loader {
  return {
    name: 'wkd-vimdocs',
    async load({ store, parseData, generateDigest, logger }) {
      store.clear();
      for (const { vimdocs } of await scanRepos(logger)) {
        for (const d of vimdocs) {
          const id = `${d.plugin}/${d.file}`;
          const data = await parseData({ id, data: d });
          store.set({ id, data, digest: generateDigest(data) });
        }
      }
    },
  };
}

export function activityLoader(): Loader {
  return {
    name: 'wkd-activity',
    async load({ store, parseData, generateDigest, logger }) {
      store.clear();
      for (const { commits } of await scanRepos(logger)) {
        for (const c of commits) {
          const id = `${c.plugin}-${c.sha.slice(0, 10)}`;
          const data = await parseData({ id, data: c });
          store.set({ id, data, digest: generateDigest(data) });
        }
      }
    },
  };
}
