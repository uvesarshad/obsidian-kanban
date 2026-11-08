import { describe, expect, it } from 'vitest';

import { Board, Item, Lane } from '../../src/components/types';
import { selectPrerenderItems } from '../../src/helpers/prerenderBudget';

let n = 0;
function item(opts: { forceEditMode?: boolean } = {}): Item {
  return {
    id: `i${n++}`,
    type: 'item',
    accepts: [],
    children: [],
    data: { forceEditMode: opts.forceEditMode } as any,
  };
}

function lane(count: number, extra: Item[] = []): Lane {
  return {
    id: `l${n++}`,
    type: 'lane',
    accepts: [],
    children: [...Array.from({ length: count }, () => item()), ...extra],
    data: { title: 'lane' } as any,
  };
}

function board(lanes: Lane[], archive: Item[] = []): Board {
  return {
    id: 'b',
    type: 'board',
    accepts: [],
    children: lanes,
    data: { archive } as any,
  };
}

const all = (b: Board) => b.children.flatMap((l) => l.children);

describe('selectPrerenderItems', () => {
  it('renders everything up front when the board is within the total budget', () => {
    const b = board([lane(100), lane(50)]);
    const { eager, lazy } = selectPrerenderItems(b, { perLane: 30, total: 150 });
    expect(eager).toEqual(all(b));
    expect(lazy).toEqual([]);
  });

  it('keeps small boards identical even with collapsed lanes and edit-mode cards', () => {
    const b = board([lane(2, [item({ forceEditMode: true })]), lane(3)]);
    const { eager, lazy } = selectPrerenderItems(b, { perLane: 1, total: 10 }, [true, true]);
    expect(eager).toEqual(all(b));
    expect(lazy).toEqual([]);
  });

  it('handles empty boards and empty lanes', () => {
    expect(selectPrerenderItems(board([]))).toEqual({ eager: [], lazy: [] });
    expect(selectPrerenderItems(board([lane(0), lane(0)]))).toEqual({ eager: [], lazy: [] });
  });

  it('caps each lane and the total on large boards', () => {
    const b = board([lane(500), lane(500), lane(500)]);
    const { eager, lazy } = selectPrerenderItems(b, { perLane: 30, total: 150 });
    expect(eager).toHaveLength(90);
    for (const l of b.children) {
      expect(eager.filter((i) => l.children.includes(i))).toEqual(l.children.slice(0, 30));
    }
    expect(eager.length + lazy.length).toBe(1500);
  });

  it('stops at the total budget, favouring the top of every lane', () => {
    const b = board(Array.from({ length: 10 }, () => lane(100)));
    const { eager } = selectPrerenderItems(b, { perLane: 30, total: 25 });
    expect(eager).toHaveLength(25);
    // Rank-major: lanes 0..9 first cards, lanes 0..9 second cards, lanes 0..4 third cards.
    const ranks = eager.map((i) => b.children.find((l) => l.children.includes(i)).children.indexOf(i));
    expect(ranks.filter((r) => r === 0)).toHaveLength(10);
    expect(ranks.filter((r) => r === 1)).toHaveLength(10);
    expect(ranks.filter((r) => r === 2)).toHaveLength(5);
  });

  it('puts every card in exactly one of eager and lazy', () => {
    const b = board([lane(80), lane(5), lane(120)]);
    const { eager, lazy } = selectPrerenderItems(b, { perLane: 30, total: 60 });
    expect(new Set([...eager, ...lazy]).size).toBe(205);
    expect(eager.length + lazy.length).toBe(205);
    expect(eager.some((i) => lazy.includes(i))).toBe(false);
  });

  it('never makes cards in collapsed lanes eager, and sorts them last in lazy', () => {
    const b = board([lane(100), lane(100), lane(100)]);
    const { eager, lazy } = selectPrerenderItems(b, { perLane: 30, total: 150 }, [false, true]);
    expect(eager.filter((i) => b.children[1].children.includes(i))).toEqual([]);
    expect(eager).toHaveLength(60);
    const firstCollapsed = lazy.findIndex((i) => b.children[1].children.includes(i));
    expect(lazy.slice(firstCollapsed)).toEqual(b.children[1].children);
  });

  it('never makes edit-mode cards eager', () => {
    const editing = item({ forceEditMode: true });
    const l = lane(0);
    l.children = [editing, ...Array.from({ length: 200 }, () => item())];
    const b = board([l]);
    const { eager, lazy } = selectPrerenderItems(b, { perLane: 30, total: 100 });
    expect(eager).not.toContain(editing);
    expect(lazy[lazy.length - 1]).toBe(editing);
    expect(eager).toHaveLength(29); // the edit-mode card leaves a gap, not backfilled
  });

  it('ignores archive items', () => {
    const archived = Array.from({ length: 500 }, () => item());
    const b = board([lane(10)], archived);
    const { eager, lazy } = selectPrerenderItems(b, { perLane: 30, total: 150 });
    expect(eager).toHaveLength(10);
    expect(lazy).toEqual([]);
  });

  it('is pure: does not mutate the board', () => {
    const b = board([lane(300)]);
    const before = b.children[0].children.slice();
    selectPrerenderItems(b, { perLane: 30, total: 100 });
    expect(b.children[0].children).toEqual(before);
  });

  it('tolerates a zero or invalid budget', () => {
    const b = board([lane(300)]);
    expect(selectPrerenderItems(b, { perLane: 0, total: 100 }).eager).toEqual([]);
    expect(selectPrerenderItems(b, { perLane: 30, total: 0 }).lazy).toHaveLength(300);
    expect(selectPrerenderItems(b, { perLane: NaN, total: -5 }).eager).toEqual([]);
  });
});
