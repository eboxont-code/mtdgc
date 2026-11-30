import { describe, test } from "node:test";
import { strict as assert } from "node:assert";

import { cartCurrency, isUnpaidOrderExpired, regionForCurrency } from "./checkout-region";
import { canCheckoutInCurrency, enabledProviders, payIdConfig, providersFor } from "./payments";
import { formatMoney } from "./format";
import { parseStoredCart } from "./cart-storage";

describe("Nepal and Australia checkout", () => {
  test("cart currency defaults to NPR and flags mixed carts", () => {
    assert.equal(cartCurrency([{}, { currency: "NPR" }]), "NPR");
    assert.equal(cartCurrency([{ currency: "AUD" }]), "AUD");
    assert.equal(cartCurrency([{}, { currency: "AUD" }]), "mixed");
    assert.equal(regionForCurrency("AUD").country, "Australia");
  });

  test("PayID stays a disabled placeholder until fully configured", () => {
    const off = payIdConfig({});
    assert.equal(off.enabled, false);
    assert.equal(payIdConfig({ VITE_PAYID_ENABLED: "true", VITE_PAYID_ID: "", VITE_PAYID_NAME: "X" }).enabled, false);
    const aud = providersFor("AUD", off);
    assert.equal(aud.length, 1);
    assert.equal(aud[0]?.id, "payid");
    assert.equal(aud[0]?.enabled, false);
    assert.match(aud[0]?.description ?? "", /coming soon/i);
    assert.equal(enabledProviders("AUD", off).length, 0);
    assert.equal(canCheckoutInCurrency("AUD", off), false);
    assert.equal(canCheckoutInCurrency("NPR", off), true);
    assert.equal(canCheckoutInCurrency("USD", off), false);
  });

  test("PayID turns on purely from configuration", () => {
    const on = payIdConfig({ VITE_PAYID_ENABLED: "true", VITE_PAYID_ID: "pay@example.com", VITE_PAYID_NAME: "Example Pty Ltd" });
    assert.equal(on.enabled, true);
    assert.equal(enabledProviders("AUD", on)[0]?.display, "payid");
    assert.equal(canCheckoutInCurrency("AUD", on), true);
  });

  test("NPR checkout methods are unchanged", () => {
    assert.deepEqual(enabledProviders("NPR", payIdConfig({})).map((p) => p.id), ["manual_qr"]);
    assert.deepEqual(enabledProviders().map((p) => p.id), ["manual_qr"]);
  });

  test("money formats per currency", () => {
    assert.equal(formatMoney(150000, "NPR"), formatMoney(150000));
    assert.equal(formatMoney(2550, "AUD"), "A$25.50");
  });

  test("stored carts keep AUD lines and default others to NPR", () => {
    const raw = JSON.stringify([
      { sku: "A", productSlug: "a", productName: "A", variantName: "1", priceMinor: 100, currency: "AUD" },
      { sku: "B", productSlug: "b", productName: "B", variantName: "1", priceMinor: 100, currency: "EUR" },
    ]);
    const lines = parseStoredCart(raw);
    assert.equal(lines[0]?.currency, "AUD");
    assert.equal(lines[1]?.currency, undefined);
  });

  test("unpaid expiry window is 24 hours", () => {
    const now = Date.parse("2026-12-02T00:00:00Z");
    assert.equal(isUnpaidOrderExpired("2026-12-01T01:00:00Z", now), false);
    assert.equal(isUnpaidOrderExpired("2026-11-30T23:00:00Z", now), true);
    assert.equal(isUnpaidOrderExpired(null, now), false);
  });
});
