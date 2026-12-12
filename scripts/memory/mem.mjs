#!/usr/bin/env node
// mem — the only sanctioned way for an agent to change ForeverShared memory files.
// Usage: npm run memory -- <command> [...]. Run with no command for help.
import fs from 'node:fs';
import path from 'node:path';
import {
  ConflictError,
  buildIndex,
  findRoot,
  guardCommits,
  readLedger,
  readMemory,
  recordMemory,
  rollbackMemory,
  searchMemory,
  short,
  verifyStore,
  writeMemory,
} from './lib.mjs';

const HELP = `mem — ForeverShared memory store

  index                          Regenerate memory/INDEX.md
  search <terms…>                Rank memory files for a task (path, description, hash)
  read <path>                    Print a file with its hash          (hash check 1: before drafting)
  check <path> --base <hash>     Exit 3 if the file moved since you read it
  write <path> --base <hash|new|any> --from <file|-> --actor <human|agent:name> --reason "…" [--session <id>]
                                 Compare-and-swap write               (hash check 2: before committing)
  record <path> --actor human --reason "…"   Adopt a hand edit into the ledger
  history <path>                 Ledger entries for a file
  rollback <path> --to <hash|-N> --actor … --reason "…" [--session <id>]
  verify                         Validate frontmatter, ledger, index, dead references, staleness
  guard --range <a..b>           Fail if an agent commit in the range touched a protected zone

Exit codes: 0 ok · 1 error · 2 permission/validation refused · 3 conflict`;

function parseArgs(argv) {
  const pos = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) flags[k] = true;
      else {
        flags[k] = next;
        i++;
      }
    } else pos.push(a);
  }
  return { pos, flags };
}

const root = findRoot();
const [cmd, ...rest] = process.argv.slice(2);
const { pos, flags } = parseArgs(rest);
const session = flags.session || process.env.CLAUDE_SESSION_ID || process.env.MEMORY_SESSION || null;

function need(v, name) {
  if (!v || v === true) {
    console.error(`missing ${name}\n\n${HELP}`);
    process.exit(1);
  }
  return v;
}

try {
  switch (cmd) {
    case 'index': {
      fs.writeFileSync(path.join(root, 'memory/INDEX.md'), buildIndex(root));
      console.log('memory/INDEX.md updated');
      break;
    }
    case 'search': {
      const res = searchMemory(root, need(pos.join(' '), '<terms>'));
      if (!res.length) console.log('no matches');
      for (const r of res) console.log(`${r.rel}  [${short(r.hash)}]  ${r.description}`);
      break;
    }
    case 'read': {
      const r = readMemory(root, need(pos[0], '<path>'));
      if (!r.exists) {
        console.log(`hash: new  (${r.rel} does not exist; write it with --base new)`);
        break;
      }
      console.log(`hash: ${r.hash}\n${r.text}`);
      break;
    }
    case 'check': {
      const r = readMemory(root, need(pos[0], '<path>'));
      const base = need(flags.base, '--base');
      const same = base === r.hash || (base.length >= 12 && r.hash.startsWith(base));
      if (!same) {
        console.error(`MOVED ${r.rel}: you read ${short(base)}, it is now ${short(r.hash)}. Re-read and re-draft.`);
        process.exit(3);
      }
      console.log(`unchanged ${short(r.hash)}`);
      break;
    }
    case 'write': {
      const rel = need(pos[0], '<path>');
      const from = need(flags.from, '--from');
      const content = from === '-' ? fs.readFileSync(0, 'utf8') : fs.readFileSync(from, 'utf8');
      const e = writeMemory(root, {
        rel,
        content,
        base: need(flags.base, '--base'),
        actor: need(flags.actor, '--actor'),
        session,
        reason: need(flags.reason, '--reason'),
      });
      console.log(`${e.op} ${e.path} v${e.version} ${short(e.base)} -> ${short(e.hash)}`);
      console.log('Run `npm run memory -- index` if you changed a title, description or when.');
      break;
    }
    case 'record': {
      const e = recordMemory(root, { rel: need(pos[0], '<path>'), actor: need(flags.actor, '--actor'), reason: need(flags.reason, '--reason') });
      console.log(e ? `recorded ${e.path} ${short(e.hash)}` : 'already recorded');
      break;
    }
    case 'history': {
      const rel = need(pos[0], '<path>').replace(/^\.\//, '');
      for (const e of readLedger(root).filter((x) => x.path === rel)) {
        console.log(`${e.ts}  v${e.version ?? '?'}  ${e.op.padEnd(8)} ${short(e.hash)}  ${e.actor}${e.session ? ` (${e.session})` : ''}  ${e.reason}`);
      }
      break;
    }
    case 'rollback': {
      const e = rollbackMemory(root, {
        rel: need(pos[0], '<path>'),
        to: need(flags.to, '--to'),
        actor: need(flags.actor, '--actor'),
        session,
        reason: need(flags.reason, '--reason'),
      });
      console.log(`rolled back ${e.path} -> ${short(e.hash)} (v${e.version})`);
      break;
    }
    case 'verify': {
      const { errors, warnings } = verifyStore(root);
      for (const w of warnings) console.log(`warn  ${w}`);
      for (const e of errors) console.log(`ERROR ${e}`);
      console.log(`${errors.length} error(s), ${warnings.length} warning(s)`);
      if (errors.length || (flags.strict && warnings.length)) process.exit(1);
      break;
    }
    case 'guard': {
      const v = guardCommits(root, need(flags.range, '--range'));
      for (const x of v) console.log(`ERROR ${x}`);
      if (v.length) {
        console.log('Protected memory changes must come from Blake, or from a dream apply he commits with "Memory-Approved-By: human".');
        process.exit(2);
      }
      console.log('guard ok');
      break;
    }
    default:
      console.log(HELP);
      if (cmd) process.exit(1);
  }
} catch (e) {
  if (e instanceof ConflictError) {
    console.error(e.message);
    process.exit(3);
  }
  console.error(e.message);
  process.exit(e.code === 'PERMISSION' ? 2 : 1);
}
