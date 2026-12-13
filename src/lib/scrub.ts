/**
 * What we strip before anything reaches error tracking (docs/privacy.md).
 * The invite token travels in the URL fragment, so fragments never leave the browser in a report.
 */
interface EventLike { user?: { email?: unknown; ip_address?: unknown }; request?: { url?: string; data?: unknown } }
interface BreadcrumbLike { data?: { [key: string]: unknown } }

export function stripFragment<T extends string | undefined>(url: T): T {
  return (typeof url === "string" ? url.split("#")[0] : url) as T;
}

export function scrubEvent<E extends EventLike>(event: E): E {
  delete event.user?.email;
  delete event.user?.ip_address;
  if (event.request) {
    delete event.request.data;
    event.request.url = stripFragment(event.request.url);
  }
  return event;
}

export function scrubBreadcrumb<B extends BreadcrumbLike>(crumb: B): B {
  for (const key of ["url", "from", "to"]) {
    const value = crumb.data?.[key];
    if (typeof value === "string") crumb.data![key] = stripFragment(value);
  }
  return crumb;
}
