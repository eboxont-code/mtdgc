import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import * as Sentry from "@sentry/react";
import { scrubBreadcrumb, scrubEvent } from "./lib/sentry-scrub";

let sentryInitialized = false;
function initSentry() {
  const dsn = import.meta.env["VITE_SENTRY_DSN"];
  if (sentryInitialized || typeof window === "undefined" || !dsn) return;
  sentryInitialized = true;
  Sentry.init({
    dsn,
    environment: import.meta.env.MODE,
    integrations: [Sentry.browserTracingIntegration()],
    tracesSampleRate: 0.1,
    // Sentry v11 collects user info (including an inferred IP address), cookies, headers, query strings and
    // request bodies by default. Turn all of that off, then scrub personal details from what is still sent.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      stackFrameVariables: false,
    },
    beforeSend: (event) => scrubEvent(event),
    beforeSendTransaction: (event) => scrubEvent(event),
    beforeBreadcrumb: (breadcrumb) => scrubBreadcrumb(breadcrumb),
  });
}

export const getRouter = () => {
  initSentry();
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
  });

  return router;
};
