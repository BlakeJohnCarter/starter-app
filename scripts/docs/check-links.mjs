#!/usr/bin/env node
// Fails if a Markdown file links to a repo path that does not exist (ForeverShared had a whole
// plan folder that every doc linked to and nobody noticed was gone).
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const skip = new Set(['node_modules', '.git', 'dist', 'playwright-report', 'test-results']);
const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (p.endsWith('.md')) files.push(p);
  }
})('.');

const broken = [];
for (const file of files) {
  const text = readFileSync(file, 'utf8');
  for (const [, target] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^(https?:|mailto:|#)/.test(target)) continue;
    const path = resolve(dirname(file), target.split('#')[0]);
    if (!existsSync(path)) broken.push(`${file}: ${target}`);
  }
}
broken.forEach((b) => console.log(`broken link  ${b}`));
console.log(`Checked ${files.length} Markdown files: ${broken.length} broken link(s).`);
process.exit(broken.length ? 1 : 0);
