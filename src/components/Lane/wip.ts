export type WipState = 'none' | 'full' | 'over';

/**
 * Work-in-progress state of a lane.
 * `maxItems` of 0 / undefined / negative / NaN means "no limit".
 */
export function getWipState(count: number, maxItems?: number | null): WipState {
  if (!maxItems || !(maxItems > 0)) return 'none';
  if (count > maxItems) return 'over';
  if (count === maxItems) return 'full';
  return 'none';
}
