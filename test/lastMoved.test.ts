import { describe, expect, it } from 'vitest';

import { setMovedField, shouldStamp, stampLaneMove } from '../src/helpers/lastMoved';

const now = new Date(2026, 10, 8, 9, 5, 30);
const stamp = '[moved:: 2026-11-08 09:05]';

describe('setMovedField', () => {
  it('adds the field to the end of a single-line card', () => {
    expect(setMovedField('Write docs', now)).toBe(`Write docs ${stamp}`);
  });

  it('replaces an existing field instead of duplicating it', () => {
    expect(setMovedField('Write docs [moved:: 2020-01-01 00:00] #tag', now)).toBe(
      `Write docs ${stamp} #tag`
    );
  });

  it('keeps other lines untouched and only edits the first line', () => {
    const input = 'First line\nsecond [moved:: old]\n- third';
    expect(setMovedField(input, now)).toBe(`First line ${stamp}\nsecond [moved:: old]\n- third`);
  });

  it('is idempotent within the same minute', () => {
    const once = setMovedField('Task\nbody', now);
    expect(setMovedField(once, new Date(2026, 10, 8, 9, 5, 59))).toBe(once);
  });

  it('collapses duplicate fields into one', () => {
    expect(setMovedField('A [moved:: x] B [moved:: y]', now)).toBe(`A ${stamp} B`);
  });

  it('ignores look-alikes inside code spans', () => {
    expect(setMovedField('Use `[moved:: keep]` here', now)).toBe(
      `Use \`[moved:: keep]\` here ${stamp}`
    );
    expect(setMovedField('`[moved:: keep]` [moved:: old]', now)).toBe(`\`[moved:: keep]\` ${stamp}`);
  });

  it('supports a custom format and moment-like input', () => {
    expect(setMovedField('Task', now, 'YYYY/MM/DD')).toBe('Task [moved:: 2026/11/08]');
  });

  it('handles an empty first line', () => {
    expect(setMovedField('', now)).toBe(stamp);
    expect(setMovedField('\nbody', now)).toBe(`${stamp}\nbody`);
  });
});

describe('shouldStamp', () => {
  it('stamps only when enabled and the lane changed', () => {
    expect(shouldStamp({ enabled: true, fromLaneId: 'a', toLaneId: 'b' })).toBe(true);
    expect(shouldStamp({ enabled: true, fromLaneId: 'a', toLaneId: 'a' })).toBe(false);
    expect(shouldStamp({ enabled: false, fromLaneId: 'a', toLaneId: 'b' })).toBe(false);
    expect(shouldStamp({ enabled: null, fromLaneId: 'a', toLaneId: 'b' })).toBe(false);
    expect(shouldStamp({ enabled: undefined, fromLaneId: 'a', toLaneId: 'b' })).toBe(false);
  });
});

describe('stampLaneMove', () => {
  const board = {
    id: 'board',
    type: 'board',
    children: [
      { id: 'laneA', type: 'lane', children: [] },
      { id: 'laneB', type: 'lane', children: [] },
    ],
  };
  const item = { id: 'i', type: 'item', data: { titleRaw: 'Task' } };
  const manager = (enabled: boolean | null) =>
    ({
      getSetting: () => enabled,
      updateItemContent: (it: any, titleRaw: string) => ({ ...it, data: { ...it.data, titleRaw } }),
    }) as any;

  it('stamps when moving to a different lane', () => {
    const out = stampLaneMove(manager(true), board, [0, 0], board, [1, 0], item, now);
    expect(out.data.titleRaw).toBe(`Task ${stamp}`);
  });

  it('leaves same-lane reorders alone', () => {
    expect(stampLaneMove(manager(true), board, [0, 0], board, [0, 3], item, now)).toBe(item);
  });

  it('leaves cards alone when disabled or unset', () => {
    expect(stampLaneMove(manager(false), board, [0, 0], board, [1, 0], item, now)).toBe(item);
    expect(stampLaneMove(manager(null), board, [0, 0], board, [1, 0], item, now)).toBe(item);
  });

  it('ignores non-items', () => {
    const lane = { id: 'x', type: 'lane', children: [] };
    expect(stampLaneMove(manager(true), board, [0], board, [1], lane, now)).toBe(lane);
  });
});
