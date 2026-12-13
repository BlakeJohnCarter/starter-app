/**
 * CI is part of the supply chain (OWASP Top 10 A03/A08). Every third-party action is pinned to a full commit
 * SHA, because a tag can be moved to malicious code (the tj-actions/changed-files incident, March 2025), and
 * every workflow states its token permissions instead of inheriting the repository default.
 */
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkWorkflow } from "./workflows.ts";

describe("checkWorkflow", () => {
  it("accepts SHA-pinned actions, local actions and a top-level permissions block", () => {
    const yml = [
      "permissions:",
      "  contents: read",
      "jobs:",
      "  a:",
      "    steps:",
      "      - uses: actions/checkout@08eba0b27e820071cde6df949e0beb9ba4906955 # v4.3.0",
      "      - uses: ./.github/actions/setup",
    ].join("\n");
    expect(checkWorkflow(yml)).toEqual([]);
  });

  it("flags tags and branches", () => {
    const yml = "permissions: {}\njobs:\n  a:\n    steps:\n      - uses: actions/checkout@v4\n      - uses: org/x@main\n";
    expect(checkWorkflow(yml)).toEqual([
      expect.stringContaining("actions/checkout@v4"),
      expect.stringContaining("org/x@main"),
    ]);
  });

  it("flags a reusable workflow call that is not pinned", () => {
    const yml = "permissions: {}\njobs:\n  a:\n    uses: org/repo/.github/workflows/x.yml@v1\n";
    expect(checkWorkflow(yml)).toEqual([expect.stringContaining("org/repo/.github/workflows/x.yml@v1")]);
  });

  it("needs a sha256 digest on docker:// images, since a tag can be moved", () => {
    const sha = "a".repeat(64);
    const yml = `permissions: {}\njobs:\n  a:\n    steps:\n      - uses: docker://alpine:latest\n      - uses: docker://alpine@sha256:${sha}\n`;
    expect(checkWorkflow(yml)).toEqual([expect.stringContaining("docker://alpine:latest")]);
  });

  it("flags a workflow with no top-level permissions", () => {
    expect(checkWorkflow("jobs:\n  a:\n    steps: []\n")).toEqual([expect.stringContaining("permissions")]);
  });
});

describe("this repository's workflows", () => {
  const dir = ".github/workflows";
  for (const file of readdirSync(dir).filter((f) => /\.ya?ml$/.test(f))) {
    it(`${file} pins every action and declares permissions`, () => {
      expect(checkWorkflow(readFileSync(`${dir}/${file}`, "utf8"))).toEqual([]);
    });
  }
});
