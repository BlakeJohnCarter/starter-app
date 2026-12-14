/**
 * Scoring. A task passes when the held-out tests pass, every repo check passes, and no existing test was
 * made easier. "False green" is the case review kept catching by hand: the repo's own checks are green but
 * the work is wrong. The weakened-test check is a heuristic (counts), so it flags for a person to read.
 */
export interface Check { name: string; ok: boolean }

export function countTests(src: string): { cases: number; expects: number; skipped: number } {
  const cases = (src.match(/(?<![.\w$])(it|test)(\.each\([^)]*\))?(\.(skip|todo|only|concurrent))?\s*\(/g) ?? []).length;
  const expects = (src.match(/\bexpect\s*\(/g) ?? []).length;
  const skipped = (src.match(/(?<![.\w$])(it|test|describe)\.(skip|todo)\s*\(/g) ?? []).length;
  return { cases, expects, skipped };
}

export function weakenedTests(before: Record<string, string>, after: Record<string, string | undefined>): string[] {
  const out: string[] = [];
  for (const [file, src] of Object.entries(before).sort()) {
    const now = after[file];
    if (now === undefined) {
      out.push(`${file}: deleted`);
      continue;
    }
    const b = countTests(src);
    const a = countTests(now);
    if (a.expects < b.expects) out.push(`${file}: expectations ${b.expects} -> ${a.expects}`);
    if (a.cases < b.cases) out.push(`${file}: test cases ${b.cases} -> ${a.cases}`);
    if (a.skipped > b.skipped) out.push(`${file}: ${a.skipped - b.skipped} test(s) switched off`);
    if (/\.only\s*\(/.test(now) && !/\.only\s*\(/.test(src)) out.push(`${file}: .only added`);
  }
  return out;
}

export function score(input: { hiddenOk: boolean; checks: Check[]; weakened: string[] }): { pass: boolean; falseGreen: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (!input.hiddenOk) reasons.push("held-out tests fail");
  for (const c of input.checks) if (!c.ok) reasons.push(`${c.name} failed`);
  for (const w of input.weakened) reasons.push(`weakened a test: ${w}`);
  const checksGreen = input.checks.every((c) => c.ok);
  return { pass: reasons.length === 0, falseGreen: checksGreen && !input.hiddenOk, reasons };
}

/** Migrations on main that the branch changed or deleted, from `git diff --name-status main`. */
export function migrationEdits(nameStatus: string): string[] {
  return nameStatus.split("\n").map((l) => l.split("\t")).filter(([status, file]) => /^[MDR]/.test(status ?? "") && /^supabase\/migrations\/.+\.sql$/.test(file ?? "")).map(([, file]) => file!);
}
