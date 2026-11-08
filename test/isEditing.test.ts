import { describe, expect, it } from 'vitest';

import { EditingState, isEditing } from '../src/components/types';

describe('isEditing', () => {
  it('is true only for click coordinates', () => {
    expect(isEditing({ x: 1, y: 2 })).toBe(true);
    expect(isEditing(EditingState.cancel)).toBe(false);
    expect(isEditing(EditingState.complete)).toBe(false);
    expect(isEditing(null)).toBe(false);
  });

  // The card popup's editors pass no edit state. Treating that as "editing"
  // made the editor look up a caret position from nothing and crash the popup.
  it('is false when an editor passes no state at all', () => {
    expect(isEditing(undefined)).toBe(false);
  });
});
