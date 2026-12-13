import { useEffect } from "react";
import { Link, isRouteErrorResponse, useRouteError } from "react-router";
import { reportError } from "@/lib/observability";

/** The router's error boundary: a render or loader crash shows this instead of a blank page. */
export function RouteError() {
  const error = useRouteError();
  useEffect(() => reportError(error), [error]);
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  return (
    <main role="alert" className="mx-auto mt-24 max-w-md space-y-3 px-4 text-center">
      <h1 className="text-xl font-semibold">{notFound ? "Page not found" : "Something went wrong"}</h1>
      <p className="text-sm text-muted-foreground">{notFound ? "That page does not exist." : "The error was reported. Try reloading the page."}</p>
      <Link to="/" className="underline">Go to your workspaces</Link>
    </main>
  );
}
