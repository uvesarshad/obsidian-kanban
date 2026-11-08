import update from 'immutability-helper';
import type { StateManager } from 'src/StateManager';

/**
 * Writes the board-level `compact-lanes` setting (persisted in the board's
 * settings block). `fn` receives the current stored list, never null.
 * Skips the write when nothing changed.
 */
export function updateCompactLanes(stateManager: StateManager, fn: (list: string[]) => string[]) {
  stateManager.setState((board) => {
    const current = board.data.settings['compact-lanes'] || [];
    const next = fn(current);
    if (next === current) return board;
    return update(board, {
      data: { settings: { 'compact-lanes': { $set: next } } },
    });
  });
}
