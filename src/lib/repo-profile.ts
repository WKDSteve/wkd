// What the build reads from a repository checkout for its page profile: the folder of the entry, its README, the
// files of docs/, its help files and the commands they define, and the profile itself (`.wkd.json`), checked by
// validateProfile() and against those facts. The content loader (src/loaders/repos.ts) and the profile check
// (scripts/profile-check.ts) both call these functions, so the check sees a repository the way the build does.
// Free of Astro imports, so `pnpm test` and plain `node` run it.

import { existsSync, lstatSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pluginCommands, type VimCommand } from './commands.ts';
import { readmeHeadings } from './excerpt.ts';
import {
  checkProfileAgainst,
  PROFILE_FILE,
  PROFILE_MAX_BYTES,
  type Profile,
  type ProfileFacts,
  parseProfile,
} from './profile.ts';
import type { Entry } from './registry.ts';

/** A help file of a plugin (`doc/*.txt`), as the loader keeps it. */
export interface HelpFile {
  /** the file name without `.txt` */
  file: string;
  /** the description of its first line, or the file name */
  title: string;
  /** the primary help file: the one named after the plugin, else the first */
  main: boolean;
  text: string;
}

/** What the build reads from a checkout before the profile. */
export interface RepoBasics {
  /** the folder of the entry: the checkout, or the folder of another repository the registry names (`dir`) */
  dir: string;
  /** the README the site reads for it ('' without one) */
  readme: string;
  /** the Markdown files of docs/, sorted */
  docs: string[];
  /** the help files of doc/, sorted by name */
  help: HelpFile[];
  /** the commands those help files define, the main file first */
  commands: VimCommand[];
}

/** The folder of an entry inside its checkout `repoDir`. */
export function entryDir(repoDir: string, entry: Entry): string {
  return entry.dir === null ? repoDir : join(repoDir, ...entry.dir.split('/'));
}

/** First line of a help file: `*name.txt*  Description  *tag*` -> description. */
export function helpTitle(text: string, fallback: string): string {
  const first = text.split(/\r?\n/, 1)[0] ?? '';
  const t = first
    .replace(/\*[^\s*]+\*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return t || fallback;
}

/**
 * Reads README, docs/ and doc/*.txt of an entry from its checkout. An entry in a folder of another repository
 * (`in`/`dir` in the registry) is read from that folder; its README from the repository around it.
 */
export function readRepoBasics(repoDir: string, entry: Entry): RepoBasics {
  const dir = entryDir(repoDir, entry);
  const readmePath = join(repoDir, ...(entry.readme ?? 'README.md').split('/'));
  const readme = existsSync(readmePath) ? readFileSync(readmePath, 'utf8') : '';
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
  // The primary help file is the one named after the plugin (cascade.txt, lib.nvim.txt); otherwise the first one.
  const mainFile =
    txtFiles.find((f) => f === `${entry.slug}.txt` || f === `${entry.name}.txt`) ?? txtFiles[0];
  const help: HelpFile[] = txtFiles.map((f) => {
    const text = readFileSync(join(docDir, f), 'utf8').replace(/\r\n/g, '\n');
    const file = f.replace(/\.txt$/, '');
    return { file, title: helpTitle(text, file), main: f === mainFile, text };
  });
  return { dir, readme, docs, help, commands: pluginCommands(help) };
}

/**
 * The page profile of an entry: `.wkd.json` in its folder, checked by validateProfile() and against what was read
 * from the repository. Absent, null: the page stays as it is. A profile that is there but wrong throws with the file
 * and the field. Only a regular file is read (a symlink could point anywhere on the machine that builds), and only a
 * small one. `names` are the names of the registry (for `related`).
 */
export function readProfile(
  basics: RepoBasics,
  entry: Entry,
  names: readonly string[],
): Profile | null {
  const path = join(basics.dir, PROFILE_FILE);
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (!stat) return null;
  const file = `${entry.name}/${PROFILE_FILE}`;
  if (!stat.isFile()) throw new Error(`${file}: not a regular file`);
  if (stat.size > PROFILE_MAX_BYTES) {
    throw new Error(`${file}: ${stat.size} bytes, a profile has at most ${PROFILE_MAX_BYTES}`);
  }
  const profile = parseProfile(readFileSync(path, 'utf8'), entry.kind, file);
  const facts: ProfileFacts = {
    docs: basics.docs,
    commands: basics.commands.map((c) => c.tag),
    headings: readmeHeadings(basics.readme),
    names,
    self: entry.name,
  };
  checkProfileAgainst(profile, facts, file);
  return profile;
}
