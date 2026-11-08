export type CardClickAction = 'popup' | 'inline';

/** Unset (null/undefined) or unknown values behave like the default, 'popup'. */
export function normalizeCardClickAction(value: unknown): CardClickAction {
  return value === 'inline' ? 'inline' : 'popup';
}

/**
 * Selector for elements inside a card that handle their own clicks (links,
 * tags, dates, checkboxes, buttons). `cls` maps a short class name to the
 * plugin's full class name (the `c` helper).
 */
export function getIgnoredClickSelector(cls: (name: string) => string): string {
  return [
    'a',
    'button',
    'input',
    '.task-list-item-checkbox',
    `.${cls('item-metadata-date')}`,
    `.${cls('item-metadata-time')}`,
    `.${cls('item-postfix-button-wrapper')}`,
  ].join(', ');
}

export const DRAG_DISTANCE_THRESHOLD = 5;

export interface CardClickInput {
  mode: unknown;
  isStatic?: boolean;
  isEditing: boolean;
  /** `target.closest(selector)`, already bound to the click target. */
  closest: (selector: string) => unknown;
  ignoredSelector: string;
  /** Pointer position on pointerdown, if any. */
  start: { x: number; y: number } | null;
  /** Pointer position on click. */
  end: { x: number; y: number };
  /** Text currently selected in the window the click happened in. */
  selection: string | null | undefined;
}

/** Decides whether a click on a card should open the card popup. */
export function shouldOpenCardFromClick(input: CardClickInput): boolean {
  if (normalizeCardClickAction(input.mode) !== 'popup') return false;
  if (input.isStatic || input.isEditing) return false;
  if (input.closest(input.ignoredSelector)) return false;

  const { start, end } = input;
  if (start && Math.hypot(end.x - start.x, end.y - start.y) > DRAG_DISTANCE_THRESHOLD) {
    return false;
  }

  if (input.selection) return false;
  return true;
}
