// The checked registry, once per build, for the components that need to know
// what an entry is (a plugin or an app) from its slug alone, e.g. a commit.

import registry from '../data/registry.json';
import { areaOfKind, type EntryArea } from './areas';
import { entryPage } from './nav';
import { type RawRegistry, validateRegistry } from './registry';
import { distinctCommits, type ScopeCommit } from './scopes';

export const ENTRIES = validateRegistry(registry as RawRegistry);
const KIND_BY_SLUG = new Map(ENTRIES.map((e) => [e.slug, e.kind] as const));
/** The entries that live in a folder of another repository and share its commits. */
const IN_FOLDER: ReadonlySet<string> = new Set(
  ENTRIES.filter((e) => e.dir !== null).map((e) => e.slug),
);

/** A list of commits over several entries with no commit twice (see distinctCommits). */
export function distinct<T extends ScopeCommit>(commits: readonly T[]): T[] {
  return distinctCommits(commits, IN_FOLDER);
}

/** The same for the entries of the activity collection, which carry the commit in `data`. */
export function distinctEntries<T extends { data: ScopeCommit }>(list: readonly T[]): T[] {
  const kept = new Set(distinct(list.map((c) => c.data)));
  return list.filter((c) => kept.has(c.data));
}

export { AREA_MARKS, type EntryArea } from './areas';

/** The area of the entry with this slug; a slug the registry does not know is taken for a plugin. */
export function areaOfSlug(slug: string): EntryArea {
  return areaOfKind(KIND_BY_SLUG.get(slug) ?? 'plugin');
}

/** The site-relative page of the entry with this slug; a slug the registry does not know is taken for a plugin. */
export function pageOfSlug(slug: string): string {
  return entryPage({ kind: KIND_BY_SLUG.get(slug) ?? 'plugin', slug });
}
