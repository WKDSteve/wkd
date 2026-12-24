import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  COMMAND_TEXT_MAX,
  coreCommand,
  firstSentenceOf,
  pluginCommands,
  vimdocCommands,
} from '../src/lib/commands.ts';

// The shapes of the family's vimdocs: a tag alone above the usage (gitsuite), a
// tag on a numbered heading with the usage in a code block (debugging, emojis),
// usage and tag on one line (fileops), usage and text as two columns under the
// tag (lib.nvim), a usage that wraps (testing), a tag at the end of prose (mdview).
const DOC = [
  '*x.txt*  The x plugin',
  '',
  '==============================================================================',
  '1. COMMANDS                                                     *x-commands*',
  '',
  '                                                                        *:Git*',
  ':Git {scope} {action} [args]',
  '',
  'Compound command tree with `<Tab>` completion at every level. See',
  '|x-routes| for the list.',
  '',
  '==============================================================================',
  '5. THE :Debug COMMAND                                                  *:Debug*',
  '',
  '>',
  '  :Debug [category] [action] [args]',
  '<',
  '',
  'With no arguments, `:Debug` shows an overview (e.g. of the categories). More.',
  '',
  ':File new [path]                                          *:File-new*',
  '  Set the current file name to `{path}`. Creates parents.',
  '',
  '  Examples: >',
  '    :File new lua/x.lua',
  '<',
  '                                                                  *:Lib-deps*',
  ':Lib deps show {plugin}     Tools, each with its `why`, present/missing on',
  '                            this host.',
  '',
  ':Testing [run] [{root}] [--file=..]                               *:Testing*',
  '        | [--no-cache] [--changed]',
  '  Run the specs in a headless child.',
  '',
  'It completes the subcommands.                                      *:MDView*',
  '',
  ':MDView start [file]                                         *:MDView-start*',
  '  Starts the preview.',
  '',
  'Same tag again: *:Git*',
].join('\n');

test('a command is a tag that starts with a colon, with its usage and first sentence', () => {
  const cmds = vimdocCommands(DOC, 'x', true);
  const by = Object.fromEntries(cmds.map((c) => [c.tag, c]));
  assert.deepEqual(
    cmds.map((c) => c.tag),
    [':Git', ':Debug', ':File-new', ':Lib-deps', ':Testing', ':MDView', ':MDView-start'],
  );
  assert.deepEqual(by[':Git'], {
    tag: ':Git',
    usage: ':Git {scope} {action} [args]',
    text: 'Compound command tree with `<Tab>` completion at every level.',
    file: 'x',
    main: true,
  });
  assert.equal(by[':Debug']?.usage, ':Debug [category] [action] [args]');
  assert.equal(
    by[':Debug']?.text,
    'With no arguments, `:Debug` shows an overview (e.g. of the categories).',
  );
  assert.equal(by[':File-new']?.usage, ':File new [path]');
  assert.equal(by[':File-new']?.text, 'Set the current file name to `{path}`.');
  assert.equal(by[':Lib-deps']?.usage, ':Lib deps show {plugin}');
  assert.equal(by[':Lib-deps']?.text, 'Tools, each with its `why`, present/missing on this host.');
  assert.equal(
    by[':Testing']?.usage,
    ':Testing [run] [{root}] [--file=..] | [--no-cache] [--changed]',
  );
  assert.equal(by[':Testing']?.text, 'Run the specs in a headless child.');
  // A tag at the end of a prose line has no usage line of its own and no text before the next command.
  assert.deepEqual([by[':MDView']?.usage, by[':MDView']?.text], [':MDView', '']);
  assert.equal(by[':MDView-start']?.text, 'Starts the preview.');
});

test('a section tag is no command, a help file without commands has none', () => {
  assert.deepEqual(vimdocCommands('*x.txt*\n\n1. INTRO   *x-intro*\n\nText.\n', 'x', true), []);
});

test('a long sentence is cut at a word, never inside a code span', () => {
  const long = `${'word '.repeat(60)}end.`;
  const cut = firstSentenceOf(long);
  assert.ok(cut.endsWith('…'));
  assert.ok([...cut].length <= COMMAND_TEXT_MAX + 1);
  const code = `${'a '.repeat(95)}\`code that goes on and on\` and more.`;
  const c = firstSentenceOf(code);
  assert.equal((c.match(/`/g) ?? []).length % 2, 0, c);
  // A dot inside a code span ends no sentence.
  assert.equal(firstSentenceOf('Use `a.b c` here. Next.'), 'Use `a.b c` here.');
});

test('the commands of all help files, the main one first; the core command', () => {
  const cmds = pluginCommands([
    { file: 'x-extra', main: false, text: ':X extra    *:X-extra*\n  Extra.\n' },
    { file: 'x', main: true, text: ':X sub    *:X-sub*\n  Sub.\n\n:X    *:X*\n  The one.\n' },
  ]);
  assert.deepEqual(
    cmds.map((c) => `${c.file}:${c.tag}`),
    ['x::X-sub', 'x::X', 'x-extra::X-extra'],
  );
  assert.equal(coreCommand(cmds, null)?.tag, ':X');
  assert.equal(coreCommand(cmds, ':X-extra')?.tag, ':X-extra');
  assert.equal(coreCommand(cmds, ':Nope'), null);
  assert.equal(coreCommand([], null), null);
  // Only subcommands: the first of the main file.
  assert.equal(
    coreCommand(
      cmds.filter((c) => c.tag !== ':X'),
      null,
    )?.tag,
    ':X-sub',
  );
});

test('an emphasised word stays in the sentence of a command, and names no command', () => {
  const [first, ...rest] = vimdocCommands(
    "*:X*\n:X\n  Toggles **bold** and the *server*'s state, unlike **:Other**.\n",
    'f',
    true,
  );
  assert.equal(first?.text, "Toggles **bold** and the *server*'s state, unlike **:Other**.");
  assert.deepEqual(rest, []);
});
