/** Pure decision logic for the popup's notes Edit/Preview toggle. */

export type NotesMode = 'edit' | 'preview';

/** Last mode the user chose in this session (module-level, never persisted). */
let lastChosenMode: NotesMode | null = null;

export function getLastChosenMode(): NotesMode | null {
  return lastChosenMode;
}

export function rememberMode(mode: NotesMode) {
  lastChosenMode = mode;
}

/** Forget the session choice (used by tests). */
export function resetRememberedMode() {
  lastChosenMode = null;
}

interface InitialModeInput {
  notes: string;
  isNew: boolean;
  lastChosen?: NotesMode | null;
}

/**
 * Empty notes or a new card always open in edit (there is nothing to read).
 * Otherwise honour the user's last choice, defaulting to preview so reading
 * is fast and links/embeds are clickable.
 */
export function initialNotesMode({ notes, isNew, lastChosen }: InitialModeInput): NotesMode {
  if (isNew || notes.trim() === '') return 'edit';
  return lastChosen ?? 'preview';
}

export function toggleNotesMode(mode: NotesMode): NotesMode {
  return mode === 'edit' ? 'preview' : 'edit';
}

const INTERACTIVE_SELECTOR =
  'a, button, input, textarea, select, summary, .internal-link, .external-link, .tag, .task-list-item-checkbox, .markdown-embed, .internal-embed, .copy-code-button';

/** Minimal shape so this stays testable without a DOM. */
export interface ClickTargetLike {
  closest?: (selector: string) => unknown;
}

/**
 * A click on the preview body should switch to edit, unless the user clicked
 * something interactive or is selecting text.
 */
export function shouldEnterEditOnClick(target: ClickTargetLike | null, hasSelection: boolean) {
  if (hasSelection) return false;
  if (target && typeof target.closest === 'function' && target.closest(INTERACTIVE_SELECTOR)) {
    return false;
  }
  return true;
}
