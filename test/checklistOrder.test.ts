import { describe, expect, it } from 'vitest';

import { move, slotToIndex } from '../src/components/Item/checklistOrder';

describe('move', () => {
  const list = ['a', 'b', 'c', 'd'];

  it('moves an item down', () => {
    expect(move(list, 0, 2)).toEqual(['b', 'c', 'a', 'd']);
  });

  it('moves an item up', () => {
    expect(move(list, 3, 1)).toEqual(['a', 'd', 'b', 'c']);
  });

  it('moves by one in either direction', () => {
    expect(move(list, 1, 2)).toEqual(['a', 'c', 'b', 'd']);
    expect(move(list, 2, 1)).toEqual(['a', 'c', 'b', 'd']);
  });

  it('moves to the ends', () => {
    expect(move(list, 1, 0)).toEqual(['b', 'a', 'c', 'd']);
    expect(move(list, 1, 3)).toEqual(['a', 'c', 'd', 'b']);
  });

  it('is a no-op when from === to', () => {
    expect(move(list, 2, 2)).toEqual(list);
  });

  it('clamps the target into range', () => {
    expect(move(list, 1, -5)).toEqual(['b', 'a', 'c', 'd']);
    expect(move(list, 1, 99)).toEqual(['a', 'c', 'd', 'b']);
  });

  it('ignores an invalid source index', () => {
    expect(move(list, -1, 2)).toEqual(list);
    expect(move(list, 4, 0)).toEqual(list);
    expect(move(list, 1.5, 0)).toEqual(list);
    expect(move(list, NaN, 0)).toEqual(list);
  });

  it('handles empty and single-item lists', () => {
    expect(move([], 0, 0)).toEqual([]);
    expect(move(['a'], 0, 3)).toEqual(['a']);
  });

  it('never mutates the input and always returns a new array', () => {
    const input = Object.freeze(['a', 'b', 'c']);
    const out = move(input, 0, 2);
    expect(input).toEqual(['a', 'b', 'c']);
    expect(out).not.toBe(input);
    expect(move(input, 1, 1)).not.toBe(input);
  });

  it('keeps object identity of moved items', () => {
    const a = { id: 1 };
    const b = { id: 2 };
    const out = move([a, b], 0, 1);
    expect(out[0]).toBe(b);
    expect(out[1]).toBe(a);
  });
});

describe('slotToIndex', () => {
  it('treats the gaps adjacent to the row as no-ops', () => {
    expect(slotToIndex(2, 2)).toBe(2);
    expect(slotToIndex(2, 3)).toBe(2);
  });

  it('maps gaps above the row to the same index', () => {
    expect(slotToIndex(3, 0)).toBe(0);
    expect(slotToIndex(3, 1)).toBe(1);
  });

  it('maps gaps below the row to index - 1', () => {
    expect(slotToIndex(0, 4)).toBe(3);
    expect(slotToIndex(1, 3)).toBe(2);
  });

  it('composes with move', () => {
    const list = ['a', 'b', 'c', 'd'];
    expect(move(list, 0, slotToIndex(0, 4))).toEqual(['b', 'c', 'd', 'a']);
    expect(move(list, 3, slotToIndex(3, 0))).toEqual(['d', 'a', 'b', 'c']);
    expect(move(list, 1, slotToIndex(1, 2))).toEqual(list);
  });
});
