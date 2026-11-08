/**
 * Pure helpers for reordering checklist rows. Kept free of UI/Obsidian imports
 * so the ordering rules can be unit tested in isolation.
 */

/**
 * Return a copy of `list` with the item at `from` moved so that it ends up at
 * index `to` in the result. `to` is clamped to the valid range. Out-of-range or
 * non-integer `from` returns an unchanged copy. The input is never mutated.
 */
export function move<T>(list: readonly T[], from: number, to: number): T[] {
  const next = list.slice();
  if (!Number.isInteger(from) || !Number.isInteger(to)) return next;
  if (from < 0 || from >= next.length) return next;

  const target = Math.max(0, Math.min(next.length - 1, to));
  if (target === from) return next;

  const [item] = next.splice(from, 1);
  next.splice(target, 0, item);
  return next;
}

/**
 * Convert a drop "slot" (the gap before row `slot`, 0..length) into the final
 * index the dragged row will occupy once it is removed from `from` and
 * re-inserted. Dropping into the gap right above or below itself is a no-op
 * (returns `from`).
 */
export function slotToIndex(from: number, slot: number): number {
  return slot > from ? slot - 1 : slot;
}
