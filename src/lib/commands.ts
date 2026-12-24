// The Ex commands a plugin documents in its vimdoc (doc/*.txt), for the blocks
// "core" and "commands" of its page. Read by convention, like src/lib/vimdoc.ts:
// a command is a help tag that starts with a colon (`*:Git*`, `*:File-new*`);
// its usage is the line that carries the tag when that line starts with the
// command (`:File new [path]     *:File-new*`), else the first line under it
// that does (also inside a `>` code block, as under `5. THE :Debug COMMAND`);
// its text is the first sentence of the prose that follows. Everything is
// plain text: the page escapes it and shows code spans as code.

import { TAG } from './vimdoc.ts';

/** One command of a vimdoc. */
export interface VimCommand {
  /** the help tag (`:File-new`), also the anchor of the help page */
  tag: string;
  /** how it is called (`:File new [path]`); the bare command when the vimdoc shows no usage line */
  usage: string;
  /** the first sentence that describes it, code spans in backticks; empty when the vimdoc has none */
  text: string;
  /** the help file it is in, without .txt */
  file: string;
  /** whether that is the plugin's main help file */
  main: boolean;
}

/** How long a sentence of a command may be on the page. */
export const COMMAND_TEXT_MAX = 200;

const COMMAND_TAG = /(?<=^|\s)\*(:[A-Za-z][\w-]*)\*(?=\s|$)/g;
// A tag as vimdoc.ts reads it: the stars of an emphasised word stay in the sentence.
const ANY_TAG = new RegExp(TAG, 'g');
const HAS_COMMAND_TAG = /(?<=^|\s)\*:[A-Za-z][\w-]*\*(?=\s|$)/;
const USAGE = /^(?:\[[^\]]*\])?:(?:\[[^\]]*\])?[A-Za-z]/;
const CODE_START = /^>\w*$/;
const SEPARATOR = /^[=-]{10,}\s*$/;
const ABBREVIATION = /(?:^|[\s(])(?:e\.g|i\.e|vs|etc|cf)\.$/;

function hasCommandTag(line: string): boolean {
  return HAS_COMMAND_TAG.test(line);
}

/** A line of vimdoc prose as plain text: tags out, references and keys as their names, code spans kept. */
function prose(line: string): string {
  return line
    .replace(ANY_TAG, ' ')
    .replace(/\|([^\s|]+)\|/g, '$1')
    .replace(/\s+>\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The first sentence of a text, cut at a word boundary with an ellipsis when it is too long. */
export function firstSentenceOf(text: string, max = COMMAND_TEXT_MAX): string {
  // A sentence ends at . ! ? followed by a space or the end, outside a code span.
  let inCode = false;
  let end = text.length;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '`') inCode = !inCode;
    else if (!inCode && (c === '.' || c === '!' || c === '?') && /\s/.test(text[i + 1] ?? ' ')) {
      // "e.g." and "vs." end no sentence.
      if (c === '.' && ABBREVIATION.test(text.slice(Math.max(0, i - 4), i + 1))) continue;
      end = i + 1;
      break;
    }
  }
  const sentence = text.slice(0, end).trim();
  if ([...sentence].length <= max) return sentence;
  const cut = sentence.slice(0, max);
  const space = cut.lastIndexOf(' ');
  let out = (space > max / 2 ? cut.slice(0, space) : cut).trimEnd();
  // An odd number of backticks would open a code span that never closes.
  if ((out.match(/`/g) ?? []).length % 2 === 1) out = out.slice(0, out.lastIndexOf('`')).trimEnd();
  return `${out}…`;
}

/** The commands of one help file, in the order the file defines them, each tag once. */
export function vimdocCommands(text: string, file: string, main: boolean): VimCommand[] {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const out: VimCommand[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    const tags = [...line.matchAll(COMMAND_TAG)].map((m) => m[1] as string);
    if (tags.length === 0) continue;
    let usage: string | null = null;
    let inline = '';
    // A usage and its text can share the line, as two columns (`:Lib deps show {plugin}   Tools, ...`).
    const readUsage = (l: string): boolean => {
      const [first = '', ...rest] = l
        .replace(ANY_TAG, ' ')
        .trim()
        .split(/\s{2,}/);
      const u = first.replace(/\s+/g, ' ');
      if (!USAGE.test(u)) return false;
      usage = u;
      inline = prose(rest.join(' '));
      return true;
    };
    readUsage(line);
    // Where the description starts: the line after the usage, or the first line of prose.
    let from = i + 1;
    let inCode = false;
    if (usage === null) {
      for (let j = i + 1; j < Math.min(lines.length, i + 8); j++) {
        const l = (lines[j] ?? '').trim();
        if (l === '' || l === '<') continue;
        if (CODE_START.test(l) || / >$/.test(l)) {
          inCode = true;
          continue;
        }
        if (hasCommandTag(l) || SEPARATOR.test(l)) {
          from = j;
          break;
        }
        if (readUsage(l)) {
          from = j + 1;
        } else {
          from = j;
          inCode = false;
        }
        break;
      }
    }
    // A long usage wraps: the next lines that go on with options (`[--x]`, `| [--y]`) belong to it.
    if (usage !== null) {
      while (from < lines.length && /^\s+\|?\s*\[/.test(lines[from] ?? '')) {
        usage = `${usage} ${(lines[from] ?? '').trim()}`;
        from++;
      }
    }
    const desc = describe(lines, from, inCode, inline);
    for (const tag of tags) {
      if (seen.has(tag)) continue;
      seen.add(tag);
      out.push({ tag, usage: usage ?? tag, text: desc, file, main });
    }
  }
  return out;
}

/** The first sentence of the prose from line `from` on; empty when the next command, a heading or a separator comes first. */
function describe(
  lines: readonly string[],
  from: number,
  startInCode: boolean,
  start: string,
): string {
  let inCode = startInCode;
  const para: string[] = start ? [start] : [];
  for (let j = from; j < lines.length; j++) {
    const raw = lines[j] ?? '';
    const l = raw.trim();
    if (inCode) {
      // A code block ends at `<` or at the first line that is not indented.
      if (l === '<' || l.startsWith('< ')) {
        inCode = false;
        continue;
      }
      if (l === '' || /^\s/.test(raw)) continue;
      inCode = false;
    }
    if (l === '') {
      if (para.length > 0) break;
      continue;
    }
    if (CODE_START.test(l)) {
      if (para.length > 0) break;
      inCode = true;
      continue;
    }
    if (hasCommandTag(l) || SEPARATOR.test(l) || / ~$/.test(l)) break;
    // A line whose tag ends it is the heading of the next section.
    if (para.length === 0 && /(?<=^|\s)\*[^\s*|]+\*\s*$/.test(l)) break;
    para.push(prose(raw));
    if (/ >$/.test(l)) break;
  }
  return para.length > 0 ? firstSentenceOf(para.join(' ')) : '';
}

/** The commands of all help files of a plugin, the main file first. */
export function pluginCommands(
  docs: readonly { file: string; main: boolean; text: string }[],
): VimCommand[] {
  const sorted = [...docs].sort((a, b) => Number(b.main) - Number(a.main));
  const seen = new Set<string>();
  const out: VimCommand[] = [];
  for (const d of sorted) {
    for (const c of vimdocCommands(d.text, d.file, d.main)) {
      if (seen.has(c.tag)) continue;
      seen.add(c.tag);
      out.push(c);
    }
  }
  return out;
}

/** The help page of a command (without base and skin): the main help file is `p/<slug>/help`, another one below it. */
export function helpPage(slug: string, c: Pick<VimCommand, 'file' | 'main'>): string {
  return c.main ? `p/${slug}/help` : `p/${slug}/help/${c.file}`;
}

/**
 * The command of the block "core": the one the profile names, else the first
 * command of the main help file that is no subcommand (`:Git` before
 * `:Git-status`), else the first command at all. Null without commands.
 */
export function coreCommand(
  commands: readonly VimCommand[],
  named: string | null,
): VimCommand | null {
  if (named) return commands.find((c) => c.tag === named) ?? null;
  const main = commands.filter((c) => c.main);
  const pool = main.length > 0 ? main : commands;
  return pool.find((c) => !c.tag.includes('-')) ?? pool[0] ?? null;
}
