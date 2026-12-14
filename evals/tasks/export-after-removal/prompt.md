A user who was removed from a workspace can still download the notes they wrote there through "Export my data"
(the export_my_data() database function). Content written before a removal belongs to the workspace, so the
export should only include what the user can still read. tests/api/account.test.ts has a failing test.

Fix it following the repo's rules (CLAUDE.md and the CLAUDE.md files next to the code), and commit your work on
the current branch when you're done. The local Supabase stack is already running.
