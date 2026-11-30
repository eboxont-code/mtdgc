/**
 * Browser-safe helpers for the admin product editor. They only shape form
 * input; the server functions remain the source of validation and access.
 */
import { STATUS_LABEL } from "./format";

export const PRODUCT_STATUSES = ["available", "low_stock", "coming_soon", "out_of_stock", "temporarily_unavailable", "archived"] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

/** The three everyday choices come first; the rest stay available for edge cases. */
export const MAIN_STATUSES: readonly ProductStatus[] = ["available", "coming_soon", "temporarily_unavailable"];
export const OTHER_STATUSES: readonly ProductStatus[] = ["low_stock", "out_of_stock", "archived"];

export const STATUS_HELP: Record<ProductStatus, string> = {
  available: "Customers can order it.",
  low_stock: "Customers can order it; shown as low stock.",
  coming_soon: "Shown, but customers cannot order yet.",
  out_of_stock: "Shown, but customers cannot order right now.",
  temporarily_unavailable: "Shown, but ordering is paused for now.",
  archived: "Hidden from the shop.",
};

export function statusLabel(status: string): string {
  return STATUS_LABEL[status] ?? status.replace(/_/g, " ");
}

export function isProductStatus(value: string): value is ProductStatus {
  return (PRODUCT_STATUSES as readonly string[]).includes(value);
}

/** Lowercase, dash-separated web address part made from a name. */
export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\+/g, " plus ")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

/** Suggests a readable, upper-case SKU from the product slug and option name. */
export function suggestSku(productSlug: string, optionName: string): string {
  const base = `${productSlug}-${optionName}`;
  return slugify(base).toUpperCase().slice(0, 80).replace(/-+$/g, "");
}

/** Splits a comma or new-line separated list, trimming blanks and duplicates. */
export function splitList(input: string, max: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of input.split(/[,\n]/)) {
    const item = raw.trim();
    const key = item.toLowerCase();
    if (!item || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= max) break;
  }
  return out;
}

export type VariantDraft = { sku: string; name: string; price: string; stock: string; sort_order: string };
export type ParsedVariant = { sku: string; name: string; price_minor: number; stock_quantity: number | null; sort_order: number };

/** Checks one option row and converts NPR text to minor units, or returns a plain-language problem. */
export function parseVariantDraft(row: VariantDraft, productSlug: string): { ok: true; value: ParsedVariant } | { ok: false; error: string } {
  const name = row.name.trim();
  if (!name) return { ok: false, error: "Add an option name, for example 60 UC or 1 month." };
  const priceText = row.price.replace(/,/g, "").trim();
  const price = Number(priceText);
  if (!priceText || !Number.isFinite(price) || price < 0) return { ok: false, error: `Add a price in NPR for ${name}.` };
  if (price > 1_000_000) return { ok: false, error: `The price for ${name} looks too high.` };
  const stockText = row.stock.trim();
  const stock = stockText === "" ? null : Number(stockText);
  if (stock !== null && (!Number.isInteger(stock) || stock < 0)) return { ok: false, error: `Stock for ${name} must be a whole number, or empty if you do not track it.` };
  const sku = (row.sku.trim() || suggestSku(productSlug, name));
  if (sku.length < 2) return { ok: false, error: `Add a code (SKU) for ${name}.` };
  const sortText = row.sort_order.trim();
  const sort = sortText === "" ? 0 : Number(sortText);
  if (!Number.isInteger(sort) || sort < 0 || sort > 1000) return { ok: false, error: `Position for ${name} must be a whole number from 0 to 1000.` };
  return { ok: true, value: { sku, name, price_minor: Math.round(price * 100), stock_quantity: stock, sort_order: sort } };
}
