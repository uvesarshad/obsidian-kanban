import { describe, expect, it, vi } from 'vitest';

import { CardDraft } from '../src/components/Item/cardDraft';
import { parseCardParts, serializeCardParts } from '../src/components/Item/cardParts';

const raw = 'Title\nnotes here\n- [ ] one\n- [x] two';
const make = () => new CardDraft(parseCardParts(raw));

describe('CardDraft', () => {
  it('is not dirty when untouched and serializes to the original', () => {
    const d = make();
    expect(d.isDirty()).toBe(false);
    expect(d.serialize()).toBe(raw);
  });

  it('is not dirty for a card that only differs by normalisation', () => {
    const d = new CardDraft(parseCardParts('Title\n\n\nnotes\n'));
    expect(d.isDirty()).toBe(false);
  });

  it('keeps all edits when title, notes and checklist change in sequence', () => {
    const d = make();
    d.setTitle('New title');
    d.setNotes('new notes');
    d.updateChecklist((list) => [...list, { checked: false, checkChar: ' ', text: 'three' }]);
    const out = d.serialize();
    expect(out).toContain('New title');
    expect(out).toContain('new notes');
    expect(out).toContain('- [ ] three');
    expect(out).toContain('- [x] two');
    expect(d.isDirty()).toBe(true);
  });

  it('becomes clean again when an edit is reverted', () => {
    const d = make();
    d.setTitle('x');
    d.setTitle('Title');
    expect(d.isDirty()).toBe(false);
  });

  it('does not mutate the parts it was given', () => {
    const parts = parseCardParts(raw);
    const d = new CardDraft(parts);
    d.updateChecklist((list) => list.map((e) => ({ ...e, text: 'z' })));
    expect(serializeCardParts(parts)).toBe(raw);
  });

  it('notifies subscribers on every change until unsubscribed', () => {
    const d = make();
    const fn = vi.fn();
    const off = d.subscribe(fn);
    d.setTitle('a');
    d.setNotes('b');
    d.setChecklist([]);
    expect(fn).toHaveBeenCalledTimes(3);
    off();
    d.setTitle('c');
    expect(fn).toHaveBeenCalledTimes(3);
  });
});
