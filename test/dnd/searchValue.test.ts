// Tests for the SearchContext value logic (audit A9). Lives under test/dnd/
// only because that is the test folder this task owns.
import { describe, expect, it, vi } from 'vitest';

import type { Board, Item, Lane } from '../../src/components/types';

// helpers.ts pulls in the i18n module, which reads window.localStorage at load
// time. Provide a minimal window before importing it.
vi.stubGlobal('window', { localStorage: { getItem: (): string | null => null } });
const { createIdleSearchValue, getSearchMatches, selectSearchValue } = await import(
  '../../src/components/helpers'
);

function item(title: string): Item {
  return { id: title, data: { titleSearch: title.toLocaleLowerCase() } } as unknown as Item;
}

function lane(id: string, items: Item[]): Lane {
  return { id, children: items } as unknown as Lane;
}

function board(lanes: Lane[]): Board {
  return { children: lanes } as unknown as Board;
}

const noopSearch = () => {};

describe('search context value', () => {
  it('returns the same idle value for every board while the query is empty', () => {
    const idle = createIdleSearchValue(noopSearch);
    const b1 = board([lane('l1', [item('Alpha')])]);
    const b2 = board([lane('l1', [item('Alpha'), item('Beta')])]);

    for (const q of ['', '   ', '\t']) {
      expect(getSearchMatches(b1, q)).toBeNull();
      expect(getSearchMatches(b2, q)).toBeNull();
      expect(selectSearchValue(getSearchMatches(b1, q), idle)).toBe(idle);
      expect(selectSearchValue(getSearchMatches(b2, q), idle)).toBe(idle);
    }

    expect(idle.query).toBe('');
    expect(idle.items.size).toBe(0);
    expect(idle.lanes.size).toBe(0);
    expect(idle.search).toBe(noopSearch);
  });

  it('collects matching items and lanes for a non-empty query (trimmed, case-insensitive)', () => {
    const a = item('Write report #work');
    const b = item('Buy milk');
    const c = item('Review report');
    const l1 = lane('l1', [a, b]);
    const l2 = lane('l2', [item('Nothing here')]);
    const l3 = lane('l3', [c]);

    const matches = getSearchMatches(board([l1, l2, l3]), '  REPORT ');

    expect(matches.query).toBe('report');
    expect([...matches.items]).toEqual([a, c]);
    expect([...matches.lanes]).toEqual([l1, l3]);
  });

  it('matches tags through titleSearch', () => {
    const tagged = item('Task #urgent');
    const matches = getSearchMatches(board([lane('l', [tagged, item('Other')])]), '#urgent');
    expect([...matches.items]).toEqual([tagged]);
  });

  it('keeps the stable search function on an active value', () => {
    const idle = createIdleSearchValue(noopSearch);
    const value = selectSearchValue(getSearchMatches(board([lane('l', [item('x')])]), 'x'), idle);

    expect(value).not.toBe(idle);
    expect(value.search).toBe(noopSearch);
    expect(value.query).toBe('x');
    expect(value.items.size).toBe(1);
  });
});
