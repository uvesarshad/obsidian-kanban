import { describe, expect, it } from 'vitest';

import { getWipState } from '../../src/components/Lane/wip';

describe('getWipState', () => {
  it('is none without a limit', () => {
    expect(getWipState(5, 0)).toBe('none');
    expect(getWipState(5, undefined)).toBe('none');
    expect(getWipState(5, null)).toBe('none');
    expect(getWipState(5, -1)).toBe('none');
    expect(getWipState(5, NaN)).toBe('none');
  });

  it('is none below the limit', () => {
    expect(getWipState(0, 3)).toBe('none');
    expect(getWipState(2, 3)).toBe('none');
  });

  it('is full at the limit', () => {
    expect(getWipState(3, 3)).toBe('full');
    expect(getWipState(1, 1)).toBe('full');
  });

  it('is over above the limit', () => {
    expect(getWipState(4, 3)).toBe('over');
    expect(getWipState(10, 1)).toBe('over');
  });
});
