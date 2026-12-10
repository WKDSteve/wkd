// The diagrams of a repository page: Mermaid files kept in the repository and named in its page profile
// (`diagrams` in .wkd.json, src/lib/profile.ts), drawn at build time by beautiful-mermaid (no browser) to an inline
// SVG for the modern skin and to box-drawing text for the TUI skin. The SVG takes the colours of the page (the skin's
// CSS sets the --_… variables it reads), so it follows the light/dark switch and the TUI themes without script.
//
// The SVG is cleaned for the page and its CSP: no <style>, no style attribute, no outside font, no script, no
// event handler, no link out; ids prefixed so two diagrams on one page do not collide. A file that is missing or
// cannot be drawn costs its diagram (a warning in the build), never the build or the page: it comes from another
// repository. Free of Astro imports, so `pnpm test` covers it.

import { createHash } from 'node:crypto';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from 'node:fs';
import { join, sep } from 'node:path';
import type { ProfileDiagram } from './profile.ts';

/** A diagram drawn: what both skins show. */
export interface PageDiagram extends ProfileDiagram {
  /** unique on the page; the prefix of every id inside the SVG */
  id: string;
  /** the cleaned inline SVG */
  svg: string;
  /** the text form (box drawing) for the TUI skin and the "As text" of the modern one */
  text: string;
  /** the size of the drawing in CSS pixels */
  width: number;
  height: number;
}

/** A Mermaid file is a few dozen lines; a larger one is a mistake, not a diagram. */
export const DIAGRAM_MAX_BYTES = 16 * 1024;

/**
 * Wider than this (CSS pixels), a diagram scrolls in its own box rather than shrinks: shrunk to a phone's column its
 * labels could not be read. Read by the page (src/components/Diagrams.astro) and by `pnpm profile`, which warns.
 */
export const DIAGRAM_WIDE = 720;

// ---- cache --------------------------------------------------------------------------------------------------

// Keyed by the source text, the renderer and its version and the cleaning below, so a new renderer, a changed
// source or a changed cleaning draws again. Raise CLEANING whenever cleanSvg or the post-processing changes: the
// cache holds the cleaned SVG.
const CACHE_DIR = join(process.cwd(), 'node_modules', '.cache', 'wkd-diagrams');
export const CLEANING = 4;
/** The renderer and its exact version (test/diagrams.test.ts holds it to package.json). */
export const RENDERER = 'beautiful-mermaid@1.1.3';

type Drawn = Pick<PageDiagram, 'svg' | 'text' | 'width' | 'height'>;

export function cacheKey(kind: string, version: string, prefix: string, source: string): string {
  return createHash('sha256')
    .update(`${kind}\0${version}\0${CLEANING}\0${prefix}\0${source}`)
    .digest('hex')
    .slice(0, 32);
}

function fromCache(key: string): Drawn | null {
  if (process.env.WKD_DIAGRAM_CACHE === '0') return null;
  const file = join(CACHE_DIR, `${key}.json`);
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as Drawn;
  } catch {
    return null;
  }
}

function toCache(key: string, d: Drawn): void {
  if (process.env.WKD_DIAGRAM_CACHE === '0') return;
  try {
    mkdirSync(CACHE_DIR, { recursive: true });
    writeFileSync(join(CACHE_DIR, `${key}.json`), JSON.stringify(d));
  } catch {
    // A cache that cannot be written only costs the next build the time to draw again.
  }
}

// ---- cleaning -----------------------------------------------------------------------------------------------

/**
 * Makes a renderer's SVG fit the page: drops <style> (an outside font import among other things), every style
 * attribute (the CSP allows neither), <script>, <foreignObject> (HTML inside the picture), every on… handler and
 * every link that does not point inside the picture, the renderer's data-… attributes, the XML prolog and
 * comments; prefixes every id (and the url(#…)
 * and href that point at one) with `prefix`, and returns the size of the viewBox. The renderer's own --bg and --fg
 * become --_bg and --_text: a diagram reads only the --_… variables its skin sets, never a page variable of the
 * same name.
 */
export function cleanSvg(
  raw: string,
  prefix: string,
): { svg: string; width: number; height: number } {
  let svg = raw
    .replace(/<\?xml[\s\S]*?\?>/g, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<style[\s\S]*?<\/style\s*>/gi, '')
    .replace(/<script[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject\s*>/gi, '')
    .replace(/\sstyle\s*=\s*("[^"]*"|'[^']*')/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*')/gi, '')
    .replace(/\s(xlink:)?href\s*=\s*("(?!#)[^"]*"|'(?!#)[^']*')/gi, '')
    // The renderer's own notes (data-from, data-style, …): nothing on the page reads them.
    .replace(/\sdata-[\w-]+="[^"]*"/g, '')
    .replace(/var\(--bg(?=[,)])/g, 'var(--_bg')
    .replace(/var\(--fg(?=[,)])/g, 'var(--_text');
  svg = svg
    .replace(/\sid="([^"]+)"/g, (_m, id: string) => ` id="${prefix}-${id}"`)
    .replace(/url\(#([^)]+)\)/g, (_m, id: string) => `url(#${prefix}-${id})`)
    .replace(
      /\s(xlink:)?href="#([^"]+)"/g,
      (_m, x: string | undefined, id: string) => ` ${x ?? ''}href="#${prefix}-${id}"`,
    );
  // SVG allows commas between the numbers as well as blanks.
  const box = /viewBox="([\d.\s,eE+-]+)"/
    .exec(svg)?.[1]
    ?.trim()
    .split(/[\s,]+/)
    .map(Number) ?? [0, 0, 0, 0];
  const width = Math.ceil(box[2] ?? 0);
  const height = Math.ceil(box[3] ?? 0);
  // The page gives the size: the attributes stay (they keep the room before layout), rounded.
  svg = svg
    .replace(/(<svg\b[^>]*?)\swidth="[^"]*"/, `$1 width="${width}"`)
    .replace(/(<svg\b[^>]*?)\sheight="[^"]*"/, `$1 height="${height}"`)
    .trim();
  return { svg, width, height };
}

/** The box-drawing text of a diagram without trailing blanks and without a run of empty lines. */
export function tidyText(ascii: string): string {
  return ascii
    .split('\n')
    .map((l) => l.trimEnd())
    .filter((l, i, all) => l !== '' || (i > 0 && all[i - 1] !== ''))
    .join('\n')
    .trim();
}

/**
 * What a cleaned SVG must not have, as a word for the warning, or null: the last guard before the page, for
 * whatever the cleaning above did not expect (an unclosed <script>, a handler in another spelling). It reads the
 * markup only: the text of a label is escaped by the renderer, and a label that says `onclick=` is just words. The
 * opening tag is read attribute by attribute, so a `>` inside a quoted value cannot end it early.
 */
export function unsafePart(svg: string): string | null {
  const markup = svg.replace(
    /(<(?:text|tspan|title|desc)\b(?:[^>"']|"[^"]*"|'[^']*')*>)[^<]*/gi,
    '$1',
  );
  const m =
    /<(script|style|foreignobject|iframe|object|embed)\b|\s(on\w+|style)\s*=|javascript:/i.exec(
      markup,
    );
  return m ? m[0].trim() : null;
}

// ---- drawing ------------------------------------------------------------------------------------------------

/**
 * Draws a Mermaid source, or returns null where it cannot be drawn (with a warning): the file comes from another
 * repository, and a mistake there must cost that page its diagram, not the whole site its build.
 */
export async function renderMermaid(
  source: string,
  prefix: string,
  warn: (msg: string) => void = console.warn,
): Promise<Drawn | null> {
  const key = cacheKey('mermaid', RENDERER, prefix, source);
  const hit = fromCache(key);
  if (hit) return hit;
  try {
    const { renderMermaidSVG, renderMermaidASCII } = await import('beautiful-mermaid');
    // The colours are the page's: the cleaned SVG keeps only var(--_…) references, set by the skin's CSS.
    const cleaned = cleanSvg(renderMermaidSVG(source, { transparent: true, padding: 8 }), prefix);
    const text = tidyText(
      renderMermaidASCII(source, {
        colorMode: 'none',
        paddingX: 3,
        paddingY: 1,
        boxBorderPadding: 0,
      }),
    );
    if (!/^<svg\b/.test(cleaned.svg) || cleaned.width === 0 || text === '') {
      throw new Error('the renderer drew nothing');
    }
    const unsafe = unsafePart(cleaned.svg);
    if (unsafe) throw new Error(`the cleaned picture still has ${unsafe}`);
    const d: Drawn = { svg: cleaned.svg, text, width: cleaned.width, height: cleaned.height };
    toCache(key, d);
    return d;
  } catch (error) {
    warn(`diagrams: ${prefix} not drawn (${String((error as Error).message).split('\n')[0]})`);
    return null;
  }
}

/**
 * Reads a diagram file of a repository: `file` below `dir` (the folder of the profile), a regular file that stays
 * inside `dir` after links are resolved, and a small one. Returns null with a warning otherwise.
 */
export function readDiagramSource(
  dir: string,
  file: string,
  warn: (msg: string) => void,
): string | null {
  const path = join(dir, ...file.split('/'));
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (!stat) {
    warn(`diagrams: ${file} is not there; the page shows no diagram for it`);
    return null;
  }
  let inside = false;
  try {
    const root = realpathSync(dir);
    inside = realpathSync(path).startsWith(root.endsWith(sep) ? root : root + sep);
  } catch {
    inside = false;
  }
  if (!stat.isFile() || !inside) {
    warn(`diagrams: ${file} is no regular file inside the repository; skipped`);
    return null;
  }
  if (stat.size > DIAGRAM_MAX_BYTES) {
    warn(
      `diagrams: ${file} has ${stat.size} bytes, a diagram at most ${DIAGRAM_MAX_BYTES}; skipped`,
    );
    return null;
  }
  return readFileSync(path, 'utf8');
}

/** The id of the n-th diagram of a page: safe as the prefix of the ids inside the SVG. */
export function diagramId(slug: string, n: number): string {
  return `dg-${slug.replace(/[^\w-]/g, '-')}-${n}`;
}

/**
 * The n-th diagram (from 1) a profile asks for, read from `dir` and drawn, or null with a warning where it is missing
 * or cannot be drawn.
 */
export async function drawDiagram(
  dir: string,
  slug: string,
  n: number,
  want: ProfileDiagram,
  warn: (msg: string) => void,
): Promise<PageDiagram | null> {
  const source = readDiagramSource(dir, want.file, (m) => warn(`${slug}: ${m}`));
  if (source === null) return null;
  const id = diagramId(slug, n);
  const drawn = await renderMermaid(source, id, (m) => warn(`${slug}: ${m} (${want.file})`));
  return drawn ? { ...want, id, ...drawn } : null;
}

/**
 * The diagrams a profile asks for, drawn, in its order. One that is missing or cannot be drawn is left out with a
 * warning; the others stay.
 */
export async function loadDiagrams(
  dir: string,
  slug: string,
  wanted: readonly ProfileDiagram[],
  warn: (msg: string) => void,
): Promise<PageDiagram[]> {
  const out: PageDiagram[] = [];
  for (const [i, want] of wanted.entries()) {
    const d = await drawDiagram(dir, slug, i + 1, want, warn);
    if (d) out.push(d);
  }
  return out;
}
