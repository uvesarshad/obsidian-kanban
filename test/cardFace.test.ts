import { describe, expect, it } from 'vitest';

import {
  getCardFace,
  getCardMarkdown,
  normalizeCardFaceMode,
} from '../src/components/Item/cardFace';

const face = (raw: string, hydrated = raw) => getCardFace(hydrated, raw);

describe('getCardFace', () => {
  it('single-line card: title only, no badges', () => {
    expect(face('Fix the bug')).toEqual({
      faceTitle: 'Fix the bug',
      hasNotes: false,
      checklist: { done: 0, total: 0 },
      truncated: false,
    });
  });

  it('notes only', () => {
    const f = face('Title\nsome notes\nmore notes');
    expect(f.faceTitle).toBe('Title');
    expect(f.hasNotes).toBe(true);
    expect(f.checklist).toEqual({ done: 0, total: 0 });
    expect(f.truncated).toBe(true);
  });

  it('checklist only: no notes badge', () => {
    const f = face('Title\n- [ ] one\n- [x] two\n- [ ] three');
    expect(f.hasNotes).toBe(false);
    expect(f.checklist).toEqual({ done: 1, total: 3 });
    expect(f.truncated).toBe(true);
  });

  it('notes and checklist', () => {
    const f = face('Title\nnotes\n- [x] a\n- [ ] b');
    expect(f.hasNotes).toBe(true);
    expect(f.checklist).toEqual({ done: 1, total: 2 });
  });

  it('counts any non-space check character as done', () => {
    expect(face('T\n- [/] a\n- [ ] b').checklist).toEqual({ done: 1, total: 2 });
  });

  it('all items checked', () => {
    expect(face('T\n- [x] a\n- [X] b').checklist).toEqual({ done: 2, total: 2 });
  });

  it('indented checkboxes count as notes, not checklist', () => {
    const f = face('T\n  - [ ] nested');
    expect(f.checklist.total).toBe(0);
    expect(f.hasNotes).toBe(true);
  });

  it('checkbox lines inside a fenced block are notes', () => {
    const f = face('T\n```\n- [ ] in code\n```');
    expect(f.checklist.total).toBe(0);
    expect(f.hasNotes).toBe(true);
  });

  it('empty card', () => {
    expect(face('')).toEqual({
      faceTitle: '',
      hasNotes: false,
      checklist: { done: 0, total: 0 },
      truncated: false,
    });
  });

  it('blank lines after the title are not notes', () => {
    const f = face('Title\n\n   \n');
    expect(f.hasNotes).toBe(false);
    expect(f.truncated).toBe(false);
  });

  it('uses the hydrated text for the face but the raw text for the badges', () => {
    const f = getCardFace(
      'See [[Page]] today\nnotes',
      'See [[Page]] @{2026-01-01}\nnotes\n- [x] a'
    );
    expect(f.faceTitle).toBe('See [[Page]] today');
    expect(f.hasNotes).toBe(true);
    expect(f.checklist).toEqual({ done: 1, total: 1 });
  });

  it('handles CRLF line endings', () => {
    const raw = 'Title\r\nnotes\r\n- [x] a\r\n- [ ] b';
    const f = face(raw);
    expect(f.faceTitle).toBe('Title');
    expect(f.hasNotes).toBe(true);
    expect(f.checklist).toEqual({ done: 1, total: 2 });
    expect(f.faceTitle).not.toContain('\r');
  });

  it('CRLF checklist-only card has no notes', () => {
    const f = face('Title\r\n- [ ] a\r\n- [x] b');
    expect(f.hasNotes).toBe(false);
    expect(f.checklist).toEqual({ done: 1, total: 2 });
  });

  describe('first line opens a multi-line construct', () => {
    it.each([
      ['backtick fence', '```js\nconst a = 1;\n```'],
      ['tilde fence', '~~~\ncode\n~~~'],
      ['indented fence', '  ```\ncode\n```'],
      ['table', '| a | b |\n| - | - |\n| 1 | 2 |'],
      ['math block', '$$\nx = 1\n$$'],
      ['html comment', '<!--\nhidden\n-->'],
    ])('%s falls back to the full text', (_name, text) => {
      const f = face(text);
      expect(f.faceTitle).toBe(text);
      expect(f.truncated).toBe(false);
    });

    it('a closed one-line math block is a normal title', () => {
      const f = face('$$x^2$$\nnotes');
      expect(f.faceTitle).toBe('$$x^2$$');
      expect(f.truncated).toBe(true);
    });

    it('a blockquote first line is fine', () => {
      const f = face('> quoted\nnotes');
      expect(f.faceTitle).toBe('> quoted');
      expect(f.truncated).toBe(true);
    });

    it('a fence further down does not affect the face', () => {
      const f = face('Title\n```\ncode\n```');
      expect(f.faceTitle).toBe('Title');
    });
  });

  it('tolerates null/undefined input', () => {
    expect(getCardFace(undefined as any, null as any).faceTitle).toBe('');
  });
});

describe('face mode', () => {
  it('defaults to summary for unset or unknown values', () => {
    expect(normalizeCardFaceMode(undefined)).toBe('summary');
    expect(normalizeCardFaceMode(null)).toBe('summary');
    expect(normalizeCardFaceMode('weird')).toBe('summary');
    expect(normalizeCardFaceMode('full')).toBe('full');
    expect(normalizeCardFaceMode('summary')).toBe('summary');
  });

  it('getCardMarkdown returns the first line in summary and everything in full', () => {
    expect(getCardMarkdown('T\nnotes', 'T\nnotes', 'summary')).toBe('T');
    expect(getCardMarkdown('T\nnotes', 'T\nnotes', undefined)).toBe('T');
    expect(getCardMarkdown('T\nnotes', 'T\nnotes', 'full')).toBe('T\nnotes');
  });
});
