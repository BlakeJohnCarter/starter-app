# 0001 — PostgREST is the API, RLS is the authorization

**Status:** accepted · **From:** ForeverShared's request-efficiency pass (verdict: "we are already REST").

Reads go through tables and `security_invoker` views; single-table writes through the table with RLS;
multi-table writes through one database function; edge functions only for secrets, outside services and
service-role steps. No custom router or API layer in front of PostgREST.

**Consequence:** the API reference can be generated (docs/api) and every access rule can be tested over HTTP.
