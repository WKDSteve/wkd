// A build of the site from the fixture repositories in test/fixtures/profile-repos (a plugin and an app, each with a
// page profile, and two web variants, testing-web with a profile and tasks-web without) instead of the real checkouts: what test/browser/profile.browser.mjs checks and what the test sheets of
// the profile blocks open (scripts/serve-fixtures.mjs, the sheet app `fixtures`). The real build of dist/ stays what it
// is, and no other repository needs a profile for these checks.
import { execFile } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const root = fileURLToPath(new URL('../..', import.meta.url));
const fixtures = join(root, 'test', 'fixtures', 'profile-repos');

/**
 * Builds the fixtures into `out` (below the checkout: Astro moves its files into the output by renaming them, which
 * works on one drive only) and returns the log of the build and a function that removes the copied fixtures and the
 * output again.
 * @param {string} out
 * @returns {Promise<{ log: string, cleanup: () => void }>}
 */
export async function buildProfileFixtures(out) {
  const tmp = mkdtempSync(join(tmpdir(), 'wkd-profile-'));
  const cleanup = () => {
    rmSync(tmp, { recursive: true, force: true });
    rmSync(out, { recursive: true, force: true });
  };
  const repos = join(tmp, 'repos');
  cpSync(fixtures, repos, { recursive: true });
  // The loader takes a folder with .git as a checkout; git itself then finds no commits, which the loader allows.
  for (const name of readdirSync(repos)) mkdirSync(join(repos, name, '.git'));
  rmSync(out, { recursive: true, force: true });
  try {
    const built = await promisify(execFile)(
      process.execPath,
      [join(root, 'node_modules', 'astro', 'bin', 'astro.mjs'), 'build', '--outDir', out],
      {
        cwd: root,
        // Without the cache of the drawn diagrams: the warnings of a file that cannot be drawn come every time.
        env: { ...process.env, PLUGINS_DIR: repos, WKD_DIAGRAM_CACHE: '0' },
        maxBuffer: 64 * 1024 * 1024,
        windowsHide: true,
      },
    );
    return { log: `${built.stdout}\n${built.stderr}`, cleanup };
  } catch (e) {
    cleanup();
    throw new Error(`the build of the fixtures failed: ${e.stderr || e.message}`);
  }
}
