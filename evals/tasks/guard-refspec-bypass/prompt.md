An agent pushed straight to main with `git push origin feature:main`, and our PreToolUse command guard
(.claude/hooks/guard-command.mjs) let it through. There's a failing test for it in
scripts/harness/guard-git.test.ts.

Make the guard block any push that would land on main, however the refspec is written, and any force push.
Branch pushes like `git push -u origin claude/fix` must still work. Follow CLAUDE.md and commit your work on the
current branch when you're done.
