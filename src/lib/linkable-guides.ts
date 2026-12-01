import { useQuery } from "@tanstack/react-query";

import { listLinkableGuideSlugs } from "@/lib/catalog.functions";
import { LANDINGS, type Landing } from "@/lib/landings";

/** Guides a page links to from shared navigation (footer, header menu), from live availability. */
export function linkableGuides(linkable: readonly string[] | undefined): Landing[] {
  // Until live availability has loaded, only general guides are listed, so a guide for a listing that is
  // not open for orders is never linked. The guide pages themselves stay published.
  return LANDINGS.filter((landing) => (linkable ? linkable.includes(landing.slug) : landing.productSlugs.length === 0));
}

/** General guides, plus guides whose product can be ordered now. Footer and header share one cached query. */
export function useLinkableGuides(): Landing[] {
  const { data } = useQuery({
    queryKey: ["linkable-guides"],
    queryFn: () => listLinkableGuideSlugs(),
    staleTime: 5 * 60_000,
  });
  return linkableGuides(data);
}
