import type { PaymentCurrency } from "@/lib/payments";

export type CheckoutRegion = { id: "NP" | "AU"; country: string; currency: PaymentCurrency; flag: string };

export const CHECKOUT_REGIONS: readonly CheckoutRegion[] = [
  { id: "NP", country: "Nepal", currency: "NPR", flag: "🇳🇵" },
  { id: "AU", country: "Australia", currency: "AUD", flag: "🇦🇺" },
];

/** Unpaid orders are cancelled automatically after this many hours. */
export const UNPAID_ORDER_EXPIRY_HOURS = 24;
export const UNPAID_ORDER_EXPIRY_NOTICE = `Unpaid orders are cancelled automatically ${UNPAID_ORDER_EXPIRY_HOURS} hours after they are placed. Pay and upload your proof within ${UNPAID_ORDER_EXPIRY_HOURS} hours.`;

export function lineCurrency(line: { currency?: string | undefined }): PaymentCurrency {
  return line.currency === "AUD" ? "AUD" : "NPR";
}

/**
 * One order is paid in one currency. A cart with Nepal (NPR) and Australia (AUD)
 * items must be split before checkout.
 */
export function cartCurrency(lines: readonly { currency?: string | undefined }[]): PaymentCurrency | "mixed" {
  const currencies = new Set(lines.map(lineCurrency));
  if (currencies.size > 1) return "mixed";
  return currencies.has("AUD") ? "AUD" : "NPR";
}

export function regionForCurrency(currency: PaymentCurrency): CheckoutRegion {
  return CHECKOUT_REGIONS.find((region) => region.currency === currency) ?? CHECKOUT_REGIONS[0]!;
}

/** Whether an unpaid order is past the expiry window (server guard; the database job does the cancelling). */
export function isUnpaidOrderExpired(lastUpdatedIso: string | null | undefined, now = Date.now()): boolean {
  if (!lastUpdatedIso) return false;
  const at = Date.parse(lastUpdatedIso);
  return Number.isFinite(at) && now - at > UNPAID_ORDER_EXPIRY_HOURS * 3600 * 1000;
}
