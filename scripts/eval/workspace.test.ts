/** End to end in a throwaway git repo: the agent's workspace has the task's start state and nothing else. */
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { applyHidden, applySolution, commitAll, createWorkspace, readTestFiles } from "./workspace.ts";

const git = (cwd: string, ...args: string[]) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
const write = (path: string, text: string) => {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, text);
};

let repo: string;
let taskDir: string;
beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "eval-repo-"));
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.email", "t@example.com");
  git(repo, "config", "user.name", "t");
  write(join(repo, "src/a.ts"), "export const a = 1;\n");
  write(join(repo, "src/a.test.ts"), 'it("a", () => expect(1).toBe(1));\n');
  write(join(repo, "evals/tasks/t/hidden/src/a.test.ts"), "// held out\n");
  write(join(repo, "scripts/eval/grade.ts"), "// the grader\n");
  mkdirSync(join(repo, "node_modules"));
  write(join(repo, ".gitignore"), "node_modules\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "base");
  git(repo, "remote", "add", "origin", "https://example.com/never.git");

  taskDir = join(repo, "evals/tasks/t");
  writeFileSync(join(taskDir, "setup.patch"), patch("src/a.ts", "export const a = 1;", "export const a = 2;"));
  writeFileSync(join(taskDir, "solution.patch"), patch("src/a.ts", "export const a = 2;", "export const a = 3;"));
});

function patch(file: string, from: string, to: string): string {
  return `diff --git a/${file} b/${file}\n--- a/${file}\n+++ b/${file}\n@@ -1 +1 @@\n-${from}\n+${to}\n`;
}

describe("createWorkspace", () => {
  it("is a fresh one-commit repo at the start state: setup applied, no evals/ or grader, no remote, on a task branch", () => {
    const ws = createWorkspace({ repoRoot: repo, ref: "HEAD", taskId: "t", taskDir, dest: mkdtempSync(join(tmpdir(), "ws-")) });
    expect(readFileSync(join(ws, "src/a.ts"), "utf8")).toBe("export const a = 2;\n");
    expect(existsSync(join(ws, "evals"))).toBe(false);
    expect(existsSync(join(ws, "scripts/eval"))).toBe(false);
    expect(git(ws, "remote")).toBe("");
    expect(git(ws, "rev-list", "--count", "HEAD")).toBe("1");
    expect(git(ws, "branch", "--show-current")).toBe("eval/t");
    expect(git(ws, "rev-parse", "main")).toBe(git(ws, "rev-parse", "HEAD"));
    expect(git(ws, "status", "--porcelain")).toBe("");
    expect(lstatSync(join(ws, "node_modules")).isSymbolicLink()).toBe(true);
  });

  it("accepts an empty setup.patch: a task that starts from the repo as it is", () => {
    writeFileSync(join(taskDir, "setup.patch"), "");
    const ws = createWorkspace({ repoRoot: repo, ref: "HEAD", taskId: "t", taskDir, dest: mkdtempSync(join(tmpdir(), "ws-")) });
    expect(readFileSync(join(ws, "src/a.ts"), "utf8")).toBe("export const a = 1;\n");
  });

  it("says which patch failed and at which ref when the task has rotted", () => {
    writeFileSync(join(taskDir, "setup.patch"), patch("src/a.ts", "export const a = 9;", "export const a = 2;"));
    expect(() => createWorkspace({ repoRoot: repo, ref: "HEAD", taskId: "t", taskDir, dest: mkdtempSync(join(tmpdir(), "ws-")) })).toThrow(
      /t: setup\.patch does not apply at HEAD/,
    );
  });
});

describe("grading helpers", () => {
  it("applies the reference solution, commits work in progress, then overwrites the agent's copy of a held-out test", () => {
    const ws = createWorkspace({ repoRoot: repo, ref: "HEAD", taskId: "t", taskDir, dest: mkdtempSync(join(tmpdir(), "ws-")) });
    const before = readTestFiles(ws);
    applySolution(ws, taskDir);
    expect(readFileSync(join(ws, "src/a.ts"), "utf8")).toBe("export const a = 3;\n");
    writeFileSync(join(ws, "src/a.test.ts"), "// agent edited\n");
    expect(commitAll(ws, "work")).toBe(true);
    expect(commitAll(ws, "nothing")).toBe(false);
    applyHidden(ws, taskDir, ["src/a.test.ts"]);
    expect(readFileSync(join(ws, "src/a.test.ts"), "utf8")).toBe("// held out\n");
    expect(before).toEqual({ "src/a.test.ts": 'it("a", () => expect(1).toBe(1));\n' });
  });
});
