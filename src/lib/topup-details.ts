/** Only existing category/required-field labels identify top-ups. */
export function isTopup(categorySlug?: string | null): boolean {
  return categorySlug === "game-top-ups";
}

export const TOPUP_DETAILS_WARNING = "Check the details you enter. Top-ups cannot be reversed once delivered.";

const COMMON_FIRST_WORDS = /^(in-game|zone|player|delivery|server|email|phone|region|username|recipient|user)\b/i;

/** "PUBG Mobile player ID" stays as written; "Zone ID" becomes "zone ID" mid-sentence. */
export function fieldPhrase(label: string): string {
  const value = label.trim();
  return COMMON_FIRST_WORDS.test(value) ? value.charAt(0).toLowerCase() + value.slice(1) : value;
}

/** Warning built from the listing's own required fields, never a generic zone/server list. */
export function topupDetailsWarning(fields: readonly string[] = []): string {
  const names = [...new Set(fields.map((field) => field.trim()).filter(Boolean))].map(fieldPhrase);
  if (!names.length) return TOPUP_DETAILS_WARNING;
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return `Check your ${list}. Top-ups cannot be reversed once delivered.`;
}

/** Format checks only; cannot establish ownership or an account's existence. */
export function validateProductIdentifier(label: string, input: string): string | null {
  const value = input.trim();
  if (!value) return `Please enter your ${fieldPhrase(label)}.`;
  const hasUnsafeCharacter = Array.from(value).some((character) => character.charCodeAt(0) < 32 || character === "<" || character === ">");
  if (value.length > 120 || hasUnsafeCharacter) return "Enter a valid detail using no more than 120 characters.";
  if (/e-?mail/i.test(label) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return "Enter a valid email address.";
  if (/player tag/i.test(label) && !/^#?[A-Za-z0-9]+$/.test(value)) return "Enter the player tag from your game profile.";
  if (/player id|user id|\buid\b|zone id/i.test(label) && !/^\d+$/.test(value)) return "Enter digits only, copied from your game profile.";
  if (/server/i.test(label) && !/^[\p{L}\p{N} ._#()-]+$/u.test(value)) return "Enter the server shown in your game profile.";
  return null;
}

export function validateProductDetails(requirements: readonly string[], fields: Record<string, string>): Record<string, string> {
  return Object.fromEntries(requirements.flatMap((label) => {
    const error = validateProductIdentifier(label, fields[label] ?? "");
    return error ? [[label, error]] : [];
  }));
}

export function productIdentifierHelp(name: string, label: string): string | null {
  if (!/mobile legends/i.test(name)) return null;
  if (/zone|server/i.test(label)) return "On your Mobile Legends profile, the number in brackets after your user ID is your zone ID. Enter it separately, without brackets.";
  if (/player id|user id|\buid\b/i.test(label)) return "Open your Mobile Legends profile. Enter the first number as your user ID, without the zone number in brackets.";
  return null;
}