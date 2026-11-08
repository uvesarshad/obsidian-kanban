import { describe, expect, it } from 'vitest';

import {
  CardClickInput,
  getIgnoredClickSelector,
  normalizeCardClickAction,
  shouldOpenCardFromClick,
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

describe('shouldOpenCardFromClick', () => {
  it('opens on a plain click in popup mode', () => {
    expect(shouldOpenCardFromClick(input())).toBe(true);
  });

  it('treats unset mode as popup', () => {
    expect(shouldOpenCardFromClick(input({ mode: null }))).toBe(true);
    expect(shouldOpenCardFromClick(input({ mode: undefined }))).toBe(true);
  });

  it('does nothing in inline mode', () => {
    expect(shouldOpenCardFromClick(input({ mode: 'inline' }))).toBe(false);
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
    expect(shouldOpenCardFromClick(input({ closest: target(inside) }))).toBe(false);
  });

  it('ignores clicks while editing', () => {
    expect(shouldOpenCardFromClick(input({ isEditing: true }))).toBe(false);
  });

  it('ignores clicks on static cards', () => {
    expect(shouldOpenCardFromClick(input({ isStatic: true }))).toBe(false);
  });

  it('ignores a drag over 5px but allows small jitter', () => {
    expect(shouldOpenCardFromClick(input({ end: { x: 17, y: 10 } }))).toBe(false);
    expect(shouldOpenCardFromClick(input({ end: { x: 13, y: 12 } }))).toBe(true);
    expect(shouldOpenCardFromClick(input({ end: { x: 15, y: 10 } }))).toBe(true); // exactly 5
  });

  it('opens when there was no pointerdown recorded', () => {
    expect(shouldOpenCardFromClick(input({ start: null }))).toBe(true);
  });

  it('ignores clicks that finish a text selection', () => {
    expect(shouldOpenCardFromClick(input({ selection: 'some text' }))).toBe(false);
    expect(shouldOpenCardFromClick(input({ selection: null }))).toBe(true);
    expect(shouldOpenCardFromClick(input({ selection: undefined }))).toBe(true);
  });
});
