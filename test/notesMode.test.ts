import { beforeEach, describe, expect, it } from 'vitest';

import {
  getLastChosenMode,
  initialNotesMode,
  rememberMode,
  resetRememberedMode,
  shouldEnterEditOnClick,
  toggleNotesMode,
} from '../src/components/Item/notesMode';

describe('initialNotesMode', () => {
  it('opens empty notes in edit', () => {
    expect(initialNotesMode({ notes: '', isNew: false })).toBe('edit');
    expect(initialNotesMode({ notes: '  \n', isNew: false, lastChosen: 'preview' })).toBe('edit');
  });

  it('opens a new card in edit even if it has notes', () => {
    expect(initialNotesMode({ notes: 'x', isNew: true, lastChosen: 'preview' })).toBe('edit');
  });

  it('defaults to preview when notes exist', () => {
    expect(initialNotesMode({ notes: 'hello', isNew: false })).toBe('preview');
    expect(initialNotesMode({ notes: 'hello', isNew: false, lastChosen: null })).toBe('preview');
  });

  it('honours the last chosen mode when notes exist', () => {
    expect(initialNotesMode({ notes: 'hello', isNew: false, lastChosen: 'edit' })).toBe('edit');
    expect(initialNotesMode({ notes: 'hello', isNew: false, lastChosen: 'preview' })).toBe(
      'preview'
    );
  });
});

describe('toggleNotesMode', () => {
  it('flips between modes', () => {
    expect(toggleNotesMode('edit')).toBe('preview');
    expect(toggleNotesMode('preview')).toBe('edit');
  });
});

describe('session memory', () => {
  beforeEach(resetRememberedMode);

  it('starts empty and remembers the last choice', () => {
    expect(getLastChosenMode()).toBeNull();
    rememberMode('edit');
    expect(getLastChosenMode()).toBe('edit');
    rememberMode('preview');
    expect(getLastChosenMode()).toBe('preview');
  });
});

describe('shouldEnterEditOnClick', () => {
  const el = (interactive: boolean) => ({ closest: () => (interactive ? {} : null) });

  it('enters edit on plain text', () => {
    expect(shouldEnterEditOnClick(el(false), false)).toBe(true);
    expect(shouldEnterEditOnClick(null, false)).toBe(true);
  });

  it('stays in preview for links, checkboxes and embeds', () => {
    expect(shouldEnterEditOnClick(el(true), false)).toBe(false);
  });

  it('stays in preview while the user is selecting text', () => {
    expect(shouldEnterEditOnClick(el(false), true)).toBe(false);
  });
});
