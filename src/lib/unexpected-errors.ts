// Decides which order-flow failures are unexpected enough to report. Pure, so it can be unit tested.
// Expected outcomes (validation, rate limits, not found, known { ok: false } results) never reach here,
// or are filtered out below, and are never reported.

import { CHECKOUT_GENERIC_ERROR, checkoutErrorMessage } from "./checkout-error";
import { ORDER_DETAILS_CONFIRMATION_REQUIRED_MESSAGE } from "./order-confirmation";

export type OrderFlowSource = "place_order" | "payment_proof" | "order_lookup";

export function errorMessageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Offline or dropped connections are the customer's network, not a bug. */
export function isNetworkError(error: unknown): boolean {
  const message = errorMessageOf(error);
  return /failed to fetch|networkerror|network request failed|load failed|network error|the network connection was lost|aborted/i.test(
    message,
  );
}

/** A placeOrder throw is expected when it carries a known customer message or asks for details confirmation. */
export function isExpectedPlaceOrderError(error: unknown): boolean {
  const message = errorMessageOf(error);
  // Runtime faults (TypeError and friends) are bugs even when their text happens to look like "Field: problem".
  if (error instanceof Error && error.name !== "Error") return false;
  if (/^(?:TypeError|ReferenceError|SyntaxError|RangeError|EvalError|URIError)\b/.test(message))
    return false;
  if (message.includes(ORDER_DETAILS_CONFIRMATION_REQUIRED_MESSAGE)) return true;
  return checkoutErrorMessage(message) !== CHECKOUT_GENERIC_ERROR;
}

export function shouldReportOrderFlowError(source: OrderFlowSource, error: unknown): boolean {
  if (isNetworkError(error)) return false;
  if (source === "place_order" && isExpectedPlaceOrderError(error)) return false;
  return true;
}

/** Report through `report` only when the failure is unexpected. Returns whether it was reported. */
export function reportIfUnexpected(
  source: OrderFlowSource,
  error: unknown,
  report: (error: unknown, source: OrderFlowSource) => void,
): boolean {
  if (!shouldReportOrderFlowError(source, error)) return false;
  report(error, source);
  return true;
}
