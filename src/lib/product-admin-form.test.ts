import { describe, test } from "node:test";
import { strict as assert } from "node:assert";

import { MAIN_STATUSES, OTHER_STATUSES, PRODUCT_STATUSES, parseVariantDraft, slugify, splitList, statusLabel, suggestSku } from "./product-admin-form";

describe("product admin form helpers", () => {
  test("status choices cover every saved status exactly once", () => {
    assert.deepEqual([...MAIN_STATUSES, ...OTHER_STATUSES].sort(), [...PRODUCT_STATUSES].sort());
    assert.deepEqual(MAIN_STATUSES.map(statusLabel), ["Available", "Coming soon", "Temporarily unavailable"]);
  });

  test("slugify makes a valid slug", () => {
    assert.equal(slugify("PUBG Mobile UC"), "pubg-mobile-uc");
    assert.equal(slugify("Disney+ Hotstar"), "disney-plus-hotstar");
    assert.equal(slugify("  Café & Co!! "), "cafe-and-co");
    assert.equal(slugify(""), "");
    assert.equal(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slugify("A".repeat(200) + " b")), true);
  });

  test("suggestSku combines product and option", () => {
    assert.equal(suggestSku("pubg-mobile-uc", "60 UC"), "PUBG-MOBILE-UC-60-UC");
  });

  test("splitList trims, dedupes and caps", () => {
    assert.deepEqual(splitList("Player ID, Server\nplayer id, , Email", 8), ["Player ID", "Server", "Email"]);
    assert.deepEqual(splitList("a,b,c", 2), ["a", "b"]);
  });

  test("parseVariantDraft converts NPR to minor units and fills a SKU", () => {
    const r = parseVariantDraft({ sku: "", name: "60 UC", price: "1,250.5", stock: "", sort_order: "" }, "pubg-mobile-uc");
    assert.deepEqual(r, { ok: true, value: { sku: "PUBG-MOBILE-UC-60-UC", name: "60 UC", price_minor: 125050, stock_quantity: null, sort_order: 0 } });
  });

  test("parseVariantDraft rejects bad input with plain messages", () => {
    assert.equal(parseVariantDraft({ sku: "X1", name: "", price: "10", stock: "", sort_order: "0" }, "p").ok, false);
    assert.equal(parseVariantDraft({ sku: "X1", name: "A", price: "", stock: "", sort_order: "0" }, "p").ok, false);
    assert.equal(parseVariantDraft({ sku: "X1", name: "A", price: "-1", stock: "", sort_order: "0" }, "p").ok, false);
    assert.equal(parseVariantDraft({ sku: "X1", name: "A", price: "10", stock: "1.5", sort_order: "0" }, "p").ok, false);
  });
});
