#!/usr/bin/env node
// PreToolUse hook: keeps agents out of the human-only parts of the memory store.
// Permission rules match command prefixes only and are skipped in bypass mode; hooks always run.
// Exit 2 = block the tool call and show the message to the agent.
import fs from 'node:fs';

const HUMAN_ONLY = [
  [/--actor[\s=]+["']?human\b/, 'Agents may not act as "human". Use --actor agent:<name>.'],
  [/\bdream(\.mjs)?\b[^|;&\n]*\bapply\b/, 'Applying dream proposals is a human decision. Leave them pending for review.'],
  [/(>>?|\btee\b|\bsed\s+-i|\bcp\b|\bmv\b|\brm\b|\btruncate\b)[^|;&\n]*\bmemory\/(core|log)\//, 'memory/core and memory/log are not written by agents. Propose a change in your scratchpad.'],
];

let input = {};
try {
  input = JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
} catch {
  process.exit(0);
}
const tool = input.tool_name || '';
const args = input.tool_input || {};
const target = String(args.file_path || args.notebook_path || '').replace(/\\/g, '/');

if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(tool) && /(^|\/)memory\/(core|log)\//.test(target)) {
  console.error(`Blocked: ${target} is human-only. Read memory/workflows/memory-protocol.md.`);
  process.exit(2);
}
if (tool === 'Bash') {
  const cmd = String(args.command || '');
  for (const [re, msg] of HUMAN_ONLY) {
    if (re.test(cmd)) {
      console.error(`Blocked: ${msg} See memory/workflows/memory-protocol.md.`);
      process.exit(2);
    }
  }
}
process.exit(0);
