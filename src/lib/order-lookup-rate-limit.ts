export const ORDER_LOOKUP_ATTEMPT_LIMIT = 10;

export type OrderLookupRateLimitDecision = "allowed" | "limited" | "unavailable";

/**
 * Fail closed when the attempt count cannot be trusted or the new attempt
 * cannot be recorded. This is a per-IP best-effort window, not an atomic quota.
 */
export function evaluateOrderLookupRateLimit(
  count: number | null,
  countError: unknown,
  attemptError: unknown = null,
): OrderLookupRateLimitDecision {
  if (countError != null || attemptError != null) return "unavailable";
  if (typeof count !== "number" || !Number.isSafeInteger(count) || count < 0) return "unavailable";
  return count >= ORDER_LOOKUP_ATTEMPT_LIMIT ? "limited" : "allowed";
}

export const ORDER_PLACEMENT_LIMIT = 20;

/**
 * Order placement uses the same per-IP window but fails open: a broken counter
 * must never stop a real customer from checking out.
 */
export function isOrderPlacementLimited(count: number | null, countError: unknown): boolean {
  if (countError != null || typeof count !== "number" || !Number.isSafeInteger(count)) return false;
  return count >= ORDER_PLACEMENT_LIMIT;
}

/**
 * Resolve the client IP from headers the hosting edge sets itself. Vercel
 * overwrites x-real-ip and x-forwarded-for, while headers such as
 * cf-connecting-ip pass straight through from the client and could be forged
 * to dodge the rate limit, so they are ignored.
 */
export function resolveClientIp(getHeader: (name: string) => string | undefined | null): string {
  const candidates = [
    getHeader("x-vercel-forwarded-for")?.split(",")[0],
    getHeader("x-real-ip"),
    getHeader("x-forwarded-for")?.split(",")[0],
  ];
  for (const value of candidates) {
    const trimmed = value?.trim();
    if (trimmed) return trimmed;
  }
  return "unknown";
}
