import update from 'immutability-helper';
import type { StateManager } from 'src/StateManager';

/**
 * Helpers for the board-level `lane-card-templates` setting: a map from lane
 * title to a markdown template applied to new cards added to that lane.
 *
 * A card's markdown is: first line = title, other lines = notes, top-level
 * `- [ ]` lines = checklist. The user types the title; the template supplies
 * everything below it.
 */

export type LaneTemplates = Record<string, string> | null | undefined;

const has = (map: Record<string, string>, key: string) =>
  Object.prototype.hasOwnProperty.call(map, key);

export function getLaneTemplate(map: LaneTemplates, title: string): string {
  if (!map || !has(map, title)) return '';
  return map[title] || '';
}

/**
 * Builds the text of a new card from what the user typed and the lane
 * template. Templates that are empty or whitespace-only are ignored. If the
 * typed title is empty (the add-card form allows that) the template body
 * alone is used.
 */
export function applyLaneTemplate(titleTyped: string, template: string | null | undefined): string {
  const body = (template || '').trim();
  if (!body) return titleTyped;

  const title = (titleTyped || '').trim();
  if (!title) return body;

  return `${title}\n${body}`;
}

/** Returns a new map with `title` set to `template`; empty/blank clears the entry. */
export function setLaneTemplate(
  map: LaneTemplates,
  title: string,
  template: string
): Record<string, string> {
  const current = map || {};
  const value = template.trim();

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
 * returned unchanged (same reference). If `to` already has a template it is
 * kept and the `from` entry is dropped.
 */
export function renameLaneTemplate(
  map: LaneTemplates,
  from: string,
  to: string
): Record<string, string> {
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
 * Writes the board-level `lane-card-templates` setting (persisted in the
 * board's settings block). `fn` receives the current stored map, never null.
 * Skips the write when nothing changed.
 */
export function updateLaneTemplates(
  stateManager: StateManager,
  fn: (map: Record<string, string>) => Record<string, string>
) {
  stateManager.setState((board) => {
    const current = board.data.settings['lane-card-templates'] || {};
    const next = fn(current);
    if (next === current) return board;
    return update(board, {
      data: { settings: { 'lane-card-templates': { $set: next } } },
    });
  });
}
