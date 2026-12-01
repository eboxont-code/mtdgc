import type { CatalogProduct } from "@/lib/catalog.functions";
import { publicDeliveryMethod, publicDeliveryTime } from "@/lib/format";

const HELP: Array<[RegExp, string]> = [
  [/player id|user id|uid/i, "Open the game, tap your profile picture and copy the number shown under your name."],
  [/server|zone/i, "Shown next to your Player ID on the profile screen, usually in brackets."],
  [/region/i, "Must match the region your account was created in, or the top-up may not apply."],
  [/supercell id/i, "The email address linked to your Supercell ID. Check it for typos."],
  [/player tag/i, "Shown on your Clash of Clans profile, starting with #."],
  [/nickname|in-game name/i, "Your in-game name, used to check the player ID before the top-up."],
  [/email/i, "Our team uses this to reach you about this order. Check it for typos before you continue."],
  [/phone|whatsapp|mobile/i, "The mobile number we should contact about this order."],
  [/username|account/i, "Your public username only. Never share a password."],
];

export function requirementHelp(requirement: string): string | null {
  return HELP.find(([pattern]) => pattern.test(requirement))?.[1] ?? null;
}

export function contactKind(key: string): "email" | "phone" | null {
  // Game account fields such as "PUBG Mobile player ID" are not contact details.
  if (/player|\bid\b|uid|nickname|username|server/i.test(key)) return null;
  if (/e-?mail/i.test(key)) return "email";
  if (/whatsapp|phone|mobile/i.test(key)) return "phone";
  return null;
}

/**
 * Product-specific questions only. Generic questions (delivery, payment,
 * refunds, details we need) live on /how-it-works and /faq.
 */
export function productFaqs(product: CatalogProduct): Array<{ q: string; a: string }> {
  return [
    {
      q: `Which region does ${product.name} work in?`,
      a: `This product is for the ${product.region} region. Check that your account matches before ordering.`,
    },
    {
      q: `How is ${product.name} delivered?`,
      a: `${publicDeliveryMethod(product.delivery_method)}. Expected time: ${publicDeliveryTime(product.delivery_time)}.`,
    },
  ];
}
