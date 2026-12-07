import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';

// The deploy workflow uploads the Lighthouse reports as an artifact. The step is read as text (no YAML parser is a
// dependency): the block of the step runs from its `- name:` line to the next one at the same indentation.
const workflow = readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');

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
