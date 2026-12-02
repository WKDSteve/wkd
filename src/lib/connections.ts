// What a repository uses and what uses it, read from the Connections block of its README (written there by the
// app-icons tool of the workshop), and whether a repository has a GitHub Pages site. Free of Astro, so
// `pnpm test` covers it.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** One neighbour: the repository's name and the sentence of what the connection is. */
export interface Connection {
  name: string;
  text: string;
}

export interface Connections {
  uses: Connection[];
  usedBy: Connection[];
}

const BEGIN = '<!-- connections:begin';
const END = '<!-- connections:end -->';
// `- [name](https://github.com/<owner>/name): sentence ([picture](assets/graphs/pair/....png))`
const ITEM =
  /^- \[([^\]]+)\]\(https:\/\/github\.com\/[^/]+\/([^)\s/]+)\): (.+?)(?: \(\[picture\]\([^)]*\)\))?$/;

/**
 * The neighbours of the Connections block, or null where there is no block or a line in it is not one neighbour
 * with its sentence (lib.nvim lists every plugin on one line): the page then shows the picture instead. A block
 * without a neighbour at all is null too, since there is nothing to link.
 */
export function parseConnections(readme: string): Connections | null {
  const a = readme.indexOf(BEGIN);
  const b = readme.indexOf(END);
  if (a < 0 || b < a) return null;
  const out: Connections = { uses: [], usedBy: [] };
  let list: Connection[] | null = null;
  for (const raw of readme.slice(a, b).split(/\r?\n/).slice(1)) {
    const line = raw.trim();
    if (line === '**Uses**') list = out.uses;
    else if (line === '**Used by**') list = out.usedBy;
    else if (line.startsWith('- ')) {
      const [, name, repo, text] = ITEM.exec(line) ?? [];
      if (!name || !text || !list || name !== repo) return null;
      list.push({ name, text });
    }
  }
  return out.uses.length + out.usedBy.length > 0 ? out : null;
}

/** A sentence in pieces: plain text and `code`, so a page can set the code without parsing HTML. */
export function textParts(text: string): { code: boolean; text: string }[] {
  return text
    .split('`')
    .map((t, i) => ({ code: i % 2 === 1, text: t }))
    .filter((p) => p.text !== '');
}

/**
 * The GitHub Pages address of a repository, or null. A repository has a site when a workflow deploys one
 * (`actions/deploy-pages` or `upload-pages-artifact`) or it has a `gh-pages` branch, locally or as `origin/gh-pages`.
 */
export function pagesUrl(dir: string, owner: string, name: string): string | null {
  const url = `https://${owner.toLowerCase()}.github.io/${name}/`;
  const flows = join(dir, '.github', 'workflows');
  if (existsSync(flows)) {
    for (const f of readdirSync(flows)) {
      if (!/\.ya?ml$/.test(f)) continue;
      if (/deploy-pages|upload-pages-artifact/.test(readFileSync(join(flows, f), 'utf8')))
        return url;
    }
  }
  for (const ref of ['refs/heads/gh-pages', 'refs/remotes/origin/gh-pages']) {
    if (existsSync(join(dir, '.git', ref))) return url;
  }
  const packed = join(dir, '.git', 'packed-refs');
  if (
    existsSync(packed) &&
    /refs\/(heads|remotes\/origin)\/gh-pages$/m.test(readFileSync(packed, 'utf8'))
  )
    return url;
  return null;
}
