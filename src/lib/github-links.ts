// The GitHub addresses a page builds for an entry. Free of Astro, so test/github-links.test.ts runs it under plain
// `node --test`.

/** The fields of a registry entry an address needs. */
export interface RepoEntry {
  slug: string;
  /** the repository it lives in: its own name, or the host of an entry in a folder ("in") */
  repo: string;
}

/**
 * The page of a commit on GitHub. A commit carries the name of its entry, which is no repository for an entry that
 * lives in a folder of another one (testing-mobile in testing-desktop): the registry says where it is. Twelve hex
 * digits are resolved by GitHub and cannot collide in repositories of this size.
 */
export function commitUrl(
  owner: string,
  entries: readonly RepoEntry[],
  commit: { plugin: string; pluginName: string; sha: string },
): string {
  const repo = entries.find((e) => e.slug === commit.plugin)?.repo ?? commit.pluginName;
  return `https://github.com/${owner}/${repo}/commit/${commit.sha.slice(0, 12)}`;
}

/**
 * The page of a file of docs/. The address of an entry in a folder of another repository is that folder
 * (`.../tree/HEAD/<dir>`), so its file is the same path under `blob`; a repository of its own has it below docs/.
 */
export function docUrl(url: string, file: string): string {
  const at = url.includes('/tree/HEAD/')
    ? url.replace('/tree/HEAD/', '/blob/HEAD/')
    : `${url}/blob/HEAD`;
  return `${at}/docs/${encodeURIComponent(file)}`;
}
