import { execFileSync } from "node:child_process";
import type { TestProject } from "vitest/node";

/** Reads URLs and keys from the running local stack (`npm run db:start`). Never a hosted project. */
export default function setup(project: TestProject) {
  let status: Record<string, string>;
  try {
    status = JSON.parse(execFileSync("npx", ["supabase", "status", "-o", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
  } catch {
    throw new Error("Local Supabase is not running. Start it with: npm run db:start");
  }
  if (!status.API_URL?.startsWith("http://127.0.0.1")) throw new Error(`Refusing to run API tests against ${status.API_URL}`);
  project.provide("supabase", {
    url: status.API_URL,
    publishableKey: status.PUBLISHABLE_KEY ?? status.ANON_KEY!,
    secretKey: status.SECRET_KEY ?? status.SERVICE_ROLE_KEY!,
    serviceRoleJwt: status.SERVICE_ROLE_KEY!,
  });
}

declare module "vitest" {
  export interface ProvidedContext {
    supabase: { url: string; publishableKey: string; secretKey: string; serviceRoleJwt: string };
  }
}
