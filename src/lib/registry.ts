// The shape of src/data/registry.json and the rules it must keep. Free of
// Astro and of other project imports on purpose: the loader validates the
// real file with this at build time, and test/registry.test.ts runs the same
// code under plain `node --test`.

/**
 * What an entry is: a Neovim plugin, a native desktop app, the web variant of
 * an app, an app for the phone, or a shared foundation.
 */
export const KINDS = ['plugin', 'app', 'web', 'mobile', 'kit'] as const;
export type Kind = (typeof KINDS)[number];

/** Where an app runs: the desktop systems for an app, the phone systems for a phone app. */
export const DESKTOP_PLATFORMS = ['windows', 'linux', 'macos'] as const;
export const PHONE_PLATFORMS = ['android', 'ios'] as const;
export const PLATFORMS = [...DESKTOP_PLATFORMS, ...PHONE_PLATFORMS] as const;
export type Platform = (typeof PLATFORMS)[number];

/**
 * Where an app stands, which decides the section of the apps page it is in:
 * something to show, a companion of a plugin, or still in the making. Stated
 * per app in the registry, never derived from a status word.
 */
export const STAGES = ['showcase', 'companion', 'building'] as const;
export type Stage = (typeof STAGES)[number];

/** One entry as written in the file; everything but `name` may be absent. */
export interface RawEntry {
  name: string;
  kind?: string;
  category?: string;
  family?: string;
  variantOf?: string;
  platforms?: string[];
  stage?: string;
  /** the entry whose repository holds this one, in a folder of its own (`dir`) */
  in?: string;
  /** that folder, relative to the root of the repository */
  dir?: string;
  /** the text the site reads for it, relative to the root of the repository; `<dir>/README.md` by default */
  readme?: string;
}

export interface RawRegistry {
  owner: string;
  /** categories of the plugins */
  categories: Record<string, string>;
  /** categories of the apps, kept apart from the plugins' */
  appCategories?: Record<string, string>;
  plugins: RawEntry[];
}

/** One entry after validation: every field decided, nothing left to guess downstream. */
export interface Entry {
  name: string;
  slug: string;
  kind: Kind;
  category: string;
  family: string | null;
  /** slug of the app this entry is the web variant of */
  variantOf: string | null;
  platforms: Platform[];
  /** for an app; null for everything else */
  stage: Stage | null;
  /** the repository (its checkout folder) the entry is read from: its own name, or the one `in` names */
  repo: string;
  /** the folder of the entry inside that repository; null for an entry that is a repository of its own */
  dir: string | null;
  /** where its README is, relative to the repository; null for `README.md` at the root of a repository of its own */
  readme: string | null;
}

export function slugOf(name: string): string {
  return name.replace(/\.nvim$/, '');
}

const FAMILY = /^[a-z][a-z0-9-]*$/;

function isKind(v: string): v is Kind {
  return (KINDS as readonly string[]).includes(v);
}

function isPlatform(v: string): v is Platform {
  return (PLATFORMS as readonly string[]).includes(v);
}

const isPhone = (p: Platform): boolean => (PHONE_PLATFORMS as readonly string[]).includes(p);

/**
 * A path inside a repository: segments of letters, digits, `.`, `_` and `-`,
 * none of them `.` or `..`, no leading slash, no backslash. It becomes a path
 * on the machine that builds, so nothing may lead out of the checkout.
 */
export function isRepoPath(p: unknown): p is string {
  if (typeof p !== 'string' || p === '') return false;
  return p.split('/').every((seg) => /^[\w.-]+$/.test(seg) && seg !== '.' && seg !== '..');
}

/**
 * Checks the whole file and returns its entries with every default applied.
 * Throws on the first problem, naming the entry: a typo in the one
 * hand-maintained list must fail the build, not ship as a missing page or a
 * link into nothing.
 *
 * - `kind` defaults to `plugin`; any other word than the five known ones is an error.
 * - A plugin's category comes from `categories`, an app's (and a phone app's)
 *   from `appCategories`; a kit may use either. A web variant names its app in
 *   `variantOf` and takes that app's category unless it states its own; a
 *   phone app may name one the same way.
 * - `variantOf` is only for `web` (where it is required) and `mobile`, and
 *   must name an entry of kind `app`.
 * - `family` ties a plugin, its app and its web and phone variants together.
 * - An app runs on desktop platforms, a phone app on phone platforms.
 * - `in` and `dir` place an entry in a folder of another entry's repository
 *   (the phone app inside the repository of its desktop app); `readme` names
 *   the file its text comes from. Nothing of it is copied into this site.
 */
export function validateRegistry(reg: RawRegistry): Entry[] {
  const pluginCats = new Set(Object.keys(reg.categories));
  const appCats = new Set(Object.keys(reg.appCategories ?? {}));
  for (const id of appCats) {
    if (pluginCats.has(id)) {
      throw new Error(`registry: category "${id}" is in both categories and appCategories`);
    }
  }

  const byName = new Map<string, RawEntry>();
  const slugs = new Set<string>();
  for (const e of reg.plugins) {
    // A name becomes a directory, a URL segment and a file name (the icon):
    // it starts with a letter or digit, so "." and ".." are no names.
    if (typeof e.name !== 'string' || !/^[A-Za-z0-9][\w.-]*$/.test(e.name)) {
      throw new Error(`registry: "${String(e.name)}" is not a repository name`);
    }
    const slug = slugOf(e.name);
    if (byName.has(e.name) || slugs.has(slug)) {
      throw new Error(`registry: ${e.name} is listed twice (or shares its slug "${slug}")`);
    }
    byName.set(e.name, e);
    slugs.add(slug);
  }

  const kindOf = (e: RawEntry): Kind => {
    const kind = e.kind ?? 'plugin';
    if (!isKind(kind)) {
      throw new Error(`registry: ${e.name} has unknown kind "${kind}" (${KINDS.join(', ')})`);
    }
    return kind;
  };

  const categoryOf = (e: RawEntry, kind: Kind): string => {
    const allowed =
      kind === 'plugin'
        ? pluginCats
        : kind === 'kit'
          ? new Set([...pluginCats, ...appCats])
          : appCats;
    if (e.category === undefined) {
      throw new Error(`registry: ${e.name} (${kind}) has no category`);
    }
    if (!allowed.has(e.category)) {
      const where =
        kind === 'plugin' ? 'categories' : kind === 'kit' ? 'either list' : 'appCategories';
      throw new Error(
        `registry: ${e.name} (${kind}) has category "${e.category}", not in ${where}`,
      );
    }
    return e.category;
  };

  return reg.plugins.map((e): Entry => {
    const kind = kindOf(e);

    let variantOf: string | null = null;
    let target: RawEntry | undefined;
    if (e.variantOf !== undefined) {
      if (kind !== 'web' && kind !== 'mobile') {
        throw new Error(`registry: ${e.name} has variantOf but is not of kind "web" or "mobile"`);
      }
      target = byName.get(e.variantOf);
      if (!target || target === e || kindOf(target) !== 'app') {
        throw new Error(
          `registry: ${e.name} is a variant of "${e.variantOf}", which is no app here`,
        );
      }
      variantOf = slugOf(target.name);
    } else if (kind === 'web') {
      throw new Error(`registry: ${e.name} (web) does not say which app it is a variant of`);
    }

    const category =
      (kind === 'web' || kind === 'mobile') && e.category === undefined && target
        ? categoryOf(target, 'app')
        : categoryOf(e, kind);

    if (e.family !== undefined && !FAMILY.test(e.family)) {
      throw new Error(`registry: ${e.name} has family "${e.family}" (lower case, digits, hyphen)`);
    }

    const platforms: Platform[] = [];
    for (const p of e.platforms ?? []) {
      if (!isPlatform(p)) {
        throw new Error(
          `registry: ${e.name} has unknown platform "${p}" (${PLATFORMS.join(', ')})`,
        );
      }
      if (!platforms.includes(p)) platforms.push(p);
    }
    if (platforms.length > 0 && kind === 'plugin') {
      throw new Error(`registry: ${e.name} is a plugin, platforms are for apps`);
    }
    for (const p of platforms) {
      if (kind === 'mobile' && !isPhone(p)) {
        throw new Error(`registry: ${e.name} is a phone app, "${p}" is no phone platform`);
      }
      if (kind !== 'mobile' && isPhone(p)) {
        throw new Error(`registry: ${e.name} (${kind}) runs on "${p}", which is for phone apps`);
      }
    }

    let repo = e.name;
    let dir: string | null = null;
    if (e.in !== undefined || e.dir !== undefined) {
      const host = e.in === undefined ? undefined : byName.get(e.in);
      if (!host || host === e || host.in !== undefined) {
        throw new Error(
          `registry: ${e.name} is in "${e.in ?? ''}", which is no repository of its own here`,
        );
      }
      if (!isRepoPath(e.dir)) {
        throw new Error(
          `registry: ${e.name} is in ${host.name} but names no folder there (dir "${String(e.dir ?? '')}")`,
        );
      }
      repo = host.name;
      dir = e.dir;
    }
    if (e.readme !== undefined && !isRepoPath(e.readme)) {
      throw new Error(
        `registry: ${e.name} has readme "${String(e.readme)}", no path in its repository`,
      );
    }
    const readme = e.readme ?? (dir === null ? null : `${dir}/README.md`);

    let stage: Stage | null = null;
    if (kind === 'app') {
      if (e.stage === undefined || !(STAGES as readonly string[]).includes(e.stage)) {
        throw new Error(
          `registry: ${e.name} (app) needs a stage: ${STAGES.join(', ')}; has "${e.stage ?? ''}"`,
        );
      }
      stage = e.stage as Stage;
    } else if (e.stage !== undefined) {
      throw new Error(`registry: ${e.name} has a stage but is no app`);
    }

    return {
      name: e.name,
      slug: slugOf(e.name),
      kind,
      category,
      family: e.family ?? null,
      variantOf,
      platforms,
      stage,
      repo,
      dir,
      readme,
    };
  });
}

/** The other members of an entry's family, in registry order; empty without a family. */
export function familyOf(entries: readonly Entry[], entry: Entry): Entry[] {
  if (!entry.family) return [];
  return entries.filter((e) => e.family === entry.family && e.slug !== entry.slug);
}
