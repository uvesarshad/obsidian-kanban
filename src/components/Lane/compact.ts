/**
 * Helpers for the board-level `compact-lanes` setting: a list of lane titles
 * whose cards are shown in compact (single line) form.
 */

export function isCompact(list: string[] | null | undefined, title: string): boolean {
  return !!list && list.includes(title);
}

/** Returns a new list with `title` added if absent, removed if present. */
export function toggleCompactLane(list: string[] | null | undefined, title: string): string[] {
  const current = list || [];
  if (current.includes(title)) return current.filter((t) => t !== title);
  return [...current, title];
}

/**
 * Returns a new list where the entry `from` is replaced by `to` (keeping its
 * position). If `from` is not present, or the titles are equal, the list is
 * returned unchanged (same reference).
 */
export function renameCompactLane(
  list: string[] | null | undefined,
  from: string,
  to: string
): string[] {
  const current = list || [];
  if (from === to || !current.includes(from)) return current;
  const renamed = current.map((t) => (t === from ? to : t));
  // Avoid duplicates if the new title was already listed.
  return renamed.filter((t, i) => renamed.indexOf(t) === i);
}
