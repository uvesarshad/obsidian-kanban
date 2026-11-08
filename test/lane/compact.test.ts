import { describe, expect, it } from 'vitest';

import { isCompact, renameCompactLane, toggleCompactLane } from '../../src/components/Lane/compact';

describe('isCompact', () => {
  it('handles null and missing', () => {
    expect(isCompact(null, 'A')).toBe(false);
    expect(isCompact(undefined, 'A')).toBe(false);
    expect(isCompact([], 'A')).toBe(false);
  });
  it('matches exact title', () => {
    expect(isCompact(['A', 'B'], 'B')).toBe(true);
    expect(isCompact(['A'], 'a')).toBe(false);
  });
});

describe('toggleCompactLane', () => {
  it('adds when absent', () => {
    expect(toggleCompactLane(null, 'A')).toEqual(['A']);
    expect(toggleCompactLane(['A'], 'B')).toEqual(['A', 'B']);
  });
  it('removes when present', () => {
    expect(toggleCompactLane(['A', 'B'], 'A')).toEqual(['B']);
    expect(toggleCompactLane(['A'], 'A')).toEqual([]);
  });
  it('does not mutate the input', () => {
    const list = ['A'];
    toggleCompactLane(list, 'B');
    toggleCompactLane(list, 'A');
    expect(list).toEqual(['A']);
  });
});

describe('renameCompactLane', () => {
  it('renames in place', () => {
    expect(renameCompactLane(['A', 'B', 'C'], 'B', 'X')).toEqual(['A', 'X', 'C']);
  });
  it('is a no-op (same reference) when absent or unchanged', () => {
    const list = ['A'];
    expect(renameCompactLane(list, 'Z', 'Y')).toBe(list);
    expect(renameCompactLane(list, 'A', 'A')).toBe(list);
  });
  it('dedupes when target already listed', () => {
    expect(renameCompactLane(['A', 'B'], 'A', 'B')).toEqual(['B']);
  });
  it('handles null', () => {
    expect(renameCompactLane(null, 'A', 'B')).toEqual([]);
  });
});
