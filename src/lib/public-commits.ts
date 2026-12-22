// Which commits of a repository the site lists. A title that names a private project (FORBIDDEN of
// scripts/dist-words.mjs, the gate of the deploy) stays out of the lists: a pushed title cannot be reworded, and the
// gate would stop every deploy until the commit is old enough to leave them. Free of Astro.
import { FORBIDDEN } from '../../scripts/dist-words.mjs';

/** Whether a commit title may be shown: none of the words, compared without regard to case like the gate does. */
export function isPublicTitle(title: string, words: readonly string[] = FORBIDDEN): boolean {
  const lower = title.toLowerCase();
  return !words.some((w) => lower.includes(w.toLowerCase()));
}

/** The newest `max` commits (newest first in `commits`) whose title may be shown; an older one fills a gap. */
export function publicCommits<T>(
  commits: readonly T[],
  title: (commit: T) => string,
  max: number,
): T[] {
  return commits.filter((c) => isPublicTitle(title(c))).slice(0, max);
}
