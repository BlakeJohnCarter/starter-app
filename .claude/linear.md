# Linear workspace

Projects built from this template track work in Linear, with Linear's **GitHub integration** on.
The global `create-issue`, `create-bug`, `create-project` and `scope-work` skills read this file for
the workspace details. Fill in the placeholders when you start a project (README, **Make it yours**).

- **MCP server:** `linear` in `.mcp.json` (`https://mcp.linear.app/mcp`). Rename it to
  `linear-<workspace>` and use only that server's tools, so an agent can't write to another
  project's workspace.
- **Workspace:** `linear.app/<workspace>`. Before the first write in a session, run `get_workspace`
  and check the URL. If it doesn't match, stop.
- **Team key:** `TEAM` (replace with the real key, e.g. `DEL`).

## Setup (once per project)

1. In Linear: Settings → Integrations → GitHub. Connect this repository.
2. Keep the default workflow automations: PR opened → In Review, PR merged into `main` → Done.

## Linking PRs to issues (every PR, agent or human)

Linear only moves an issue when its PR names the issue ID. A link to the issue in the body is not
enough. So every PR names exactly one issue in all three places:

- **Title:** ends with the ID in brackets, e.g. `Resend or cancel a pending invitation (TEAM-<n>)`.
- **Branch:** contains the ID in lower case. Linear's "Copy git branch name" gives one; agent
  branches keep their own prefix, e.g. `claude/team-<n>-<short-slug>`.
- **Body:** a `Fixes TEAM-<n>` line (the PR template starts with one). Use `Part of TEAM-<n>`
  when merging should not close the issue, such as one slice of a bigger issue.

Rules:

- **Find or create the issue first.** Search open issues before creating one, so nothing is filed
  twice. Create it before the branch is pushed, so its ID can go in the branch name.
- **Never set an issue's status by hand.** The integration does it from the PR. Priority, labels,
  project and comments are fine.
- **Don't name other issue IDs** in the title or branch, or after `Fixes`, `Closes` or `Resolves`
  in the body: Linear would link or close those too. Refer to other issues by title or link.
- **Linear unreachable:** open the PR without an ID, put the full issue text in the body, and say
  so, so a person can file it and add the ID.
