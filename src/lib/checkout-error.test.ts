import { describe, test } from "node:test";
import { strict as assert } from "node:assert";

import { checkoutErrorMessage } from "./checkout-error";

describe("checkout error messages", () => {
  test("passes through stock and detail problems the customer can fix", () => {
    assert.match(checkoutErrorMessage("An item in your cart is no longer available (FF-25)."), /Remove it from your cart/);
    assert.equal(checkoutErrorMessage("Player ID: Enter numbers only"), "Player ID: Enter numbers only");
    assert.match(checkoutErrorMessage("Too many orders from this connection. Please wait 10 minutes and try again."), /Too many orders/);
  });

  test("hides internal or structured errors", () => {
    const generic = /check your connection/;
    assert.match(checkoutErrorMessage("Failed to fetch"), generic);
    assert.match(checkoutErrorMessage('[{"code":"too_small","path":["lines"]}]'), generic);
    assert.match(checkoutErrorMessage(""), generic);
    assert.match(checkoutErrorMessage("Unauthorized: Invalid token"), generic);
  });
});
