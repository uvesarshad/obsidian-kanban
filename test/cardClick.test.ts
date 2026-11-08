import { describe, expect, it } from 'vitest';

import {
  CardClickInput,
  CardDblClickInput,
  DOUBLE_CLICK_WINDOW_MS,
  decideCardClick,
  decideCardDblClick,
  getEditPopupSelector,
  getIgnoredClickSelector,
  isClickOutsideCard,
  normalizeCardClickAction,
} from '../src/components/Item/cardClick';

const cls = (n: string) => `kanban-plugin__${n}`;
const selector = getIgnoredClickSelector(cls);

// Fake target: `closest` hits when the selector contains one of `inside`.
function target(inside: string[] = []) {
  return (sel: string) => (inside.some((s) => sel.includes(s)) ? {} : null);
}

function input(over: Partial<CardClickInput> = {}): CardClickInput {
  return {
    mode: 'popup',
    isStatic: false,
    isEditing: false,
    closest: target(),
    ignoredSelector: selector,
    start: { x: 10, y: 10 },
    end: { x: 10, y: 10 },
    selection: '',
    ...over,
  };
}

describe('getIgnoredClickSelector', () => {
  it('covers links, buttons, checkboxes, tags, dates, times and menu buttons', () => {
    for (const part of [
      'a',
      'button',
      'input',
      '.task-list-item-checkbox',
      '.kanban-plugin__item-metadata-date',
      '.kanban-plugin__item-metadata-time',
      '.kanban-plugin__item-postfix-button-wrapper',
    ]) {
      expect(selector.split(', ')).toContain(part);
    }
  });
});

describe('normalizeCardClickAction', () => {
  it('defaults null, undefined and unknown values to popup', () => {
    expect(normalizeCardClickAction(null)).toBe('popup');
    expect(normalizeCardClickAction(undefined)).toBe('popup');
    expect(normalizeCardClickAction('bogus')).toBe('popup');
    expect(normalizeCardClickAction('popup')).toBe('popup');
    expect(normalizeCardClickAction('inline')).toBe('inline');
  });
});

describe('decideCardClick', () => {
  it('edits the name on a plain click in popup mode', () => {
    expect(decideCardClick(input())).toBe('edit');
  });

  it('treats unset mode as popup', () => {
    expect(decideCardClick(input({ mode: null }))).toBe('edit');
    expect(decideCardClick(input({ mode: undefined }))).toBe('edit');
  });

  it('does nothing in inline mode', () => {
    expect(decideCardClick(input({ mode: 'inline' }))).toBe('ignore');
  });

  it.each([
    ['link', ['a']],
    ['tag (anchor)', ['a']],
    ['date', ['item-metadata-date']],
    ['time', ['item-metadata-time']],
    ['checkbox', ['task-list-item-checkbox']],
    ['menu button', ['item-postfix-button-wrapper']],
    ['button', ['button']],
  ])('ignores clicks on a %s', (_name, inside) => {
    expect(decideCardClick(input({ closest: target(inside) }))).toBe('ignore');
  });

  it('ignores clicks while editing', () => {
    expect(decideCardClick(input({ isEditing: true }))).toBe('ignore');
  });

  it('ignores clicks on static cards', () => {
    expect(decideCardClick(input({ isStatic: true }))).toBe('ignore');
  });

  it('ignores a drag over 5px but allows small jitter', () => {
    expect(decideCardClick(input({ end: { x: 17, y: 10 } }))).toBe('ignore');
    expect(decideCardClick(input({ end: { x: 13, y: 12 } }))).toBe('edit');
    expect(decideCardClick(input({ end: { x: 15, y: 10 } }))).toBe('edit'); // exactly 5
  });

  it('edits when there was no pointerdown recorded', () => {
    expect(decideCardClick(input({ start: null }))).toBe('edit');
  });

  it('ignores clicks that finish a text selection', () => {
    expect(decideCardClick(input({ selection: 'some text' }))).toBe('ignore');
    expect(decideCardClick(input({ selection: null }))).toBe('edit');
    expect(decideCardClick(input({ selection: undefined }))).toBe('edit');
  });
});

describe('decideCardDblClick', () => {
  const dbl = (over: Partial<CardDblClickInput> = {}): CardDblClickInput => ({
    mode: 'popup',
    isStatic: false,
    isEditing: false,
    closest: target(),
    ignoredSelector: selector,
    msSinceClickEdit: null,
    ...over,
  });

  it('opens the popup in popup mode (also for unset or unknown mode)', () => {
    expect(decideCardDblClick(dbl())).toBe('popup');
    expect(decideCardDblClick(dbl({ mode: null }))).toBe('popup');
    expect(decideCardDblClick(dbl({ mode: 'bogus' }))).toBe('popup');
  });

  it('opens the popup over the edit the first click started', () => {
    expect(decideCardDblClick(dbl({ isEditing: true, msSinceClickEdit: 120 }))).toBe('popup');
    expect(
      decideCardDblClick(dbl({ isEditing: true, msSinceClickEdit: DOUBLE_CLICK_WINDOW_MS }))
    ).toBe('popup');
  });

  it('leaves a longer-running edit alone (double-click selects a word)', () => {
    expect(
      decideCardDblClick(dbl({ isEditing: true, msSinceClickEdit: DOUBLE_CLICK_WINDOW_MS + 1 }))
    ).toBe('ignore');
    expect(decideCardDblClick(dbl({ isEditing: true, msSinceClickEdit: null }))).toBe('ignore');
  });

  it('ignores double-clicks on links, tags, dates, checkboxes and buttons', () => {
    for (const inside of [['a'], ['item-metadata-date'], ['task-list-item-checkbox'], ['button']]) {
      expect(decideCardDblClick(dbl({ closest: target(inside) }))).toBe('ignore');
    }
  });

  it('ignores static cards in every mode', () => {
    expect(decideCardDblClick(dbl({ isStatic: true }))).toBe('ignore');
    expect(decideCardDblClick(dbl({ isStatic: true, mode: 'inline' }))).toBe('ignore');
  });

  it('edits the whole card inline in inline mode', () => {
    expect(decideCardDblClick(dbl({ mode: 'inline' }))).toBe('inline-edit');
    expect(decideCardDblClick(dbl({ mode: 'inline', closest: target(['a']) }))).toBe('inline-edit');
  });

  it('does not restart an inline edit that is already running', () => {
    expect(decideCardDblClick(dbl({ mode: 'inline', isEditing: true }))).toBe('ignore');
  });
});

describe('isClickOutsideCard', () => {
  const selector = getEditPopupSelector((name) => `kb-${name}`);
  const card = { contains: (node: unknown) => node === inside };
  const inside = { closest: () => null as Element | null };
  const outside = { closest: () => null as Element | null };
  const inPopup = { closest: () => ({}) as Element };

  it('finishes the edit for a press elsewhere', () => {
    expect(isClickOutsideCard(outside, card, selector)).toBe(true);
  });

  it('keeps editing for a press inside the card', () => {
    expect(isClickOutsideCard(inside, card, selector)).toBe(false);
  });

  it("keeps editing for a press in the editor's own pop-ups", () => {
    expect(isClickOutsideCard(inPopup, card, selector)).toBe(false);
  });

  it('ignores presses with no element target', () => {
    expect(isClickOutsideCard(null, card, selector)).toBe(false);
  });

  it('covers suggestions, pickers, menus and dialogs', () => {
    for (const part of [
      '.kb-ignore-click-outside',
      '.suggestion-container',
      '.menu',
      '.modal-container',
    ]) {
      expect(selector).toContain(part);
    }
  });
});
