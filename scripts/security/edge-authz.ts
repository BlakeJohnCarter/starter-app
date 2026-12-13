/**
 * Static check on edge function entry points, like Pundit's `verify_authorized`: it catches a forgotten call,
 * it is not the security boundary (the database is). Rules (access matrix R8):
 *  1. Prove who is calling: `requireUser(` for user endpoints, `safeEqual(` for service-key jobs.
 *  2. No `serviceClient(` before the caller was authorized with `authorizeCaller(` (or a service-key check).
 *  3. Authorize through the typed `authorizeCaller(`, never a raw `rpc("authorize"`, so a misspelt permission
 *     is a type error instead of a silent "no".
 */
export function checkEdgeFunction(source: string): string[] {
  const problems: string[] = [];
  const at = (token: string) => source.indexOf(token);
  const serviceKeyJob = at("safeEqual(") >= 0;

  if (at("requireUser(") < 0 && !serviceKeyJob) {
    problems.push("never checks who is calling: use requireUser(caller) or a safeEqual service-key check");
  }
  const service = at("serviceClient(");
  const authorized = at("authorizeCaller(");
  if (service >= 0 && !serviceKeyJob && (authorized < 0 || authorized > service)) {
    problems.push("uses serviceClient() before authorizeCaller(): authorize the caller first (R8)");
  }
  if (/rpc\(\s*["'`]authorize["'`]/.test(source)) {
    problems.push('calls rpc("authorize") directly: use authorizeCaller(caller, workspaceId, permission)');
  }
  return problems;
}
