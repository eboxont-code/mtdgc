/** Minor units to a plain NPR number for spreadsheets: 125050 → "1250.5", no separators. */
export function formatNprPlain(minor: number): string {
  return String(Math.round(minor) / 100);
}
