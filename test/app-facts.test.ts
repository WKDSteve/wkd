import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  detectTech,
  englishParagraph,
  GRAPH_MAX_BYTES,
  ICON_MAX_BYTES,
  iconId,
  installSnippet,
  isPng,
  isPngIcon,
  latestVersionTag,
  leadingQuote,
  mentionsRolling,
  plainKeepCode,
  plainMarkdown,
  STANDARD_STATUS,
  shownStatusNote,
  statusParagraph,
  statusWord,
  useSnippet,
  webOpen,
} from '../src/lib/app-facts.ts';

const md = (...lines: string[]): string => lines.join('\n');

test('inline markdown comes down to plain text', () => {
  assert.equal(plainMarkdown('A **bold** and *soft* `code` word'), 'A bold and soft code word');
  assert.equal(plainMarkdown('See [the docs](https://x/y) ![icon](a.png)now'), 'See the docs now');
  assert.equal(plainMarkdown('  two\n  lines  '), 'two lines');
});

test('stars in code spans stay: they are no emphasis', () => {
  assert.equal(
    plainMarkdown('One place to start every `*-desktop` and `*-web` app'),
    'One place to start every *-desktop and *-web app',
  );
  assert.equal(plainMarkdown('**Status: see `a*b*c`.** More'), 'Status: see a*b*c. More');
  assert.equal(plainMarkdown('[`latest`](https://x) build'), 'latest build');
});

test('a README in another language shows no status, an English one shows its own', () => {
  const german = md('# pult', '', '> **Status: Stufe 2 fertig.**', '', '**English.** A mixer.');
  assert.equal(shownStatusNote(german, 'Status: Stufe 2 fertig.'), null);
  const english = md('> **Beta stage.** In use.', '', '# x', '', 'A plugin.');
  assert.equal(shownStatusNote(english, 'Beta stage. In use.'), 'Beta stage. In use.');
  assert.equal(shownStatusNote(english, null), null);
});

test('the shared standard status quote is no note; an own sentence stays', () => {
  const page = md('> **Beta stage.** In use.', '', '# x', '', 'A plugin.');
  // As parseReadme hands it over: plain text, the quote's lines joined.
  const standard = plainMarkdown(
    '**Beta stage — active development.** This repository is past its first shape and in\nactive use, but the surface is not frozen: breaking changes are still possible. Pin a\ncommit or tag if you depend on it.',
  );
  assert.equal(standard, STANDARD_STATUS);
  assert.equal(shownStatusNote(page, standard), null);
  assert.equal(shownStatusNote(page, `${standard} Needs Neovim 0.12.`), 'Needs Neovim 0.12.');
  const own = 'Alpha — small, working surface. Pin a commit if you depend on this.';
  assert.equal(shownStatusNote(page, own), own);
  const opensLikeIt = 'Beta stage — active development. The parser is being rewritten.';
  assert.equal(shownStatusNote(page, opensLikeIt), opensLikeIt);
});

test('text that looks like a placeholder stays what it is', () => {
  assert.equal(plainMarkdown('E0000E000 and `x`'), 'E0000E000 and x');
  assert.equal(plainMarkdown('0 and `x` and 0'), '0 and x and 0');
});

test('the quote a README opens with is its status, lines joined', () => {
  assert.equal(
    leadingQuote(md('> **Beta stage.** Past its first shape', '> and in active use.', '', '# x')),
    '**Beta stage.** Past its first shape and in active use.',
  );
});

test('the icon and blank lines may stand before the opening quote', () => {
  const readme = md(
    '![tasks-nvim](assets/icons/tasks-nvim/png/tasks-nvim-128.png)',
    '',
    '> **Alpha, not released yet.** The engine is built.',
    '',
    '# tasks.nvim',
  );
  assert.equal(leadingQuote(readme), '**Alpha, not released yet.** The engine is built.');
});

test('a quote after a heading, a paragraph or a badge line is prose, not the opening quote', () => {
  assert.equal(leadingQuote(md('# x', '', '> a remark')), null);
  assert.equal(leadingQuote(md('A plugin.', '', '> a remark')), null);
  assert.equal(leadingQuote(md('[![b](https://img/x)](https://x)', '> a remark')), null);
  assert.equal(leadingQuote(md('![icon](a.png) and text', '> a remark')), null);
  assert.equal(leadingQuote(''), null);
});

test('the opening quote ends at the first line that is no quote', () => {
  assert.equal(leadingQuote(md('> one', '', '> two')), 'one');
  assert.equal(leadingQuote(md('> one', 'two')), 'one');
});

test('the English paragraph of a German README is found, without its marker', () => {
  const readme = md(
    '![pult](assets/icons/pult/png/pult-128.png)',
    '',
    '# pult',
    '',
    'Ein eigener virtueller Audio-Mixer für Windows, in Rust.',
    '',
    '> **Status (2026-11-03): Stufe 2 fertig.** Ein Kommandozeilen-Programm.',
    '',
    '**English.** pult is a personal virtual audio mixer for Windows',
    'written in Rust.',
    '',
    '## Was geht schon',
  );
  assert.equal(
    englishParagraph(readme),
    'pult is a personal virtual audio mixer for Windows written in Rust.',
  );
});

test('no marker, an empty marker and a marker in a code fence are no English paragraph', () => {
  assert.equal(englishParagraph(md('# x', '', 'A plugin.')), null);
  assert.equal(englishParagraph(md('**English.**', '', 'Next paragraph.')), null);
  assert.equal(englishParagraph(md('```', '**English.** not this', '```')), null);
});

test('the marker is read with or without its full stop, in any case', () => {
  assert.equal(englishParagraph('**English** Short.'), 'Short.');
  assert.equal(englishParagraph('**english.** Short.'), 'Short.');
});

test('the English paragraph ends at a blank line or at a code fence', () => {
  assert.equal(
    englishParagraph(md('**English.** One.', 'Two.', '```', 'code', '```')),
    'One. Two.',
  );
});

test('the status of an app is the paragraph or quote that opens with a bold Status', () => {
  assert.equal(
    statusParagraph(
      md(
        '# hub-desktop',
        '',
        'One place to start every app.',
        '',
        '> **Status: first milestone.** The hub lists the apps',
        '> and starts them.',
        '',
        '## Install',
      ),
    ),
    '**Status: first milestone.** The hub lists the apps and starts them.',
  );
  assert.equal(
    statusParagraph(md('# x', '', '**Status: early development. No release yet.** More', 'text.')),
    '**Status: early development. No release yet.** More text.',
  );
});

test('a status quote ends where the quote ends', () => {
  assert.equal(
    statusParagraph(md('> **Status: alpha.**', 'Not part of the quote.')),
    '**Status: alpha.**',
  );
});

test('a README without a marked status has none, and a fence hides one', () => {
  assert.equal(statusParagraph(md('# x', '', 'The status is fine.')), null);
  assert.equal(statusParagraph(md('```', '**Status: fake**', '```')), null);
});

test('the install snippet is the first code block under an Install heading', () => {
  const readme = md(
    '# hub-desktop',
    '',
    '```',
    'ascii banner',
    '```',
    '',
    '## Install (Windows)',
    '',
    'In your own PowerShell:',
    '',
    '```',
    'powershell -c "irm https://example.invalid/install.ps1 | iex"',
    '```',
    '',
    '```',
    'second block',
    '```',
  );
  assert.equal(
    installSnippet(readme),
    'powershell -c "irm https://example.invalid/install.ps1 | iex"',
  );
});

test('a German heading and a deeper level are read too', () => {
  assert.equal(
    installSnippet(md('### Installieren', '```bash', 'make install', '```')),
    'make install',
  );
  assert.equal(installSnippet(md('## Installation', '~~~', 'x', '~~~')), 'x');
});

test('no Install heading, no block before the next heading, or a heading in a fence: none', () => {
  assert.equal(installSnippet(md('## Usage', '```', 'run', '```')), null);
  assert.equal(
    installSnippet(md('## Install', 'See the docs.', '## Usage', '```', 'run', '```')),
    null,
  );
  assert.equal(installSnippet(md('```', '## Install', '```', '', '```', 'x', '```')), null);
});

test('a block under a sub-heading of Install still counts', () => {
  assert.equal(
    installSnippet(md('## Install', '### Windows', '```', 'setup.exe', '```')),
    'setup.exe',
  );
});

test('an install block longer than a page should quote is left to the README', () => {
  const long = Array.from({ length: 80 }, (_, i) => `step ${i} of the long way`);
  assert.equal(installSnippet(md('## Install', '```', ...long, '```')), null);
  assert.equal(installSnippet(md('## Install', '```', '', '```')), null);
});

test('a README that points at the rolling pre-release says so', () => {
  assert.ok(mentionsRolling('see https://github.com/x/y/releases/tag/latest for it'));
  assert.ok(mentionsRolling('irm https://github.com/x/y/releases/download/latest/install.ps1'));
  assert.ok(!mentionsRolling('see https://github.com/x/y/releases/tag/v1.0.0'));
  assert.ok(!mentionsRolling('see /releases/tag/latest-and-greatest'));
});

test('the newest version tag is chosen by number, not by text', () => {
  assert.equal(latestVersionTag(['v0.9.0', 'v0.10.0', 'v0.2.1']), 'v0.10.0');
  assert.equal(latestVersionTag(['v1.0.0', 'v0.99.99']), 'v1.0.0');
  assert.equal(latestVersionTag(['v0.6', 'v0.5.9']), 'v0.6');
  assert.equal(latestVersionTag(['v0.1.0', 'v0.1.0']), 'v0.1.0');
});

test('latest, pre-releases and stray words are no version; none gives null', () => {
  assert.equal(latestVersionTag(['latest', 'v1.0.0-rc1', 'version-2', '']), null);
  assert.equal(latestVersionTag(['latest', 'v0.1.0', 'v0.2.0-beta']), 'v0.1.0');
  assert.equal(latestVersionTag([]), null);
});

test('tags are trimmed, as git prints them with line ends', () => {
  assert.equal(latestVersionTag('v0.1.0\r\nv0.2.0\r\n'.split('\n')), 'v0.2.0');
});

test('tech is read from the build files: language first, then the toolkit', () => {
  assert.deepEqual(
    detectTech({
      paths: ['Cargo.toml', 'crates/pult-app/Cargo.toml', 'README.md'],
      cargoManifests: ['[workspace]', '[dependencies]\neframe = "0.29"\ncpal = "0.15"'],
    }),
    ['Rust', 'egui'],
  );
  assert.deepEqual(
    detectTech({
      paths: ['package.json', 'src-tauri/Cargo.toml', 'src-tauri/tauri.conf.json'],
      cargoManifests: ['[dependencies]\ntauri = { version = "2" }'],
    }),
    ['Rust', 'Tauri'],
  );
  assert.deepEqual(detectTech({ paths: ['CMakeLists.txt', 'src/main.cpp'], cargoManifests: [] }), [
    'C++',
  ]);
  assert.deepEqual(detectTech({ paths: ['src/Launcher/Launcher.csproj'], cargoManifests: [] }), [
    'C#',
  ]);
  assert.deepEqual(detectTech({ paths: ['build.ps1', 'src/Chooser.cs'], cargoManifests: [] }), [
    'C#',
  ]);
});

test('a dependency whose name only starts like a toolkit does not count', () => {
  assert.deepEqual(
    detectTech({
      paths: ['Cargo.toml'],
      cargoManifests: ['[dependencies]\ntauri-build = "2"\negui_extras = "0.29"\n# tauri = "2"'],
    }),
    ['Rust'],
  );
});

test('a repository without a known build file has no tech, rather than a guess', () => {
  assert.deepEqual(detectTech({ paths: ['README.md', 'tasks.html'], cargoManifests: [] }), []);
});

test('the id of an icon: a plugin keeps the dot of .nvim as a dash, an app is its own', () => {
  assert.equal(iconId('hover.nvim'), 'hover-nvim');
  assert.equal(iconId('color_my_ascii.nvim'), 'color_my_ascii-nvim');
  assert.equal(iconId('tasks-desktop'), 'tasks-desktop');
  assert.equal(iconId('pult'), 'pult');
  // Only the suffix: a name that has .nvim inside stays as it is.
  assert.equal(iconId('a.nvim-x'), 'a.nvim-x');
  // The dot is a dot: a name that merely ends in "nvim" is no plugin of the family.
  assert.equal(iconId('hoverXnvim'), 'hoverXnvim');
  assert.equal(iconId('xnvim'), 'xnvim');
});

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

test('an icon is a PNG by its content and of icon size', () => {
  assert.ok(isPngIcon(Uint8Array.from([...PNG, 0, 0, 0, 13])));
  assert.ok(!isPngIcon(Uint8Array.from(PNG.slice(0, 7))));
  assert.ok(!isPngIcon(new TextEncoder().encode('<svg onload="x()"></svg>')));
  assert.ok(!isPngIcon(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0])));
  const big = new Uint8Array(ICON_MAX_BYTES + 1);
  big.set(PNG);
  assert.ok(!isPngIcon(big));
});

test('the picture of the connections is a PNG by its content, up to a megabyte, and an icon stays small', () => {
  const png = (n: number) => {
    const b = new Uint8Array(n);
    b.set(PNG);
    return b;
  };
  assert.ok(GRAPH_MAX_BYTES > ICON_MAX_BYTES);
  assert.ok(isPng(png(300 * 1024), GRAPH_MAX_BYTES), 'a large picture is one');
  assert.ok(!isPngIcon(png(300 * 1024 + ICON_MAX_BYTES)), 'but not an icon');
  assert.ok(!isPng(png(GRAPH_MAX_BYTES + 1), GRAPH_MAX_BYTES));
  assert.ok(!isPng(new TextEncoder().encode('<svg onload="x()"></svg>'), GRAPH_MAX_BYTES));
  assert.ok(!isPng(Uint8Array.from(PNG.slice(0, 7)), GRAPH_MAX_BYTES));
});

test('the status word is what the README says after Status, when it is a word or two', () => {
  assert.equal(statusWord('Status: in use, no versioned release yet. The hub reads'), 'in use');
  assert.equal(statusWord('Status: alpha.'), 'alpha');
  assert.equal(statusWord('Status (2026-11-14): Alpha, Phase 0.'), 'alpha');
  assert.equal(statusWord('Status: early development. No release yet.'), 'early development');
  // A sentence is no status word; neither is a text without the marker.
  assert.equal(statusWord('Status: the hub reads and writes the vault of this machine.'), null);
  assert.equal(statusWord('Experimental, use with care.'), null);
  assert.equal(statusWord(null), null);
});

test('a kit says how to use it in the first code block under Using it', () => {
  const readme = md(
    '# appkit',
    '',
    '## Using it',
    '',
    'There are no releases on crates.io. An app depends on a tag:',
    '',
    '```toml',
    '[dependencies]',
    'appkit-hub = { git = "https://github.com/x/appkit", tag = "v0.1.0" }',
    '```',
  );
  assert.equal(
    useSnippet(readme),
    '[dependencies]\nappkit-hub = { git = "https://github.com/x/appkit", tag = "v0.1.0" }',
  );
  assert.equal(useSnippet(md('## Usage', '```', 'run', '```')), 'run');
  assert.equal(useSnippet(md('## Install', '```', 'run', '```')), null);
  assert.equal(useSnippet(md('## User data', '```', 'run', '```')), null);
});

test('a web variant says how to open it: the clone command and the step that opens its page', () => {
  const readme = md(
    '# tasks-web',
    '',
    '## Now: the probe',
    '',
    '```',
    'git clone https://github.com/x/tasks-web.git',
    '```',
    '',
    '1. Check the file: `Get-FileHash probe.html` must match.',
    '2. Open `file:///C:/repos/tasks-web/probe.html` in Chrome (adjust the path).',
    '',
    '## Now: the page',
    '',
    '1. `git pull`, then check the file.',
    '2. Open `file:///C:/repos/tasks-web/tasks.html` in Chrome (adjust the path)',
    '   and **bookmark** it, see [the notes](NOTES.md).',
    '3. Press "Choose folder".',
  );
  assert.deepEqual(webOpen(readme, 'tasks-web'), {
    clone: 'git clone https://github.com/x/tasks-web.git',
    step: 'Open `file:///C:/repos/tasks-web/tasks.html` in Chrome (adjust the path) and bookmark it, see the notes.',
  });
  // Without a step for the page of its own name, the first step that opens a local file.
  assert.deepEqual(webOpen(readme, 'other-web'), {
    clone: 'git clone https://github.com/x/tasks-web.git',
    step: 'Open `file:///C:/repos/tasks-web/probe.html` in Chrome (adjust the path).',
  });
  // A step in a code fence is an example; no step at all is no way to open it.
  assert.equal(webOpen(md('```', '1. Open `file:///x.html`', '```'), 'x-web'), null);
  assert.equal(webOpen(md('# x', '', 'Some text.'), 'x-web'), null);
});

test('a link whose label is a code span comes down to the code', () => {
  assert.equal(
    plainKeepCode('see [`:Git`](docs/git.md) and **the `*-web` pages**'),
    'see `:Git` and the `*-web` pages',
  );
});

test('a badge (an image that is a link) leaves nothing behind', () => {
  const badges = '[![License](https://img.shields.io/x.svg)](LICENSE) [![CI](a.svg)](b) text';
  assert.equal(plainMarkdown(badges), 'text');
  assert.equal(plainKeepCode(badges), 'text');
});
