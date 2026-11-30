import { describe, test } from "node:test";
import { strict as assert } from "node:assert";

import { planDuplicate, uniqueCode, uniqueSku, uniqueSlug } from "./product-duplicate";

describe("product duplicate", () => {
  test("unique slugs and codes", () => {
    assert.equal(uniqueSlug("abc", new Set(["abc"])), "abc-copy");
    assert.equal(uniqueSlug("abc", new Set(["abc", "abc-copy"])), "abc-copy-2");
    assert.ok(uniqueSlug("a".repeat(80), new Set()).length <= 80);
    assert.equal(uniqueSku("SKU-1", new Set(["sku-1-copy"])), "SKU-1-COPY-2");
    assert.equal(uniqueCode("X", new Set(["x"])), "X-2");
    assert.equal(uniqueCode("Y", new Set()), "Y");
  });

  test("plans an unpublished copy with new codes and skips archived options", () => {
    const slugs = new Set(["game", "game-copy"]);
    const skus = new Set(["G-1", "G-2", "G-1-COPY"]);
    const product = { id: "p", slug: "game", name: "Game", is_published: true, featured_rank: 3 as number | null, created_at: "x", updated_at: "y", brand: "B" };
    const variants = [
      { id: "v1", product_id: "p", sku: "G-1", status: "available", price_minor: 100 },
      { id: "v2", product_id: "p", sku: "G-2", status: "archived", price_minor: 200 },
    ];
    const { productInsert, variantInserts } = planDuplicate(product, variants, slugs, skus);
    assert.deepEqual(productInsert, { slug: "game-copy-2", name: "Game (copy)", is_published: false, featured_rank: null, brand: "B" });
    assert.deepEqual(variantInserts, [{ sku: "G-1-COPY-2", status: "available", price_minor: 100 }]);
    assert.ok(slugs.has("game-copy-2") && skus.has("G-1-COPY-2"));
    // A second copy in the same run gets the next free names.
    assert.equal(planDuplicate(product, variants, slugs, skus).productInsert.slug, "game-copy-3");
  });
});
