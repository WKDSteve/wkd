#!/usr/bin/env node
// Builds the site from the fixture repositories of the page profile (test/fixtures/profile-repos: a plugin and an
// app whose profiles ask for every block, and two web variants, one with and one without a profile) and serves it
// under /wkd, as GitHub Pages does, printing its address: the app `fixtures` of the test sheets (.testing.lua) whose
// blocks no real repository asks for yet. It ends when its stdin
// is closed, which is how testing.nvim ends an app, or on Ctrl+C, and removes the build then.
//
//   node scripts/serve-fixtures.mjs
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../test/browser/chrome.mjs';
import { buildProfileFixtures } from '../test/browser/profile-fixtures.mjs';

const out = join(
  fileURLToPath(new URL('..', import.meta.url)),
  'node_modules',
  '.wkd-sheet-fixtures',
  'dist',
);
const { cleanup } = await buildProfileFixtures(out);
const server = await serve(out);
console.log(server.url);
const stop = () =>
  server.close().finally(() => {
    cleanup();
    process.exit(0);
  });
process.stdin.resume();
process.stdin.on('end', stop);
process.stdin.on('close', stop);
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
