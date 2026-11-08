import type { Board, Item } from '../components/types';

/**
 * How many cards to render before the board is shown. Cards beyond the budget
 * are rendered later (when they scroll into view, or in idle time).
 */
export interface PrerenderBudget {
  /** Most cards taken from any one lane. */
  perLane: number;
  /** Most cards taken in total. A board with this many cards or fewer renders them all. */
  total: number;
}

export const DEFAULT_PRERENDER_BUDGET: PrerenderBudget = { perLane: 30, total: 150 };

export interface PrerenderSelection {
  /** Render these before showing the board. */
  eager: Item[];
  /** Render these after the board is shown. */
  lazy: Item[];
}

function clamp(n: number): number {
  if (Number.isNaN(n)) return 0;
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : n > 0 ? Number.MAX_SAFE_INTEGER : 0;
}

/**
 * Pure: decides which cards are rendered up front.
 *
 * - A board of `total` cards or fewer is rendered in full, exactly as before.
 * - Otherwise the first `perLane` cards of each lane are taken in rank order
 *   (every lane's first card, then every lane's second card, ...) until
 *   `total` is reached, so the top of each lane is always ready.
 * - Cards in collapsed lanes (not on screen) and cards that open in the editor
 *   (`forceEditMode`, which shows an editor rather than the rendered card) are
 *   never selected as eager; they are the last of the lazy cards.
 * - Archive items are not in any lane, so they are never selected.
 *
 * `collapsed` is indexed by lane position, like the `list-collapse` setting.
 * Every card in the board appears exactly once, in `eager` or `lazy`.
 */
export function selectPrerenderItems(
  board: Board,
  budget: PrerenderBudget = DEFAULT_PRERENDER_BUDGET,
  collapsed: ReadonlyArray<boolean | undefined> = []
): PrerenderSelection {
  const lanes = board?.children ?? [];
  const perLane = clamp(budget.perLane);
  const total = clamp(budget.total);

  let count = 0;
  for (const lane of lanes) count += lane.children.length;

  if (count <= total) {
    const all: Item[] = [];
    for (const lane of lanes) all.push(...lane.children);
    return { eager: all, lazy: [] };
  }

  const chosen = new Set<Item>();
  const eager: Item[] = [];
  const isDemoted = (laneIndex: number, item: Item) =>
    !!collapsed[laneIndex] || !!item.data?.forceEditMode;

  const deepest = Math.min(
    perLane,
    lanes.reduce((max, lane) => Math.max(max, lane.children.length), 0)
  );

  for (let rank = 0; rank < deepest && eager.length < total; rank++) {
    for (let laneIndex = 0; laneIndex < lanes.length && eager.length < total; laneIndex++) {
      const item = lanes[laneIndex].children[rank];
      if (!item || isDemoted(laneIndex, item)) continue;
      chosen.add(item);
      eager.push(item);
    }
  }

  const lazyVisible: Item[] = [];
  const lazyDemoted: Item[] = [];
  lanes.forEach((lane, laneIndex) => {
    for (const item of lane.children) {
      if (chosen.has(item)) continue;
      (isDemoted(laneIndex, item) ? lazyDemoted : lazyVisible).push(item);
    }
  });

  return { eager, lazy: [...lazyVisible, ...lazyDemoted] };
}
