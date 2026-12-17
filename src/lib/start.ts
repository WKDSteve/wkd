// What the start page says about the workshop as a whole: the figures of its
// statistics and the examples behind its two doors. Free of Astro on purpose,
// so test/start.test.ts runs it under plain `node --test`.

import { approx } from './approx.ts';
import { formatCount } from './intl.ts';
import type { Kind, Stage } from './registry';

/** The fields of an entry this module looks at; a page passes its own richer type through. */
export interface StartItem {
  name: string;
  kind: Kind;
  stage: Stage | null;
  status: string;
  commitCount: number;
  featureCount: number;
  helpTagCount: number;
  testFiles: number;
  release: unknown | null;
  shots: readonly unknown[];
  demos: readonly unknown[];
}

export interface Metric {
  label: string;
  value: string;
}

/** How many figures the page shows at once; the first ones of the pool are the state without script. */
export const SHOWN_STATS = 4;

/**
 * The pool of figures the start page rotates through, over plugins and apps
 * alike. The first four are what the page shows without script, so they are
 * the ones that say what the workshop is: plugins, apps, web variants and
 * what the plugins can do. No commit count is among them: the site leads with
 * the tools, and the count stands in the folded recent changes.
 */
export function workshopStats(items: readonly StartItem[], playCount: number): Metric[] {
  const of = (kind: Kind): StartItem[] => items.filter((i) => i.kind === kind);
  const sum = (list: readonly StartItem[], f: (i: StartItem) => number): number =>
    list.reduce((n, i) => n + f(i), 0);
  const plugins = of('plugin');
  const apps = of('app');
  return [
    { label: 'plugins', value: formatCount(plugins.length) },
    { label: 'apps', value: formatCount(apps.length) },
    { label: 'web variants', value: formatCount(of('web').length) },
    { label: 'plugin features', value: approx(sum(plugins, (i) => i.featureCount)) },
    { label: 'repositories', value: formatCount(items.length) },
    { label: 'help topics', value: approx(sum(plugins, (i) => i.helpTagCount)) },
    { label: 'test files', value: approx(sum(items, (i) => i.testFiles)) },
    // A tag, not a published release: the repositories say which is which.
    { label: 'apps with a version tag', value: formatCount(apps.filter((a) => a.release).length) },
    {
      label: 'apps ready to show',
      value: formatCount(apps.filter((a) => a.stage === 'showcase').length),
    },
    { label: 'demos recorded', value: formatCount(sum(items, (i) => i.demos.length)) },
    { label: 'screenshots', value: formatCount(sum(items, (i) => i.shots.length)) },
    { label: 'stable', value: formatCount(items.filter((i) => i.status === 'stable').length) },
    { label: 'experiments', value: formatCount(playCount) },
  ];
}

/**
 * The examples behind a door, most worked-on first: plugins by their commits;
 * apps the same way, the ones that are ready to show before the others. The
 * name breaks a tie, so two builds of the same sources agree.
 */
export function doorExamples<T extends StartItem>(
  items: readonly T[],
  kind: 'plugin' | 'app',
  n = 3,
): T[] {
  const rank = (i: T): number => (kind === 'app' && i.stage !== 'showcase' ? 1 : 0);
  return items
    .filter((i) => i.kind === kind)
    .sort(
      (a, b) => rank(a) - rank(b) || b.commitCount - a.commitCount || a.name.localeCompare(b.name),
    )
    .slice(0, n);
}

/** A screenshot as the loader reads it from public/shots/<slug>/shots.json. */
export interface ShowShot {
  file: string;
  width: number;
  height: number;
  caption: string;
}

/** A demo recording as the loader finds it in public/demos/; only its poster is of use here. */
export interface ShowDemo {
  tape: string;
  poster: string | null;
  title: string | null;
}

/** The fields of an entry the showcase looks at, on top of what the rest of the start page reads. */
export interface ShowItem extends StartItem {
  slug: string;
  tagline: string;
  shots: readonly ShowShot[];
  demos: readonly ShowDemo[];
}

/** The picture of a showcase card: a screenshot (with its caption) or the poster of a recording. */
export type ShowPicture =
  | { kind: 'shot'; shot: ShowShot }
  | { kind: 'poster'; tape: string; ext: string; title: string | null };

/** How many tools the start page shows with a picture. */
export const SHOWN_TOOLS = 6;

/**
 * The picture a tool brings to the start page: its first screenshot, else the
 * poster of its first recording that has one; null without either. A
 * screenshot comes first because it has a narrow variant for a phone and a
 * caption that names the feature it shows.
 */
export function showPicture(i: Pick<ShowItem, 'shots' | 'demos'>): ShowPicture | null {
  const shot = i.shots[0];
  if (shot) return { kind: 'shot', shot };
  const demo = i.demos.find((d) => d.poster);
  return demo?.poster
    ? { kind: 'poster', tape: demo.tape, ext: demo.poster, title: demo.title }
    : null;
}

/**
 * What the tools can do, as the start page shows it: tools that bring a
 * picture of themselves (a screenshot or a recorded demo), apps only once they
 * are ready to show. Half of them apps, half plugins, taking turns, each kind
 * with the most features first (the name breaks a tie, so two builds agree);
 * when one kind has too few, the other fills up. Nothing is picked by hand:
 * a tool comes in by recording a demo or adding a screenshot to its repository.
 */
export function showcase<T extends ShowItem>(items: readonly T[], n = SHOWN_TOOLS): T[] {
  const pick = (ok: (i: T) => boolean): T[] =>
    items
      .filter((i) => ok(i) && showPicture(i) !== null)
      .sort((a, b) => b.featureCount - a.featureCount || a.name.localeCompare(b.name));
  const apps = pick((i) => i.kind === 'app' && i.stage === 'showcase');
  const plugins = pick((i) => i.kind === 'plugin');
  const half = Math.ceil(n / 2);
  const a = apps.slice(0, Math.max(half, n - plugins.length));
  const p = plugins.slice(0, n - a.length);
  const out: T[] = [];
  for (let k = 0; out.length < a.length + p.length; k++) {
    const x = a[k];
    const y = p[k];
    if (x) out.push(x);
    if (y) out.push(y);
  }
  return out;
}
