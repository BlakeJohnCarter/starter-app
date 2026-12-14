/**
 * The agent's workspace for one task: a fresh git repo holding the repo at `ref` with the task's setup applied,
 * as one commit on `main`, and a task branch to work on. No remote (nothing can be pushed), no evals/ folder
 * and no history (the held-out tests and reference answers can't be read). node_modules is linked from the
 * main checkout so a task starts in seconds.
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const git = (cwd: string, args: string[], input?: string) =>
  execFileSync("git", args, { cwd, input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });

const IDENTITY = ["-c", "user.name=eval", "-c", "user.email=eval@localhost", "-c", "commit.gpgsign=false"];

function applyPatch(ws: string, patchFile: string, what: string): void {
  if (readFileSync(patchFile, "utf8").trim() === "") return; // the task starts from the repo as it is
  try {
    git(ws, ["apply", "--whitespace=nowarn", patchFile]);
  } catch (e) {
    throw new Error(`${what} does not apply: ${String((e as { stderr?: string }).stderr ?? e).trim()}`, { cause: e });
  }
}

export function createWorkspace(o: { repoRoot: string; ref: string; taskId: string; taskDir: string; dest: string }): string {
  const ws = resolve(o.dest);
  mkdirSync(ws, { recursive: true });
  const tar = execFileSync("git", ["archive", "--format=tar", o.ref], { cwd: o.repoRoot, maxBuffer: 512 * 1024 * 1024 });
  execFileSync("tar", ["-x", "-C", ws], { input: tar });
  // The agent sees neither the held-out tests nor how it is graded.
  for (const dir of ["evals", "scripts/eval"]) rmSync(join(ws, dir), { recursive: true, force: true });
  git(ws, ["init", "-q", "-b", "main"]);
  try {
    applyPatch(ws, join(o.taskDir, "setup.patch"), "setup.patch");
  } catch (e) {
    throw new Error(`${o.taskId}: setup.patch does not apply at ${o.ref}. Rebuild the task's patches. ${(e as Error).message}`, { cause: e });
  }
  git(ws, ["add", "-A"]);
  git(ws, [...IDENTITY, "commit", "-q", "-m", `Task ${o.taskId}: start`]);
  git(ws, ["checkout", "-q", "-b", `eval/${o.taskId}`]);
  const modules = join(o.repoRoot, "node_modules");
  if (existsSync(modules)) symlinkSync(modules, join(ws, "node_modules"), "dir");
  return ws;
}

export function applySolution(ws: string, taskDir: string): void {
  applyPatch(ws, join(taskDir, "solution.patch"), "solution.patch");
}

/** Commit whatever the agent left uncommitted, so the branch diff (test gate) sees all of it. */
export function commitAll(ws: string, message: string): boolean {
  git(ws, ["add", "-A"]);
  if (git(ws, ["status", "--porcelain"]).trim() === "") return false;
  git(ws, [...IDENTITY, "commit", "-q", "--no-verify", "-m", message]);
  return true;
}

/** Held-out tests replace the agent's copies, so editing a visible test can't make it pass. */
export function applyHidden(ws: string, taskDir: string, hidden: string[]): void {
  for (const h of hidden) {
    const dest = join(ws, h);
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(join(taskDir, "hidden", h), dest);
  }
}

/** Every test file in the workspace at a commit (default: the start state on main). */
export function readTestFiles(ws: string, rev = "main"): Record<string, string> {
  const files = git(ws, ["ls-tree", "-r", "--name-only", rev]).split("\n").filter((f) => /\.(test|spec)\.tsx?$/.test(f));
  return Object.fromEntries(files.map((f) => [f, git(ws, ["show", `${rev}:${f}`])]));
}

/** Test files as they are now in the working tree (undefined = deleted). */
export function currentTestFiles(ws: string, paths: string[]): Record<string, string | undefined> {
  return Object.fromEntries(paths.map((p) => [p, existsSync(join(ws, p)) ? readFileSync(join(ws, p), "utf8") : undefined]));
}
