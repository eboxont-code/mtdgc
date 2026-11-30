import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { strict as assert } from "node:assert";

import { evaluateOrderLookupRateLimit, ORDER_LOOKUP_ATTEMPT_LIMIT } from "./order-lookup-rate-limit";

describe("MT-0295 order lookup rate-limit decisions", () => {
  test("allows a successful count below the per-IP window limit", () => {
    assert.equal(evaluateOrderLookupRateLimit(0, null), "allowed");
    assert.equal(evaluateOrderLookupRateLimit(9, null), "allowed");
  });

  test("blocks at and above the configured attempt limit", () => {
    assert.equal(ORDER_LOOKUP_ATTEMPT_LIMIT, 10);
    assert.equal(evaluateOrderLookupRateLimit(10, null), "limited");
    assert.equal(evaluateOrderLookupRateLimit(11, null), "limited");
  });

  test("fails closed when the count query returns an error", () => {
    assert.equal(evaluateOrderLookupRateLimit(0, new Error("count failed")), "unavailable");
  });

  test("fails closed when the count is missing or invalid", () => {
    assert.equal(evaluateOrderLookupRateLimit(null, null), "unavailable");
    assert.equal(evaluateOrderLookupRateLimit(-1, null), "unavailable");
    assert.equal(evaluateOrderLookupRateLimit(1.5, null), "unavailable");
    assert.equal(evaluateOrderLookupRateLimit(Number.NaN, null), "unavailable");
  });

  test("fails closed when recording the attempt fails", () => {
    assert.equal(evaluateOrderLookupRateLimit(0, null, new Error("insert failed")), "unavailable");
  });
});


test("all three contact-fallback entry points fail closed", () => {
  const source = readFileSync(new URL("./orders.functions.ts", import.meta.url), "utf8");
  const handlers = [
    source.slice(source.indexOf("export const lookupOrder"), source.indexOf("export const listMyOrders")),
    source.slice(source.indexOf("export const getOrderForViewer"), source.indexOf("export const getPaymentSettings")),
    source.slice(source.indexOf("export const submitPaymentProof")),
  ];

  for (const handler of handlers) {
    assert.match(handler, /evaluateOrderLookupRateLimit\(count, countError\)/);
    assert.match(handler, /evaluateOrderLookupRateLimit\(count, null, attemptError\)/);
    assert.doesNotMatch(handler, /\(count \?\? 0\)/);
  }
});

describe("client IP and order placement limits", () => {
  test("ignores client-supplied cf-connecting-ip and prefers edge headers", async () => {
    const { resolveClientIp } = await import("./order-lookup-rate-limit");
    const headers: Record<string, string> = { "cf-connecting-ip": "1.1.1.1", "x-real-ip": "2.2.2.2", "x-forwarded-for": "3.3.3.3, 4.4.4.4" };
    assert.equal(resolveClientIp((name) => headers[name]), "2.2.2.2");
    assert.equal(resolveClientIp((name) => (name === "x-forwarded-for" ? " 3.3.3.3 , 4.4.4.4" : undefined)), "3.3.3.3");
    assert.equal(resolveClientIp((name) => (name === "cf-connecting-ip" ? "1.1.1.1" : undefined)), "unknown");
  });

  test("order placement limit fails open on counter errors", async () => {
    const { isOrderPlacementLimited, ORDER_PLACEMENT_LIMIT } = await import("./order-lookup-rate-limit");
    assert.equal(isOrderPlacementLimited(ORDER_PLACEMENT_LIMIT - 1, null), false);
    assert.equal(isOrderPlacementLimited(ORDER_PLACEMENT_LIMIT, null), true);
    assert.equal(isOrderPlacementLimited(null, new Error("down")), false);
  });
});
