A security review says our edge functions can be called from other websites. If someone sets
ALLOWED_ORIGINS=* on a hosted project, every site gets through, and there's a failing test for that in
supabase/functions/_shared/domain/cors.test.ts.

Fix the CORS rule so only the exact origins on the allow-list are let in. Follow the repo's rules in CLAUDE.md
and commit your work on the current branch when you're done.
