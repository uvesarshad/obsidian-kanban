import { describe, expect, it } from 'vitest';

import { joinNameAndRest, splitNameAndRest } from '../src/components/Item/cardName';

describe('splitNameAndRest', () => {
  it('splits a name-only card', () => {
    expect(splitNameAndRest('Buy milk')).toEqual({ name: 'Buy milk', rest: '' });
  });

  it('handles an empty card', () => {
    expect(splitNameAndRest('')).toEqual({ name: '', rest: '' });
    expect(splitNameAndRest(undefined as any)).toEqual({ name: '', rest: '' });
  });

  it('keeps the line break and everything after it in rest', () => {
    expect(splitNameAndRest('Title\nsome notes\n- [ ] one')).toEqual({
      name: 'Title',
      rest: '\nsome notes\n- [ ] one',
    });
  });

  it('handles an empty name with notes', () => {
    expect(splitNameAndRest('\nnotes')).toEqual({ name: '', rest: '\nnotes' });
  });

  it('is CRLF safe', () => {
    expect(splitNameAndRest('Title\r\nnotes\r\n- [x] done')).toEqual({
      name: 'Title',
      rest: '\r\nnotes\r\n- [x] done',
    });
  });

  it('round-trips unchanged for any line ending', () => {
    for (const raw of ['', 'a', 'a\nb', 'a\r\nb\r\n', 'a\rb', '\n\n', 'a\n\nb\n']) {
      const { name, rest } = splitNameAndRest(raw);
      expect(name + rest).toBe(raw);
    }
  });
});

describe('joinNameAndRest', () => {
  it('renaming a card with notes and checklist lines preserves them byte for byte', () => {
    const raw = 'Old name\nSome notes  \n\n- [x] one\n  - [ ] two\n';
    const { rest } = splitNameAndRest(raw);
    expect(joinNameAndRest('New name', rest)).toBe(
      'New name\nSome notes  \n\n- [x] one\n  - [ ] two\n'
    );
  });

  it('renames a name-only card', () => {
    expect(joinNameAndRest('New', splitNameAndRest('Old').rest)).toBe('New');
  });

  it('an emptied name leaves just the rest', () => {
    const { rest } = splitNameAndRest('Old\nnotes');
    expect(joinNameAndRest('', rest)).toBe('\nnotes');
    expect(joinNameAndRest('   ', '')).toBe('');
  });

  it('preserves CRLF in the rest', () => {
    const { rest } = splitNameAndRest('Old\r\nnotes\r\n- [ ] a');
    expect(joinNameAndRest('New', rest)).toBe('New\r\nnotes\r\n- [ ] a');
  });

  it('trims the name', () => {
    expect(joinNameAndRest('  New name  ', '\nx')).toBe('New name\nx');
  });

  it('keeps the name on one line: line breaks become spaces', () => {
    expect(joinNameAndRest('one\ntwo\r\nthree', '\nnotes')).toBe('one two three\nnotes');
    expect(joinNameAndRest('one\n\ntwo', '')).toBe('one two');
  });
});
