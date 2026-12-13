// PreToolUse (Bash) guard: block commands an agent must never run. Reads the hook JSON on stdin.
// Exit 2 = blocked (reason shown to Claude). Exit 0 = allowed.
// Splits the command into segments (&&, ||, ;, |) and checks the tokens of each, so chains,
// `git -C dir push`, refspecs (`x:main`, `+main`) and force flags are all seen.
// Guard rail, not security: server-side branch protection and CI are the real enforcement.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const READERS = new Set(["cat", "less", "more", "head", "tail", "grep", "rg", "sed", "awk", "source", ".", "bat", "strings", "xxd", "od", "base64", "diff", "nl"]);

export function check(command) {
  for (const segment of command.split(/&&|\|\||;|\||\n/)) {
    // Quotes are dropped so `"main"` reads as main and `bash -c "git push ..."` exposes the inner command.
    const tokens = segment.replace(/["']/g, " ").trim().split(/\s+/).filter(Boolean);
    const reason = checkGitPush(tokens) ?? checkSupabase(tokens) ?? checkEnvRead(tokens);
    if (reason) return reason;
  }
  return null;
}

function checkGitPush(tokens) {
  const git = tokens.indexOf("git");
  if (git === -1) return null;
  const push = tokens.indexOf("push", git + 1);
  if (push === -1) return null;
  const args = tokens.slice(push + 1);
  if (args.some((a) => /^(-f|--force|--force-with-lease(=.*)?|--force-if-includes|--mirror)$/.test(a) || /^\+/.test(a))) {
    return "force push. Open a PR instead.";
  }
  const refspecs = args.filter((a) => !a.startsWith("-"));
  if (refspecs.some((r) => /(^|:)(refs\/heads\/)?main$/.test(r))) return "push to main. Work on a branch and open a PR.";
  if (args.includes("--all")) return "push --all can include main. Push your branch by name.";
  return null;
}

function checkSupabase(tokens) {
  const i = tokens.indexOf("supabase");
  if (i === -1) return null;
  const rest = tokens.slice(i + 1).join(" ");
  if (/^(db push|link)\b/.test(rest) || (/^db reset\b/.test(rest) && rest.includes("--linked"))) {
    return "touches a hosted Supabase project. Deploys go through CI (docs/deploy.md).";
  }
  return null;
}

function checkEnvRead(tokens) {
  if (!READERS.has(tokens[0])) return null;
  const envFile = tokens.slice(1).find((t) => /(^|\/)\.env(\.[\w-]+)?$/.test(t) && !t.endsWith(".env.example"));
  return envFile ? `reads ${envFile}. Secrets stay out of the transcript.` : null;
}

// Compare as URLs: import.meta.url is percent-encoded, so a raw path with a space never matched and the
// hook exited 0 without checking anything.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let command = "";
  try {
    command = JSON.parse(readFileSync(0, "utf8")).tool_input?.command ?? "";
  } catch {
    console.error("guard-command: could not parse hook input; blocking to be safe.");
    process.exit(2);
  }
  const reason = check(command);
  if (reason) {
    console.error(`Blocked by .claude/hooks/guard-command.mjs: ${reason}`);
    process.exit(2);
  }
}
