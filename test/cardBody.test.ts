import { describe, expect, it } from 'vitest';

import {
  parseCardBody,
  serializeCardBody,
  trimBlankLines,
} from '../src/components/Item/cardBody';

const roundTrip = (raw: string) => serializeCardBody(parseCardBody(raw));

// Bodies that have to survive the popup untouched. Each is written as it would
// be stored in a card: first line is the title, everything else is notes.
const tricky: Record<string, string> = {
  'plain notes': 'Title\nsome notes',
  'checkbox lines': 'Title\n- [ ] one\n- [x] two\n- [-] cancelled',
  'checkbox lines mixed with prose': 'Title\nintro\n- [ ] one\nmiddle\n- [x] two\noutro',
  headings: 'Title\n# Heading 1\ntext\n## Heading 2\n### Heading 3',
  'nested bullets': 'Title\n- a\n  - b\n    - c\n  - d\n- e',
  'nested checkboxes': 'Title\n- [ ] a\n  - [x] b\n    - [ ] c',
  'numbered list': 'Title\n1. one\n2. two\n   1. nested',
  'blank lines inside': 'Title\nfirst\n\nsecond\n\n\nthird',
  'code fence': 'Title\n```ts\nconst a = 1;\n\n- [ ] not a checkbox\n```\nafter',
  'tilde fence with checkbox': 'Title\n~~~\n- [ ] inside\n~~~',
  'indented first notes line': 'Title\n    indented code\nnormal',
  'tab indentation': 'Title\n\tone\n\t\ttwo',
  'trailing spaces on a line (hard break)': 'Title\nline one  \nline two',
  blockquote: 'Title\n> quote\n> more',
  table: 'Title\n| a | b |\n| - | - |\n| 1 | 2 |',
  'links and tags in notes': 'Title\nsee [[Note]] and #tag and @{2026-11-08}',
  'only a checklist': 'Title\n- [ ] one\n- [ ] two',
  'checklist first, then prose': 'Title\n- [ ] one\nprose after',
  'title with metadata': 'Fix [[Montr]] AI @{2026-11-08} @@{09:00} #work\n- [ ] x',
  'title only': 'Only a title',
  'empty card': '',
  'unicode and emoji': 'Título ✓\n- [ ] ñandú 日本語 🎉',
};

describe('parseCardBody', () => {
  it('splits on the first line and keeps the rest verbatim', () => {
    expect(parseCardBody('Title\n- [ ] a\n\n## h\n  - b')).toEqual({
      title: 'Title',
      notes: '- [ ] a\n\n## h\n  - b',
    });
  });

  it('has empty notes for a single line', () => {
    expect(parseCardBody('Title')).toEqual({ title: 'Title', notes: '' });
  });

  it('does not turn checklist lines into anything else', () => {
    expect(parseCardBody('T\n- [x] done').notes).toBe('- [x] done');
  });

  it('keeps the first notes line indentation', () => {
    expect(parseCardBody('T\n\n\n   code\nmore').notes).toBe('   code\nmore');
  });

  it('trims blank lines around the notes, including whitespace-only ones', () => {
    expect(parseCardBody('T\n\n  \n\nnotes\n\n \n').notes).toBe('notes');
  });

  it('treats a blank first line as an empty title', () => {
    expect(parseCardBody('\nnotes')).toEqual({ title: '', notes: 'notes' });
  });
});

describe('serializeCardBody', () => {
  it('writes the title, a newline and the notes', () => {
    expect(serializeCardBody({ title: 'T', notes: 'n1\nn2' })).toBe('T\nn1\nn2');
  });

  it('writes only the title when there are no notes', () => {
    expect(serializeCardBody({ title: 'T', notes: '' })).toBe('T');
    expect(serializeCardBody({ title: 'T', notes: '\n \n' })).toBe('T');
  });

  it('keeps the title on a single line', () => {
    expect(serializeCardBody({ title: 'a\nb\n\nc', notes: 'n' })).toBe('a b c\nn');
  });
});

describe('round trip (the safety net: notes are never lost)', () => {
  for (const [name, raw] of Object.entries(tricky)) {
    it(`is lossless: ${name}`, () => {
      expect(roundTrip(raw)).toBe(raw);
    });
  }

  it('is lossless for CRLF input, apart from the line endings', () => {
    for (const raw of Object.values(tricky)) {
      const crlf = raw.replace(/\n/g, '\r\n');
      expect(roundTrip(crlf)).toBe(raw);
    }
  });

  it('only trims leading and trailing blank lines of the notes', () => {
    expect(roundTrip('Title\n\n\n- [ ] a\n\n- [x] b\n\n\n')).toBe('Title\n- [ ] a\n\n- [x] b');
    expect(roundTrip('Title\r\n\r\n    code\r\n\r\n')).toBe('Title\n    code');
  });

  it('is stable: a second pass changes nothing', () => {
    for (const raw of [...Object.values(tricky), 'T\n\n\nx\n\n', 'T\r\n\r\nx\r\n']) {
      const once = roundTrip(raw);
      expect(roundTrip(once)).toBe(once);
    }
  });

  it('keeps every non-blank line of the input, in order', () => {
    for (const raw of Object.values(tricky)) {
      const kept = roundTrip(raw)
        .split('\n')
        .filter((l) => l.trim());
      expect(kept).toEqual(raw.split('\n').filter((l) => l.trim()));
    }
  });

  it('survives editing the title without touching the notes', () => {
    for (const raw of Object.values(tricky)) {
      const body = parseCardBody(raw);
      const edited = serializeCardBody({ ...body, title: 'New title' });
      expect(parseCardBody(edited)).toEqual({ title: 'New title', notes: body.notes });
    }
  });

  it('survives editing the notes without touching the title', () => {
    const body = parseCardBody('Title #tag\n- [ ] a');
    const edited = serializeCardBody({ ...body, notes: `${body.notes}\n- [ ] b` });
    expect(edited).toBe('Title #tag\n- [ ] a\n- [ ] b');
  });
});

describe('trimBlankLines', () => {
  it('keeps content lines exactly, only dropping blank ones at the ends', () => {
    expect(trimBlankLines('\n  \n  keep  \n\nkeep2\t\n\n')).toBe('  keep  \n\nkeep2\t');
    expect(trimBlankLines('')).toBe('');
    expect(trimBlankLines('\n\n')).toBe('');
  });
});
