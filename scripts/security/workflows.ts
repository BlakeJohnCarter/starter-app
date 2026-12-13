/**
 * GitHub Actions hardening (OWASP Top 10:2025 A03/A08, ASVS 5.0 V15.2.4): third-party actions and reusable
 * workflows are pinned to a full 40-character commit SHA, and every workflow declares its token permissions.
 * A line-based check on purpose: no YAML parser dependency, and `uses:` lines are simple.
 */
const USES = /^\s*(?:-\s*)?uses:\s*["']?([^\s"'#]+)/;
const PINNED = /@[0-9a-f]{40}$/;

export function checkWorkflow(yml: string): string[] {
  const problems: string[] = [];
  for (const line of yml.split("\n")) {
    const m = line.match(USES);
    if (!m) continue;
    const ref = m[1] ?? "";
    if (ref.startsWith("./") || ref.startsWith("docker://")) continue;
    if (!PINNED.test(ref)) problems.push(`${ref} is not pinned to a commit SHA (use owner/repo@<40-char sha> # vX.Y.Z)`);
  }
  if (!/^permissions:/m.test(yml)) problems.push("no top-level permissions: block (start from `contents: read`)");
  return problems;
}
