import * as Sentry from "@sentry/react";

import { reportIfUnexpected, type OrderFlowSource } from "./unexpected-errors";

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

/**
 * Report an unexpected failure from placing an order, uploading a payment proof or looking up an order.
 * Only a source tag is attached: no form values, order number, token or request body. Expected outcomes
 * (validation, rate limits, not found, known messages, offline) are filtered out and never reported.
 */
export function reportOrderFlowError(source: OrderFlowSource, error: unknown): void {
  if (typeof window === "undefined") return;
  reportIfUnexpected(source, error, (err, tag) => {
    Sentry.captureException(err, { tags: { source: tag } });
  });
}
