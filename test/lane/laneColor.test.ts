import { describe, expect, it } from 'vitest';

import {
  LANE_COLOR_PRESETS,
  getLaneColor,
  normalizeLaneColor,
  renameLaneColor,
  setLaneColor,
} from '../../src/components/Lane/laneColor';

describe('normalizeLaneColor', () => {
  it('accepts #rgb, #rrggbb and #rrggbbaa, lower-casing them', () => {
    expect(normalizeLaneColor('#abc')).toBe('#abc');
    expect(normalizeLaneColor('#FF8800')).toBe('#ff8800');
    expect(normalizeLaneColor('#FF880080')).toBe('#ff880080');
    expect(normalizeLaneColor('  #AbC  ')).toBe('#abc');
  });
  it('accepts every listed preset', () => {
    for (const p of LANE_COLOR_PRESETS) expect(normalizeLaneColor(p.value)).toBe(p.value);
    expect(LANE_COLOR_PRESETS.length).toBeGreaterThanOrEqual(9);
  });
  it('rejects wrong hex lengths and characters', () => {
    for (const bad of ['#', '#ab', '#abcd', '#abcde', '#abcdefg', '#12345', '#1234567', 'abc', '#ggg'])
      expect(normalizeLaneColor(bad)).toBeNull();
  });
  it('rejects other CSS colours and arbitrary CSS', () => {
    for (const bad of [
      'red',
      'rgb(1,2,3)',
      'hsl(0,0%,0%)',
      'var(--color-nope)',
      'var(--text-normal)',
      'var(--color-red); background: url(x)',
      '#fff; color: red',
      'url(javascript:alert(1))',
      '#fff}',
      '',
    ])
      expect(normalizeLaneColor(bad)).toBeNull();
  });
  it('rejects non-strings', () => {
    expect(normalizeLaneColor(null)).toBeNull();
    expect(normalizeLaneColor(undefined)).toBeNull();
    expect(normalizeLaneColor(123)).toBeNull();
    expect(normalizeLaneColor({})).toBeNull();
  });
});

describe('getLaneColor', () => {
  it('handles null and missing', () => {
    expect(getLaneColor(null, 'A')).toBeNull();
    expect(getLaneColor(undefined, 'A')).toBeNull();
    expect(getLaneColor({}, 'A')).toBeNull();
  });
  it('matches the exact title only', () => {
    expect(getLaneColor({ A: '#fff' }, 'A')).toBe('#fff');
    expect(getLaneColor({ A: '#fff' }, 'a')).toBeNull();
  });
  it('ignores inherited keys', () => {
    expect(getLaneColor({}, 'constructor')).toBeNull();
    expect(getLaneColor({}, '__proto__')).toBeNull();
  });
  it('treats an invalid stored value as no colour', () => {
    expect(getLaneColor({ A: 'red; x: y' }, 'A')).toBeNull();
  });
});

describe('setLaneColor', () => {
  it('adds and replaces', () => {
    expect(setLaneColor(null, 'A', '#FFF')).toEqual({ A: '#fff' });
    expect(setLaneColor({ A: '#fff', B: '#000' }, 'A', 'var(--color-red)')).toEqual({
      A: 'var(--color-red)',
      B: '#000',
    });
  });
  it('does not mutate the input', () => {
    const map = { A: '#fff' };
    setLaneColor(map, 'A', null);
    setLaneColor(map, 'B', '#000');
    expect(map).toEqual({ A: '#fff' });
  });
  it('clears with null', () => {
    expect(setLaneColor({ A: '#fff', B: '#000' }, 'A', null)).toEqual({ B: '#000' });
  });
  it('treats invalid input as clear and never stores it', () => {
    expect(setLaneColor({ A: '#fff' }, 'A', 'red')).toEqual({});
    expect(setLaneColor({}, 'A', 'url(x)')).toEqual({});
  });
  it('returns the same reference when nothing changes', () => {
    const map = { A: '#fff' };
    expect(setLaneColor(map, 'A', '#FFF')).toBe(map);
    expect(setLaneColor(map, 'B', null)).toBe(map);
  });
  it('handles odd titles', () => {
    expect(setLaneColor({}, '__proto__', '#fff')).toEqual(
      JSON.parse('{"__proto__": "#fff"}')
    );
    expect(getLaneColor(setLaneColor({}, 'Weird `title` %%', '#abc'), 'Weird `title` %%')).toBe(
      '#abc'
    );
  });
});

describe('renameLaneColor', () => {
  it('moves the entry keeping position', () => {
    const next = renameLaneColor({ A: '#111', B: '#222', C: '#333' }, 'B', 'X');
    expect(next).toEqual({ A: '#111', X: '#222', C: '#333' });
    expect(Object.keys(next)).toEqual(['A', 'X', 'C']);
  });
  it('is a no-op (same reference) for equal titles or a missing entry', () => {
    const map = { A: '#111' };
    expect(renameLaneColor(map, 'A', 'A')).toBe(map);
    expect(renameLaneColor(map, 'Z', 'Y')).toBe(map);
    expect(renameLaneColor(null, 'A', 'B')).toEqual({});
  });
  it('keeps the existing colour of the target and drops the source', () => {
    expect(renameLaneColor({ A: '#111', B: '#222' }, 'A', 'B')).toEqual({ B: '#222' });
  });
  it('does not mutate the input', () => {
    const map = { A: '#111' };
    renameLaneColor(map, 'A', 'B');
    expect(map).toEqual({ A: '#111' });
  });
});
