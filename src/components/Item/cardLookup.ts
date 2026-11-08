import type { Path } from 'src/dnd/types';

import type { Board, Item } from '../types';

/**
 * Pure lookups of a card in the *current* board by its id.
 *
 * The card popup must never trust the path or item it was opened with: the
 * board can change underneath it (sync, an edit in a markdown pane, archiving),
 * which shifts positions or removes the card. Ids survive re-parses of the
 * file, so they are the stable handle.
 */

export interface CardLocation {
  item: Item;
  /** [lane index, item index] */
  path: Path;
}

export function findItem(board: Board | null | undefined, id: string): CardLocation | null {
  const lanes = board?.children;
  if (!lanes) return null;

  for (let l = 0; l < lanes.length; l++) {
    const items = lanes[l]?.children;
    if (!items) continue;
    for (let i = 0; i < items.length; i++) {
      if (items[i]?.id === id) return { item: items[i], path: [l, i] };
    }
  }

  return null;
}

/** Path ([lane index, item index]) of the card with this id, or null if it is gone. */
export function findItemPath(board: Board | null | undefined, id: string): Path | null {
  return findItem(board, id)?.path ?? null;
}

export interface CardSiblings {
  prev?: Item;
  next?: Item;
  laneTitle: string;
  /** Zero-based position of the card in its lane. */
  index: number;
  /** Number of cards in the lane. */
  count: number;
}

/** The card's neighbours in its lane, or null if the card is gone. */
export function getSiblings(board: Board | null | undefined, id: string): CardSiblings | null {
  const found = findItem(board, id);
  if (!found) return null;

  const [laneIndex, index] = found.path;
  const lane = board.children[laneIndex];
  const items = lane.children;

  return {
    prev: index > 0 ? items[index - 1] : undefined,
    next: index < items.length - 1 ? items[index + 1] : undefined,
    laneTitle: lane.data?.title ?? '',
    index,
    count: items.length,
  };
}
