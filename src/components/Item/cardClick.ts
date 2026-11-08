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

/**
 * Decides what a single click on a card does. In 'popup' mode (the default) a
 * click starts editing the card's name; in 'inline' mode it does nothing.
 */
export function decideCardClick(input: CardClickInput): 'edit' | 'ignore' {
  if (normalizeCardClickAction(input.mode) !== 'popup') return 'ignore';
  if (input.isStatic || input.isEditing) return 'ignore';
  if (input.closest(input.ignoredSelector)) return 'ignore';

  const { start, end } = input;
  if (start && Math.hypot(end.x - start.x, end.y - start.y) > DRAG_DISTANCE_THRESHOLD) {
    return 'ignore';
  }

  if (input.selection) return 'ignore';
  return 'edit';
}

/**
 * The second click of a double-click arrives within the system double-click
 * interval of the click that started the edit. Generous, because the first
 * click re-renders the card into an editor in between.
 */
export const DOUBLE_CLICK_WINDOW_MS = 600;

export interface CardDblClickInput {
  mode: unknown;
  isStatic?: boolean;
  isEditing: boolean;
  /** `target.closest(selector)`, already bound to the click target. */
  closest: (selector: string) => unknown;
  ignoredSelector: string;
  /**
   * Time since the single click that started the current inline edit, or null
   * if the edit was not started by a click (menu, new card) or none is running.
   */
  msSinceClickEdit: number | null;
}

/**
 * Decides what a double-click does. 'popup' mode: open the popup (cancelling
 * the name edit that the first click started). 'inline' mode: edit the whole
 * card inline.
 */
export function decideCardDblClick(input: CardDblClickInput): 'popup' | 'inline-edit' | 'ignore' {
  if (input.isStatic) return 'ignore';

  if (normalizeCardClickAction(input.mode) === 'inline') {
    return input.isEditing ? 'ignore' : 'inline-edit';
  }

  if (input.closest(input.ignoredSelector)) return 'ignore';

  // Already editing, and not because of the click this double-click began with:
  // the user is double-clicking a word inside the editor.
  if (
    input.isEditing &&
    !(input.msSinceClickEdit !== null && input.msSinceClickEdit <= DOUBLE_CLICK_WINDOW_MS)
  ) {
    return 'ignore';
  }

  return 'popup';
}

/**
 * Floating UI that belongs to the editor (link and date suggestions, pickers,
 * the mobile toolbar, menus, dialogs). Clicking these must not end the edit.
 */
export function getEditPopupSelector(cls: (name: string) => string): string {
  return [
    `.${cls('ignore-click-outside')}`,
    '.mobile-toolbar',
    '.suggestion-container',
    '.menu',
    '.modal-container',
  ].join(', ');
}

/** Whether pressing on `target` should finish the edit running inside `card`. */
export function isClickOutsideCard(
  target: Pick<Element, 'closest'> | null,
  card: { contains: (node: any) => boolean },
  popupSelector: string
): boolean {
  if (!target || typeof target.closest !== 'function') return false;
  if (card.contains(target)) return false;
  return !target.closest(popupSelector);
}
