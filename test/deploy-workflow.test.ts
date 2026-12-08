import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

// The deploy workflow uploads the Lighthouse reports as an artifact. The step is read as text (no YAML parser is a
// dependency): the block of the step runs from its `- name:` line to the next one at the same indentation.
const workflow = readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');

const REGISTRY = new URL('../src/data/registry.json', import.meta.url);

function step(name: string): string {
  const lines = workflow.split(/\r?\n/);
  const start = lines.findIndex((l) => l.trim() === `- name: ${name}`);
  const first = lines[start];
  assert.ok(first !== undefined, `no step "${name}" in deploy.yml`);
  const indent = first.indexOf('-');
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => {
    const i = l.search(/\S/);
    return i >= 0 && i <= indent && !l.trim().startsWith('#');
  });
  return [first, ...(end < 0 ? rest : rest.slice(0, end))].join('\n');
}

const { CI } = process.env;
delete process.env.CI;
const config = createRequire(import.meta.url)('../lighthouserc.cjs');
if (CI !== undefined) process.env.CI = CI;

test('the Lighthouse reports step uploads the hidden folder lighthouserc.cjs writes to', () => {
  const block = step('Lighthouse reports');
  const outputDir: string = config.ci.upload.outputDir;
  const path = block.match(/^\s*path:\s*(\S+)\s*$/m)?.[1];
  assert.equal(path?.replace(/\/$/, ''), outputDir);
  // upload-artifact (v4.4 and later) leaves out files and folders whose name starts with a dot unless told otherwise:
  // every deploy uploaded nothing before (run 47865174810).
  if (outputDir.split('/').some((part) => part.startsWith('.'))) {
    assert.match(block, /^\s*include-hidden-files:\s*true\s*$/m);
  }
});

test('the repository that holds the folder of another entry is cloned with its trees, every other one treeless', (t) => {
  const block = step('Clone plugin repositories');
  // the program of the jq call that lists the clones: between `jq -r '` and `' src/data/registry.json`
  const program = block.match(/jq -r '([^']+)' src\/data\/registry\.json/)?.[1];
  assert.ok(program, 'the clone list is a jq call on the registry');
  assert.match(block, /--filter=\$filter/, 'the clone takes the filter of its line');
  let out: string;
  try {
    out = execFileSync('jq', ['-r', program, fileURLToPath(REGISTRY)], { encoding: 'utf8' });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') {
      t.diagnostic('n/a  jq is not installed here');
      return;
    }
    throw e;
  }
  const lines = out.trim().split(/\r?\n/);
  const reg = JSON.parse(readFileSync(REGISTRY, 'utf8')) as {
    plugins: { name: string; in?: string }[];
  };
  const hosts = new Set(reg.plugins.flatMap((p) => (p.in ? [p.in] : [])));
  assert.ok(hosts.size > 0, 'the registry has an entry in a folder of another repository');
  assert.deepEqual(
    lines,
    reg.plugins
      .filter((p) => p.in === undefined)
      .map((p) => `${p.name} ${hosts.has(p.name) ? 'blob:none' : 'tree:0'}`),
  );
});
