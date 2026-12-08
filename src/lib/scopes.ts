// The presences of the site: a part of the workshop with a start page of its
// own under /wkd/<id>/, on which nothing of the rest is seen but a way back
// to all projects. One per art (native, desktop, mobile, web, nvim) and one
// per family with at least two entries. Which entry belongs where is read
// from the registry, nothing is listed twice. Free of Astro and of other
// project imports but the types, so test/scopes.test.ts runs it under plain
// `node --test`.

import type { Kind } from './registry';

/** The fields of an entry this module looks at; a page passes its own richer type through. */
export interface ScopeItem {
  slug: string;
  name: string;
  kind: Kind;
  category: string;
  family: string | null;
}

export type ScopeKind = 'art' | 'family';

export interface Scope {
  /** the address below the base, and the value of the search filter `scope` */
  id: string;
  kind: ScopeKind;
  /** the heading of its start page, and the label of its link */
  title: string;
  /** one sentence under the heading */
  lede: string;
  /** for a family: the family of the registry; null for an art */
  family: string | null;
}

/**
 * The arts, in the order of the links between them. `native` is `desktop` and
 * `mobile` together; appkit and lib.nvim are the foundation of their art, in a
 * section of their own at the end (Stefan, 2026-12-08). A web variant is only
 * under `web`: every entry has exactly one kind, the families show the links
 * across.
 */
export const ARTS: readonly Scope[] = [
  {
    id: 'native',
    kind: 'art',
    title: 'Native apps',
    lede: 'Programs of their own, for the desktop and for the phone.',
    family: null,
  },
  {
    id: 'desktop',
    kind: 'art',
    title: 'Desktop apps',
    lede: 'Native programs for the desktop: tools that stand on their own, and companions that give a plugin a window.',
    family: null,
  },
  {
    id: 'mobile',
    kind: 'art',
    title: 'Phone apps',
    lede: 'The workshop on the phone: clients of the hubs on the PC, on the way.',
    family: null,
  },
  {
    id: 'web',
    kind: 'art',
    title: 'Web variants',
    lede: 'Apps of the workshop as a page in the browser, without installing anything.',
    family: null,
  },
  {
    id: 'nvim',
    kind: 'art',
    title: 'Neovim plugins',
    lede: 'One command, one concern, and one tested foundation under all of them.',
    family: null,
  },
];

/**
 * Arts whose start page is a page of its own that was there before the
 * presences (`/wkd/nvim/`): the address stays, the page is built from its own
 * file, not from the page of the presences.
 */
export const OWN_PAGE: ReadonlySet<string> = new Set(['nvim']);

/** The kinds that make up an art, and the ones in its foundation section. */
const ART_KINDS: Record<string, { main: readonly Kind[]; foundation: readonly Kind[] }> = {
  native: { main: ['app', 'mobile'], foundation: ['kit'] },
  desktop: { main: ['app'], foundation: ['kit'] },
  mobile: { main: ['mobile'], foundation: [] },
  web: { main: ['web'], foundation: [] },
  nvim: { main: ['plugin'], foundation: [] },
};

/** The plugin category that makes a plugin the foundation of the others (lib.nvim). */
export const FOUNDATION_CATEGORY = 'foundation';

/** What a family's presence says of itself; the name is the family's, from the registry. */
function familyScope(family: string): Scope {
  return {
    id: family,
    kind: 'family',
    title: family,
    lede: `Every form of ${family}: the plugin, the apps, the web and phone variants.`,
    family,
  };
}

/**
 * The presences of the families: one per family with at least two entries,
 * in the order the registry names them first. A family of one would be the
 * page of its only entry again.
 */
export function familyScopes(items: readonly ScopeItem[]): Scope[] {
  const count = new Map<string, number>();
  for (const i of items) if (i.family) count.set(i.family, (count.get(i.family) ?? 0) + 1);
  return [...count].filter(([, n]) => n >= 2).map(([f]) => familyScope(f));
}

/** Every presence: the arts, then the families. */
export function allScopes(items: readonly ScopeItem[]): Scope[] {
  return [...ARTS, ...familyScopes(items)];
}

const byName = <T extends ScopeItem>(a: T, b: T): number => a.name.localeCompare(b.name);

/** Whether an entry belongs to the main part of an art (and not to its foundation). */
function inArt(item: ScopeItem, art: string): 'main' | 'foundation' | null {
  const kinds = ART_KINDS[art];
  if (!kinds) return null;
  if (item.kind === 'plugin' && art === 'nvim') {
    return item.category === FOUNDATION_CATEGORY ? 'foundation' : 'main';
  }
  if (kinds.main.includes(item.kind)) return 'main';
  if (kinds.foundation.includes(item.kind)) return 'foundation';
  return null;
}

/**
 * The entries of a presence, each part sorted by name: what it is about, and
 * the foundation it stands on (shown at the end). A family has no foundation
 * part: its page groups its members by kind.
 */
export function scopeMembers<T extends ScopeItem>(
  items: readonly T[],
  scope: Scope,
): { main: T[]; foundation: T[] } {
  if (scope.kind === 'family') {
    return { main: items.filter((i) => i.family === scope.family).sort(byName), foundation: [] };
  }
  return {
    main: items.filter((i) => inArt(i, scope.id) === 'main').sort(byName),
    foundation: items.filter((i) => inArt(i, scope.id) === 'foundation').sort(byName),
  };
}

/** Every entry of a presence, the foundation included. */
export function inScope<T extends ScopeItem>(items: readonly T[], scope: Scope): T[] {
  const { main, foundation } = scopeMembers(items, scope);
  return [...main, ...foundation];
}

/** The ids of the presences an entry belongs to: the values of its search filter `scope`. */
export function scopesOf(item: ScopeItem, scopes: readonly Scope[]): string[] {
  return scopes
    .filter((s) => (s.kind === 'family' ? item.family === s.family : inArt(item, s.id) !== null))
    .map((s) => s.id);
}

/** A link of the navigation inside a presence: a site-relative page and its label. */
export interface ScopeLink {
  page: string;
  label: string;
}

/**
 * The navigation of a presence: its start page, the pages that belong to it
 * alone (the stack of the plugins) and its activity. Everything else of the site is one
 * button away ("All projects"), never a link of this list.
 */
export function scopeLinks(scope: Scope): ScopeLink[] {
  const links: ScopeLink[] = [
    { page: scope.id, label: scope.kind === 'art' ? scope.title : 'Overview' },
  ];
  if (scope.id === 'nvim') links.push({ page: 'nvim/stack', label: 'Stack' });
  links.push({ page: `${scope.id}/activity`, label: 'Activity' });
  return links;
}

/** The presence with this id, or null. */
export function scopeById(scopes: readonly Scope[], id: string): Scope | null {
  return scopes.find((s) => s.id === id) ?? null;
}

/** The order of the kinds on the page of a family, and the heading of each group. */
export const KIND_GROUPS: readonly { kind: Kind; title: string }[] = [
  { kind: 'plugin', title: 'Neovim plugin' },
  { kind: 'app', title: 'Desktop app' },
  { kind: 'web', title: 'Web' },
  { kind: 'mobile', title: 'Phone' },
  { kind: 'kit', title: 'Foundation' },
];

/** The members of a presence by kind, in the order of KIND_GROUPS; a kind without a member is left out. */
export function byKind<T extends ScopeItem>(
  members: readonly T[],
): { kind: Kind; title: string; items: T[] }[] {
  return KIND_GROUPS.map((g) => ({ ...g, items: members.filter((m) => m.kind === g.kind) })).filter(
    (g) => g.items.length > 0,
  );
}

/**
 * The sections of the start page of a presence, in page order: an art lists
 * its entries and then its foundation; a family its members grouped by kind.
 * A section without an entry is left out.
 */
export function scopeSections<T extends ScopeItem>(
  items: readonly T[],
  scope: Scope,
): { id: string; title: string; items: T[] }[] {
  const { main, foundation } = scopeMembers(items, scope);
  if (scope.kind === 'family') {
    return byKind(main).map((g) => ({ id: g.kind, title: g.title, items: g.items }));
  }
  return [
    { id: 'main', title: scope.title, items: main },
    { id: 'foundation', title: 'Foundation', items: foundation },
  ].filter((s) => s.items.length > 0);
}

/**
 * What stops the presences from being built, as a list of problems (empty
 * when all is well): a presence whose name is already taken by an address of
 * the site (`apps`, `p`, `play`, `activity`, `tui`, a folder of public/ …)
 * would cover it, and two presences of one name would cover each other. An
 * art with a page of its own (OWN_PAGE) is that address and no clash.
 */
export function scopeClashes(scopes: readonly Scope[], taken: Iterable<string>): string[] {
  const used = new Set(taken);
  const problems: string[] = [];
  const seen = new Map<string, Scope>();
  for (const s of scopes) {
    const before = seen.get(s.id);
    if (before) {
      problems.push(
        `the ${s.kind} "${s.id}" has the name of the ${before.kind} "${before.id}": both would be /${s.id}/`,
      );
      continue;
    }
    seen.set(s.id, s);
    if (used.has(s.id) && !(s.kind === 'art' && OWN_PAGE.has(s.id))) {
      problems.push(
        `the ${s.kind} "${s.id}" would cover the address /${s.id}/ that the site already has`,
      );
    }
  }
  return problems;
}

/** Names the build itself writes at the top of the output, besides the pages and public/. */
export const BUILD_NAMES: readonly string[] = ['_astro', 'pagefind', 'tui', '404.html'];

/**
 * The first segment of the address a file under src/pages/ serves, or null
 * for a dynamic segment (`[scope]`, `[id]`): `play.astro` is `play`,
 * `apps/[id].astro` is `apps`, `index.astro` is none.
 */
export function takenBy(file: string): string | null {
  const rel = file.replace(/\\/g, '/').replace(/^.*?(?:^|\/)pages\//, '');
  const first = rel.split('/')[0] ?? '';
  const name = first.replace(/\.astro$/, '');
  if (!name || name === 'index' || name.startsWith('[')) return null;
  return name;
}

/** A commit as the lists show it: the entry it belongs to and its id. */
export interface ScopeCommit {
  sha: string;
  plugin: string;
}

/**
 * A list of commits without a commit twice. An entry that lives in a folder
 * of another repository (testing mobil in testing-desktop) shares its commits
 * with that repository; a list over both names such a commit once, under the
 * entry of the folder, which says more. `inFolder` holds the slugs of those
 * entries. The order of the list is kept.
 */
export function distinctCommits<T extends ScopeCommit>(
  commits: readonly T[],
  inFolder: ReadonlySet<string>,
): T[] {
  const winner = new Map<string, T>();
  for (const c of commits) {
    const had = winner.get(c.sha);
    if (!had || (!inFolder.has(had.plugin) && inFolder.has(c.plugin))) winner.set(c.sha, c);
  }
  return commits.filter((c) => winner.get(c.sha) === c);
}
