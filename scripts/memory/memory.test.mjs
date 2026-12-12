// @vitest-environment node
// Tests for the memory store, the dreaming gates and the PreToolUse hook. Runs with npm test.
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ConflictError,
  PermissionError,
  buildIndex,
  parseFrontmatter,
  readLedger,
  readMemory,
  rollbackMemory,
  searchMemory,
  serializeFrontmatter,
  verifyStore,
  writeMemory,
} from './lib.mjs';
import { applyProposal, clusterSignals, collect, extractSignals, redact, validateProposals } from './dream-lib.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function doc(fm, body = '# Body\n') {
  return serializeFrontmatter({ id: 'x', title: 'T', description: 'd', zone: 'domain', version: 1, updated: '2026-01-01', updated_by: 'human', ...fm }, body);
}

function sandbox() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mem-'));
  fs.mkdirSync(path.join(root, 'memory/core'), { recursive: true });
  fs.mkdirSync(path.join(root, 'memory/domain'), { recursive: true });
  fs.mkdirSync(path.join(root, 'memory/decisions'), { recursive: true });
  // Repo config, plus a create-only decisions zone so that permission is tested even when a
  // project keeps its decisions in docs/decisions instead.
  const config = JSON.parse(fs.readFileSync(path.join(repo, 'memory/memory.config.json'), 'utf8'));
  config.zones.decisions ??= { label: 'Decisions', agent: 'create', description: 'test' };
  config.required_frontmatter.decisions ??= ['status'];
  config.decision_statuses ??= ['proposed', 'open', 'accepted', 'superseded', 'rejected'];
  config.limits.max_lines.decisions ??= 60;
  fs.writeFileSync(path.join(root, 'memory/memory.config.json'), JSON.stringify(config));
  return root;
}

const agent = { actor: 'agent:test', session: 's1', reason: 'test' };

test('frontmatter round-trips scalars, lists and colons', () => {
  const text = doc({ tags: ['a', 'b'], description: 'has: a colon' });
  const { data, body } = parseFrontmatter(text);
  assert.deepEqual(data.tags, ['a', 'b']);
  assert.equal(data.description, 'has: a colon');
  assert.equal(data.version, 1);
  assert.equal(body, '# Body\n');
});

test('create then update stamps version, author, ledger', () => {
  const root = sandbox();
  const e1 = writeMemory(root, { rel: 'memory/domain/a.md', content: doc({}), base: 'new', ...agent });
  assert.equal(e1.op, 'create');
  assert.equal(e1.version, 1);
  const cur = readMemory(root, 'memory/domain/a.md');
  assert.equal(parseFrontmatter(cur.text).data.updated_by, 'agent:test');
  const e2 = writeMemory(root, { rel: 'memory/domain/a.md', content: doc({}, '# Changed\n'), base: cur.hash, ...agent });
  assert.equal(e2.version, 2);
  assert.equal(readLedger(root).length, 2);
});

test('stale base hash is a conflict and nothing is written', () => {
  const root = sandbox();
  writeMemory(root, { rel: 'memory/domain/a.md', content: doc({}), base: 'new', ...agent });
  const first = readMemory(root, 'memory/domain/a.md').hash;
  writeMemory(root, { rel: 'memory/domain/a.md', content: doc({}, '# Other writer\n'), base: first, ...agent });
  assert.throws(
    () => writeMemory(root, { rel: 'memory/domain/a.md', content: doc({}, '# Mine\n'), base: first, ...agent }),
    ConflictError,
  );
  assert.match(readMemory(root, 'memory/domain/a.md').text, /Other writer/);
  assert.throws(() => writeMemory(root, { rel: 'memory/domain/b.md', content: doc({}), base: first, ...agent }), ConflictError);
});

test('agents cannot write core or edit an existing decision; humans can', () => {
  const root = sandbox();
  const core = doc({ zone: 'core' });
  assert.throws(() => writeMemory(root, { rel: 'memory/core/x.md', content: core, base: 'new', ...agent }), PermissionError);
  writeMemory(root, { rel: 'memory/core/x.md', content: core, base: 'new', actor: 'human', reason: 'seed' });
  const dec = doc({ zone: 'decisions', status: 'proposed' });
  writeMemory(root, { rel: 'memory/decisions/D-1.md', content: dec, base: 'new', ...agent });
  const h = readMemory(root, 'memory/decisions/D-1.md').hash;
  assert.throws(() => writeMemory(root, { rel: 'memory/decisions/D-1.md', content: dec, base: h, ...agent }), PermissionError);
  assert.throws(() => writeMemory(root, { rel: 'memory/../x.md', content: dec, base: 'new', ...agent }), PermissionError);
  assert.throws(() => writeMemory(root, { rel: 'memory/domain/c.md', content: doc({}), base: 'new', actor: 'bot', reason: 'r' }), PermissionError);
});

test('validation rejects a workflow without "when"', () => {
  const root = sandbox();
  fs.mkdirSync(path.join(root, 'memory/workflows'));
  assert.throws(
    () => writeMemory(root, { rel: 'memory/workflows/w.md', content: doc({ zone: 'workflows' }), base: 'new', ...agent }),
    /missing "when"/,
  );
});

test('rollback restores an earlier version as a new version', () => {
  const root = sandbox();
  writeMemory(root, { rel: 'memory/domain/a.md', content: doc({}, '# One\n'), base: 'new', ...agent });
  const h1 = readMemory(root, 'memory/domain/a.md').hash;
  writeMemory(root, { rel: 'memory/domain/a.md', content: doc({}, '# Two\n'), base: h1, ...agent });
  const e = rollbackMemory(root, { rel: 'memory/domain/a.md', to: '-1', ...agent });
  assert.equal(e.op, 'rollback');
  assert.equal(e.version, 3);
  assert.match(readMemory(root, 'memory/domain/a.md').text, /# One/);
});

test('index and search use frontmatter; verify flags hand edits and dead references', () => {
  const root = sandbox();
  writeMemory(root, { rel: 'memory/domain/a.md', content: doc({ description: 'weekly prompt emails' }, 'See `src/nope.ts`.\n'), base: 'new', ...agent });
  fs.writeFileSync(path.join(root, 'memory/INDEX.md'), buildIndex(root));
  assert.equal(searchMemory(root, 'weekly prompt')[0].rel, 'memory/domain/a.md');
  let v = verifyStore(root);
  assert.deepEqual(v.errors, []);
  assert.ok(v.warnings.some((w) => w.includes('src/nope.ts')));
  fs.appendFileSync(path.join(root, 'memory/domain/a.md'), 'hand edit\n');
  v = verifyStore(root);
  assert.ok(v.warnings.some((w) => w.includes('edited outside the tool')));
});

// ---------- dreaming ----------

const transcript = (session, errorText, userText) =>
  [
    { type: 'assistant', sessionId: session, message: { content: [{ type: 'tool_use', id: 't1', name: 'Bash', input: {} }] } },
    { type: 'user', sessionId: session, message: { content: [{ type: 'tool_result', tool_use_id: 't1', is_error: true, content: errorText }] } },
    { type: 'user', sessionId: session, message: { content: userText } },
    'not json',
  ]
    .map((x) => (typeof x === 'string' ? x : JSON.stringify(x)))
    .join('\n');

test('signals: tool errors and corrections, redacted and clustered by session', () => {
  const a = extractSignals(transcript('s1', 'npm ci failed at /home/a/x line 12', "No, don't use npm ci, mail me at a@b.com"), 'f1');
  const b = extractSignals(transcript('s2', 'npm ci failed at /home/b/y line 99', 'looks good'), 'f2');
  assert.equal(a.length, 2);
  assert.equal(b.length, 1);
  assert.ok(!a[1].excerpt.includes('a@b.com'));
  const clusters = clusterSignals([...a, ...b]);
  assert.equal(clusters[0].kind, 'tool_error');
  assert.equal(clusters[0].sessions, 2);
  assert.equal(redact('?access=abc123&x=1'), '?access=<redacted>&x=1');
});

function dreamSandbox() {
  const root = sandbox();
  writeMemory(root, { rel: 'memory/domain/ship.md', content: doc({ description: 'shipping' }, '# Ship\n\nInstall with npm.\n'), base: 'new', ...agent });
  const dir = path.join(root, 'transcripts');
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 's1.jsonl'), transcript('s1', 'npm ci failed: lockfile missing', 'ok'));
  fs.writeFileSync(path.join(dir, 's2.jsonl'), transcript('s2', 'npm ci failed: lockfile missing', 'ok'));
  fs.writeFileSync(path.join(dir, 's3.jsonl'), transcript('s3', 'deno: command not found', 'ok'));
  const bundle = collect(root, { days: 7, transcriptDirs: [dir], runId: 'r1' });
  return { root, bundle };
}

test('gates: evidence must exist, mistakes must recur, edits must match exactly', () => {
  const { root, bundle } = dreamSandbox();
  const recurring = bundle.clusters.find((c) => c.sessions === 2).id;
  const once = bundle.clusters.find((c) => c.sessions === 1).id;
  const base = { kind: 'recurring_mistake', target: 'memory/domain/ship.md', op: 'replace', old: 'Install with npm.', new: 'Install with npm install --no-package-lock, never npm ci.', confidence: 'high', rationale: 'r' };
  const { accepted, rejected } = validateProposals(root, bundle, {
    proposals: [
      { ...base, id: 'good', evidence: [recurring] },
      { ...base, id: 'one-off', evidence: [once] },
      { ...base, id: 'made-up', evidence: ['E999'] },
      { ...base, id: 'bad-old', old: 'not in file', evidence: [recurring] },
      { ...base, id: 'scratch', target: 'memory/scratch/x.md', evidence: [recurring] },
    ],
  });
  assert.deepEqual(accepted.map((p) => p.id), ['good']);
  assert.equal(accepted[0].prevalence.sessions, 2);
  assert.deepEqual(rejected.map((p) => p.id).sort(), ['bad-old', 'made-up', 'one-off', 'scratch']);
});

test('apply: CAS write, auto-rebase when safe, conflict when the edit no longer applies', () => {
  const { root, bundle } = dreamSandbox();
  const ev = bundle.clusters.find((c) => c.sessions === 2).id;
  const p = { kind: 'recurring_mistake', target: 'memory/domain/ship.md', op: 'replace', old: 'Install with npm.', new: 'Never npm ci.', confidence: 'high', rationale: 'r', evidence: [ev] };
  const [a] = validateProposals(root, bundle, { proposals: [{ ...p, id: 'a' }] }).accepted;

  // someone edits a different line after the dream ran → safe rebase
  const cur = readMemory(root, 'memory/domain/ship.md');
  writeMemory(root, { rel: 'memory/domain/ship.md', content: cur.text.replace('# Ship', '# Shipping'), base: cur.hash, ...agent });
  const r1 = applyProposal(root, 'r1', a, { actor: 'human', approver: 'human' });
  assert.equal(r1.status, 'applied');
  assert.match(r1.detail, /rebased/);
  assert.match(readMemory(root, 'memory/domain/ship.md').text, /Never npm ci\./);
  assert.equal(readLedger(root).at(-1).op, 'dream-apply');

  // applying the same proposal again: "old" is gone → conflict, file untouched
  const before = readMemory(root, 'memory/domain/ship.md').hash;
  const r2 = applyProposal(root, 'r1', a, { actor: 'human', approver: 'human' });
  assert.equal(r2.status, 'conflict');
  assert.equal(readMemory(root, 'memory/domain/ship.md').hash, before);
});

test('the repo memory store itself verifies with no errors', () => {
  const { errors } = verifyStore(repo);
  assert.deepEqual(errors, []);
});

// ---------- PreToolUse hook ----------

import { spawnSync } from 'node:child_process';

function hook(payload) {
  return spawnSync(process.execPath, [path.join(repo, '.claude/hooks/memory-guard.mjs')], { input: JSON.stringify(payload), encoding: 'utf8' }).status;
}

test('hook blocks agents acting as human, applying dreams and writing core/log', () => {
  const bash = (command) => hook({ tool_name: 'Bash', tool_input: { command } });
  assert.equal(bash('npm run memory -- write memory/core/x.md --actor human --reason r'), 2);
  assert.equal(bash('npm run memory -- record memory/domain/a.md --actor=human'), 2);
  assert.equal(bash('npm run dream -- apply 2026-12-09-ab all --actor agent:x'), 2);
  assert.equal(bash('node scripts/memory/dream.mjs apply r1 p1'), 2);
  assert.equal(bash('echo x >> memory/log/changes.jsonl'), 2);
  assert.equal(bash('sed -i s/a/b/ memory/core/guardrails.md'), 2);
  assert.equal(hook({ tool_name: 'Write', tool_input: { file_path: '/repo/memory/core/product-scope.md' } }), 2);
  // Fails closed: any command text naming these is blocked, prose included. Edit docs with the Edit tool.
  assert.equal(bash('git commit -m "docs: never pass --actor human"'), 2);
  // allowed
  assert.equal(bash('npm run memory -- write memory/domain/a.md --base abc --from /tmp/a --actor agent:claude --reason r'), 0);
  assert.equal(bash('npm run dream -- run --runner file'), 0);
  assert.equal(bash('cat memory/core/guardrails.md'), 0);
  assert.equal(hook({ tool_name: 'Edit', tool_input: { file_path: '/repo/memory/domain/qr-codes.md' } }), 0);
});
