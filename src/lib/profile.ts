// The page profile of a repository: a small JSON file in the repository itself
// (`.wkd.json` at its root) that cuts its page on this site to size: which
// blocks come first, which go to the end, which are hidden and which are
// highlighted, and a few settings of single blocks. Free of Astro and of other
// project imports but the registry's types on purpose: the loader checks every
// profile with this at build time, test/profile.test.ts runs the same code
// under plain `node --test`, and both skins lay out their pages with
// pageBlocks(), so they cannot drift apart.
//
// A profile only chooses and orders what the site already reads from the
// repository. It carries no markup: every value is a block name, a number, a
// boolean, a commit type, a file name, a help tag, a README heading or a
// registry name, and anything else fails the build with the file and the
// field. The one text it brings to the page is the caption and the text
// alternative of a diagram: a line of plain text each, which the page escapes.
// The README heading of the block "excerpt" only points at a section; the
// text the page shows is the README's own, read as plain text.

import type { Kind } from './registry';

/** The name of the profile file at the root of a repository. */
export const PROFILE_FILE = '.wkd.json';
/** A profile is a handful of lines; a larger file is a mistake, not a profile. */
export const PROFILE_MAX_BYTES = 16 * 1024;
/** The version of the format this build reads; a profile states it, so a later change can be told apart. */
export const PROFILE_VERSION = 1;
/**
 * Where the site publishes the JSON Schema of this version (src/lib/profile-schema.ts writes it, the
 * endpoint src/pages/schema/wkd-profile.v1.json.ts serves it and fails the build if the site's address
 * moved). A profile may point at it with `"$schema"` so an editor suggests fields, blocks and tiles.
 */
export const PROFILE_SCHEMA_PATH = 'schema/wkd-profile.v1.json';
export const PROFILE_SCHEMA_URL = `https://wkdsteve.github.io/wkd/${PROFILE_SCHEMA_PATH}`;

/** The top-level fields of a profile; `$schema` is for the editor and ignored here. */
export const PROFILE_FIELDS = [
  '$schema',
  'version',
  'order',
  'end',
  'hide',
  'highlight',
  'tiles',
  'head',
  'commits',
  'docs',
  'diagrams',
  'core',
  'excerpt',
  'related',
] as const;
/** The fields of the sections of a profile. */
export const HEAD_FIELDS = ['statusNote', 'help'] as const;
export const CORE_FIELDS = ['command'] as const;
export const EXCERPT_FIELDS = ['section'] as const;
/** A command of the block "core": the help tag of an Ex command, as the vimdoc defines it (`:Git`, `:File-new`). */
export const COMMAND_TAG_RE = /^:[A-Za-z][\w-]{0,59}$/;
/** The heading of the README section the block "excerpt" shows: one line of plain text, as the heading reads. */
export const EXCERPT_SECTION_MAX = 120;
/** A name of `related`: a name of the registry (`mdview.nvim`, `tasks-desktop`). */
export const RELATED_NAME_RE = /^[\w][\w.-]{0,59}$/;
/** How many related entries a page lists at most: a few pointers, not a second index. */
export const RELATED_MAX = 8;
export const COMMITS_FIELDS = ['limit', 'types'] as const;
export const DOCS_FIELDS = ['exclude', 'first'] as const;
/** What a commit type, a pattern of docs.exclude and a name of docs.first may look like. */
export const COMMIT_TYPE_RE = /^[a-z]{1,20}$/;
export const DOCS_EXCLUDE_RE = /^[\w.*-]{1,100}$/;
export const DOCS_FIRST_RE = /^[\w.-]{1,100}\.md$/;

/** The fields of one entry of `diagrams`: the Mermaid file, its caption and its text alternative. */
export const DIAGRAM_FIELDS = ['file', 'title', 'alt'] as const;
/** How many diagrams a page shows at most: each is a picture of one point, not a gallery. */
export const DIAGRAMS_MAX = 3;
/**
 * A diagram file: a path below the folder of the profile, with `/` between the parts, ending in `.mmd`. No part
 * starts with a dot, so there is no `..` and no hidden folder; no drive, no leading `/` and no `\`, so it cannot leave
 * the repository by its spelling (the loader also refuses a link that points out of it).
 */
export const DIAGRAM_FILE_RE = /^[\w-][\w.-]*(?:\/[\w-][\w.-]*)*\.mmd$/;
export const DIAGRAM_FILE_MAX = 200;
/**
 * The caption and the text alternative of a diagram: one line of plain text, trimmed, without `<` (no markup) and
 * without control characters. They are the only text a profile brings to the page, and the page escapes them.
 */
// The control characters as ranges, not \p{Cc}: the schema publishes this pattern, and an editor that compiles it
// without the u flag would read \p{Cc} as the letters p, C and c.
export const DIAGRAM_TEXT_RE =
  // biome-ignore lint/suspicious/noControlCharactersInRegex: refusing control characters is the point
  /^[^\s\x00-\x1f\x7f-\x9f<](?:[^\x00-\x1f\x7f-\x9f<]*[^\s\x00-\x1f\x7f-\x9f<])?$/;
export const DIAGRAM_TITLE_MAX = 80;
export const DIAGRAM_ALT_MAX = 400;

/** The blocks of a repository page below its head, in no particular order. */
export const BLOCKS = [
  'tiles',
  'demo',
  'shots',
  'connections',
  'install',
  'docs',
  'variants',
  'commits',
  'combos',
  'banner',
  'diagrams',
  'core',
  'commands',
  'excerpt',
  'open',
  'related',
] as const;
export type Block = (typeof BLOCKS)[number];

/**
 * Blocks a page shows only when its profile asks for them: named in `order`,
 * `end` or `highlight`, or given their own section (`excerpt`, `related`).
 * Without a profile, and with one that does not name them, a page stays as it
 * was. `excerpt` and `related` need their section (the README heading, the
 * names); naming them without it is a mistake the check refuses. The core is
 * not one of them: a plugin page shows it whenever its vimdoc has a command,
 * and a profile hides it or picks another command (`core.command`).
 */
export const ASKED_BLOCKS: readonly Block[] = ['commands', 'excerpt', 'open', 'related'];

/**
 * Block names that are no block (any more), with what to use instead: the
 * README section was planned as "highlight", which is the field that makes
 * blocks prominent, so the block is called "excerpt".
 */
export const RENAMED_BLOCKS: Readonly<Record<string, Block>> = { highlight: 'excerpt' };

/** The two layouts a repository page has: the plugin page and the page of an app, a web variant or a kit. */
export type PageKind = 'plugin' | 'app';

export function pageKind(kind: Kind): PageKind {
  return kind === 'plugin' ? 'plugin' : 'app';
}

/** The blocks each kind of page has; a profile that names another one is wrong. */
export const PAGE_BLOCKS: Record<PageKind, readonly Block[]> = {
  plugin: BLOCKS,
  // No core and no commands: both are read from the vimdoc, which only a plugin has.
  app: [
    'tiles',
    'shots',
    'connections',
    'diagrams',
    'excerpt',
    'open',
    'install',
    'docs',
    'variants',
    'related',
    'commits',
  ],
};

/**
 * The order of the blocks, per skin and kind: what a page without a profile
 * shows, and the order of every block a profile does not place. The tiles
 * open a plugin page and follow the screenshots of an app. A plugin page then
 * says what the plugin does (recordings, pictures, its own diagrams), how to
 * get it and read up on it, and only then how it relates to the others: the
 * connections run to dozens of cards on some plugins (43 on ui.nvim) and
 * pushed install and docs far down; the recent commits are mostly upkeep and
 * close the page. Blocks without content are left out anyway (pageBlocks), so
 * this order matters for the blocks almost every plugin has. The banner of the
 * TUI skin is no block there: it stands above the title as the page's title art
 * (a profile can only hide it). The core stands right under the head of every
 * plugin with a command. The blocks of ASKED_BLOCKS are in here too, at the
 * place they take when a profile asks for them without placing them: the
 * commands after the recordings, the excerpt
 * after the pictures, open next to install, related next to the connections of
 * a plugin and next to the variants of an app.
 */
export const DEFAULT_ORDER: Record<'modern' | 'tui', Record<PageKind, readonly Block[]>> = {
  modern: {
    plugin: [
      'core',
      'tiles',
      'demo',
      'shots',
      'commands',
      'diagrams',
      'excerpt',
      'open',
      'install',
      'docs',
      'variants',
      'connections',
      'related',
      'combos',
      'commits',
      'banner',
    ],
    app: [
      'shots',
      'tiles',
      'connections',
      'diagrams',
      'excerpt',
      'open',
      'install',
      'variants',
      'related',
      'docs',
      'commits',
    ],
  },
  tui: {
    plugin: [
      'core',
      'tiles',
      'demo',
      'shots',
      'commands',
      'diagrams',
      'excerpt',
      'open',
      'install',
      'variants',
      'docs',
      'connections',
      'related',
      'combos',
      'commits',
    ],
    app: [
      'shots',
      'tiles',
      'connections',
      'diagrams',
      'excerpt',
      'open',
      'install',
      'variants',
      'related',
      'docs',
      'commits',
    ],
  },
};

/**
 * The figures and facts the tiles block can show, each read from the
 * repository (src/lib/tiles.ts says from where). A tile whose value is not
 * there (no version tag, no tests) is left out rather than shown empty.
 */
export const TILES = [
  'version',
  'platforms',
  'tech',
  'features',
  'tests',
  'help',
  'commits',
  'updated',
  'neovim',
  'usedBy',
] as const;
export type Tile = (typeof TILES)[number];

/** Tiles that only one kind of page has: an app has no :help and no Neovim version, a plugin no platforms. */
export const TILE_KINDS: Partial<Record<Tile, PageKind>> = {
  platforms: 'app',
  tech: 'app',
  help: 'plugin',
  neovim: 'plugin',
};

/** The tiles of a page whose profile does not choose them, per kind. */
export const DEFAULT_TILES: Record<Kind, readonly Tile[]> = {
  plugin: ['features', 'help', 'tests', 'usedBy', 'updated'],
  app: ['version', 'platforms', 'tech', 'updated'],
  // No commit count by default: the site leads with what a tool does (a profile can still ask for the tile).
  web: ['updated'],
  mobile: ['platforms', 'tech', 'updated'],
  kit: ['usedBy', 'updated'],
};

/** Blocks of the modern skin that sit side by side in the columns (`m-cols`); the others span the page. */
const COLUMN_BLOCKS: ReadonlySet<Block> = new Set<Block>([
  'open',
  'related',
  'install',
  'docs',
  'variants',
  'commits',
  'combos',
]);

/** How many commits the loader reads per repository, so the most a page can show. */
export const COMMITS_MAX = 12;

/** Which files of docs/ a page lists, and which first. */
export interface DocsSettings {
  /** files of docs/ left out: names, `*` standing for any run of characters */
  exclude: string[];
  /** files of docs/ listed first, in this order (the way in); one the repository lacks is skipped */
  first: string[];
}

/**
 * The docs list of a plugin whose profile has no `docs` section (or that has no profile): the files for
 * contributors and agents left out, the way in first where the plugin has one. Almost every plugin keeps the same
 * four such files and a quickstart.md; a section of its own replaces all of this.
 */
export const PLUGIN_DOCS: DocsSettings = {
  exclude: ['BINDINGS.md', 'CONTRIBUTING.md', 'WORKFLOW.md', 'README.md'],
  first: ['quickstart.md', 'what-you-get.md'],
};

/** A profile after the check: every field present, nothing left to guess. */
export interface Profile {
  /** blocks placed first, in this order */
  order: Block[];
  /** blocks moved to the end, in this order */
  end: Block[];
  /** blocks left out */
  hide: Block[];
  /** blocks made prominent: across the whole page in the modern skin, marked in both */
  highlight: Block[];
  /** the tiles of the tiles block, in this order; null for the default of the kind */
  tiles: Tile[] | null;
  head: {
    /** the status sentence of the README (shown when true, the default) */
    statusNote: boolean;
    /** the `:help` link of a plugin (shown when true, the default) */
    help: boolean;
  };
  commits: {
    /** how many recent commits; null keeps each skin's own number */
    limit: number | null;
    /** only commits of these conventional types (`feat`, `fix`); null for all */
    types: string[] | null;
  };
  /** the list of docs/; null without the section, which leaves a plugin with PLUGIN_DOCS */
  docs: DocsSettings | null;
  /** the diagrams of the block "diagrams", in this order; empty without one */
  diagrams: ProfileDiagram[];
  /** the block "core": which command it shows (null: the first of the main help file); null without the section */
  core: { command: string | null } | null;
  /** the block "excerpt": the heading of the README section it shows; null without one */
  excerpt: { section: string } | null;
  /** the block "related": registry names, in this order; empty without one */
  related: string[];
}

/** One diagram a profile asks for: a Mermaid file of the repository, drawn at build time (src/lib/diagrams.ts). */
export interface ProfileDiagram {
  /** the Mermaid file, relative to the folder of the profile */
  file: string;
  /** the caption */
  title: string;
  /** what the diagram says, in a sentence or two: for a screen reader and for whoever cannot see the picture */
  alt: string;
}

type Raw = Record<string, unknown>;

function isObject(v: unknown): v is Raw {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Checks a parsed profile and returns it with every default applied. Throws
 * on the first problem, naming the file and the field: a profile is written in
 * another repository, and a typo there must fail this build with a message
 * that says where, not ship as a page that silently ignores it.
 */
export function validateProfile(raw: unknown, kind: Kind, file: string): Profile {
  const fail = (field: string, msg: string): never => {
    throw new Error(`${file}: ${field}: ${msg}`);
  };
  if (!isObject(raw)) fail('(top)', 'a profile is a JSON object');
  const r = raw as Raw;
  const known: readonly string[] = PROFILE_FIELDS;
  for (const key of Object.keys(r)) {
    if (!known.includes(key)) fail(key, `unknown field (known: ${known.join(', ')})`);
  }
  // Only the published address: any other string is a typo or an old copy, and an editor
  // pointed at it would check the profile against something else than this build does.
  if (r.$schema !== undefined && r.$schema !== PROFILE_SCHEMA_URL) {
    fail('$schema', `must be "${PROFILE_SCHEMA_URL}" or left out, is ${JSON.stringify(r.$schema)}`);
  }
  if (r.version !== PROFILE_VERSION) {
    fail('version', `must be ${PROFILE_VERSION}, is ${JSON.stringify(r.version ?? null)}`);
  }

  const page = pageKind(kind);
  const blockList = (field: string): Block[] => {
    const v = r[field];
    if (v === undefined) return [];
    if (!Array.isArray(v)) return fail(field, 'a list of block names');
    const out: Block[] = [];
    for (const name of v) {
      if (typeof name !== 'string') return fail(field, `${JSON.stringify(name)} is no block name`);
      const renamed = Object.hasOwn(RENAMED_BLOCKS, name) ? RENAMED_BLOCKS[name] : undefined;
      if (renamed) {
        return fail(
          field,
          `there is no block "${name}"; the README section is the block "${renamed}"`,
        );
      }
      if (!(BLOCKS as readonly string[]).includes(name)) {
        return fail(field, `unknown block "${name}" (known: ${BLOCKS.join(', ')})`);
      }
      const block = name as Block;
      if (!PAGE_BLOCKS[page].includes(block)) {
        return fail(
          field,
          `the page of ${kind === 'app' ? 'an' : 'a'} ${kind} has no block "${name}"`,
        );
      }
      if (out.includes(block)) return fail(field, `block "${name}" is listed twice`);
      out.push(block);
    }
    return out;
  };
  const order = blockList('order');
  const end = blockList('end');
  const hide = blockList('hide');
  const highlight = blockList('highlight');
  for (const b of order) {
    if (end.includes(b)) fail('end', `block "${b}" is in order too; a block has one place`);
  }
  for (const b of hide) {
    for (const [field, list] of [
      ['order', order],
      ['end', end],
      ['highlight', highlight],
    ] as const) {
      if (list.includes(b))
        fail(field, `block "${b}" is hidden (hide); it cannot be placed or highlighted`);
    }
  }

  let tiles: Tile[] | null = null;
  if (r.tiles !== undefined) {
    if (!Array.isArray(r.tiles)) fail('tiles', 'a list of tile names');
    tiles = [];
    for (const name of r.tiles as unknown[]) {
      if (typeof name !== 'string' || !(TILES as readonly string[]).includes(name)) {
        fail('tiles', `unknown tile ${JSON.stringify(name)} (known: ${TILES.join(', ')})`);
      }
      const tile = name as Tile;
      const only = TILE_KINDS[tile];
      if (only && only !== page) {
        fail('tiles', `the page of ${kind === 'app' ? 'an' : 'a'} ${kind} has no tile "${tile}"`);
      }
      if (tiles.includes(tile)) fail('tiles', `tile "${tile}" is listed twice`);
      tiles.push(tile);
    }
    if (tiles.length === 0) fail('tiles', 'an empty list shows no tile; hide the block instead');
    if (hide.includes('tiles')) fail('tiles', 'the block "tiles" is hidden (hide)');
  }

  const section = (field: string): Raw => {
    const v = r[field];
    if (v === undefined) return {};
    if (!isObject(v)) return fail(field, 'an object');
    return v;
  };
  const onlyKeys = (field: string, obj: Raw, keys: readonly string[]): void => {
    for (const key of Object.keys(obj)) {
      if (!keys.includes(key)) fail(`${field}.${key}`, `unknown field (known: ${keys.join(', ')})`);
    }
  };
  const bool = (field: string, v: unknown): boolean => {
    if (v === undefined) return true;
    if (typeof v !== 'boolean') return fail(field, 'true or false');
    return v;
  };
  const stringList = (field: string, v: unknown, re: RegExp, what: string): string[] => {
    if (v === undefined) return [];
    if (!Array.isArray(v)) return fail(field, `a list of ${what}`);
    const out: string[] = [];
    for (const s of v) {
      if (typeof s !== 'string' || !re.test(s))
        return fail(field, `${JSON.stringify(s)} is no ${what}`);
      if (out.includes(s)) return fail(field, `${JSON.stringify(s)} is listed twice`);
      out.push(s);
    }
    return out;
  };

  const head = section('head');
  onlyKeys('head', head, HEAD_FIELDS);
  if (head.help !== undefined && page !== 'plugin') fail('head.help', 'only a plugin has :help');

  const commits = section('commits');
  onlyKeys('commits', commits, COMMITS_FIELDS);
  let limit: number | null = null;
  if (commits.limit !== undefined) {
    const n = commits.limit;
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > COMMITS_MAX) {
      fail('commits.limit', `a whole number from 1 to ${COMMITS_MAX}`);
    }
    limit = n as number;
  }
  let types: string[] | null = null;
  if (commits.types !== undefined) {
    types = stringList(
      'commits.types',
      commits.types,
      COMMIT_TYPE_RE,
      'commit type (feat, fix, …)',
    );
    if (types.length === 0)
      fail('commits.types', 'an empty list would hide every commit; hide the block instead');
  }

  const docsRaw = section('docs');
  onlyKeys('docs', docsRaw, DOCS_FIELDS);
  const exclude = stringList(
    'docs.exclude',
    docsRaw.exclude,
    DOCS_EXCLUDE_RE,
    'file name or pattern',
  );
  const first = stringList('docs.first', docsRaw.first, DOCS_FIRST_RE, 'file name of docs/');
  for (const f of first) {
    if (exclude.some((p) => matchName(p, f)))
      fail('docs.first', `"${f}" is excluded (docs.exclude)`);
  }
  const docs: DocsSettings | null = r.docs === undefined ? null : { exclude, first };

  const diagrams: ProfileDiagram[] = [];
  if (r.diagrams !== undefined) {
    if (!Array.isArray(r.diagrams)) fail('diagrams', 'a list of diagrams ({ file, title, alt })');
    const list = r.diagrams as unknown[];
    if (list.length === 0) fail('diagrams', 'an empty list shows no diagram; leave it out');
    if (list.length > DIAGRAMS_MAX) fail('diagrams', `at most ${DIAGRAMS_MAX} diagrams`);
    if (hide.includes('diagrams')) fail('diagrams', 'the block "diagrams" is hidden (hide)');
    for (const [i, item] of list.entries()) {
      const at = `diagrams[${i}]`;
      if (!isObject(item)) return fail(at, 'an object { file, title, alt }');
      onlyKeys(at, item, DIAGRAM_FIELDS);
      const text = (key: 'file' | 'title' | 'alt', re: RegExp, max: number, what: string) => {
        const v = item[key];
        if (typeof v !== 'string' || [...v].length > max || !re.test(v)) {
          fail(
            `${at}.${key}`,
            `${what}, at most ${max} characters; is ${JSON.stringify(v ?? null)}`,
          );
        }
        return v as string;
      };
      const file = text(
        'file',
        DIAGRAM_FILE_RE,
        DIAGRAM_FILE_MAX,
        'a .mmd file below the folder of the profile (docs/diagrams/flow.mmd)',
      );
      if (diagrams.some((d) => d.file === file)) fail(`${at}.file`, `"${file}" is listed twice`);
      diagrams.push({
        file,
        title: text('title', DIAGRAM_TEXT_RE, DIAGRAM_TITLE_MAX, 'one line of plain text'),
        alt: text('alt', DIAGRAM_TEXT_RE, DIAGRAM_ALT_MAX, 'one line of plain text'),
      });
    }
  }

  // The sections of the blocks that need a setting: each one only where the page has the block, never
  // for a hidden one, and a block that needs its section cannot be placed without it.
  const blockSection = (block: Block): void => {
    if (!PAGE_BLOCKS[page].includes(block)) {
      fail(block, `the page of ${kind === 'app' ? 'an' : 'a'} ${kind} has no block "${block}"`);
    }
    if (hide.includes(block)) fail(block, `the block "${block}" is hidden (hide)`);
  };
  const needsSection = (block: Block, what: string): void => {
    for (const [field, list] of [
      ['order', order],
      ['end', end],
      ['highlight', highlight],
    ] as const) {
      if (list.includes(block)) fail(field, `block "${block}" needs ${what}`);
    }
  };

  let core: Profile['core'] = null;
  if (r.core !== undefined) {
    const c = section('core');
    onlyKeys('core', c, CORE_FIELDS);
    blockSection('core');
    let command: string | null = null;
    if (c.command !== undefined) {
      if (typeof c.command !== 'string' || !COMMAND_TAG_RE.test(c.command)) {
        fail(
          'core.command',
          `the help tag of a command (":Git", ":File-new"), is ${JSON.stringify(c.command)}`,
        );
      }
      command = c.command as string;
    }
    core = { command };
  }

  let excerpt: Profile['excerpt'] = null;
  if (r.excerpt === undefined) {
    needsSection('excerpt', 'the section "excerpt" ({ "section": "<README heading>" })');
  } else {
    const x = section('excerpt');
    onlyKeys('excerpt', x, EXCERPT_FIELDS);
    blockSection('excerpt');
    const s = x.section;
    if (typeof s !== 'string' || [...s].length > EXCERPT_SECTION_MAX || !DIAGRAM_TEXT_RE.test(s)) {
      fail(
        'excerpt.section',
        `the heading of a README section, one line of plain text, at most ${EXCERPT_SECTION_MAX} characters; is ${JSON.stringify(s ?? null)}`,
      );
    }
    excerpt = { section: s as string };
  }

  let related: string[] = [];
  if (r.related === undefined) {
    needsSection('related', 'the list "related" (registry names)');
  } else {
    related = stringList('related', r.related, RELATED_NAME_RE, 'registry name');
    if (related.length === 0) fail('related', 'an empty list shows nothing; leave it out');
    if (related.length > RELATED_MAX) fail('related', `at most ${RELATED_MAX} names`);
    blockSection('related');
  }

  return {
    order,
    end,
    hide,
    highlight,
    tiles,
    head: {
      statusNote: bool('head.statusNote', head.statusNote),
      help: bool('head.help', head.help),
    },
    commits: { limit, types },
    docs,
    diagrams,
    core,
    excerpt,
    related,
  };
}

/**
 * Reads the text of a profile file and checks it. A byte order mark is no
 * part of the JSON (Windows PowerShell 5 writes one with `-Encoding UTF8`),
 * so it is dropped; text that is no JSON fails with the file named.
 */
export function parseProfile(text: string, kind: Kind, file: string): Profile {
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch (e) {
    throw new Error(`${file}: not valid JSON (${(e as Error).message})`);
  }
  return validateProfile(raw, kind, file);
}

/** What the loader read from a repository that a profile is checked against. */
export interface ProfileFacts {
  /** the files of docs/ */
  docs: readonly string[];
  /** the help tags of the commands its vimdoc defines (`:Git`, `:File-new`) */
  commands: readonly string[];
  /** the headings of its README, as plain text */
  headings: readonly string[];
  /** the names of the registry */
  names: readonly string[];
  /** its own name in the registry */
  self: string;
}

/**
 * The checks that need what the loader read from the repository: a file the
 * profile lists first must be one of its docs/, a command, a README heading and
 * a related name must exist, or the profile points at nothing.
 */
export function checkProfileAgainst(profile: Profile, facts: ProfileFacts, file: string): void {
  const fail = (field: string, msg: string): never => {
    throw new Error(`${file}: ${field}: ${msg}`);
  };
  for (const f of profile.docs?.first ?? []) {
    if (!facts.docs.includes(f)) fail('docs.first', `"${f}" is not a file in docs/`);
  }
  for (const block of ['core', 'commands'] as const) {
    // Only a block the profile names: the core it does not name stays off a plugin without commands.
    if (names(profile, block) && facts.commands.length === 0) {
      fail(block, 'the vimdoc (doc/*.txt) defines no command (no *:Name* tag)');
    }
  }
  const command = profile.core?.command;
  if (command && !facts.commands.includes(command)) {
    fail('core.command', `the vimdoc has no command tag *${command}*`);
  }
  const heading = profile.excerpt?.section;
  if (heading !== undefined && !facts.headings.includes(heading)) {
    fail('excerpt.section', `the README has no heading "${heading}"`);
  }
  for (const name of profile.related) {
    if (name === facts.self) fail('related', `"${name}" is this repository itself`);
    if (!facts.names.includes(name)) fail('related', `"${name}" is not in the registry`);
  }
}

/**
 * Whether a profile names a block outright: in order, end or highlight, or by
 * giving its section. A hidden block is not named.
 */
export function names(profile: Profile | null, block: Block): boolean {
  if (!profile || profile.hide.includes(block)) return false;
  if ([profile.order, profile.end, profile.highlight].some((l) => l.includes(block))) return true;
  if (block === 'core') return profile.core !== null;
  if (block === 'excerpt') return profile.excerpt !== null;
  if (block === 'related') return profile.related.length > 0;
  return false;
}

/**
 * Whether a page shows a block as far as the profile goes: a block of
 * ASKED_BLOCKS only when the profile names it, every other block (the core
 * included) unless the profile hides it.
 */
export function asks(profile: Profile | null, block: Block): boolean {
  if (!ASKED_BLOCKS.includes(block)) return !profile?.hide.includes(block);
  return names(profile, block);
}

/** Whether a file name matches a pattern of docs.exclude: the name itself, `*` for any run of characters. */
export function matchName(pattern: string, name: string): boolean {
  // A walk with one step back to the last star, not a RegExp: `.*` per star
  // backtracks exponentially (a 22-character pattern of stars took 90 s), and
  // the pattern comes from another repository.
  let p = 0;
  let n = 0;
  let star = -1;
  let mark = 0;
  while (n < name.length) {
    if (p < pattern.length && pattern[p] === '*') {
      star = p++;
      mark = n;
    } else if (p < pattern.length && pattern[p] === name[n]) {
      p++;
      n++;
    } else if (star >= 0) {
      p = star + 1;
      n = ++mark;
    } else {
      return false;
    }
  }
  while (pattern[p] === '*') p++;
  return p === pattern.length;
}

/**
 * The docs/ files a page lists: without the excluded ones, the way in first. The settings are the profile's
 * `docs` section; without one a plugin takes PLUGIN_DOCS and every other kind lists all its files.
 */
export function shownDocs(docs: readonly string[], profile: Profile | null, kind: Kind): string[] {
  const settings = profile?.docs ?? (pageKind(kind) === 'plugin' ? PLUGIN_DOCS : null);
  if (!settings) return [...docs];
  const kept = docs.filter((f) => !settings.exclude.some((p) => matchName(p, f)));
  const first = settings.first.filter((f) => kept.includes(f));
  return [...first, ...kept.filter((f) => !first.includes(f))];
}

/** The recent commits a page lists: of the profile's types and at most its number, else the skin's own number (all when undefined). */
export function shownCommits<T extends { type: string | null }>(
  commits: readonly T[],
  profile: Profile | null,
  skinLimit: number | undefined,
): T[] {
  const types = profile?.commits.types;
  const kept = types
    ? commits.filter((c) => c.type !== null && types.includes(c.type))
    : [...commits];
  const limit = profile?.commits.limit ?? skinLimit;
  return limit === undefined ? kept : kept.slice(0, limit);
}

/** Whether the page shows a part of its head. */
export function showsHead(profile: Profile | null, part: keyof Profile['head']): boolean {
  return profile ? profile.head[part] : true;
}

/** Whether the TUI skin shows the banner above the title (the modern skin places it as a block). */
export function showsTuiBanner(profile: Profile | null): boolean {
  return !profile?.hide.includes('banner');
}

/**
 * One piece of the page: a block across the whole width, or (modern skin) a
 * row of blocks side by side in `m-cols`. A highlighted block stands alone.
 */
export interface Segment {
  cols: boolean;
  blocks: Block[];
  highlight: boolean;
}

/**
 * The blocks of a page in the order they are shown, grouped as the skin lays
 * them out. `present` names the blocks that have something to show on this
 * page (a plugin without demos has no demo block); the others are left out
 * here, so an empty block never opens an empty row.
 *
 * Without a profile this is today's fixed order. With one: the blocks of
 * `order` first, in that order; then every other block in the skin's own
 * order; then the blocks of `end`; the hidden ones left out. Both skins follow
 * the profile; a block a skin does not have (the banner of the TUI skin is its
 * title art above the page, not a block) is skipped there.
 */
export function pageBlocks(
  profile: Profile | null,
  kind: Kind,
  skin: 'modern' | 'tui',
  present: ReadonlySet<Block>,
): Segment[] {
  const base = DEFAULT_ORDER[skin][pageKind(kind)].filter(
    (b) => present.has(b) && asks(profile, b),
  );
  let seq: Block[] = base;
  if (profile) {
    const first = profile.order.filter((b) => base.includes(b));
    const last = profile.end.filter((b) => base.includes(b));
    const rest = base.filter((b) => !first.includes(b) && !last.includes(b));
    seq = [...first, ...rest, ...last].filter((b) => !profile.hide.includes(b));
  }
  const highlighted = (b: Block): boolean => profile?.highlight.includes(b) ?? false;
  const out: Segment[] = [];
  for (const b of seq) {
    const hl = highlighted(b);
    if (skin === 'modern' && COLUMN_BLOCKS.has(b)) {
      const prev = out[out.length - 1];
      if (!hl && prev?.cols && !prev.highlight) prev.blocks.push(b);
      else out.push({ cols: true, blocks: [b], highlight: hl });
    } else {
      out.push({ cols: false, blocks: [b], highlight: hl });
    }
  }
  return out;
}
