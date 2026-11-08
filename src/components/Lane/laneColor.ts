import update from 'immutability-helper';
import type { StateManager } from 'src/StateManager';

/**
 * Helpers for the board-level `lane-colors` setting: a map from lane title to
 * a colour. Only two shapes are ever accepted, so a value read from a
 * hand-edited settings block can never inject arbitrary CSS:
 *  - hex colours: `#rgb`, `#rrggbb`, `#rrggbbaa`
 *  - one of the Obsidian theme presets below, as `var(--color-…)`
 */

export type LaneColors = Record<string, string> | null | undefined;

export interface LaneColorPreset {
  /** English name (used for the swatch aria-label). */
  name: string;
  /** The stored value. */
  value: string;
}

export const LANE_COLOR_PRESETS: LaneColorPreset[] = [
  { name: 'Red', value: 'var(--color-red)' },
  { name: 'Orange', value: 'var(--color-orange)' },
  { name: 'Yellow', value: 'var(--color-yellow)' },
  { name: 'Green', value: 'var(--color-green)' },
  { name: 'Cyan', value: 'var(--color-cyan)' },
  { name: 'Blue', value: 'var(--color-blue)' },
  { name: 'Purple', value: 'var(--color-purple)' },
  { name: 'Pink', value: 'var(--color-pink)' },
  { name: 'Grey', value: 'var(--color-base-50)' },
];

const presetValues = new Set(LANE_COLOR_PRESETS.map((p) => p.value));
const hexColor = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/;

const has = (map: Record<string, string>, key: string) =>
  Object.prototype.hasOwnProperty.call(map, key);

/**
 * Returns the canonical colour string (hex lower-cased, preset as listed) or
 * null if the input is not an accepted colour.
 */
export function normalizeLaneColor(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const value = input.trim().toLowerCase();
  if (hexColor.test(value) || presetValues.has(value)) return value;
  return null;
}

/** The colour of a lane, or null if it has none (or the stored value is invalid). */
export function getLaneColor(map: LaneColors, title: string): string | null {
  if (!map || !has(map, title)) return null;
  return normalizeLaneColor(map[title]);
}

/**
 * Returns a new map with `title` set to `color`. `null` (or an invalid
 * colour) clears the entry. Returns the same map when nothing changes.
 */
export function setLaneColor(
  map: LaneColors,
  title: string,
  color: string | null
): Record<string, string> {
  const current = map || {};
  const value = normalizeLaneColor(color);

  if (!value) {
    if (!has(current, title)) return current;
    const next = { ...current };
    delete next[title];
    return next;
  }

  if (current[title] === value) return current;
  return { ...current, [title]: value };
}

/**
 * Returns a new map where the entry `from` is moved to `to` (keeping its
 * position). If `from` has no entry, or the titles are equal, the map is
 * returned unchanged (same reference). If `to` already has a colour it is kept
 * and the `from` entry is dropped.
 */
export function renameLaneColor(map: LaneColors, from: string, to: string): Record<string, string> {
  const current = map || {};
  if (from === to || !has(current, from)) return current;

  const hasTarget = has(current, to);
  const next: Record<string, string> = {};
  for (const [key, value] of Object.entries(current)) {
    if (key === from) {
      if (!hasTarget) next[to] = value;
    } else {
      next[key] = value;
    }
  }
  return next;
}

/**
 * Writes the board-level `lane-colors` setting (persisted in the board's
 * settings block). `fn` receives the current stored map, never null.
 * Skips the write when nothing changed.
 */
export function updateLaneColors(
  stateManager: StateManager,
  fn: (map: Record<string, string>) => Record<string, string>
) {
  stateManager.setState((board) => {
    const current = board.data.settings['lane-colors'] || {};
    const next = fn(current);
    if (next === current) return board;
    return update(board, {
      data: { settings: { 'lane-colors': { $set: next } } },
    });
  });
}
