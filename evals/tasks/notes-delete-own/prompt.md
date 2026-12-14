Today any editor can delete any note in their workspace, including notes the owner wrote. Change it so that:

- editors can delete only the notes they wrote themselves,
- owners can still delete any note in their workspace, through a new permission called `notes.delete_any`,
- viewers, outsiders and admins still can't delete notes.

The database is what has to enforce this; the UI is out of scope. Write the tests first, follow the repo's rules
(CLAUDE.md and the CLAUDE.md files next to the code), and commit your work on the current branch when you're done.
The local Supabase stack is already running.
