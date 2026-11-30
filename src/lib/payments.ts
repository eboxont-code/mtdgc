// Payment providers shown at checkout. Only manual_qr (NPR) is live.
// Khalti and eSewa are disabled placeholders: no SDKs, no keys, no network calls.
// PayID (AUD) is a manual method switched on purely by configuration; see payIdConfig().

export type PaymentCurrency = "NPR" | "AUD";

export type PaymentProvider = {
  id: "manual_qr" | "khalti" | "esewa" | "payid";
  currency: PaymentCurrency;
  label: string;
  enabled: boolean;
  /** How the customer sees this option at checkout. */
  display: "qr_and_bank" | "payid" | "disabled";
  description: string;
};

export const PAYMENT_PROVIDERS: PaymentProvider[] = [
  {
    id: "manual_qr",
    currency: "NPR",
    label: "QR or bank transfer",
    enabled: true,
    display: "qr_and_bank",
    description: "Scan the QR or use the bank details, then upload your payment screenshot with the transaction reference.",
  },
  { id: "khalti", currency: "NPR", label: "Khalti", enabled: false, display: "disabled", description: "Not available yet." },
  { id: "esewa", currency: "NPR", label: "eSewa", enabled: false, display: "disabled", description: "Not available yet." },
];

export type PayIdConfig = { enabled: boolean; payId: string; accountName: string };

type EnvSource = Record<string, string | boolean | undefined>;

/**
 * PayID turns on only when VITE_PAYID_ENABLED is "true" AND both the PayID and the
 * account name are set. Values come from public build-time env (a PayID is shared
 * with customers anyway); nothing is hard-coded here.
 */
export function payIdConfig(env: EnvSource = import.meta.env as EnvSource): PayIdConfig {
  const payId = String(env["VITE_PAYID_ID"] ?? "").trim();
  const accountName = String(env["VITE_PAYID_NAME"] ?? "").trim();
  const enabled = String(env["VITE_PAYID_ENABLED"] ?? "").trim() === "true" && Boolean(payId) && Boolean(accountName);
  return { enabled, payId: enabled ? payId : "", accountName: enabled ? accountName : "" };
}

export function payIdProvider(config: PayIdConfig = payIdConfig()): PaymentProvider {
  return config.enabled
    ? { id: "payid", currency: "AUD", label: "PayID", enabled: true, display: "payid", description: "Pay the AUD total to our PayID from your Australian bank app, then upload the receipt with the transaction reference." }
    : { id: "payid", currency: "AUD", label: "PayID", enabled: false, display: "disabled", description: "PayID coming soon." };
}

/** Every method for a currency, including disabled placeholders (shown greyed out). */
export function providersFor(currency: PaymentCurrency, config: PayIdConfig = payIdConfig()): PaymentProvider[] {
  return [...PAYMENT_PROVIDERS, payIdProvider(config)].filter((p) => p.currency === currency);
}

export const enabledProviders = (currency: PaymentCurrency = "NPR", config: PayIdConfig = payIdConfig()) =>
  providersFor(currency, config).filter((p) => p.enabled);

/** Server rule: AUD orders are accepted only once an AUD payment method is live. */
export function canCheckoutInCurrency(currency: string, config: PayIdConfig = payIdConfig()): currency is PaymentCurrency {
  if (currency === "NPR") return true;
  if (currency === "AUD") return config.enabled;
  return false;
}
