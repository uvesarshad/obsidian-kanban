import { describe, expect, it, vi } from 'vitest';

import { parseCardBody } from '../src/components/Item/cardBody';
import { CardDraft } from '../src/components/Item/cardDraft';

const raw = 'Title\nnotes here\n- [ ] one\n- [x] two';
const make = () => new CardDraft(parseCardBody(raw));

describe('CardDraft', () => {
  it('is not dirty when untouched and serializes to the original', () => {
    const d = make();
    expect(d.isDirty()).toBe(false);
    expect(d.serialize()).toBe(raw);
  });

  it('is not dirty for a card that only differs by normalisation', () => {
    const d = new CardDraft(parseCardBody('Title\n\n\nnotes\n'));
    expect(d.isDirty()).toBe(false);
  });

  it('is not dirty for a CRLF card', () => {
    expect(new CardDraft(parseCardBody('T\r\n- [ ] a\r\nnotes')).isDirty()).toBe(false);
  });

  it('keeps all edits when title and notes change in sequence', () => {
    const d = make();
    d.setTitle('New title');
    d.setNotes('new notes\n- [ ] three');
    expect(d.serialize()).toBe('New title\nnew notes\n- [ ] three');
    expect(d.isDirty()).toBe(true);
  });

  it('keeps checklist lines in the notes verbatim', () => {
    const d = make();
    d.setTitle('Other');
    expect(d.serialize()).toBe('Other\nnotes here\n- [ ] one\n- [x] two');
  });

  it('becomes clean again when an edit is reverted', () => {
    const d = make();
    d.setTitle('x');
    d.setTitle('Title');
    expect(d.isDirty()).toBe(false);
  });

  it('does not mutate the body it was given', () => {
    const body = parseCardBody(raw);
    const d = new CardDraft(body);
    d.setNotes('z');
    expect(body.notes).toBe('notes here\n- [ ] one\n- [x] two');
  });

  it('notifies subscribers on every change until unsubscribed', () => {
    const d = make();
    const fn = vi.fn();
    const off = d.subscribe(fn);
    d.setTitle('a');
    d.setNotes('b');
    expect(fn).toHaveBeenCalledTimes(2);
    off();
    d.setTitle('c');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('does not notify when a value is set to what it already is', () => {
    const d = make();
    const fn = vi.fn();
    d.subscribe(fn);
    d.setTitle('Title');
    d.setNotes('notes here\n- [ ] one\n- [x] two');
    expect(fn).not.toHaveBeenCalled();
  });
});
