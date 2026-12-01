import { describe, test } from "node:test";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { MIXED_CURRENCY_MESSAGE } from "./checkout-error";
import { ORDER_DETAILS_CONFIRMATION_REQUIRED_MESSAGE } from "./order-confirmation";
import {
  isNetworkError,
  reportIfUnexpected,
  shouldReportOrderFlowError,
  type OrderFlowSource,
} from "./unexpected-errors";

function recorder() {
  const calls: Array<{ error: unknown; source: OrderFlowSource }> = [];
  return {
    calls,
    report: (error: unknown, source: OrderFlowSource) => calls.push({ error, source }),
  };
}

describe("order flow error capture", () => {
  test("expected place-order failures are not reported", () => {
    const { calls, report } = recorder();
    for (const message of [
      ORDER_DETAILS_CONFIRMATION_REQUIRED_MESSAGE,
      MIXED_CURRENCY_MESSAGE,
      "An item in your cart is no longer available (FF-25).",
      "Too many orders from this connection. Please wait a few minutes.",
      "Player ID: Enter the player ID shown in your game profile.",
      "Failed to fetch",
      "NetworkError when attempting to fetch resource.",
      "Load failed",
    ]) {
      assert.equal(reportIfUnexpected("place_order", new Error(message), report), false, message);
    }
    assert.equal(calls.length, 0);
  });

  test("unexpected place-order failures are reported with only the source", () => {
    const { calls, report } = recorder();
    assert.equal(
      reportIfUnexpected(
        "place_order",
        new Error('duplicate key value violates unique constraint "orders_pkey"'),
        report,
      ),
      true,
    );
    assert.equal(
      reportIfUnexpected(
        "place_order",
        new TypeError("Cannot read properties of undefined (reading 'id')"),
        report,
      ),
      true,
    );
    assert.deepEqual(
      calls.map((call) => call.source),
      ["place_order", "place_order"],
    );
  });

  test("thrown proof upload and lookup errors are reported, offline errors are not", () => {
    const { calls, report } = recorder();
    assert.equal(
      reportIfUnexpected("payment_proof", new Error("Internal Server Error"), report),
      true,
    );
    assert.equal(
      reportIfUnexpected("order_lookup", new Error("Unexpected token < in JSON"), report),
      true,
    );
    assert.equal(
      reportIfUnexpected("payment_proof", new TypeError("Failed to fetch"), report),
      false,
    );
    assert.equal(reportIfUnexpected("order_lookup", new Error("Load failed"), report), false);
    assert.deepEqual(
      calls.map((call) => call.source),
      ["payment_proof", "order_lookup"],
    );
  });

  test("components report only from their catch blocks, never for ok:false or status results", () => {
    const files = {
      place_order: "../routes/checkout.tsx",
      payment_proof: "../components/payment-proof-form.tsx",
      order_lookup: "../routes/track-order.tsx",
    } as const;
    for (const [source, file] of Object.entries(files)) {
      const lines = readFileSync(fileURLToPath(new URL(file, import.meta.url)), "utf8").split("\n");
      const calls = lines.flatMap((line, index) =>
        line.includes("reportOrderFlowError(") ? [index] : [],
      );
      assert.equal(calls.length, 1, `${file} reports once`);
      const index = calls[0]!;
      assert.match(
        lines[index - 1] ?? "",
        /\} catch \((?:error|caught)\) \{/,
        `${file} reports inside catch`,
      );
      assert.match(
        lines[index] ?? "",
        new RegExp(`reportOrderFlowError\\("${source}", (?:error|caught)\\);`),
        `${file} passes only the source tag and error`,
      );
    }
  });

  test("network detection is narrow", () => {
    assert.equal(isNetworkError(new Error("Failed to fetch")), true);
    assert.equal(isNetworkError(new Error("relation orders does not exist")), false);
    assert.equal(shouldReportOrderFlowError("order_lookup", "plain string failure"), true);
  });
});
