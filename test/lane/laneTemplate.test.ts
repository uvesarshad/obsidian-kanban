import { describe, expect, it } from 'vitest';

import {
  applyLaneTemplate,
  getLaneTemplate,
  renameLaneTemplate,
  setLaneTemplate,
} from '../../src/components/Lane/laneTemplate';

describe('applyLaneTemplate', () => {
  it('appends the template body under the typed title', () => {
    expect(applyLaneTemplate('Fix bug', '- [ ] Tests\n- [ ] Docs')).toBe(
      'Fix bug\n- [ ] Tests\n- [ ] Docs'
    );
  });
  it('trims title and template and uses exactly one newline', () => {
    expect(applyLaneTemplate('  Fix bug \n', '\n\n- [ ] Tests\n\n')).toBe('Fix bug\n- [ ] Tests');
  });
  it('ignores empty, whitespace and missing templates', () => {
    expect(applyLaneTemplate('Fix bug', '')).toBe('Fix bug');
    expect(applyLaneTemplate('Fix bug', '  \n \n')).toBe('Fix bug');
    expect(applyLaneTemplate('Fix bug', undefined)).toBe('Fix bug');
    expect(applyLaneTemplate('Fix bug', null)).toBe('Fix bug');
  });
  it('leaves the typed text untouched when there is no template', () => {
    expect(applyLaneTemplate(' x \n y', '')).toBe(' x \n y');
  });
  it('keeps the template body when the title is empty', () => {
    expect(applyLaneTemplate('', '- [ ] Tests')).toBe('- [ ] Tests');
    expect(applyLaneTemplate('   ', '- [ ] Tests')).toBe('- [ ] Tests');
  });
  it('returns an empty card for an empty title and no template', () => {
    expect(applyLaneTemplate('', '')).toBe('');
  });
  it('keeps multi-line typed titles intact', () => {
    expect(applyLaneTemplate('A\nnote', '- [ ] X')).toBe('A\nnote\n- [ ] X');
  });
});

describe('getLaneTemplate', () => {
  it('handles null and missing', () => {
    expect(getLaneTemplate(null, 'A')).toBe('');
    expect(getLaneTemplate(undefined, 'A')).toBe('');
    expect(getLaneTemplate({}, 'A')).toBe('');
    expect(getLaneTemplate({}, 'constructor')).toBe('');
  });
  it('matches exact title', () => {
    expect(getLaneTemplate({ A: 'x' }, 'A')).toBe('x');
    expect(getLaneTemplate({ A: 'x' }, 'a')).toBe('');
  });
});

describe('setLaneTemplate', () => {
  it('adds and replaces entries without mutating', () => {
    const map = { A: 'x' };
    const next = setLaneTemplate(map, 'B', '  - [ ] y \n');
    expect(next).toEqual({ A: 'x', B: '- [ ] y' });
    expect(map).toEqual({ A: 'x' });
    expect(setLaneTemplate(map, 'A', 'z')).toEqual({ A: 'z' });
  });
  it('works from null', () => {
    expect(setLaneTemplate(null, 'A', 'x')).toEqual({ A: 'x' });
  });
  it('clears the entry on empty or blank text', () => {
    expect(setLaneTemplate({ A: 'x', B: 'y' }, 'A', '')).toEqual({ B: 'y' });
    expect(setLaneTemplate({ A: 'x' }, 'A', ' \n ')).toEqual({});
  });
  it('returns the same reference when nothing changes', () => {
    const map = { A: 'x' };
    expect(setLaneTemplate(map, 'A', 'x')).toBe(map);
    expect(setLaneTemplate(map, 'B', '')).toBe(map);
  });
});

describe('renameLaneTemplate', () => {
  it('moves the entry to the new title, keeping position', () => {
    const next = renameLaneTemplate({ A: '1', B: '2', C: '3' }, 'B', 'Z');
    expect(next).toEqual({ A: '1', Z: '2', C: '3' });
    expect(Object.keys(next)).toEqual(['A', 'Z', 'C']);
  });
  it('returns the same reference when from is missing or titles are equal', () => {
    const map = { A: '1' };
    expect(renameLaneTemplate(map, 'X', 'Y')).toBe(map);
    expect(renameLaneTemplate(map, 'A', 'A')).toBe(map);
  });
  it('handles null and undefined', () => {
    expect(renameLaneTemplate(null, 'A', 'B')).toEqual({});
    expect(renameLaneTemplate(undefined, 'A', 'B')).toEqual({});
  });
  it('keeps the existing target entry instead of overwriting it', () => {
    expect(renameLaneTemplate({ A: '1', B: '2' }, 'A', 'B')).toEqual({ B: '2' });
  });
  it('does not mutate the input', () => {
    const map = { A: '1' };
    renameLaneTemplate(map, 'A', 'B');
    expect(map).toEqual({ A: '1' });
  });
});
