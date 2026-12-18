#!/usr/bin/env node
// Screenshots of the mdview.nvim preview with its group bar for public/shots/mdview/, with invented data only.
//
//   node scripts/shots/shot-mdview.mjs [--out=<folder>]
//
// What is real: the relay binary and the client bundle of the mdview.nvim checkout (`native/server/mdview-server`,
// `dist/client`), started on a port of their own, rendering a demo document. What is played: Neovim. The lists of
// tabs and buffers are POSTed to /control exactly as `lua/mdview/adapter/ws_client.lua` sends them (the way the e2e
// test `TESTS/browser/tab_bar.e2e.mjs` of mdview.nvim does it), because a screenshot must not show a real session
// (paths, cases, customer names). Every name below is invented.
// Writes <name>.png and <name>.webp to out/shots/mdview/ (ignored by git), at deviceScaleFactor 2. Look at them,
// then copy the .webp files into public/shots/mdview/ (shots.json there holds size and caption).
// REPOS_DIR (or PLUGINS_DIR) names the folder of the checkouts; without it, the parent of this repository.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from '../../test/browser/chrome.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../..');
const args = process.argv.slice(2);
const flag = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const out = resolve(flag('out') ?? join(repo, 'out/shots/mdview'));
const reposDir = resolve(
  process.env.REPOS_DIR ?? process.env.PLUGINS_DIR ?? join(repo, '../../..'),
);
const plugin = join(reposDir, 'mdview.nvim');
const exe = join(
  plugin,
  'native/server',
  process.platform === 'win32' ? 'mdview-server.exe' : 'mdview-server',
);
const webRoot = join(plugin, 'dist/client');
for (const p of [exe, join(webRoot, 'index.html')]) {
  if (!existsSync(p)) {
    console.error(`missing: ${p} (build mdview.nvim: npm run build:go, npm run build)`);
    process.exit(2);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const token = 'shot-token';
const port = 43900 + Math.floor(Math.random() * 90);
const base = `http://127.0.0.1:${port}`;
const key = 'demo/lumen/README.md';

const doc = `# lumen.nvim

A colorscheme that follows the time of day: warm in the evening, cool at noon.

## Install

\`\`\`lua
{ "example/lumen.nvim", opts = { follow = "sun" } }
\`\`\`

## Features

- **Daylight curve**: the palette moves between three anchors, no timers.
- **Terminal colors**: the same palette in the embedded terminal.
- **Plugin themes**: highlight groups for the common pickers and statuslines.

## Commands

\`:Lumen noon\` pins the cool palette, \`:Lumen dusk\` the warm one, \`:Lumen auto\` follows the clock again.

`;

const buf = (id, name, current = false, modified = false) => ({
  id,
  name,
  md: true,
  modified,
  current,
});
const groups = [
  {
    id: 1,
    nr: 1,
    current: false,
    buffers: [buf(1, 'README.md', true), buf(2, 'CHANGELOG.md')],
  },
  {
    id: 7,
    nr: 2,
    current: true,
    buffers: [buf(3, 'README.md', true), buf(4, 'palette.md'), buf(5, 'roadmap.md', false, true)],
  },
  {
    id: 9,
    nr: 3,
    current: false,
    buffers: [buf(6, 'notes.md', true), buf(7, 'install.md')],
  },
];
const files = [
  'README.md',
  'CHANGELOG.md',
  'docs/palette.md',
  'docs/install.md',
  'docs/roadmap.md',
  'notes.md',
];

const post = (path, body) =>
  fetch(`${base}${path}key=${encodeURIComponent(key)}&token=${token}`, { method: 'POST', body });
const update = (body) => post('/update?', body);
const control = (fields) => post('/control?', JSON.stringify(fields));

const SHOTS = [
  { name: 'group-bar', dark: false, steps: async () => {} },
  { name: 'group-bar-dark', dark: true, steps: async () => {} },
  {
    name: 'open-file',
    dark: false,
    steps: async (page) => {
      await page.eval(
        `document.querySelector('#mdview-groupbar [data-href="mdview-tab:files"]').click()`,
      );
      await sleep(300);
      await control({ files: { cwd: '~/lumen', list: files, truncated: false } });
      await page.until(
        `!!document.querySelector('#mdview-filepicker[open]')`,
        'the file dialog',
        5000,
      );
    },
  },
];

mkdirSync(out, { recursive: true });
const relay = spawn(
  exe,
  ['--port', String(port), '--token', token, '--web-root', webRoot, '--open=false'],
  {
    stdio: ['ignore', 'ignore', 'ignore'],
  },
);
let page;
let failed = false;
try {
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(`${base}/health`)).ok) break;
    } catch {
      /* not up yet */
    }
    await sleep(100);
  }
  page = await launch({ width: 1000, height: 640 });
  for (const shot of SHOTS) {
    await page.send('Emulation.setDeviceMetricsOverride', {
      width: 1000,
      height: 640,
      deviceScaleFactor: 2,
      mobile: false,
    });
    await page.send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-color-scheme', value: shot.dark ? 'dark' : 'light' }],
    });
    await update(doc);
    await page.goto(`${base}/?key=${encodeURIComponent(key)}&token=${token}&tabbar=1&nav=1`);
    await page.until(`document.body.innerText.includes('Daylight curve')`, 'the document', 15000);
    await control({ groups, caseDir: 'Cases' });
    await page.until(`!!document.getElementById('mdview-groupbar')`, 'the group bar', 5000);
    await shot.steps(page);
    await sleep(700);
    for (const format of ['png', 'webp']) {
      const r = await page.send('Page.captureScreenshot', {
        format,
        ...(format === 'webp' ? { quality: 82 } : {}),
      });
      writeFileSync(join(out, `${shot.name}.${format}`), Buffer.from(r.result.data, 'base64'));
    }
    console.log('shot', join(out, `${shot.name}.webp`));
  }
  const errors = page.logs.filter((l) => /^(error|exception):/.test(l));
  if (errors.length > 0) console.log('the page reported:', JSON.stringify(errors.slice(0, 10)));
} catch (e) {
  failed = true;
  console.error(e);
} finally {
  await page?.close();
  relay.kill();
}
process.exit(failed ? 1 : 0);
