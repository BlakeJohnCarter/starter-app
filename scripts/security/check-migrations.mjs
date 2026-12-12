#!/usr/bin/env node
// Checks SQL migrations against the rules in supabase/migrations/CLAUDE.md (R1-R8).
// Semgrep has no real Postgres support, so these rules live here instead.
//
//   node scripts/security/check-migrations.mjs              # every migration (the default: zero baseline)
//   node scripts/security/check-migrations.mjs a.sql b.sql  # specific files
//
// Exits 1 on any finding. This repo started with these rules, so every file is checked.
//
// To accept a finding on purpose, put `-- security-allow: <rule-id> <reason>`
// inside the statement (e.g. a USING (true) policy on public marketing data).

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const MIGRATIONS = 'supabase/migrations';

// Tables holding user content. R5: never open these to anon. Add each new content table here.
const CONTENT_TABLES =
  /^(?:public\.)?"?(workspaces|workspace_members|notes|profiles|invitations|note_attachments|audit_log)"?$/i;

/** Strip `--` line comments and block comments, keeping allow markers visible. */
function stripComments(sql) {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--(?!\s*security-allow:)[^\n]*/g, '');
}

/** Split into statements, keeping dollar-quoted bodies intact. Returns {text, line}. */
function statements(sql) {
  const out = [];
  let start = 0;
  let i = 0;
  let dollarTag = null;
  let inString = false;
  while (i < sql.length) {
    const ch = sql[i];
    if (dollarTag) {
      if (sql.startsWith(dollarTag, i)) { i += dollarTag.length; dollarTag = null; continue; }
    } else if (inString) {
      if (ch === "'") inString = false;
    } else if (ch === "'") {
      inString = true;
    } else if (ch === '$') {
      const m = /^\$[A-Za-z_]*\$/.exec(sql.slice(i));
      if (m) { dollarTag = m[0]; i += m[0].length; continue; }
    } else if (ch === ';') {
      // Keep a trailing same-line comment (e.g. `...; -- security-allow: ...`) with its statement.
      const eol = sql.indexOf('\n', i);
      const trailer = sql.slice(i + 1, eol < 0 ? sql.length : eol);
      out.push({ text: sql.slice(start, i + 1), trailer, line: sql.slice(0, start).split('\n').length });
      start = i + 1;
    }
    i++;
  }
  if (sql.slice(start).trim()) out.push({ text: sql.slice(start), line: sql.slice(0, start).split('\n').length });
  return out;
}

const allowed = (s, rule) => new RegExp(`security-allow:\\s*${rule}\\b`, 'i').test(s.text + (s.trailer ?? ''));
const firstLine = (s) => s.text.slice(0, s.text.search(/\S/)).split('\n').length - 1 + s.line;

function checkFile(file) {
  const raw = readFileSync(file, 'utf8');
  const sql = stripComments(raw);
  const stmts = statements(sql);
  const findings = [];
  const add = (s, rule, msg) => { if (!allowed(s, rule)) findings.push({ file, line: firstLine(s), rule, msg }); };

  // Function names whose EXECUTE is revoked from PUBLIC somewhere in this file.
  const revoked = new Set();
  const norm = (n) => n.replace(/"/g, '').replace(/^public\./i, '').toLowerCase();
  for (const s of stmts) {
    const m = /REVOKE\s+(?:ALL|EXECUTE)(?:\s+PRIVILEGES)?\s+ON\s+FUNCTION\s+([\w."]+)[\s\S]*?\bFROM\b([\s\S]*);/i.exec(s.text);
    if (m && /\bPUBLIC\b/i.test(m[2])) revoked.add(norm(m[1]));
  }

  // R1: every table created in public enables RLS in the same migration.
  const rlsOn = new Set();
  for (const s of stmts) {
    const m = /ALTER\s+TABLE\s+(?:ONLY\s+)?([\w."]+)\s+ENABLE\s+ROW\s+LEVEL\s+SECURITY/i.exec(s.text);
    if (m) rlsOn.add(m[1].replace(/"/g, '').replace(/^public\./i, '').toLowerCase());
  }

  for (const s of stmts) {
    const t = s.text;

    const table = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([\w."]+)/i.exec(t);
    if (table && !/^private\./i.test(table[1])) {
      const name = table[1].replace(/"/g, '').replace(/^public\./i, '').toLowerCase();
      if (!rlsOn.has(name)) add(s, 'table-no-rls', `Table ${table[1]} is created without ENABLE ROW LEVEL SECURITY in this migration`);
    }

    const policy = /CREATE\s+POLICY\s+("[^"]*"|\S+)\s+ON\s+([\w."]+)([\s\S]*)/i.exec(t);
    if (policy) {
      const [, , table, rest] = policy;
      const to = /\bTO\s+([\s\S]*?)(?=\bUSING\b|\bWITH\s+CHECK\b|;|$)/i.exec(rest);
      if (!to) {
        add(s, 'policy-no-to', `CREATE POLICY on ${table} has no TO role, so it applies to anon too`);
      } else {
        if (/\bpublic\b/i.test(to[1])) add(s, 'policy-to-public', `CREATE POLICY on ${table} is TO public (F17): name authenticated/anon explicitly`);
        if (/\banon\b|\bpublic\b/i.test(to[1]) && CONTENT_TABLES.test(table)) {
          add(s, 'content-open-to-anon', `Policy opens content table ${table} to anon (R5)`);
        }
      }
      if (/\b(?:USING|WITH\s+CHECK)\s*\(\s*true\s*\)/i.test(rest)) {
        add(s, 'policy-using-true', `Policy on ${table} uses (true): only allowed on public marketing data`);
      }
    }

        // R4b: a bare auth.uid()/auth.jwt() in a policy is re-evaluated per row. Wrap it: (select auth.uid()).
    if (policy && /(?<!select\s)\bauth\.(uid|jwt)\(\)/i.test(policy[3])) {
      add(s, 'policy-bare-auth-fn', `Policy on ${policy[2]} calls auth.uid()/auth.jwt() without (select ...): slow on large tables`);
    }

    const fn = /CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+([\w."]+)\s*\(/i.exec(t);
    if (fn && /\bSECURITY\s+DEFINER\b/i.test(t)) {
      const name = norm(fn[1]);
      // Trigger functions can't be called through PostgREST, so their grants don't matter.
      const isTrigger = /\bRETURNS\s+(?:event_)?trigger\b/i.test(t);
      if (!revoked.has(name) && !isTrigger) {
        add(s, 'definer-no-revoke', `SECURITY DEFINER function ${fn[1]} has no REVOKE … FROM PUBLIC in this migration`);
      }
      if (!/\bSET\s+search_path\b/i.test(t)) {
        add(s, 'definer-no-search-path', `SECURITY DEFINER function ${fn[1]} does not pin search_path`);
      }
    }

    const grant = /GRANT\s+([\s\S]*?)\s+ON\s+(?:TABLE\s+)?([\w."]+)\s+TO\s+([\s\S]*?);/i.exec(t);
    if (grant && !/\bFUNCTION\b/i.test(grant[1]) && /\banon\b|\bpublic\b/i.test(grant[3]) && CONTENT_TABLES.test(grant[2])) {
      add(s, 'content-open-to-anon', `GRANT on content table ${grant[2]} to anon/public (R5)`);
    }
  }
  return findings;
}

const args = process.argv.slice(2);
const files = args.length
  ? args
  : readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort().map((f) => join(MIGRATIONS, f));

const findings = files.flatMap(checkFile);
for (const f of findings) {
  console.log(`${f.file}:${f.line}  [${f.rule}]  ${f.msg}`);
  if (process.env.GITHUB_ACTIONS) console.log(`::error file=${f.file},line=${f.line},title=${f.rule}::${f.msg}`);
}
console.log(`\nChecked ${files.length} migration(s): ${findings.length} finding(s).`);
if (findings.length) {
  console.log('Fix the migration, or mark a deliberate exception with `-- security-allow: <rule-id> <reason>`.');
  process.exit(1);
}
