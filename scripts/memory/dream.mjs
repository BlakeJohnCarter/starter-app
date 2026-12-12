#!/usr/bin/env node
// dream — out-of-band memory consolidation. Usage: npm run dream -- <command>
//
//   run      [--days 7] [--transcripts <dir>…] [--runner claude|file]
//            collect → prompt → propose. With --runner file it stops after writing the prompt;
//            paste it into any model and save the reply as runs/<id>/response.txt, then `ingest`.
//   ingest   <run-id>                       validate a saved response against the gates
//   review   <run-id>                       print the review (also written to proposals/<id>.md)
//   apply    <run-id> <id…|all> --actor human [--yes]
//   reject   <run-id> <id…> [--note "…"]
//
// Runs (bundle, prompt, raw response) stay local in memory/dreams/runs/ — gitignored, because
// they quote transcripts. Only the gated proposals in memory/dreams/proposals/ are committed.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { execFileSync } from 'node:child_process';
import { findRoot, loadConfig } from './lib.mjs';
import { DREAM_DIR, applyProposal, collect, defaultTranscriptDirs, extractJson, renderReview, validateProposals } from './dream-lib.mjs';

const root = findRoot();
const argv = process.argv.slice(2);
const cmd = argv[0];
const pos = [];
const flags = { transcripts: [] };
for (let i = 1; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--transcripts') flags.transcripts.push(argv[++i]);
  else if (a.startsWith('--')) {
    const k = a.slice(2);
    const n = argv[i + 1];
    if (n === undefined || n.startsWith('--')) flags[k] = true;
    else flags[k] = argv[++i];
  } else pos.push(a);
}

const runDir = (id) => path.join(root, DREAM_DIR, 'runs', id);
const proposalJson = (id) => path.join(root, DREAM_DIR, 'proposals', `${id}.json`);
const proposalMd = (id) => path.join(root, DREAM_DIR, 'proposals', `${id}.md`);

function saveRun(run) {
  fs.mkdirSync(path.dirname(proposalJson(run.run_id)), { recursive: true });
  fs.writeFileSync(proposalJson(run.run_id), `${JSON.stringify(run, null, 2)}\n`);
  fs.writeFileSync(proposalMd(run.run_id), renderReview(run));
}

function loadRun(id) {
  if (!id) throw new Error('run id required');
  return JSON.parse(fs.readFileSync(proposalJson(id), 'utf8'));
}

function ingest(id) {
  const dir = runDir(id);
  const bundle = JSON.parse(fs.readFileSync(path.join(dir, 'bundle.json'), 'utf8'));
  const raw = fs.readFileSync(path.join(dir, 'response.txt'), 'utf8');
  const { accepted, rejected } = validateProposals(root, bundle, extractJson(raw));
  const { clusters, stale, lessons, commits, memory, ...summary } = bundle;
  const run = { run_id: id, bundle_summary: summary, proposals: accepted, rejected };
  saveRun(run);
  console.log(`${accepted.length} proposal(s) passed the gates, ${rejected.length} rejected.`);
  console.log(`Review: ${path.relative(root, proposalMd(id))}`);
}

async function confirm(q) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ans = await new Promise((r) => rl.question(q, r));
  rl.close();
  return /^y(es)?$/i.test(ans.trim());
}

try {
  switch (cmd) {
    case 'run': {
      const config = loadConfig(root);
      const days = Number(flags.days || config.dream.lookback_days);
      const id = `${new Date().toISOString().slice(0, 10)}-${Math.random().toString(36).slice(2, 6)}`;
      const dirs = flags.transcripts.length ? flags.transcripts : defaultTranscriptDirs(config.dream.transcript_dir_pattern);
      const bundle = collect(root, { days, transcriptDirs: dirs, runId: id });
      const dir = runDir(id);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'bundle.json'), `${JSON.stringify(bundle, null, 2)}\n`);
      const prompt = `${fs.readFileSync(path.join(root, 'scripts/memory/dream-prompt.md'), 'utf8')}\n\n<bundle>\n${JSON.stringify(bundle)}\n</bundle>\n`;
      fs.writeFileSync(path.join(dir, 'prompt.md'), prompt);
      console.log(`run ${id}: ${bundle.sources.transcripts} transcript(s), ${bundle.clusters.length} cluster(s), ${bundle.stale.length} stale flag(s), ${bundle.lessons.length} scratchpad lesson(s)`);
      if (!dirs.length) console.log('No transcript folders found (cloud sessions do not keep them). Scratchpads, staleness and fix commits still count.');
      const runner = flags.runner || config.dream.runner;
      if (runner === 'file') {
        console.log(`Prompt: ${path.relative(root, path.join(dir, 'prompt.md'))}\nSave the model's reply to ${path.relative(root, path.join(dir, 'response.txt'))}, then: npm run dream -- ingest ${id}`);
        break;
      }
      // Headless Claude Code, no tools: the model only reads the bundle and writes JSON.
      const out = execFileSync('claude', ['-p', '--output-format', 'text', '--tools', ''], {
        cwd: root,
        input: prompt,
        encoding: 'utf8',
        maxBuffer: 20 * 1024 * 1024,
      });
      fs.writeFileSync(path.join(dir, 'response.txt'), out);
      ingest(id);
      break;
    }
    case 'ingest':
      ingest(pos[0]);
      break;
    case 'review':
      process.stdout.write(renderReview(loadRun(pos[0])));
      break;
    case 'apply': {
      if (flags.actor !== 'human') throw new Error('apply is a human decision: pass --actor human. Agents propose; they never apply.');
      if (!process.stdin.isTTY && !flags.yes) throw new Error('apply needs an interactive terminal (or --yes when Blake runs it from a script).');
      const run = loadRun(pos[0]);
      const ids = pos.slice(1);
      if (!ids.length) throw new Error('name proposal ids, or "all"');
      const todo = run.proposals.filter((p) => p.status === 'pending' && (ids.includes('all') || ids.includes(p.id)));
      if (!todo.length) throw new Error('nothing pending matches');
      if (!flags.yes && !(await confirm(`Apply ${todo.map((p) => p.id).join(', ')} to memory? [y/N] `))) {
        console.log('cancelled');
        break;
      }
      for (const p of todo) {
        const r = applyProposal(root, run.run_id, p, { actor: 'human', approver: 'human' });
        p.status = r.status;
        p.result = r.detail;
        p.decided = new Date().toISOString();
        console.log(`${p.id}: ${r.status} ${r.detail}`);
      }
      saveRun(run);
      console.log('Now: npm run memory -- index, then commit with the trailer "Memory-Approved-By: human".');
      break;
    }
    case 'reject': {
      const run = loadRun(pos[0]);
      for (const p of run.proposals.filter((x) => pos.slice(1).includes(x.id) && x.status === 'pending')) {
        p.status = 'rejected';
        p.result = flags.note ? `rejected: ${flags.note}` : 'rejected';
        p.decided = new Date().toISOString();
        console.log(`${p.id}: rejected`);
      }
      saveRun(run);
      break;
    }
    default:
      console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 14).join('\n').replace(/^\/\/ ?/gm, ''));
      if (cmd) process.exit(1);
  }
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
