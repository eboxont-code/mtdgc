import * as Sentry from "@sentry/react";

/**
 * Report an error caught by a React error boundary.
 * Prod React does not rethrow boundary-caught errors to window.onerror, so send them
 * to Sentry explicitly. This is a no-op when Sentry is not configured (no VITE_SENTRY_DSN).
 */
export function reportAppError(error: unknown, context: Record<string, unknown> = {}) {
  if (typeof window === "undefined") return;
  Sentry.captureException(error, {
    tags: { source: "react_error_boundary" },
    extra: { route: window.location.pathname, ...context },
  });
}
