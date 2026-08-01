/**
 * Locale-neutral name normalization used for duplicate detection.
 *
 * Deliberately uses toLowerCase rather than toLocaleLowerCase: the result must
 * not depend on the machine running CI. Diacritics are stripped and every
 * non-alphanumeric character is removed outright, so "China Bank", "Chinabank"
 * and "China Bank, Inc." collapse together, as do "BPI" and "B.P.I.".
 *
 * Dropping separators rather than collapsing them to a space is the deliberate
 * choice. It errs toward flagging a pair as duplicate, which a contributor
 * resolves by picking a clearer display name; the opposite error ships two
 * entries a user cannot tell apart.
 */
export function normalizeName(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

/** Stable comparator so generated output never depends on locale collation. */
export function byCodePoint(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
