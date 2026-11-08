// Card identity across external edits (A10, docs/plan/26-11-08-audit-performance.md).
//
// The board diff compares old and new lanes by position, so inserting one card
// near the top of a long lane would make every card below it look edited and
// get a new object and id. Before diffing, cards are matched between the old and
// new lane by what they are, not where they are, and the old lane's children are
// re-ordered to line up with the new lane's. The positional diff then sees a
// matched card against its own old self.

/** The parts of a card the matcher reads. */
export interface MatchableItem {
  data: { blockId?: string; titleRaw: string; checkChar: string };
}

/** The parts of a board the aligner reads and copies. */
interface AlignableBoard<L extends AlignableLane> {
  children: L[];
}
interface AlignableLane {
  children: MatchableItem[];
}

function pushTo(map: Map<string, number[]>, key: string, index: number) {
  const list = map.get(key);
  if (list) list.push(index);
  else map.set(key, [index]);
}

/**
 * For each card in `newItems`, the index of the card in `oldItems` that it is
 * the same card as, or -1.
 *
 * Passes, each taking the earliest unclaimed old card so duplicates map in
 * order:
 *  1. same block id;
 *  2. same raw text and check character;
 *  3. same raw text (the card was ticked or unticked);
 *  4. whatever is left over, paired in order, so that an edited card keeps its
 *     identity when it is the only thing that changed.
 */
export function matchItems(oldItems: MatchableItem[], newItems: MatchableItem[]): number[] {
  const result: number[] = new Array(newItems.length).fill(-1);
  const oldTaken: boolean[] = new Array(oldItems.length).fill(false);

  const claimBy = (keyOf: (item: MatchableItem) => string | undefined) => {
    const queues = new Map<string, number[]>();
    const heads = new Map<string, number>();

    for (let i = 0; i < oldItems.length; i++) {
      if (oldTaken[i]) continue;
      const key = keyOf(oldItems[i]);
      if (key !== undefined) pushTo(queues, key, i);
    }

    for (let j = 0; j < newItems.length; j++) {
      if (result[j] !== -1) continue;
      const key = keyOf(newItems[j]);
      if (key === undefined) continue;
      const queue = queues.get(key);
      if (!queue) continue;
      const head = heads.get(key) ?? 0;
      if (head >= queue.length) continue;
      heads.set(key, head + 1);
      result[j] = queue[head];
      oldTaken[queue[head]] = true;
    }
  };

  claimBy((item) => item.data.blockId || undefined);
  claimBy((item) => `${item.data.checkChar}\u0000${item.data.titleRaw}`);
  claimBy((item) => item.data.titleRaw);

  let nextOld = 0;
  for (let j = 0; j < newItems.length; j++) {
    if (result[j] !== -1) continue;
    while (nextOld < oldItems.length && oldTaken[nextOld]) nextOld++;
    if (nextOld >= oldItems.length) break;
    result[j] = nextOld;
    oldTaken[nextOld] = true;
  }

  return result;
}

export interface AlignedItems<T> {
  /** The old cards, re-ordered so each one sits where its new counterpart sits. */
  old: T[];
  /** The new cards, in the same order as `old` (paired cards first, then any new ones). */
  next: T[];
  /**
   * `order[k]` is the position that `next[k]` has in the real new lane. Put
   * differently, the real lane is `out[order[k]] = aligned[k]`.
   */
  order: number[];
  /** True when nothing moved, so the lanes can be diffed as they are. */
  isIdentity: boolean;
}

/**
 * Re-orders one old lane's cards and one new lane's cards into a common order:
 * matched pairs in new-lane order, then the new cards that have no old
 * counterpart (or the old cards that have no new counterpart) at the tail, so a
 * positional diff reads them as adds (or removes).
 */
export function alignItems<T extends MatchableItem>(oldItems: T[], newItems: T[]): AlignedItems<T> {
  const match = matchItems(oldItems, newItems);

  const old: T[] = [];
  const next: T[] = [];
  const order: number[] = [];
  const oldUsed: boolean[] = new Array(oldItems.length).fill(false);
  const unmatchedNew: number[] = [];
  let isIdentity = true;

  for (let j = 0; j < newItems.length; j++) {
    const i = match[j];
    if (i === -1) {
      unmatchedNew.push(j);
      continue;
    }
    if (i !== old.length || j !== next.length) isIdentity = false;
    old.push(oldItems[i]);
    next.push(newItems[j]);
    order.push(j);
    oldUsed[i] = true;
  }

  for (const j of unmatchedNew) {
    // These can only sit at the tail if no old card is left over to tail the
    // old side; matchItems pairs leftovers in order, so one side is always empty.
    if (order.length !== j) isIdentity = false;
    next.push(newItems[j]);
    order.push(j);
  }

  for (let i = 0; i < oldItems.length; i++) {
    if (!oldUsed[i]) old.push(oldItems[i]);
  }

  return { old, next, order, isIdentity };
}

export interface AlignedBoards<B> {
  old: B;
  next: B;
  /** Puts the lanes of a board patched from `old` back into the real card order. */
  restore: (patched: B) => B;
}

/**
 * Lane by lane (lanes themselves are still matched by position), aligns the old
 * board's cards to the new board's. Returns copies of both boards to diff, and
 * a function that undoes the re-ordering on the patched result.
 */
export function alignBoards<L extends AlignableLane, B extends AlignableBoard<L>>(
  oldBoard: B,
  newBoard: B
): AlignedBoards<B> {
  const orders = new Map<number, number[]>();
  const oldLanes = oldBoard.children.slice();
  const newLanes = newBoard.children.slice();
  const shared = Math.min(oldLanes.length, newLanes.length);

  for (let li = 0; li < shared; li++) {
    const aligned = alignItems(oldLanes[li].children, newLanes[li].children);
    if (aligned.isIdentity) continue;
    orders.set(li, aligned.order);
    oldLanes[li] = { ...oldLanes[li], children: aligned.old };
    newLanes[li] = { ...newLanes[li], children: aligned.next };
  }

  if (orders.size === 0) {
    return { old: oldBoard, next: newBoard, restore: (patched) => patched };
  }

  return {
    old: { ...oldBoard, children: oldLanes },
    next: { ...newBoard, children: newLanes },
    restore: (patched) => {
      const children = patched.children.slice();
      orders.forEach((order, li) => {
        const lane = children[li];
        if (!lane || lane.children.length !== order.length) return;
        const items: MatchableItem[] = new Array(order.length);
        for (let k = 0; k < order.length; k++) items[order[k]] = lane.children[k];
        children[li] = { ...lane, children: items };
      });
      return { ...patched, children };
    },
  };
}
