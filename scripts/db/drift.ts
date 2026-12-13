/** Stub so the tests fail on behaviour, not on a missing module. Implemented in the next commit. */
export function readDrift(_output: string): { drift: boolean; sql: string } {
  return { drift: false, sql: "" };
}
