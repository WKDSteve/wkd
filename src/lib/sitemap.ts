// Which built pages go into the sitemap. The rule is the one the pages already
// state: a page that carries <meta name="robots" content="noindex"> (the 404 of
// both skins, every moved address, see Base.astro and Moved.astro) is no entry.
// The built HTML is the only place that knows this for every page -- the moved
// entry pages come from the registry, which the Astro config cannot read -- so
// the filter reads the file the URL is served from.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const NOINDEX = /<meta\s+name="robots"\s+content="[^"]*\bnoindex\b[^"]*"/i;

/** The file under `distDir` that serves `pathname` (site path without the base). */
export function builtFile(distDir: string, rel: string): string {
  const clean = rel.replace(/^\/+/, '');
  if (clean === '' || clean.endsWith('/')) return join(distDir, clean, 'index.html');
  return join(distDir, clean);
}

/**
 * A filter for @astrojs/sitemap: keeps a page URL unless its built HTML says
 * noindex. `base` is the site base path (e.g. "/wkd/"). An URL outside the base
 * or without a built file is kept; the browser test fetches every entry.
 */
export function sitemapFilter(distDir: string, base: string): (url: string) => boolean {
  const prefix = base.replace(/\/?$/, '/');
  return (url) => {
    const { pathname } = new URL(url);
    if (!pathname.startsWith(prefix)) return true;
    let html: string;
    try {
      html = readFileSync(builtFile(distDir, pathname.slice(prefix.length)), 'utf8');
    } catch {
      return true;
    }
    return !NOINDEX.test(html);
  };
}
