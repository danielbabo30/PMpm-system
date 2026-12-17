// Sprint names are running numbers by default ("127"), editable to any text.
// These helpers build what is shown on screen from the sprint's name.

export const isNumericName = (n: string | null | undefined): boolean => /^\d+$/.test((n ?? '').trim());

/** "ספרינט 127" for numeric names, the custom text otherwise, or the fallback when there's no sprint. */
export function sprintTitle(s: { name?: string | null } | null | undefined, fallback = ''): string {
  const n = (s?.name ?? '').trim();
  if (!n) return fallback;
  return isNumericName(n) ? `ספרינט ${n}` : n;
}

/** Board column heading: "ספרינט נוכחי - 127" (just the base when the sprint has no name). */
export function sprintColumnLabel(base: string, s: { name?: string | null } | null | undefined): string {
  const n = (s?.name ?? '').trim();
  return n ? `${base} - ${n}` : base;
}
