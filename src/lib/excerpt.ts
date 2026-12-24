// A section of a README as plain text, for the block "excerpt" of a page: the
// profile names the heading, the text stays in the README and is read here.
// Nothing of the README's markup reaches the page: a paragraph, a list item, a
// row of a table and a sub-heading become a line of text (code spans keep their
// backticks, the page shows them as code), a code block stays a block of text,
// and HTML, images and comments are left out. The page escapes all of it.

import { plainKeepCode } from './app-facts.ts';

export interface ExcerptPart {
  kind: 'p' | 'li' | 'h' | 'code';
  text: string;
}

export interface Excerpt {
  /** the heading as the profile names it */
  section: string;
  parts: ExcerptPart[];
  /** whether the section goes on in the README beyond what the page shows */
  more: boolean;
}

/** How much of a section a page shows: an excerpt, not a copy of the README. */
export const EXCERPT_PARTS_MAX = 12;
export const EXCERPT_CHARS_MAX = 2400;

const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const FENCE = /^\s{0,3}(```|~~~)/;
const ITEM = /^\s{0,3}(?:[-*+]|\d{1,3}[.)])\s+(.*)$/;

/** A code span, or a comment or an HTML tag; whichever starts first is read as what it is. */
const CODE_OR_HTML = /(`[^`]*`)|<!--.*?-->|<\/?[A-Za-z][^>]*>/g;

/** A line without its HTML; what is in a code span is literal (`<leader>f`, `<CR>`). */
function dropHtml(raw: string): string {
  return raw.replace(CODE_OR_HTML, (_, code: string | undefined) => code ?? '');
}

/** A heading of a README as plain text, the way a profile names it. */
export function headingText(raw: string): string {
  return plainKeepCode(dropHtml(raw)).replace(/`/g, '').trim();
}

/** Inline markdown of a README line down to text; HTML tags go, code spans keep their backticks. */
function text(raw: string): string {
  return plainKeepCode(dropHtml(raw));
}

interface Line {
  raw: string;
  /** level of the heading, 0 for no heading */
  level: number;
  /** inside a code fence (the fence lines too) */
  fenced: boolean;
}

function scan(md: string): Line[] {
  let fenced = false;
  return md.split(/\r?\n/).map((raw) => {
    if (FENCE.test(raw)) {
      fenced = !fenced;
      return { raw, level: 0, fenced: true };
    }
    if (fenced) return { raw, level: 0, fenced: true };
    const m = raw.match(HEADING);
    return { raw, level: m ? (m[1] as string).length : 0, fenced: false };
  });
}

/** The headings of a README, as plain text, in order (a `#` inside a code block is none). */
export function readmeHeadings(md: string): string[] {
  return scan(md)
    .filter((l) => l.level > 0)
    .map((l) => headingText(l.raw.match(HEADING)?.[2] ?? ''));
}

/**
 * The section of a README under the heading `section` (the first one that reads
 * so), down to the next heading of the same or a higher level; null when the
 * README has no such heading.
 */
export function readmeExcerpt(md: string, section: string): Excerpt | null {
  const lines = scan(md);
  const at = lines.findIndex(
    (l) => l.level > 0 && headingText(l.raw.match(HEADING)?.[2] ?? '') === section,
  );
  if (at < 0) return null;
  const level = (lines[at] as Line).level;
  let stop = lines.findIndex((l, i) => i > at && l.level > 0 && l.level <= level);
  if (stop < 0) stop = lines.length;

  const parts: ExcerptPart[] = [];
  let para: string[] = [];
  let item: string[] | null = null;
  let code: string[] | null = null;
  let inComment = false;
  const flush = (): void => {
    if (item) {
      const t = text(item.join(' '));
      if (t) parts.push({ kind: 'li', text: t });
    }
    item = null;
    if (para.length) {
      const t = text(para.join(' '));
      if (t) parts.push({ kind: 'p', text: t });
    }
    para = [];
  };
  for (const line of lines.slice(at + 1, stop)) {
    const raw = line.raw;
    if (line.fenced) {
      if (FENCE.test(raw)) {
        if (code === null) {
          flush();
          code = [];
        } else {
          if (code.length) parts.push({ kind: 'code', text: code.join('\n').trimEnd() });
          code = null;
        }
      } else {
        code?.push(raw);
      }
      continue;
    }
    const t = raw.trim();
    if (inComment) {
      if (t.includes('-->')) inComment = false;
      continue;
    }
    if (t.startsWith('<!--')) {
      if (!t.includes('-->')) inComment = true;
      continue;
    }
    if (t === '') {
      flush();
      continue;
    }
    if (line.level > 0) {
      flush();
      const h = headingText(raw.match(HEADING)?.[2] ?? '');
      if (h) parts.push({ kind: 'h', text: h });
      continue;
    }
    // HTML blocks, lone images and rules carry nothing a text can show.
    if (t.startsWith('<') || /^!\[[^\]]*\]\([^)]*\)$/.test(t) || /^([-*_])(\s*\1){2,}$/.test(t)) {
      flush();
      continue;
    }
    if (t.startsWith('|')) {
      flush();
      if (/^\|[\s:|-]+\|?$/.test(t)) continue;
      const cells = t
        .replace(/^\||\|$/g, '')
        .split('|')
        .map((c) => text(c))
        .filter(Boolean);
      if (cells.length) parts.push({ kind: 'li', text: cells.join(' · ') });
      continue;
    }
    const quote = t.replace(/^>\s?/, '');
    const m = quote.match(ITEM);
    if (m) {
      flush();
      item = [m[1] ?? ''];
    } else if (item && /^\s/.test(raw)) {
      item.push(quote);
    } else {
      if (item) flush();
      para.push(quote);
    }
  }
  if (code !== null) {
    const open: string[] = code;
    if (open.length) parts.push({ kind: 'code', text: open.join('\n').trimEnd() });
  }
  flush();

  // An excerpt, not a copy: at most so many parts and characters, the rest is a link away.
  const shown: ExcerptPart[] = [];
  let chars = 0;
  for (const p of parts) {
    if (shown.length >= EXCERPT_PARTS_MAX || chars + p.text.length > EXCERPT_CHARS_MAX) break;
    shown.push(p);
    chars += p.text.length;
  }
  // A first part longer than the whole excerpt is shown cut, rather than nothing at all.
  const first = parts[0];
  const cutFirst = shown.length === 0 && first !== undefined;
  if (cutFirst) {
    const cut = first.text.slice(0, EXCERPT_CHARS_MAX);
    shown.push({
      ...first,
      text: first.kind === 'code' ? cut : `${cut.slice(0, cut.lastIndexOf(' '))}…`,
    });
  }
  return { section, parts: shown, more: cutFirst || shown.length < parts.length };
}
