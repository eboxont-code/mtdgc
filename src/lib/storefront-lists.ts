import { isComingSoon, isPurchasable, type AvailabilityProduct } from "./product-availability";

/**
 * Customer-facing lists lead with what can be ordered today.
 * 0 = orderable now, 1 = coming soon, 2 = unavailable. Product status is never changed here.
 */
export function availabilityTier(product: AvailabilityProduct): 0 | 1 | 2 {
  if (isPurchasable(product)) return 0;
  return isComingSoon(product) ? 1 : 2;
}

/** Stable sort that keeps the incoming order within each availability tier. */
export function orderableFirst<T extends AvailabilityProduct>(products: readonly T[]): T[] {
  return products
    .map((product, index) => ({ product, index }))
    .sort((a, b) => availabilityTier(a.product) - availabilityTier(b.product) || a.index - b.index)
    .map(({ product }) => product);
}

/** Only products a customer can order right now. Used for default shelves, related rails and SEO item lists. */
export function orderableOnly<T extends AvailabilityProduct>(products: readonly T[]): T[] {
  return products.filter(isPurchasable);
}

/** Item list entries for structured data: orderable products only. */
export function orderableItemList<T extends AvailabilityProduct & { name: string }>(products: readonly T[]): { name: string; path: string }[] {
  return orderableOnly(products).map((product) => ({ name: product.name, path: `/products/${product.slug}` }));
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** A true one-line summary, computed from live availability. */
export function orderableSummary(products: readonly AvailabilityProduct[]): string {
  const orderable = orderableOnly(products).length;
  const other = products.length - orderable;
  const open = orderable
    ? `${plural(orderable, "product", "products")} can be ordered now.`
    : "No products can be ordered here right now.";
  if (!other) return open;
  return `${open} ${plural(other, "other listing is", "other listings are")} not open for orders yet and ${other === 1 ? "is" : "are"} labelled on ${other === 1 ? "its" : "their"} page.`;
}

/** Guide links worth leading with: general guides, or guides whose product can be ordered now. */
export function guidesWithOrderable<T extends { productSlugs: readonly string[] }>(guides: readonly T[], products: readonly AvailabilityProduct[]): T[] {
  const open = new Set(orderableOnly(products).map((product) => product.slug));
  return guides.filter((guide) => !guide.productSlugs.length || guide.productSlugs.some((slug) => open.has(slug)));
}

/** Categories that have something orderable first, most orderable first; the rest keep their order. */
export function categoriesByOrderable<C extends { slug: string }, P extends AvailabilityProduct & { category?: { slug: string } | null }>(categories: readonly C[], products: readonly P[]): C[] {
  const count = (slug: string) => orderableOnly(products).filter((product) => product.category?.slug === slug).length;
  return categories
    .map((category, index) => ({ category, index, n: count(category.slug) }))
    .sort((a, b) => b.n - a.n || a.index - b.index)
    .map(({ category }) => category);
}

/** Category blurb that never pitches a category with nothing open for orders. */
export function honestCategoryDescription(
  category: { slug: string; name: string; description?: string | null },
  products: readonly (AvailabilityProduct & { category?: { slug: string } | null })[],
): string {
  const open = orderableOnly(products).some((product) => product.category?.slug === category.slug);
  if (open) return category.description?.trim() ?? "";
  return `No ${category.name.toLowerCase()} listings are open for orders yet. Planned listings are labelled coming soon on their pages.`;
}
