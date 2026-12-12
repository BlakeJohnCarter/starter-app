// Memory store primitives: frontmatter, hashing, zone permissions, compare-and-swap writes,
// change ledger and rollback. No dependencies, so it runs anywhere Node 20+ runs.
// Every write path (the `mem` CLI and the dreaming runner) goes through writeMemory().
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

export const MEMORY_DIR = 'memory';
export const LEDGER = 'memory/log/changes.jsonl';
export const OBJECTS = 'memory/.objects';
export const LOCK = 'memory/.lock';

export class ConflictError extends Error {
  constructor(rel, base, current) {
    super(`CONFLICT ${rel}: base ${short(base)} but current is ${short(current)}. Re-read, re-draft, retry.`);
    this.code = 'CONFLICT';
    this.rel = rel;
    this.base = base;
    this.current = current;
  }
}
export class PermissionError extends Error {
  constructor(msg) {
    super(msg);
    this.code = 'PERMISSION';
  }
}

export const sha256 = (s) => createHash('sha256').update(s, 'utf8').digest('hex');
export const short = (h) => (h && h !== 'new' ? h.slice(0, 12) : h);
export const today = () => new Date().toISOString().slice(0, 10);

export function findRoot() {
  if (process.env.MEMORY_ROOT) return path.resolve(process.env.MEMORY_ROOT);
  try {
    return execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return process.cwd();
  }
}

export function loadConfig(root) {
  return JSON.parse(fs.readFileSync(path.join(root, MEMORY_DIR, 'memory.config.json'), 'utf8'));
}

// ---------- frontmatter (flat keys, scalars and [a, b] lists only: keeps files tool-portable) ----------

export function parseFrontmatter(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) return { data: null, body: text };
  const data = {};
  for (const line of m[1].split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const i = line.indexOf(':');
    if (i < 0) throw new Error(`Bad frontmatter line: "${line}"`);
    data[line.slice(0, i).trim()] = parseValue(line.slice(i + 1).trim());
  }
  return { data, body: text.slice(m[0].length) };
}

function parseValue(v) {
  if (v.startsWith('[') && v.endsWith(']')) {
    return v.slice(1, -1).split(',').map((s) => unquote(s.trim())).filter(Boolean);
  }
  if (/^-?\d+$/.test(v)) return Number(v);
  if (v === 'true' || v === 'false') return v === 'true';
  return unquote(v);
}

function unquote(s) {
  if (s.startsWith('"') && s.endsWith('"')) {
    try {
      return JSON.parse(s);
    } catch {
      return s.slice(1, -1);
    }
  }
  if (s.startsWith("'") && s.endsWith("'")) return s.slice(1, -1);
  return s;
}

export function serializeFrontmatter(data, body) {
  const fmt = (v) => {
    if (Array.isArray(v)) return `[${v.join(', ')}]`;
    if (typeof v === 'string' && (/[:#[\]]/.test(v) || v.trim() !== v || v === '')) return JSON.stringify(v);
    return String(v);
  };
  const lines = Object.entries(data).map(([k, v]) => `${k}: ${fmt(v)}`);
  return `---\n${lines.join('\n')}\n---\n${body}`;
}

// ---------- zones & permissions ----------

export function normalizeRel(rel) {
  const r = rel.replace(/\\/g, '/').replace(/^\.\//, '');
  if (!r.startsWith(`${MEMORY_DIR}/`) || r.includes('..')) throw new PermissionError(`Path must be inside ${MEMORY_DIR}/: ${rel}`);
  return r;
}

export function zoneOf(rel) {
  return normalizeRel(rel).split('/')[1];
}

export function isActorHuman(actor) {
  return actor === 'human';
}

export function checkActor(actor) {
  if (!actor || !(actor === 'human' || /^agent:[a-z0-9._-]+$/.test(actor))) {
    throw new PermissionError(`--actor must be "human" or "agent:<name>" (got "${actor}")`);
  }
}

/** Returns null when allowed, or a reason string when refused. */
export function permissionFor(config, rel, actor, exists) {
  const zone = zoneOf(rel);
  const z = config.zones[zone];
  if (!z) return `Unknown zone "${zone}". Writable zones: ${Object.keys(config.zones).join(', ')}`;
  if (!rel.endsWith('.md')) return 'Only .md memory files are written through this tool';
  if (isActorHuman(actor)) return null;
  switch (z.agent) {
    case 'write':
      return null;
    case 'create':
      return exists ? `Zone "${zone}" is create-only for agents: add a new file, or propose a change for human approval` : null;
    case 'read':
      return `Zone "${zone}" is protected: agents may read it and propose changes via dreaming, never write it`;
    default:
      return `Zone "${zone}" has no agent write access`;
  }
}

// ---------- validation ----------

export function validateMemoryFile(config, rel, text) {
  const errors = [];
  const zone = zoneOf(rel);
  const { data } = parseFrontmatter(text);
  if (!data) return [`${rel}: missing frontmatter`];
  const required = [...(config.required_frontmatter['*'] || []), ...(config.required_frontmatter[zone] || [])];
  for (const k of required) if (data[k] === undefined || data[k] === '') errors.push(`${rel}: missing "${k}"`);
  if (data.zone && data.zone !== zone) errors.push(`${rel}: zone "${data.zone}" does not match folder "${zone}"`);
  if (data.description && String(data.description).length > config.limits.description_max) {
    errors.push(`${rel}: description over ${config.limits.description_max} chars (it is loaded into the index; keep it short)`);
  }
  if (data.updated_by && data.updated_by !== 'human' && !/^agent:/.test(data.updated_by)) {
    errors.push(`${rel}: updated_by must be "human" or "agent:<name>"`);
  }
  if (data.status && zone === 'decisions' && !config.decision_statuses.includes(data.status)) {
    errors.push(`${rel}: status must be one of ${config.decision_statuses.join(', ')}`);
  }
  const lines = text.split('\n').length;
  const max = config.limits.max_lines[zone];
  if (max && lines > max) errors.push(`${rel}: ${lines} lines exceeds ${max} for zone "${zone}" (split it)`);
  return errors;
}

// ---------- lock ----------

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

export function withLock(root, config, fn) {
  const lockPath = path.join(root, LOCK);
  const deadline = Date.now() + config.lock.wait_ms;
  for (;;) {
    try {
      const fd = fs.openSync(lockPath, 'wx');
      fs.writeSync(fd, `${process.pid} ${new Date().toISOString()}\n`);
      fs.closeSync(fd);
      break;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      const age = Date.now() - fs.statSync(lockPath).mtimeMs;
      if (age > config.lock.stale_ms) {
        fs.rmSync(lockPath, { force: true });
        continue;
      }
      if (Date.now() > deadline) throw new Error(`Memory store is locked (${LOCK}); another write is in progress`);
      sleep(50);
    }
  }
  try {
    return fn();
  } finally {
    fs.rmSync(lockPath, { force: true });
  }
}

// ---------- store ----------

export function readMemory(root, rel) {
  const r = normalizeRel(rel);
  const abs = path.join(root, r);
  if (!fs.existsSync(abs)) return { rel: r, exists: false, text: null, hash: 'new' };
  const text = fs.readFileSync(abs, 'utf8');
  return { rel: r, exists: true, text, hash: sha256(text) };
}

function hashMatches(base, current) {
  if (base === 'new' || current === 'new') return base === current;
  return base.length >= 12 && current.startsWith(base);
}

function saveObject(root, text) {
  const dir = path.join(root, OBJECTS);
  fs.mkdirSync(dir, { recursive: true });
  const h = sha256(text);
  const p = path.join(dir, h);
  if (!fs.existsSync(p)) fs.writeFileSync(p, text);
  return h;
}

export function appendLedger(root, entry) {
  const p = path.join(root, LEDGER);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.appendFileSync(p, `${JSON.stringify(entry)}\n`);
}

export function readLedger(root) {
  const p = path.join(root, LEDGER);
  if (!fs.existsSync(p)) return [];
  return fs
    .readFileSync(p, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l));
}

/**
 * Compare-and-swap write. `base` is the hash the caller read before drafting ('new' for a file
 * that should not exist yet; 'any' only in zones with cas:false). Throws ConflictError when the
 * file changed since then, PermissionError when the actor may not write the zone.
 */
export function writeMemory(root, { rel, content, base, actor, session, reason, op }) {
  const config = loadConfig(root);
  const r = normalizeRel(rel);
  checkActor(actor);
  if (!reason || !reason.trim()) throw new PermissionError('--reason is required (it is the audit trail)');
  if (!base) throw new PermissionError('--base is required: pass the hash `mem read` gave you, or "new"');
  const zone = zoneOf(r);

  return withLock(root, config, () => {
    const cur = readMemory(root, r);
    const denied = permissionFor(config, r, actor, cur.exists);
    if (denied) throw new PermissionError(denied);
    const casOff = config.zones[zone].cas === false && base === 'any';
    if (!casOff && !hashMatches(base, cur.hash)) throw new ConflictError(r, base, cur.hash);

    const parsed = parseFrontmatter(content);
    if (!parsed.data) throw new PermissionError(`${r}: new content has no frontmatter`);
    const prev = cur.exists ? parseFrontmatter(cur.text).data || {} : {};
    const data = { ...parsed.data };
    data.zone = zone;
    data.version = (Number(prev.version) || 0) + 1;
    data.updated = today();
    data.updated_by = actor;
    if (session) data.source = session;
    const text = serializeFrontmatter(data, parsed.body);

    const errors = validateMemoryFile(config, r, text);
    if (errors.length) throw new PermissionError(`Validation failed:\n  ${errors.join('\n  ')}`);

    if (cur.exists) saveObject(root, cur.text);
    const abs = path.join(root, r);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    const tmp = `${abs}.tmp-${process.pid}`;
    fs.writeFileSync(tmp, text);
    fs.renameSync(tmp, abs);
    const hash = saveObject(root, text);

    const entry = {
      ts: new Date().toISOString(),
      path: r,
      op: op || (cur.exists ? 'update' : 'create'),
      actor,
      session: session || null,
      reason: reason.trim(),
      base: cur.hash,
      hash,
      version: data.version,
    };
    appendLedger(root, entry);
    return entry;
  });
}

/** Adopt a hand edit (made outside the tool) into the ledger without changing the file. */
export function recordMemory(root, { rel, actor, reason }) {
  const config = loadConfig(root);
  const r = normalizeRel(rel);
  checkActor(actor);
  return withLock(root, config, () => {
    const cur = readMemory(root, r);
    if (!cur.exists) throw new Error(`${r} does not exist`);
    const denied = permissionFor(config, r, actor, true);
    if (denied) throw new PermissionError(denied);
    const last = lastLedgerEntry(root, r);
    if (last && last.hash === cur.hash) return null;
    saveObject(root, cur.text);
    const entry = {
      ts: new Date().toISOString(),
      path: r,
      op: 'record',
      actor,
      session: null,
      reason,
      base: last ? last.hash : 'unknown',
      hash: cur.hash,
      version: Number(parseFrontmatter(cur.text).data?.version) || null,
    };
    appendLedger(root, entry);
    return entry;
  });
}

export function lastLedgerEntry(root, rel) {
  const entries = readLedger(root).filter((e) => e.path === rel);
  return entries[entries.length - 1] || null;
}

/** Find the content for a past hash: local object store first, then git history. */
export function findVersion(root, rel, hash) {
  const dir = path.join(root, OBJECTS);
  if (fs.existsSync(dir)) {
    const match = fs.readdirSync(dir).find((h) => hashMatches(hash, h));
    if (match) return fs.readFileSync(path.join(dir, match), 'utf8');
  }
  try {
    const commits = execFileSync('git', ['log', '--format=%H', '--follow', '--', rel], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      .split('\n')
      .filter(Boolean);
    for (const c of commits) {
      let text;
      try {
        text = execFileSync('git', ['show', `${c}:${rel}`], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      } catch {
        continue;
      }
      if (hashMatches(hash, sha256(text))) return text;
    }
  } catch {
    /* not a git checkout */
  }
  return null;
}

export function rollbackMemory(root, { rel, to, actor, session, reason }) {
  const r = normalizeRel(rel);
  const cur = readMemory(root, r);
  if (!cur.exists) throw new Error(`${r} does not exist`);
  let target = to;
  if (/^-\d+$/.test(String(to))) {
    // "-1" = the version before the current one, per the ledger
    const steps = Number(String(to).slice(1));
    const hist = readLedger(root).filter((e) => e.path === r);
    const idx = hist.length - 1 - steps;
    if (idx < 0) throw new Error(`Only ${hist.length} ledger entries for ${r}`);
    target = hist[idx].hash;
  }
  const text = findVersion(root, r, target);
  if (text === null) throw new Error(`No stored version of ${r} with hash ${short(target)}`);
  return writeMemory(root, {
    rel: r,
    content: text,
    base: cur.hash,
    actor,
    session,
    reason: `rollback to ${short(target)}: ${reason}`,
    op: 'rollback',
  });
}

// ---------- listing, index, search ----------

export function listMemoryFiles(root) {
  const out = [];
  const walk = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.name.startsWith('.')) continue;
      const abs = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        if (['log', 'dreams', 'schema'].includes(ent.name) && dir === path.join(root, MEMORY_DIR)) continue;
        walk(abs);
      } else if (ent.name.endsWith('.md') && !['README.md', 'INDEX.md', 'TEMPLATE.md'].includes(ent.name)) {
        out.push(path.relative(root, abs).replace(/\\/g, '/'));
      }
    }
  };
  walk(path.join(root, MEMORY_DIR));
  return out.sort();
}

export function buildIndex(root) {
  const config = loadConfig(root);
  const rows = listMemoryFiles(root).map((rel) => {
    const { data } = parseFrontmatter(fs.readFileSync(path.join(root, rel), 'utf8'));
    return { rel, zone: zoneOf(rel), ...(data || {}) };
  });
  const cell = (s) => String(s ?? '').replace(/\|/g, '\\|');
  let md =
    '# Memory index\n\n' +
    'Generated by `npm run memory -- index`. Do not edit by hand.\n' +
    'Read this, then open only the files your task needs (`npm run memory -- search <terms>`).\n';
  for (const [zone, z] of Object.entries(config.zones)) {
    const zr = rows.filter((r) => r.zone === zone);
    md += `\n## ${zone} — ${z.label}\n\nAgent access: **${z.agent}**. ${z.description}\n\n`;
    if (zone === 'scratch') {
      md += `${zr.length} scratchpad(s). Not loaded by default; dreaming reads them.\n`;
      continue;
    }
    if (!zr.length) {
      md += '_empty_\n';
      continue;
    }
    const isWf = zone === 'workflows';
    const isDec = zone === 'decisions';
    md += `| File | ${isWf ? 'When to use' : 'What it holds'} |${isDec ? ' Status |' : ''}\n|---|---|${isDec ? '---|' : ''}\n`;
    for (const r of zr) {
      md += `| [\`${r.rel.replace(`${MEMORY_DIR}/`, '')}\`](${r.rel.replace(`${MEMORY_DIR}/`, '')}) | ${cell(isWf ? r.when || r.description : r.description)} |${isDec ? ` ${cell(r.status)} |` : ''}\n`;
    }
  }
  return md;
}

export function searchMemory(root, query, limit = 8) {
  const terms = query.toLowerCase().split(/\s+/).filter((t) => t.length > 1);
  const results = [];
  for (const rel of listMemoryFiles(root)) {
    const text = fs.readFileSync(path.join(root, rel), 'utf8');
    const { data, body } = parseFrontmatter(text);
    const head = [data?.title, data?.description, data?.when, ...(data?.tags || [])].join(' ').toLowerCase();
    const lower = body.toLowerCase();
    let score = 0;
    for (const t of terms) {
      if (head.includes(t)) score += 5;
      score += Math.min(lower.split(t).length - 1, 5);
      if (rel.toLowerCase().includes(t)) score += 3;
    }
    if (score > 0) results.push({ rel, score, description: data?.description || '', hash: sha256(text) });
  }
  return results.sort((a, b) => b.score - a.score).slice(0, limit);
}

// ---------- verify ----------

const DEFAULT_PREFIXES = ['src', 'supabase', 'docs', 'scripts', 'tests', 'e2e', 'public', '.claude', '.github'];

/** Repo paths a memory file names in backticks that no longer exist (stale facts). */
export function deadReferences(root, text, prefixes = DEFAULT_PREFIXES) {
  const esc = prefixes.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const re = new RegExp(`\`((?:${esc})\\/[^\`\\s*]+?)\``, 'g');
  const dead = new Set();
  for (const m of text.matchAll(re)) {
    const p = m[1].replace(/[),.:;]+$/, '').replace(/\/$/, '');
    if (p.includes('{') || p.includes('<') || p.includes('…')) continue;
    if (!fs.existsSync(path.join(root, p))) dead.add(p);
  }
  return [...dead];
}

export function verifyStore(root) {
  const config = loadConfig(root);
  const errors = [];
  const warnings = [];
  const ledger = readLedger(root);
  const lastByPath = new Map();
  for (const e of ledger) lastByPath.set(e.path, e);
  const now = Date.now();

  for (const rel of listMemoryFiles(root)) {
    const text = fs.readFileSync(path.join(root, rel), 'utf8');
    let fileErrors;
    try {
      fileErrors = validateMemoryFile(config, rel, text);
    } catch (e) {
      fileErrors = [`${rel}: ${e.message}`];
    }
    errors.push(...fileErrors);
    const last = lastByPath.get(rel);
    if (!last) warnings.push(`${rel}: not in the ledger (run: npm run memory -- record ${rel} --actor human --reason "...")`);
    else if (last.hash !== sha256(text)) warnings.push(`${rel}: edited outside the tool since ledger entry ${short(last.hash)} (record it)`);
    for (const d of deadReferences(root, text, config.verify?.path_prefixes)) warnings.push(`${rel}: names \`${d}\`, which no longer exists`);
    const { data } = parseFrontmatter(text);
    if (data?.review_by && Date.parse(data.review_by) < now) warnings.push(`${rel}: review_by ${data.review_by} has passed`);
    if (zoneOf(rel) === 'scratch' && data?.updated) {
      const age = (now - Date.parse(data.updated)) / 86400000;
      if (age > config.limits.scratch_days) warnings.push(`${rel}: scratchpad older than ${config.limits.scratch_days} days (dream it, then delete)`);
    }
  }
  const indexPath = path.join(root, MEMORY_DIR, 'INDEX.md');
  if (!fs.existsSync(indexPath) || fs.readFileSync(indexPath, 'utf8') !== buildIndex(root)) {
    errors.push('memory/INDEX.md is out of date (run: npm run memory -- index)');
  }
  return { errors, warnings };
}

// ---------- guard: agent commits must not touch protected zones ----------

export function guardCommits(root, range) {
  const config = loadConfig(root);
  const protectedZones = Object.entries(config.zones)
    .filter(([, z]) => z.agent === 'read' || z.agent === 'create')
    .map(([name, z]) => ({ name, agent: z.agent }));
  const violations = [];
  // Commits up to and including guard.exempt_through (the reviewed seed) are skipped.
  const exempt = config.guard.exempt_through ? [`^${config.guard.exempt_through}`] : [];
  const commits = execFileSync('git', ['rev-list', range, ...exempt], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);
  const agentRe = new RegExp(config.guard.agent_commit_markers.join('|'), 'im');
  for (const c of commits) {
    const msg = execFileSync('git', ['log', '-1', '--format=%B', c], { cwd: root, encoding: 'utf8' });
    if (!agentRe.test(msg)) continue;
    if (/^Memory-Approved-By: human/m.test(msg)) continue; // human-approved dream apply, committed by Blake
    const files = execFileSync('git', ['diff-tree', '--no-commit-id', '--name-status', '-r', c], { cwd: root, encoding: 'utf8' })
      .split('\n')
      .filter(Boolean)
      .map((l) => l.split('\t'));
    for (const [status, file] of files) {
      if (!file?.startsWith(`${MEMORY_DIR}/`)) continue;
      const zone = file.split('/')[1];
      const z = protectedZones.find((p) => p.name === zone);
      if (!z) continue;
      if (z.agent === 'create' && status === 'A') continue;
      violations.push(`${c.slice(0, 8)} (agent commit) ${status} ${file}: zone "${zone}" is ${z.agent === 'read' ? 'read-only' : 'create-only'} for agents`);
    }
  }
  return violations;
}
