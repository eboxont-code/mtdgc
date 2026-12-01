import { describe, test } from "node:test";
import { strict as assert } from "node:assert";
import { compareCatalogProducts } from "./catalog-search";
import { availabilityTier, categoriesByOrderable, guidesWithOrderable, orderableFirst, orderableItemList, orderableOnly, orderableSummary } from "./storefront-lists";

const item = (slug: string, status: string, category = "game-top-ups", featured_rank: number | null = null) => ({
  slug, name: slug, brand: slug, summary: "", region: "Nepal", platform: "Android", tags: [] as string[], currency: "NPR",
  status, featured_rank, created_at: "2026-11-01", category: { slug: category, name: category },
  variants: [{ name: "Pack", sku: `${slug}-1`, status: "available", price_minor: 10000, currency: "NPR" }],
});

const pubg = item("pubg-mobile-uc", "available", "game-top-ups", 1);
const roblox = item("roblox-gift-card", "available", "gift-cards", 9);
const clash = item("clash-of-clans-passes", "low_stock", "game-top-ups", 8);
const netflix = item("netflix-subscription", "temporarily_unavailable", "subscriptions", 2);
const steam = item("steam-wallet-code", "coming_soon", "gift-cards", 3);
const sample = item("sample-adobe", "coming_soon", "software", 4);
const all = [netflix, steam, pubg, sample, roblox, clash];

describe("purchasable-first storefront lists", () => {
  test("tiers: orderable, then coming soon, then unavailable", () => {
    assert.deepEqual([pubg, clash, steam, sample, netflix].map(availabilityTier), [0, 0, 1, 1, 2]);
  });
  test("a zero-price variant is not orderable even when the product is available", () => {
    const free = { ...pubg, slug: "free", variants: [{ ...pubg.variants[0]!, price_minor: 0 }] };
    assert.notEqual(availabilityTier(free), 0);
  });
  test("orderableOnly keeps only products that can be ordered now", () => {
    assert.deepEqual(orderableOnly(all).map((p) => p.slug), ["pubg-mobile-uc", "roblox-gift-card", "clash-of-clans-passes"]);
  });
  test("orderableFirst is stable inside each tier", () => {
    assert.deepEqual(orderableFirst(all).map((p) => p.slug), ["pubg-mobile-uc", "roblox-gift-card", "clash-of-clans-passes", "steam-wallet-code", "sample-adobe", "netflix-subscription"]);
  });
  test("item lists never include samples, coming-soon or unavailable listings", () => {
    assert.deepEqual(orderableItemList(all).map((p) => p.path), ["/products/pubg-mobile-uc", "/products/roblox-gift-card", "/products/clash-of-clans-passes"]);
  });
  test("summary is computed from availability, with correct plurals", () => {
    assert.equal(orderableSummary(all), "3 products can be ordered now. 3 other listings are not open for orders yet and are labelled on their page.");
    assert.equal(orderableSummary([pubg, steam]), "1 product can be ordered now. 1 other listing is not open for orders yet and is labelled on its page.");
    assert.equal(orderableSummary([sample]), "No products can be ordered here right now. 1 other listing is not open for orders yet and is labelled on its page.");
    assert.equal(orderableSummary([pubg]), "1 product can be ordered now.");
  });
  test("guide links lead only with general guides or guides for orderable products", () => {
    const guides = [{ slug: "ff", productSlugs: ["pubg-mobile-uc"] }, { slug: "steam", productSlugs: ["steam-wallet-code"] }, { slug: "au", productSlugs: [] }];
    assert.deepEqual(guidesWithOrderable(guides, all).map((g) => g.slug), ["ff", "au"]);
  });
  test("categories with orderable products come first", () => {
    const cats = [{ slug: "software" }, { slug: "subscriptions" }, { slug: "gift-cards" }, { slug: "game-top-ups" }];
    assert.deepEqual(categoriesByOrderable(cats, all).map((c) => c.slug), ["game-top-ups", "gift-cards", "software", "subscriptions"]);
  });
  test("default catalog sorts never put an unavailable listing above orderable ones", () => {
    const price = (p: typeof pubg) => p.variants[0]?.price_minor ?? null;
    for (const sort of ["relevance", "popular", "newest"]) {
      const sorted = [...all].sort((a, b) => compareCatalogProducts(a, b, sort, "", price)).map((p) => p.slug);
      assert.ok(sorted.indexOf("netflix-subscription") > sorted.indexOf("roblox-gift-card"), sort);
      assert.ok(sorted.indexOf("netflix-subscription") > sorted.indexOf("clash-of-clans-passes"), sort);
      assert.ok(sorted.indexOf("steam-wallet-code") > sorted.indexOf("clash-of-clans-passes"), sort);
    }
  });
});

describe("honest category descriptions", () => {
  test("a category with nothing orderable does not pitch its stored description", async () => {
    const { honestCategoryDescription } = await import("./storefront-lists");
    const software = { slug: "software", name: "Software", description: "Genuine software licences and keys." };
    assert.match(honestCategoryDescription(software, all), /No software listings are open for orders yet/);
    const topups = { slug: "game-top-ups", name: "Game Top-Ups", description: "Top up your games." };
    assert.equal(honestCategoryDescription(topups, all), "Top up your games.");
  });
});
