/**
 * Error tracking. Off unless VITE_SENTRY_DSN is set, so local dev and forks send nothing, and
 * the Sentry SDK is only downloaded when it is on.
 * Privacy (docs/privacy.md): no email or IP, no session replay, request bodies never attached,
 * URL fragments (where invite tokens travel) stripped. See scrub.ts.
 */
import type * as SentryNs from "@sentry/react";
import { scrubBreadcrumb, scrubEvent } from "./scrub";

type SentryModule = typeof SentryNs;

const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;
let sentry: Promise<SentryModule> | null = null;

export function initObservability() {
  if (!dsn) return;
  sentry = import("@sentry/react").then((Sentry) => {
    Sentry.init({
      dsn,
      environment: import.meta.env.MODE,
      release: import.meta.env.VITE_RELEASE as string | undefined,
      tracesSampleRate: 0.1,
      beforeSend: (event) => scrubEvent(event),
      beforeBreadcrumb: (crumb) => scrubBreadcrumb(crumb),
    });
    return Sentry;
  });
}

/** Report an error that was caught and shown to the user. Logs to the console without a DSN. */
export function reportError(error: unknown) {
  if (sentry) void sentry.then((s) => s.captureException(error));
  else console.error(error);
}

/** Tag reports with the user id only (never email), so one person's errors can be grouped. */
export function setObservedUser(id: string | null) {
  if (sentry) void sentry.then((s) => s.setUser(id ? { id } : null));
}
