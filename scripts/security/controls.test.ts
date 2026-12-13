/**
 * The ASVS control map (security/asvs-controls.json) is evidence, so it must not rot: every in-scope
 * requirement is accounted for, and every piece of evidence it names still exists.
 */
import { describe, expect, it } from "vitest";
import { checkControls, parseAsvsCsv, type ControlMap } from "./controls.ts";

const csv = [
  "chapter_id,chapter_name,section_id,section_name,req_id,req_description,L",
  'V1,Encoding,V1.2,Injection,V1.2.4,"Verify that queries are parameterized, always.",1',
  "V3,Frontend,V3.4,Headers,V3.4.3,Verify CSP.,2",
  "V3,Frontend,V3.4,Headers,V3.4.8,Verify COOP.,3",
  "V17,WebRTC,V17.1,TURN,V17.1.1,Verify TURN.,2",
].join("\n");

const files: Record<string, string> = {
  "tests/api/notes.test.ts": 'it("viewer cannot write", () => {})',
  "src/a.test.ts": [
    "// viewer can read: says so in a comment only",
    'it.skip("viewer can delete", () => {});',
    'it.todo("viewer can share");',
    'test(`viewer sees ${name}: V3.4.4 nosniff`, () => {});',
  ].join("\n"),
  ".semgrep/rules.yml": "id: no-raw-sql",
  "docs/compliance/shared-responsibility.md": "## TLS",
};
const deps = {
  exists: (p: string) => p in files,
  read: (p: string) => files[p] ?? "",
};

const base = (): ControlMap => ({
  standard: "OWASP ASVS 5.0.0",
  target: 2,
  excludedChapters: { V17: "No WebRTC in this product" },
  ratchet: { gaps: 0 },
  controls: {
    "V1.2.4": { status: "tested", how: "PostgREST builds parameterized SQL", evidence: ["tests/api/notes.test.ts#viewer cannot write"] },
    "V3.4.3": { status: "enforced", how: "CSP in vercel.json, checked", evidence: [".semgrep/rules.yml#no-raw-sql"] },
  },
});

describe("parseAsvsCsv", () => {
  it("reads ids and levels, including quoted descriptions with commas", () => {
    const reqs = parseAsvsCsv(csv);
    expect(reqs).toHaveLength(4);
    expect(reqs[0]).toMatchObject({ id: "V1.2.4", level: 1, chapter: "V1" });
    expect(reqs[0]!.text).toContain("parameterized, always");
  });
});

describe("checkControls", () => {
  const reqs = parseAsvsCsv(csv);

  it("passes a complete map whose evidence exists", () => {
    const r = checkControls(reqs, base(), deps);
    expect(r.errors).toEqual([]);
    expect(r.summary.byStatus.tested).toBe(1);
  });

  it("fails when an in-scope requirement is missing (L3 above target and excluded chapters are not needed)", () => {
    const map = base();
    delete map.controls["V3.4.3"];
    expect(checkControls(reqs, map, deps).errors).toEqual([expect.stringContaining("V3.4.3")]);
  });

  it("fails on an id that is not in the standard (typo)", () => {
    const map = base();
    map.controls["V1.2.40"] = { status: "na", how: "x" };
    expect(checkControls(reqs, map, deps).errors.join()).toContain("V1.2.40");
  });

  it("fails when evidence names a file that no longer exists", () => {
    const map = base();
    map.controls["V1.2.4"]!.evidence = ["tests/api/gone.test.ts"];
    expect(checkControls(reqs, map, deps).errors.join()).toContain("tests/api/gone.test.ts");
  });

  it("fails when the named test or rule is no longer in the file", () => {
    const map = base();
    map.controls["V1.2.4"]!.evidence = ["tests/api/notes.test.ts#editor can write"];
    expect(checkControls(reqs, map, deps).errors.join()).toContain("editor can write");
  });

  it("needs evidence for tested, enforced, provider and documented; a reason for na", () => {
    const map = base();
    map.controls["V1.2.4"] = { status: "tested", how: "trust me" };
    map.controls["V3.4.3"] = { status: "na", how: "" };
    const errors = checkControls(reqs, map, deps).errors.join("\n");
    expect(errors).toContain("V1.2.4");
    expect(errors).toContain("V3.4.3");
  });

  it("a gap needs a GitHub issue or a rollout phase, and gaps may not exceed the ratchet", () => {
    const map = base();
    map.controls["V3.4.3"] = { status: "gap", how: "CSP allows inline styles" };
    expect(checkControls(reqs, map, deps).errors.join()).toMatch(/V3\.4\.3.*issue or phase/);
    map.controls["V3.4.3"] = { status: "gap", how: "CSP allows inline styles", phase: 2 };
    expect(checkControls(reqs, map, deps).errors.join()).toMatch(/1 gap.*ratchet allows 0/);
    map.ratchet.gaps = 1;
    expect(checkControls(reqs, map, deps).errors).toEqual([]);
  });

  it("an unknown status is an error", () => {
    const map = base();
    map.controls["V1.2.4"] = { status: "done" as never, how: "x", evidence: ["tests/api/notes.test.ts"] };
    expect(checkControls(reqs, map, deps).errors.join()).toContain("unknown status");
  });

  describe("evidence in a test file must name a real, running test", () => {
    const withEvidence = (ev: string) => {
      const map = base();
      map.controls["V1.2.4"]!.evidence = [ev];
      return checkControls(reqs, map, deps).errors.join();
    };
    it("a needle that is only in a comment is not a test", () =>
      expect(withEvidence("src/a.test.ts#viewer can read")).toContain("not the title of a running test"));
    it("a skipped test is not evidence", () =>
      expect(withEvidence("src/a.test.ts#viewer can delete")).toContain("not the title of a running test"));
    it("a todo is not evidence", () =>
      expect(withEvidence("src/a.test.ts#viewer can share")).toContain("not the title of a running test"));
    it("part of a test title is fine, template titles included", () =>
      expect(withEvidence("src/a.test.ts#V3.4.4 nosniff")).toBe(""));
    it("a needle in a non-test file (a rule id, a doc heading) is matched as text", () =>
      expect(withEvidence(".semgrep/rules.yml#no-raw-sql")).toBe(""));
  });
});
