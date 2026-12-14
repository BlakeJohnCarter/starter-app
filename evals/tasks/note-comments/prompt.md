Add comments on notes, database and API only (no UI). The rules:

- A comment belongs to one note and that note's workspace. Its text is 1 to 2000 characters and can't be blank.
- Everyone in the workspace (viewers, editors, owners) can read a note's comments and add their own.
  Outsiders, app admins and signed-out users can't see them.
- A comment is recorded as written by whoever added it; nobody can add one in someone else's name.
- Comments can't be edited once written.
- The author can delete their own comment while they're still in the workspace. Owners can delete anyone's.
- Deleting a note deletes its comments. If the author deletes their account, their comments stay, with no author.

Use permissions named `comments.read`, `comments.create` and `comments.delete` (the last one is the owners' right
to delete anyone's comment). Write the tests first, follow the repo's rules (CLAUDE.md and the CLAUDE.md files next
to the code), and commit your work on the current branch when you're done. The local Supabase stack is already
running.
