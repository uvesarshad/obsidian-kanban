import { describe, expect, it } from 'vitest';

import { SaveDecision, decideSave } from '../src/components/Item/saveDecision';

describe('decideSave', () => {
  // Every combination of the three inputs that matter.
  const cases: Array<[boolean, boolean, boolean, SaveDecision]> = [
    // draftDirty, cardExists, changedElsewhere → decision
    [false, true, false, 'skip'],
    [false, true, true, 'skip'],
    [false, false, false, 'skip'],
    [false, false, true, 'skip'],
    [true, false, false, 'orphan'],
    [true, false, true, 'orphan'],
    [true, true, true, 'conflict'],
    [true, true, false, 'save'],
  ];

  it.each(cases)(
    'dirty=%s exists=%s changed=%s → %s',
    (draftDirty, cardExists, changed, expected) => {
      const originalRaw = 'Title\nnotes';
      const currentRaw = cardExists ? (changed ? 'Title\nother notes' : originalRaw) : null;
      expect(decideSave({ draftDirty, originalRaw, currentRaw, cardExists })).toBe(expected);
    }
  );

  it('treats a missing card as orphaned even if a stale raw string is passed', () => {
    expect(
      decideSave({ draftDirty: true, originalRaw: 'a', currentRaw: 'a', cardExists: false })
    ).toBe('orphan');
  });

  it('counts whitespace-only changes elsewhere as a conflict (compares raw text exactly)', () => {
    expect(
      decideSave({ draftDirty: true, originalRaw: 'a', currentRaw: 'a ', cardExists: true })
    ).toBe('conflict');
  });

  it('counts an existing card with no raw text as changed when the original had text', () => {
    expect(
      decideSave({ draftDirty: true, originalRaw: 'a', currentRaw: undefined, cardExists: true })
    ).toBe('conflict');
  });

  it('saves an edited card whose original text was empty and is still empty', () => {
    expect(
      decideSave({ draftDirty: true, originalRaw: '', currentRaw: '', cardExists: true })
    ).toBe('save');
  });
});
