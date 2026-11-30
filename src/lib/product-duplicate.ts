/**
 * Pure planning for duplicating a product. The server function loads the
 * rows, calls this, and inserts the result as an unpublished draft.
 */

const COPY_SUFFIX = "copy";

/** Returns `<base>-copy`, `<base>-copy-2`, … that is not taken and fits the limit. */
export function uniqueSlug(base: string, taken: ReadonlySet<string>, max = 80): string {
  for (let n = 1; n < 10000; n++) {
    const suffix = n === 1 ? `-${COPY_SUFFIX}` : `-${COPY_SUFFIX}-${n}`;
    const candidate = `${base.slice(0, max - suffix.length).replace(/-+$/, "")}${suffix}`;
    if (!taken.has(candidate)) return candidate;
  }
  throw new Error("Could not find a free web address for the copy");
}

/** Returns `<sku>-COPY`, `<sku>-COPY-2`, … that is not taken (case-insensitive) and fits the limit. */
export function uniqueSku(base: string, taken: ReadonlySet<string>, max = 80): string {
  const lower = new Set([...taken].map((s) => s.toLowerCase()));
  for (let n = 1; n < 10000; n++) {
    const suffix = n === 1 ? "-COPY" : `-COPY-${n}`;
    const candidate = `${base.slice(0, max - suffix.length).replace(/-+$/, "")}${suffix}`;
    if (!lower.has(candidate.toLowerCase())) return candidate;
  }
  throw new Error("Could not find a free option code for the copy");
}

/** Makes `<base>` unique by adding -2, -3, … (case-insensitive), used for new imported option codes. */
export function uniqueCode(base: string, taken: ReadonlySet<string>, max = 80): string {
  const lower = new Set([...taken].map((s) => s.toLowerCase()));
  const trimmed = base.slice(0, max);
  if (!lower.has(trimmed.toLowerCase())) return trimmed;
  for (let n = 2; n < 10000; n++) {
    const suffix = `-${n}`;
    const candidate = `${base.slice(0, max - suffix.length).replace(/-+$/, "")}${suffix}`;
    if (!lower.has(candidate.toLowerCase())) return candidate;
  }
  throw new Error("Could not find a free option code");
}

type ProductRowLike = { id: string; slug: string; name: string; is_published: boolean; featured_rank: number | null; created_at?: string; updated_at?: string };
type VariantRowLike = { id: string; product_id: string; sku: string; status: string };

/**
 * Builds the insert rows for a copy: new unique slug, "(copy)" name, unpublished,
 * not featured; non-archived options copied with new unique SKUs. The taken sets
 * are updated so several copies in one run never collide.
 */
export function planDuplicate<P extends ProductRowLike, V extends VariantRowLike>(
  product: P,
  variants: readonly V[],
  takenSlugs: Set<string>,
  takenSkus: Set<string>,
) {
  const { id: _id, created_at: _c, updated_at: _u, ...rest } = product;
  const slug = uniqueSlug(product.slug, takenSlugs);
  takenSlugs.add(slug);
  const suffix = " (copy)";
  const name = `${product.name.slice(0, 120 - suffix.length)}${suffix}`;
  const productInsert = { ...rest, slug, name, is_published: false, featured_rank: null };
  const variantInserts = variants
    .filter((v) => v.status !== "archived")
    .map((v) => {
      const { id: _vid, product_id: _pid, ...vrest } = v;
      const sku = uniqueSku(v.sku, takenSkus);
      takenSkus.add(sku);
      return { ...vrest, sku };
    });
  return { productInsert, variantInserts };
}
