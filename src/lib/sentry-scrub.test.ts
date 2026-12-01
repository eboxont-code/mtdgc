import { describe, test } from "node:test";
import { strict as assert } from "node:assert";

import { REDACTED, scrubBreadcrumb, scrubEvent, scrubText, scrubUrl } from "./sentry-scrub";

// Obviously fake values only. No DSN, key or real customer data appears in this file.
const EMAIL = "fake.buyer@example.invalid";
const PHONE = "+61 400 000 000";
const PLAYER_ID = "5123456789";
const ORDER = "MT0123456789ABCDEF0123456789ABCDEF";
const TOKEN = "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2";
const JWT = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJmYWtlIn0.c2lnbmF0dXJlZmFrZQ";
const FILE = "jane-citizen-esewa-receipt.jpg";
const TXN = "TXN99887766";

function json(value: unknown) {
  return JSON.stringify(value);
}

function assertClean(value: unknown) {
  const text = json(value);
  for (const secret of [
    EMAIL,
    PHONE,
    PLAYER_ID,
    ORDER,
    TOKEN,
    JWT,
    FILE,
    TXN,
    "Jane Citizen",
    "Nick_Fake",
    "0400000000",
  ]) {
    assert.equal(text.includes(secret), false, `leaked ${secret} in ${text}`);
  }
}

describe("sentry scrubber", () => {
  test("text keeps the error but removes emails, numbers, order refs and tokens", () => {
    const out = scrubText(
      `Lookup failed for ${EMAIL} phone ${PHONE} player ${PLAYER_ID} order ${ORDER} token ${TOKEN} jwt ${JWT}`,
    );
    assertClean(out);
    assert.match(
      out,
      /^Lookup failed for \[email\] phone \[number\] player \[number\] order \[order\] token \[redacted\] jwt \[redacted\]$/,
    );
    assert.equal(
      scrubText("Cannot read properties of undefined (reading 'id')"),
      "Cannot read properties of undefined (reading 'id')",
    );
    assert.equal(scrubText("Bearer abc.def-123"), `Bearer ${REDACTED}`);
    assert.equal(
      scrubText("Order MT123456 and MTDGC-AB12-CD34 failed"),
      "Order [order] and [order] failed",
    );
  });

  test("urls keep their path shape only", () => {
    assert.equal(
      scrubUrl(`https://mtdgc.com/order/${ORDER}?t=${TOKEN}&contact=${EMAIL}#x`),
      "https://mtdgc.com/order/[id]?[filtered]",
    );
    assert.equal(scrubUrl(`/order/${ORDER}`), "/order/[id]");
    assert.equal(scrubUrl("/checkout"), "/checkout");
    assert.equal(scrubUrl(`/track-order?email=${EMAIL}`), "/track-order?[filtered]");
    assert.equal(
      scrubUrl("https://mtdgc.com/assets/index-AbC123.js"),
      "https://mtdgc.com/assets/index-AbC123.js",
    );
  });

  test("error events lose request data, user, sensitive extras and breadcrumb PII", () => {
    const event = {
      type: undefined,
      message: `Order ${ORDER} failed for ${EMAIL}`,
      request: {
        url: `https://mtdgc.com/order/${ORDER}?t=${TOKEN}`,
        query_string: `t=${TOKEN}`,
        cookies: { sb: TOKEN },
        data: { name: "Jane Citizen", phone: PHONE },
        headers: {
          "User-Agent": "Mozilla/5.0",
          Authorization: `Bearer ${JWT}`,
          Cookie: `sb=${TOKEN}`,
          Referer: `https://mtdgc.com/order/${ORDER}?t=${TOKEN}`,
        },
      },
      user: { email: EMAIL, ip_address: "{{auto}}" },
      exception: {
        values: [
          {
            type: "Error",
            value: `Upload of ${FILE} failed for transaction ${TXN} ref, contact ${PHONE}`,
            stacktrace: {
              frames: [
                {
                  filename: `https://mtdgc.com/order/${ORDER}?t=${TOKEN}`,
                  function: "submit",
                  vars: { accessToken: TOKEN },
                },
              ],
            },
          },
        ],
      },
      extra: {
        route: `/order/${ORDER}`,
        boundary: "tanstack_root_error_component",
        fields: { nickname: "Nick_Fake", playerId: PLAYER_ID },
        transactionRef: TXN,
        fileName: FILE,
        accessToken: TOKEN,
        note: `call me on ${PHONE}`,
        nested: { deeper: { contact: EMAIL, text: `email ${EMAIL}` } },
        message: `Saved ${ORDER} for ${PHONE}`,
      },
      contexts: {
        browser: { name: "Chrome" },
        form: { email: EMAIL },
        trace: {
          trace_id: "0123456789abcdef0123456789abcdef",
          op: "pageload",
          description: `/order/${ORDER}`,
        },
      },
      tags: { source: "place_order" },
      breadcrumbs: [
        {
          category: "navigation",
          data: { from: `/order/${ORDER}?t=${TOKEN}`, to: `/track-order?email=${EMAIL}` },
        },
        {
          category: "fetch",
          data: {
            url: `https://mtdgc.com/_serverFn/x?payload=${EMAIL}`,
            method: "POST",
            status_code: 500,
          },
        },
        { category: "ui.input", message: `input[name="phone"] ${PHONE}` },
        {
          category: "console",
          message: `Saved order ${ORDER} for ${EMAIL}`,
          data: { arguments: [EMAIL, PLAYER_ID] },
        },
      ],
    };
    const out = scrubEvent(event);
    assertClean(out);
    assert.equal(out.user, undefined);
    assert.deepEqual(Object.keys(out.request ?? {}), ["url", "headers"]);
    assert.equal(out.request?.url, "https://mtdgc.com/order/[id]?[filtered]");
    assert.deepEqual(out.request?.headers, {
      "User-Agent": "Mozilla/5.0",
      Referer: "https://mtdgc.com/order/[id]?[filtered]",
    });
    assert.equal(out.exception.values[0]?.type, "Error");
    assert.match(out.exception.values[0]?.value ?? "", /^Upload of /);
    assert.equal("vars" in (out.exception.values[0]?.stacktrace.frames[0] ?? {}), false);
    assert.equal(out.extra.route, "/order/[id]");
    assert.equal(out.extra.boundary, "tanstack_root_error_component");
    assert.equal(out.extra.fields, REDACTED);
    assert.equal(out.extra.accessToken, REDACTED);
    assert.equal(out.tags.source, "place_order");
    assert.equal(out.contexts.browser.name, "Chrome");
    assert.equal(out.contexts.trace.trace_id, "0123456789abcdef0123456789abcdef");
    assert.equal(out.contexts.trace.description, "/order/[id]");
    assert.equal(out.breadcrumbs[1]?.data?.["status_code"], 500);
    assert.equal(out.breadcrumbs[1]?.data?.["method"], "POST");
  });

  test("the payment screenshot file name is removed from error text", () => {
    const out = scrubText(`Could not upload ${FILE}`);
    assert.equal(out.includes("jane"), false, out);
  });

  test("breadcrumbs and transactions are scrubbed", () => {
    assertClean(
      scrubBreadcrumb({
        category: "navigation",
        message: `/order/${ORDER}`,
        data: { to: `/order/${ORDER}?t=${TOKEN}` },
      }),
    );
    const tx = scrubEvent({
      type: "transaction",
      transaction: `/order/${ORDER}`,
      request: { url: `https://mtdgc.com/order/${ORDER}?t=${TOKEN}` },
      spans: [
        {
          description: `GET https://mtdgc.com/order/${ORDER}?t=${TOKEN}`,
          data: { url: `https://mtdgc.com/order/${ORDER}?t=${TOKEN}`, "http.query": `?t=${TOKEN}` },
        },
      ],
    });
    assertClean(tx);
    assert.equal(tx.transaction, "/order/[id]");
    assert.equal(tx.spans[0]?.description, "GET https://mtdgc.com/order/[id]?[filtered]");
  });
});
