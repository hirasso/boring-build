import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Keeps the AGENTS.md index in sync with the docs it points to */
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (file: string) => readFileSync(join(root, file), 'utf8');
const agents = read('AGENTS.md');
const docs = readdirSync(join(root, 'docs'), { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('.md'))
  .map((file) => `docs/${file}`);

const getMatches = (file: string, pattern: RegExp) => [...read(file).matchAll(pattern)].map((match) => match[1]);

test('AGENTS.md links every doc', () => {
  for (const file of docs) {
    assert.ok(agents.includes(`](${file})`), `${file} missing in AGENTS.md`);
  }
});

test('AGENTS.md lists every option and hook', () => {
  for (const file of ['README.md', ...docs]) {
    for (const name of getMatches(file, /^### `(\w+)/gm)) {
      assert.match(agents, new RegExp(`\`${name}[(\`]`), `${file}: \`${name}\` missing in AGENTS.md`);
    }
  }
});

test('AGENTS.md lists every recipe', () => {
  for (const heading of getMatches('docs/recipes.md', /^## (.+)$/gm)) {
    assert.ok(agents.includes(`- ${heading}:`), `recipe "${heading}" missing in AGENTS.md`);
  }
});
