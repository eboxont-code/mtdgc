import { describe, test } from "node:test";
import { strict as assert } from "node:assert";

import { batchRowsByProduct, buildImportPlan, catalogToRows, parseCatalogCsv, parseStatus, parseYesNo, rowsToCsv, type CurrentCatalog, type CurrentProduct } from "./catalog-csv";

const product = (over: Partial<CurrentProduct> = {}): CurrentProduct => ({
  id: "p1", slug: "pubg-mobile-uc", name: "PUBG Mobile UC", brand: "Krafton", summary: "UC top-up", description: "Top up UC fast.",
  category_id: "c1", region: "Global", platform: "Android", delivery_method: "Manual digital fulfilment", delivery_time: "Within 30 minutes",
  requirements: ["Player ID"], redemption_instructions: null, refund_eligibility: "Reviewed before fulfilment", tags: ["pubg", "uc"],
  image_url: null, seo_title: "PUBG Mobile UC", seo_description: "Buy UC", status: "available", is_published: true,
  product_variants: [
    { id: "v1", sku: "PUBG-60", name: "60 UC", price_minor: 15000, stock_quantity: null, status: "available", is_default: true, sort_order: 0 },
    { id: "v2", sku: "PUBG-325", name: "325 UC", price_minor: 70000, stock_quantity: 5, status: "available", is_default: false, sort_order: 1 },
  ],
  ...over,
});
const catalog = (): CurrentCatalog => ({ products: [product()], categories: [{ id: "c1", slug: "game-top-ups", name: "Game top-ups" }, { id: "c2", slug: "gift-cards", name: "Gift cards" }] });
const roundTrip = (c: CurrentCatalog) => parseCatalogCsv(rowsToCsv(catalogToRows(c)));

describe("catalog CSV", () => {
  test("export is Excel friendly and round-trips with no changes", () => {
    const csv = rowsToCsv(catalogToRows(catalog()));
    assert.ok(csv.startsWith("\uFEFF\"product_slug\""));
    assert.ok(csv.includes("\r\n"));
    const parsed = parseCatalogCsv(csv);
    assert.deepEqual(parsed.errors, []);
    assert.equal(parsed.rows.length, 2);
    assert.equal(parsed.rows[0]!.values.price_npr, "150");
    assert.equal(parsed.rows[0]!.values.product_status, "Available");
    const plan = buildImportPlan(parsed, catalog());
    assert.equal(plan.products[0]!.action, "unchanged");
    assert.deepEqual(plan.counts, { productsCreate: 0, productsUpdate: 0, optionsCreate: 0, optionsUpdate: 0, unchanged: 1, withErrors: 0 });
  });

  test("products with no options export one row", () => {
    const rows = catalogToRows({ ...catalog(), products: [product({ product_variants: [] })] });
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.option_sku, "");
  });

  test("cells that look like formulas are protected and restored", () => {
    const c = catalog();
    c.products[0]!.summary = "=HYPERLINK(1)";
    const csv = rowsToCsv(catalogToRows(c));
    assert.ok(csv.includes("\"'=HYPERLINK(1)\""));
    assert.equal(parseCatalogCsv(csv).rows[0]!.values.summary, "=HYPERLINK(1)");
  });

  test("field-level diff for product and option updates", () => {
    const parsed = roundTrip(catalog());
    parsed.rows[0]!.values.price_npr = "175";
    parsed.rows[1]!.values.option_status = "Temporarily unavailable";
    for (const r of parsed.rows) r.values.product_status = "coming soon";
    const plan = buildImportPlan(parsed, catalog());
    const p = plan.products[0]!;
    assert.equal(p.action, "update");
    assert.deepEqual(p.changes.map((c) => [c.field, c.from, c.to]), [["status", "Available", "Coming soon"]]);
    assert.deepEqual(p.options[0]!.changes.map((c) => [c.field, c.from, c.to]), [["price_minor", "Rs 150", "Rs 175"]]);
    assert.equal(p.options[1]!.changes[0]!.to, "Temporarily unavailable");
    assert.equal(plan.counts.optionsUpdate, 2);
  });

  test("creates new products and options, generating unique codes", () => {
    const csv = [
      "product_name,brand,summary,description,category,option_name,price_npr",
      "Free Fire Diamonds,Garena,Diamonds,Top up diamonds.,game-top-ups,100 Diamonds,120",
      "Free Fire Diamonds,,,,,100 Diamonds,130",
      "PUBG Mobile UC,,,,,660 UC,1400",
    ].join("\n");
    const parsed = parseCatalogCsv(csv);
    const plan = buildImportPlan(parsed, catalog());
    const ff = plan.products.find((p) => p.key === "free-fire-diamonds")!;
    assert.equal(ff.action, "create");
    assert.equal(ff.payload.category_id, "c1");
    assert.equal(ff.payload.seo_title, "Free Fire Diamonds");
    assert.deepEqual(ff.options.map((o) => o.payload.sku), ["FREE-FIRE-DIAMONDS-100-DIAMONDS", "FREE-FIRE-DIAMONDS-100-DIAMONDS-2"]);
    assert.deepEqual(ff.errors, []);
    // Existing product with only some columns: missing columns keep current values.
    const pubg = plan.products.find((p) => p.key === "pubg-mobile-uc")!;
    assert.deepEqual(pubg.errors, []);
    assert.equal(pubg.changes.length, 0);
    assert.equal(pubg.options[0]!.action, "create");
    assert.equal(pubg.options[0]!.payload.sort_order, 2);
  });

  test("options match by name when the code is blank", () => {
    const parsed = parseCatalogCsv("product_slug,option_name,price_npr\npubg-mobile-uc,325 uc,750");
    const o = buildImportPlan(parsed, catalog()).products[0]!.options[0]!;
    assert.equal(o.action, "update");
    assert.equal(o.id, "v2");
  });

  test("reports row-level errors with the same rules as the form", () => {
    const csv = [
      "product_slug,product_name,brand,summary,description,category,product_status,published,option_sku,option_name,price_npr,stock",
      "new-thing,X,B,S,D,nope,Maybe,perhaps,PUBG-60,A,-5,1.5",
      "pubg-mobile-uc,PUBG Mobile UC,Krafton,UC top-up,Top up UC fast.,game-top-ups,Available,yes,,60 UC,abc,",
      "pubg-mobile-uc,Other name,,,,,,,,,,",
    ].join("\n");
    const plan = buildImportPlan(parseCatalogCsv(csv), catalog());
    const bad = plan.products.find((p) => p.key === "new-thing")!;
    const fields = bad.errors.map((e) => e.field);
    for (const f of ["category", "product_status", "published", "product_name", "option_sku"]) assert.ok(fields.includes(f), `missing ${f}`);
    const pubg = plan.products.find((p) => p.key === "pubg-mobile-uc")!;
    assert.ok(pubg.errors.some((e) => e.field === "product_name" && e.rowNumber === 4));
    assert.ok(pubg.errors.some((e) => e.field === "option" && /price/i.test(e.message)));
    assert.equal(plan.counts.withErrors, 2);
  });

  test("unsafe customer details are rejected like in the form", () => {
    const plan = buildImportPlan(parseCatalogCsv("product_slug,customer_details\npubg-mobile-uc,Password"), catalog());
    assert.ok(plan.products[0]!.errors.some((e) => e.field === "customer_details"));
  });

  test("publishing is blocked when an option has no price", () => {
    const plan = buildImportPlan(parseCatalogCsv("product_slug,option_sku,price_npr\npubg-mobile-uc,PUBG-60,0"), catalog());
    const p = plan.products[0]!;
    assert.equal(p.payload.is_published, false);
    assert.equal(p.warnings.length, 1);
  });

  test("duplicate codes in the file and codes owned by another product are errors", () => {
    const c = catalog();
    c.products.push(product({ id: "p2", slug: "other", product_variants: [{ id: "v9", sku: "OTHER-1", name: "One", price_minor: 100, stock_quantity: null, status: "available", is_default: false, sort_order: 0 }] }));
    const csv = "product_slug,option_sku,option_name,price_npr\npubg-mobile-uc,PUBG-60,60 UC,150\npubg-mobile-uc,PUBG-60,60 UC,150\npubg-mobile-uc,OTHER-1,One,1";
    const errs = buildImportPlan(parseCatalogCsv(csv), c).products.find((p) => p.key === "pubg-mobile-uc")!.errors;
    assert.ok(errs.some((e) => e.rowNumber === 3 && /also used/.test(e.message)));
    assert.ok(errs.some((e) => e.rowNumber === 4 && /belongs to/.test(e.message)));
  });

  test("missing key columns and empty files are file errors", () => {
    assert.ok(parseCatalogCsv("").errors.length);
    assert.ok(parseCatalogCsv("foo,bar\n1,2").errors.some((e) => /product_slug/.test(e)));
    const plan = buildImportPlan(parseCatalogCsv("product_slug,product_name\n,"), catalog());
    assert.equal(plan.products.length, 0);
  });

  test("blank keeps saved values and CLEAR empties optional ones", () => {
    const plan = buildImportPlan(parseCatalogCsv("product_slug,brand,platform,category,stock,option_sku\npubg-mobile-uc,,CLEAR,,CLEAR,PUBG-325"), catalog());
    const p = plan.products[0]!;
    assert.deepEqual(p.errors, []);
    assert.deepEqual(p.changes.map((c) => c.field), ["platform"]);
    assert.equal(p.payload.category_id, "c1");
    assert.equal(p.options[0]!.payload.stock_quantity, null);
    assert.equal(p.options[0]!.payload.name, "325 UC");
  });

  test("headers are forgiving and values parse leniently", () => {
    const parsed = parseCatalogCsv("Product Slug,Option SKU,Price NPR\npubg-mobile-uc,PUBG-60,1,000");
    assert.deepEqual(parsed.headers, ["product_slug", "option_sku", "price_npr"]);
    assert.equal(parseStatus("Temporarily Unavailable"), "temporarily_unavailable");
    assert.equal(parseStatus("coming_soon"), "coming_soon");
    assert.equal(parseStatus("soon"), null);
    assert.equal(parseYesNo("Yes"), true);
    assert.equal(parseYesNo("no"), false);
    assert.equal(parseYesNo("maybe"), null);
  });

  test("batches keep each product's rows together", () => {
    const rows = [1, 2, 3, 4, 5].map((n) => ({ rowNumber: n, values: { product_slug: n <= 3 ? "a" : `b${n}` } }));
    const batches = batchRowsByProduct(rows, 2);
    assert.equal(batches.length, 2);
    assert.deepEqual(batches[0]!.map((r) => r.rowNumber), [1, 2, 3, 4]);
  });
});
