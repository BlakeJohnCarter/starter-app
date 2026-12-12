// Dreaming: out-of-band consolidation. Deterministic code gathers evidence and enforces the gates;
// the model only drafts proposals, and only a human applies them.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import {
  ConflictError,
  deadReferences,
  listMemoryFiles,
  loadConfig,
  parseFrontmatter,
  readMemory,
  sha256,
  writeMemory,
  zoneOf,
} from './lib.mjs';

export const DREAM_DIR = 'memory/dreams';
export const KINDS = ['recurring_mistake', 'stale_fact', 'missing_instruction', 'contradiction', 'prune'];
export const OPS = ['replace', 'append', 'create'];

// ---------- redaction: transcripts can hold customer data and secrets ----------

export function redact(s) {
  return String(s)
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '<email>')
    .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]+/g, '<jwt>')
    .replace(/\b(sk|pk|rk|re|whsec)_[A-Za-z0-9_]{8,}/g, '<key>')
    .replace(/([?&](access|token|code|key)=)[^&\s"']+/gi, '$1<redacted>')
    .replace(/\b[0-9a-f]{32,}\b/gi, '<hex>');
}

/** Stable signature for clustering: strip the parts that vary run to run. */
export function signature(s) {
  return redact(String(s).split('\n').find((l) => l.trim()) || '')
    .replace(/\/[\w./@-]+/g, '<path>')
    .replace(/\b[0-9a-f]{7,}\b/gi, '<id>')
    .replace(/\d+/g, 'N')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
}

const CORRECTION_RE = /(^|\b)(no[,.!]|nope|don't|do not|that's wrong|wrong\b|not what i|you forgot|you missed|i said|stop\b|instead\b|actually[, ])/i;

function textOf(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return content.map((b) => (typeof b === 'string' ? b : b?.text || '')).join('\n');
  return '';
}

/**
 * Pull signals out of one Claude Code transcript (.jsonl). Tolerant of format drift: unknown
 * lines are skipped, never fatal.
 */
export function extractSignals(jsonlText, fallbackSession) {
  const signals = [];
  const toolNames = new Map();
  let lineNo = 0;
  for (const line of jsonlText.split('\n')) {
    lineNo++;
    if (!line.trim()) continue;
    let ev;
    try {
      ev = JSON.parse(line);
    } catch {
      continue;
    }
    const session = ev.sessionId || fallbackSession;
    const ts = ev.timestamp || null;
    const content = ev.message?.content;
    if (ev.type === 'assistant' && Array.isArray(content)) {
      for (const b of content) if (b?.type === 'tool_use') toolNames.set(b.id, b.name);
    }
    if (ev.type !== 'user') continue;
    if (Array.isArray(content) && content.some((b) => b?.type === 'tool_result')) {
      for (const b of content) {
        if (b?.type !== 'tool_result' || !b.is_error) continue;
        const body = textOf(b.content);
        const tool = toolNames.get(b.tool_use_id) || 'unknown';
        signals.push({ kind: 'tool_error', session, ts, line: lineNo, tool, signature: signature(body), excerpt: redact(body).slice(0, 300) });
      }
      continue;
    }
    if (ev.isMeta || ev.isSidechain) continue;
    const text = textOf(content).trim();
    if (!text || text.startsWith('<') || text.length > 2000) continue; // skip system/command wrappers and pastes
    if (CORRECTION_RE.test(text)) {
      signals.push({ kind: 'user_correction', session, ts, line: lineNo, tool: null, signature: signature(text), excerpt: redact(text).slice(0, 300) });
    }
  }
  return signals;
}

/** Group signals; prevalence = distinct sessions, not raw count (one bad session is not a pattern). */
export function clusterSignals(signals, maxEvidence = 3) {
  const map = new Map();
  for (const s of signals) {
    const key = `${s.kind}|${s.tool || ''}|${s.signature}`;
    if (!map.has(key)) map.set(key, { key, kind: s.kind, tool: s.tool, signature: s.signature, occurrences: 0, sessions: new Set(), samples: [] });
    const c = map.get(key);
    c.occurrences++;
    c.sessions.add(s.session);
    if (c.samples.length < maxEvidence) c.samples.push({ session: s.session, line: s.line, ts: s.ts, excerpt: s.excerpt });
  }
  return [...map.values()]
    .map((c) => ({ ...c, sessions: c.sessions.size }))
    .sort((a, b) => b.sessions - a.sessions || b.occurrences - a.occurrences);
}

export function defaultTranscriptDirs(pattern) {
  const base = path.join(os.homedir(), '.claude', 'projects');
  if (!fs.existsSync(base)) return [];
  return fs
    .readdirSync(base)
    .filter((d) => new RegExp(pattern, 'i').test(d))
    .map((d) => path.join(base, d));
}

function scratchLessons(root, sinceMs) {
  const out = [];
  for (const rel of listMemoryFiles(root).filter((r) => zoneOf(r) === 'scratch')) {
    const text = fs.readFileSync(path.join(root, rel), 'utf8');
    const { data, body } = parseFrontmatter(text);
    if (data?.updated && Date.parse(data.updated) < sinceMs - 86400000) continue;
    const m = body.match(/## (Lessons|Surprises|Mistakes)[^\n]*\n([\s\S]*?)(?=\n## |$)/gi);
    if (m) out.push({ rel, session: data?.source || rel, text: redact(m.join('\n')).slice(0, 1500) });
  }
  return out;
}

function recentFixCommits(root, days) {
  try {
    return execFileSync('git', ['log', `--since=${days} days ago`, '--format=%h %s', '-E', '--grep', '^(fix|revert|Revert)', '-i'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .split('\n')
      .filter(Boolean)
      .slice(0, 40)
      .map(redact);
  } catch {
    return [];
  }
}

/** Build the evidence bundle. Every piece of evidence gets an id (E1, E2…) that proposals must cite. */
export function collect(root, { days, transcriptDirs, runId }) {
  const config = loadConfig(root);
  const sinceMs = Date.now() - days * 86400000;
  const signals = [];
  let transcripts = 0;
  for (const dir of transcriptDirs) {
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.jsonl'))) {
      const abs = path.join(dir, f);
      if (fs.statSync(abs).mtimeMs < sinceMs) continue;
      transcripts++;
      signals.push(...extractSignals(fs.readFileSync(abs, 'utf8'), f.replace(/\.jsonl$/, '')));
    }
  }
  let n = 0;
  const eid = () => `E${++n}`;
  const clusters = clusterSignals(signals)
    .slice(0, config.dream.max_clusters)
    .map((c) => ({ id: eid(), kind: c.kind, tool: c.tool, signature: c.signature, sessions: c.sessions, occurrences: c.occurrences, samples: c.samples }));

  const memory = [];
  const stale = [];
  for (const rel of listMemoryFiles(root).filter((r) => zoneOf(r) !== 'scratch')) {
    const text = fs.readFileSync(path.join(root, rel), 'utf8');
    const { data } = parseFrontmatter(text);
    memory.push({ path: rel, zone: zoneOf(rel), description: data?.description || '', hash: sha256(text) });
    for (const d of deadReferences(root, text, config.verify?.path_prefixes)) stale.push({ id: eid(), kind: 'dead_reference', path: rel, detail: `names \`${d}\`, which no longer exists` });
    if (data?.review_by && Date.parse(data.review_by) < Date.now()) stale.push({ id: eid(), kind: 'review_due', path: rel, detail: `review_by ${data.review_by} has passed` });
  }
  const lessons = scratchLessons(root, sinceMs).map((l) => ({ id: eid(), ...l }));
  const commits = recentFixCommits(root, days).map((c) => ({ id: eid(), commit: c }));
  return {
    run_id: runId,
    created: new Date().toISOString(),
    window_days: days,
    sources: { transcripts, signals: signals.length, scratchpads: lessons.length, fix_commits: commits.length },
    gates: { min_sessions_for_mistake: config.dream.min_sessions_for_mistake, max_proposals: config.dream.max_proposals },
    clusters,
    stale,
    lessons,
    commits,
    memory,
  };
}

export function evidenceIndex(bundle) {
  const idx = new Map();
  for (const c of bundle.clusters) idx.set(c.id, c);
  for (const s of bundle.stale) idx.set(s.id, s);
  for (const l of bundle.lessons) idx.set(l.id, l);
  for (const c of bundle.commits) idx.set(c.id, c);
  return idx;
}

export function extractJson(text) {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = fenced ? fenced[1] : text;
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end < 0) throw new Error('No JSON object in model response');
  return JSON.parse(raw.slice(start, end + 1));
}

function countOccurrences(hay, needle) {
  return needle ? hay.split(needle).length - 1 : 0;
}

/**
 * The gates. The model's output is untrusted: every proposal is checked against the bundle and
 * the live files. Rejected proposals are kept with their reasons, so a bad prompt is visible.
 */
export function validateProposals(root, bundle, response) {
  const config = loadConfig(root);
  const evidence = evidenceIndex(bundle);
  const accepted = [];
  const rejected = [];
  const list = Array.isArray(response?.proposals) ? response.proposals : [];
  for (const [i, p] of list.entries()) {
    const why = [];
    const id = typeof p.id === 'string' && /^[a-z0-9-]{3,40}$/.test(p.id) ? p.id : `p${i + 1}`;
    if (!KINDS.includes(p.kind)) why.push(`kind must be one of ${KINDS.join(', ')}`);
    if (!OPS.includes(p.op)) why.push(`op must be one of ${OPS.join(', ')}`);
    let target;
    try {
      target = readMemory(root, String(p.target || ''));
      if (zoneOf(target.rel) === 'scratch' || !config.zones[zoneOf(target.rel)]) why.push('target must be a durable memory zone');
      if (!target.rel.endsWith('.md')) why.push('target must be .md');
    } catch (e) {
      why.push(e.message);
    }
    const refs = Array.isArray(p.evidence) ? p.evidence.map((e) => (typeof e === 'string' ? e : e?.ref)) : [];
    if (!refs.length) why.push('no evidence cited');
    const unknown = refs.filter((r) => !evidence.has(r));
    if (unknown.length) why.push(`cites evidence not in the bundle: ${unknown.join(', ')}`);
    const sessions = new Set();
    let occurrences = 0;
    for (const r of refs) {
      const e = evidence.get(r);
      if (!e) continue;
      if (e.samples) {
        for (const s of e.samples) sessions.add(s.session);
        occurrences += e.occurrences;
        if (e.sessions > sessions.size) for (let k = sessions.size; k < e.sessions; k++) sessions.add(`${r}#${k}`);
      } else if (e.session) {
        sessions.add(e.session);
        occurrences++;
      } else occurrences++;
    }
    if (p.kind === 'recurring_mistake' && sessions.size < config.dream.min_sessions_for_mistake) {
      why.push(`recurring_mistake needs evidence from ≥${config.dream.min_sessions_for_mistake} sessions (has ${sessions.size})`);
    }
    if (target && !why.length) {
      if (p.op === 'create' && target.exists) why.push('create target already exists');
      if (p.op !== 'create' && !target.exists) why.push('target does not exist');
      if (p.op === 'replace' && countOccurrences(target.text || '', p.old) !== 1) why.push('"old" must occur exactly once in the target');
      if (p.op === 'replace' && typeof p.new !== 'string') why.push('"new" missing');
      if (p.op === 'append' && !p.text) why.push('"text" missing');
      if (p.op === 'create' && !parseFrontmatter(p.content || '').data) why.push('"content" needs frontmatter');
    }
    const record = {
      id,
      kind: p.kind,
      target: target?.rel || p.target,
      protected: target ? config.zones[zoneOf(target.rel)]?.agent === 'read' : false,
      op: p.op,
      old: p.old,
      new: p.new,
      text: p.text,
      content: p.content,
      rationale: redact(p.rationale || ''),
      evidence: refs,
      prevalence: { sessions: sessions.size, occurrences },
      confidence: ['low', 'medium', 'high'].includes(p.confidence) ? p.confidence : 'low',
      base_hash: target?.hash || null,
      status: 'pending',
    };
    if (why.length) rejected.push({ ...record, status: 'rejected_by_gate', gate_reasons: why });
    else accepted.push(record);
  }
  const order = { high: 0, medium: 1, low: 2 };
  accepted.sort((a, b) => b.prevalence.sessions - a.prevalence.sessions || order[a.confidence] - order[b.confidence]);
  const over = accepted.splice(config.dream.max_proposals);
  for (const o of over) rejected.push({ ...o, status: 'rejected_by_gate', gate_reasons: ['over max_proposals for one run'] });
  return { accepted, rejected };
}

export function applyEdit(text, p) {
  if (p.op === 'replace') return text.replace(p.old, () => p.new);
  if (p.op === 'append') return `${text.replace(/\s*$/, '')}\n\n${p.text.trim()}\n`;
  if (p.op === 'create') return p.content;
  throw new Error(`unknown op ${p.op}`);
}

/**
 * Apply one approved proposal with compare-and-swap. If the file moved since the dream ran
 * ("ripple"), rebase automatically only when the edit still applies unambiguously; otherwise the
 * proposal is marked conflict and the next dream re-drafts it against the new text.
 */
export function applyProposal(root, runId, p, { actor, approver }) {
  let cur = readMemory(root, p.target);
  let base = p.base_hash;
  let rebased = false;
  if (cur.hash !== base) {
    const safe =
      (p.op === 'replace' && cur.exists && countOccurrences(cur.text, p.old) === 1) || (p.op === 'append' && cur.exists);
    if (!safe) return { status: 'conflict', detail: `target moved ${base?.slice(0, 12)} -> ${cur.hash.slice(0, 12)}; edit no longer applies, re-dream` };
    base = cur.hash;
    rebased = true;
  }
  const next = applyEdit(cur.text || '', p);
  try {
    const e = writeMemory(root, {
      rel: p.target,
      content: next,
      base,
      actor,
      session: `dream:${runId}`,
      reason: `dream ${runId}/${p.id} (${p.kind}, ${p.prevalence.sessions} sessions) approved by ${approver}`,
      op: 'dream-apply',
    });
    return { status: 'applied', detail: `${rebased ? 'rebased, ' : ''}${e.hash.slice(0, 12)} v${e.version}` };
  } catch (e) {
    if (e instanceof ConflictError) return { status: 'conflict', detail: e.message };
    return { status: 'failed', detail: e.message };
  }
}

export function renderReview(run) {
  const lines = [
    `# Dream ${run.run_id}`,
    '',
    `Window: ${run.bundle_summary.window_days} days · transcripts ${run.bundle_summary.sources.transcripts} · signals ${run.bundle_summary.sources.signals} · scratchpads ${run.bundle_summary.sources.scratchpads} · fix commits ${run.bundle_summary.sources.fix_commits}`,
    '',
    'Approve with `npm run dream -- apply ' + run.run_id + ' <id…> --actor human`. Reject with `npm run dream -- reject ' + run.run_id + ' <id…>`.',
    '',
  ];
  for (const p of run.proposals) {
    lines.push(`## ${p.id} — ${p.kind} → \`${p.target}\` ${p.protected ? '🔒 protected' : ''}`);
    lines.push('');
    lines.push(`Status **${p.status}** · prevalence ${p.prevalence.sessions} session(s) / ${p.prevalence.occurrences} occurrence(s) · confidence ${p.confidence} · evidence ${p.evidence.join(', ')}`);
    lines.push('');
    lines.push(`> ${p.rationale}`);
    lines.push('');
    lines.push('```diff');
    if (p.op === 'replace') {
      for (const l of String(p.old).split('\n')) lines.push(`- ${l}`);
      for (const l of String(p.new).split('\n')) lines.push(`+ ${l}`);
    } else for (const l of String(p.op === 'append' ? p.text : p.content).split('\n')) lines.push(`+ ${l}`);
    lines.push('```');
    if (p.result) lines.push('', `Result: ${p.result}`);
    lines.push('');
  }
  if (run.rejected.length) {
    lines.push('## Rejected by the gates', '');
    for (const r of run.rejected) lines.push(`- \`${r.id}\` → \`${r.target}\`: ${r.gate_reasons.join('; ')}`);
  }
  return `${lines.join('\n')}\n`;
}
