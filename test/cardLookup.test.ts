import { describe, expect, it } from 'vitest';

import { findItem, findItemPath, getSiblings } from '../src/components/Item/cardLookup';
import type { Board, Item, Lane } from '../src/components/types';

const item = (id: string): Item =>
  ({ id, type: 'item', accepts: [], children: [], data: { titleRaw: id } }) as any;

const lane = (title: string, ids: string[]): Lane =>
  ({
    id: `lane-${title}`,
    type: 'lane',
    accepts: [],
    children: ids.map(item),
    data: { title },
  }) as any;

const board = (...lanes: Lane[]): Board =>
  ({ id: 'board', type: 'board', accepts: [], children: lanes, data: {} }) as any;

const b = board(lane('Todo', ['a', 'b', 'c']), lane('Empty', []), lane('Done', ['d']));

describe('findItemPath', () => {
  it('finds cards in any lane by id', () => {
    expect(findItemPath(b, 'a')).toEqual([0, 0]);
    expect(findItemPath(b, 'c')).toEqual([0, 2]);
    expect(findItemPath(b, 'd')).toEqual([2, 0]);
  });

  it('returns null for a card that is gone', () => {
    expect(findItemPath(b, 'zzz')).toBeNull();
  });

  it('tolerates a missing or empty board', () => {
    expect(findItemPath(null, 'a')).toBeNull();
    expect(findItemPath(undefined, 'a')).toBeNull();
    expect(findItemPath(board(), 'a')).toBeNull();
  });

  it('follows a card that moved to another position', () => {
    const moved = board(lane('Todo', ['b', 'c']), lane('Empty', ['a']), lane('Done', ['d']));
    expect(findItemPath(moved, 'a')).toEqual([1, 0]);
  });

  it('returns the current item object, not a stale one', () => {
    expect(findItem(b, 'b')?.item).toBe(b.children[0].children[1]);
  });
});

describe('getSiblings', () => {
  it('gives neighbours, position and lane for a middle card', () => {
    const s = getSiblings(b, 'b');
    expect(s?.prev?.id).toBe('a');
    expect(s?.next?.id).toBe('c');
    expect(s).toMatchObject({ laneTitle: 'Todo', index: 1, count: 3 });
  });

  it('has no previous card at the start of a lane', () => {
    const s = getSiblings(b, 'a');
    expect(s?.prev).toBeUndefined();
    expect(s?.next?.id).toBe('b');
  });

  it('has no next card at the end of a lane (never crosses into another lane)', () => {
    const s = getSiblings(b, 'c');
    expect(s?.prev?.id).toBe('b');
    expect(s?.next).toBeUndefined();
  });

  it('has neither for the only card in a lane', () => {
    expect(getSiblings(b, 'd')).toMatchObject({
      prev: undefined,
      next: undefined,
      laneTitle: 'Done',
      index: 0,
      count: 1,
    });
  });

  it('returns null for a card that is gone', () => {
    expect(getSiblings(b, 'zzz')).toBeNull();
    expect(getSiblings(null, 'a')).toBeNull();
  });
});
