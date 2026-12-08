// The tiles at the top of a repository page: a few figures and facts, each read
// from the repository by the loader (src/loaders/repos.ts), chosen and ordered
// by the page profile (src/lib/profile.ts) or the default of the kind. Nothing
// here is written by hand. Free of Astro on purpose, so test/tiles.test.ts runs
// it under plain `node --test`.

import { platformLabel } from './apps.ts';
import { formatCount, formatDay } from './intl.ts';
import { DEFAULT_TILES, type Profile, type Tile } from './profile.ts';
import type { Kind, Platform } from './registry';

/** The fields of an entry the tiles look at; a page passes its own richer type through. */
export interface TileItem {
  name: string;
  slug: string;
  kind: Kind;
  platforms: readonly Platform[];
  tech: readonly string[];
  release: { tag: string } | null;
  featureCount: number;
  testFiles: number;
  helpTagCount: number;
  commitCount: number;
  lastCommit: string | null;
  nvimMin: string | null;
  /** slugs this entry require()s from its Lua code */
  uses: readonly string[];
  connections: { uses: readonly { name: string }[]; usedBy: readonly { name: string }[] } | null;
}

export interface TileFact {
  tile: Tile;
  label: string;
  value: string;
  /** the machine-readable date of `updated`, for a <time> */
  datetime?: string;
}

/**
 * The other entries of the registry that build on this one: the ones whose
 * Lua code loads it, the ones whose Connections block names it under what
 * they use, and the ones its own Connections block names as its users. Each
 * counts once; only entries of the registry count.
 */
export function usedBy(items: readonly TileItem[], self: TileItem): number {
  const names = new Set(items.map((i) => i.name));
  const users = new Set<string>();
  for (const i of items) {
    if (i.slug === self.slug) continue;
    if (i.uses.includes(self.slug)) users.add(i.name);
    if (i.connections?.uses.some((u) => u.name === self.name)) users.add(i.name);
  }
  for (const u of self.connections?.usedBy ?? []) {
    if (u.name !== self.name && names.has(u.name)) users.add(u.name);
  }
  return users.size;
}

/** A count for a tile, or null when there is nothing to count. */
const count = (n: number): string | null => (n > 0 ? formatCount(n) : null);

/**
 * The tiles of a page, in the order of the profile or the default of the
 * kind. A tile without a value on this repository (no version tag, no tests
 * under TESTS/) is left out.
 */
export function pageTiles(
  self: TileItem,
  items: readonly TileItem[],
  profile: Profile | null,
): TileFact[] {
  const chosen = profile?.tiles ?? DEFAULT_TILES[self.kind];
  const out: TileFact[] = [];
  for (const tile of chosen) {
    const fact = tileFact(tile, self, items);
    if (fact) out.push(fact);
  }
  return out;
}

function tileFact(tile: Tile, self: TileItem, items: readonly TileItem[]): TileFact | null {
  const make = (label: string, value: string | null): TileFact | null =>
    value === null || value === '' ? null : { tile, label, value };
  switch (tile) {
    case 'version':
      return make('version', self.release?.tag ?? null);
    case 'platforms':
      return make('runs on', self.platforms.map(platformLabel).join(' · '));
    case 'tech':
      return make('built with', self.tech.join(' · '));
    case 'features':
      return make('features', count(self.featureCount));
    case 'tests':
      return make('test files', count(self.testFiles));
    case 'help':
      return make('help topics', count(self.helpTagCount));
    case 'commits':
      return make('commits', count(self.commitCount));
    case 'updated': {
      if (!self.lastCommit) return null;
      return {
        tile,
        label: 'last change',
        value: formatDay(self.lastCommit),
        datetime: self.lastCommit,
      };
    }
    case 'neovim':
      return make('Neovim', self.nvimMin ? `${self.nvimMin}+` : null);
    case 'usedBy': {
      const n = usedBy(items, self);
      return make(n === 1 ? 'repository builds on it' : 'repositories build on it', count(n));
    }
  }
}
