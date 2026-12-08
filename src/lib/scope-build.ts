// The presences as the pages build them: from the entries that were read at
// build time, checked once against the addresses the site already has. The
// rules are in src/lib/scopes.ts (tested under plain `node --test`); this
// file only gathers what they need from the build.

import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { ARTS, BUILD_NAMES, type Scope, scopeClashes, takenBy } from './scopes';

/**
 * Every presence of this build. Throws when one would cover an address the
 * site already has (a page of src/pages/, a file or folder of public/), so a
 * family named like an area never ships as a page that hides another one.
 */
export async function buildScopes(): Promise<Scope[]> {
  const scopes = [...ARTS];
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
