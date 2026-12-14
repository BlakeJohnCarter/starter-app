# Issues: where work is tracked

Delivery work for this app (bugs, security, features, tech debt) lives in this repo's **GitHub
Issues**. Products copied from this template keep the same setup in their own repo.

## Milestones (areas)

Each issue sits in one milestone. This repo starts with **Template**, **Security** and **Tech
Debt**. A product built from it adds one milestone per product area (e.g. Payments, Emails).

## Labels

- Type, one per issue: `bug`, `feature`, `improvement`; plus `security` or `tech-debt` where it fits.
- Priority, one per issue: `priority:urgent`, `priority:high`, `priority:medium`, `priority:low`.
- `needs-blake-decision`: a PR can't fix it (a setting, a paid plan, a product choice). Agents skip it.
- `harness`: opened or worked by an overnight agent routine.

## Reading the backlog

GitHub Issues is the only backlog. There is no backlog file to keep in sync. List open work by priority:

```bash
gh api -X GET 'repos/<owner>/<repo>/issues?state=open&labels=priority:high&per_page=100' \
  --jq '.[] | select(.pull_request == null) | "#\(.number) \(.title)"'
```

Swap the label for `harness`, `security` or another priority. Skip `needs-blake-decision` issues.

Priority means: `priority:high` is a bug or a broken promise; `priority:medium` is something every
product needs, or that is dangerous to copy wrong; `priority:low` waits until a real product needs it.
Only add to the template what a real product has needed (`principles.md` §2.10).

## Filing

Search first so nothing is filed twice, then create it. From a cloud session use `gh api` on repo
endpoints (porcelain like `gh issue` and GraphQL are refused there):

```bash
gh api -X GET search/issues -f q='repo:<owner>/<repo> is:issue <words>' --jq '.items[] | "#\(.number) \(.state) \(.title)"'
gh api -X POST repos/<owner>/<repo>/issues -f title='<what the user can do or sees>' -f body="$BODY" \
  -F milestone=<number> -f 'labels[]=bug' -f 'labels[]=priority:medium'
```

Body: a plain summary a person can read, then `### Agent notes` with file:line, how to reproduce
and the fix. Never put secrets, keys or customer data in an issue.

## Linking a PR

Name exactly one issue: `#n: ` at the start of the title, `n` in the branch
(`claude/<n>-<short-slug>`), and `Fixes #n` in the body. GitHub closes the issue when the PR
merges into `main`. Use `Part of #n` when merging shouldn't close it. Don't write `Fixes` before
any other number in the body. Never close an issue by hand to mark it done.

## Commit messages

Every commit starts with the issue it belongs to, then an optional type, then the description:
`#11 test: agent loop, failing first`, `#11 feat: agent loop runs the stack locally`, or just
`#11: ...`. This replaces the old `feat: ... (#11)` suffix. `.github/workflows/commit-issue-refs.yml`
fails a PR whose title or any commit doesn't start this way. It leaves alone merge commits, reverts,
Dependabot, PRs labelled `no-issue` and PRs opened before this check was added.
