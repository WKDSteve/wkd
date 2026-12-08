// The presences as the pages build them: from the entries that were read at
// build time, checked once against the addresses the site already has. The
// rules are in src/lib/scopes.ts (tested under plain `node --test`); this
// file only gathers what they need from the build.

import { type CollectionEntry, getCollection } from 'astro:content';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { distinctEntries } from './entries';
import { byDateDesc } from './format';
import {
  allScopes,
  BUILD_NAMES,
  inScope,
  type Scope,
  type ScopeItem,
  scopeClashes,
  takenBy,
} from './scopes';

/**
 * Every presence of this build. Throws when one would cover an address the
 * site already has (a page of src/pages/, a file or folder of public/), so a
 * family named like an area never ships as a page that hides another one.
 */
export function buildScopes(): Promise<Scope[]> {
  // Once per build: every repository page asks for them (its search filters).
  built ??= check();
  return built;
}

let built: Promise<Scope[]> | null = null;

async function check(): Promise<Scope[]> {
  // The arts, and a presence per family that has two entries in this build
  // (an entry without a checkout has no page, so it counts for no family).
  const scopes = allScopes((await getCollection('plugins')).map((e) => e.data));
  const pages = Object.keys(import.meta.glob('../pages/**/*.astro'))
    .map(takenBy)
    .filter((n): n is string => n !== null);
  const taken = [...pages, ...readdirSync(resolve('public')), ...BUILD_NAMES];
  const problems = scopeClashes(scopes, taken);
  if (problems.length > 0) {
    throw new Error(`presences: ${problems.join('; ')} -- rename the family in the registry`);
  }
  return scopes;
}

/**
 * The recent commits of the entries of a presence, newest first, each once:
 * its activity page, its ticker and its list of recent commits.
 */
export async function scopeActivity(
  items: readonly ScopeItem[],
  scope: Scope,
): Promise<CollectionEntry<'activity'>[]> {
  const slugs = new Set(inScope(items, scope).map((i) => i.slug));
  const all = (await getCollection('activity')).filter((c) => slugs.has(c.data.plugin));
  return distinctEntries(all.sort(byDateDesc));
}
