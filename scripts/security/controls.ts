/**
 * The OWASP ASVS control map: one entry per in-scope requirement, saying how this repo meets it and where
 * the evidence is. `npm run security:controls` fails when the map rots (a requirement is unaccounted for,
 * evidence moved, a gap has no owner, or the gap count rose). See docs/security/controls.md.
 */

export type Status = "tested" | "enforced" | "provider" | "documented" | "na" | "gap";
const STATUSES: readonly Status[] = ["tested", "enforced", "provider", "documented", "na", "gap"];
const NEEDS_EVIDENCE: readonly Status[] = ["tested", "enforced", "provider", "documented"];

export interface Control {
  status: Status;
  /** One line: how the requirement is met, or why it does not apply, or what is missing. */
  how: string;
  /** "path" or "path#text that must appear in the file" (a test title, a rule id, a heading). */
  evidence?: string[];
  issue?: number;
  phase?: number;
}

export interface ControlMap {
  standard: string;
  /** Highest ASVS level in scope (1, 2 or 3). */
  target: 1 | 2 | 3;
  /** Chapters left out entirely, with the reason (e.g. V17 WebRTC). */
  excludedChapters: Record<string, string>;
  /** Gaps may go down, never up: lower this number when you close one. */
  ratchet: { gaps: number };
  controls: Record<string, Control>;
}

export interface Requirement {
  id: string;
  level: number;
  chapter: string;
  text: string;
}

/** Parses the official ASVS CSV export (columns: chapter_id, …, req_id, req_description, L). */
export function parseAsvsCsv(csv: string): Requirement[] {
  const rows = parseCsv(csv);
  const [header = [], ...body] = rows;
  const col = (name: string) => {
    const i = header.indexOf(name);
    if (i < 0) throw new Error(`ASVS CSV has no ${name} column`);
    return i;
  };
  const [chapter, id, text, level] = [col("chapter_id"), col("req_id"), col("req_description"), col("L")];
  return body
    .filter((r) => r[id])
    .map((r) => ({ id: r[id] ?? "", level: Number(r[level]), chapter: r[chapter] ?? "", text: r[text] ?? "" }));
}

function parseCsv(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < csv.length; i++) {
    const c = csv[i];
    if (quoted) {
      if (c === '"' && csv[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && csv[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((f) => f.trim()));
}

export interface Deps {
  exists(path: string): boolean;
  read(path: string): string;
}

export interface Result {
  errors: string[];
  summary: { inScope: number; byStatus: Record<Status, number> };
}

export function checkControls(reqs: Requirement[], map: ControlMap, deps: Deps): Result {
  const errors: string[] = [];
  const known = new Map(reqs.map((r) => [r.id, r]));
  const inScope = reqs.filter((r) => r.level <= map.target && !(r.chapter in map.excludedChapters));
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<Status, number>;

  for (const r of inScope) {
    if (!map.controls[r.id]) errors.push(`${r.id} (L${r.level}) is in scope but not in the control map: ${r.text.slice(0, 90)}`);
  }

  for (const [id, c] of Object.entries(map.controls)) {
    if (!known.has(id)) { errors.push(`${id} is not a requirement in ${map.standard} (typo?)`); continue; }
    if (!STATUSES.includes(c.status)) { errors.push(`${id}: unknown status "${c.status}" (use ${STATUSES.join(", ")})`); continue; }
    byStatus[c.status]++;
    if (!c.how?.trim()) errors.push(`${id}: "how" is empty; say how it is met, why it does not apply, or what is missing`);
    if (NEEDS_EVIDENCE.includes(c.status) && !c.evidence?.length) {
      errors.push(`${id}: status "${c.status}" needs evidence (a test, rule, config or doc that shows it)`);
    }
    for (const ev of c.evidence ?? []) {
      const [path, needle] = splitEvidence(ev);
      if (!deps.exists(path)) errors.push(`${id}: evidence ${path} does not exist`);
      else if (needle && TEST_FILE.test(path)) {
        if (!testTitles(deps.read(path)).some((t) => t.includes(needle))) {
          errors.push(`${id}: "${needle}" is not the title of a running test in ${path} (a comment, it.skip or it.todo is not evidence)`);
        }
      } else if (needle && !deps.read(path).includes(needle)) errors.push(`${id}: "${needle}" is no longer in ${path}`);
    }
    if (c.status === "gap" && c.issue === undefined && c.phase === undefined) {
      errors.push(`${id}: a gap needs a GitHub issue or phase from the rollout plan`);
    }
  }

  const gaps = byStatus.gap;
  if (gaps > map.ratchet.gaps) errors.push(`${gaps} gap(s) but the ratchet allows ${map.ratchet.gaps}: close one, don't add one`);
  if (gaps < map.ratchet.gaps) errors.push(`Only ${gaps} gap(s) now: lower ratchet.gaps to ${gaps} so it can't creep back up`);

  return { errors, summary: { inScope: inScope.length, byStatus } };
}

const TEST_FILE = /\.(test|spec)\.tsx?$/;
/** it("...") / test(`...`), plain, .only, .concurrent or .each(...); never .skip, .todo or .fails. */
const TEST_CALL = /(?<![\w.])(?:it|test)(?:\.only|\.concurrent|\.each\([^)]*\))?\s*\(\s*(["'`])((?:\\.|(?!\1)[^\\])*)\1/g;

/** Titles of the tests that run in a test file. A needle in a comment or a skipped test does not count. */
export function testTitles(source: string): string[] {
  const code = source.replace(/^\s*\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
  return [...code.matchAll(TEST_CALL)].map((m) => m[2] ?? "");
}

function splitEvidence(ev: string): [string, string | undefined] {
  const i = ev.indexOf("#");
  return i < 0 ? [ev, undefined] : [ev.slice(0, i), ev.slice(i + 1)];
}
