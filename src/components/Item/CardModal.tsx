import { App, Modal, Notice, Platform } from 'obsidian';
import { render } from 'preact/compat';
import { Path } from 'src/dnd/types';
import { t } from 'src/lang/helpers';

import { KanbanContext, KanbanContextProps } from '../context';
import { c } from '../helpers';
import { Item } from '../types';
import { CardPopup } from './CardPopup';
import { ConflictChoice, ConflictModal } from './ConflictModal';
import { CardDraft } from './cardDraft';
import { CardLocation, findItem, getSiblings } from './cardLookup';
import { parseCardParts } from './cardParts';
import { decideSave } from './saveDecision';

type Shortcut = 'save' | 'prev' | 'next';

/**
 * - `open`:    editing.
 * - `busy`:    waiting for the conflict prompt; further close/navigate is ignored.
 * - `closing`: the draft has been dealt with; the real close may run.
 * - `closed`:  done.
 */
type Phase = 'open' | 'busy' | 'closing' | 'closed';

// New strings; `as any` until they are added to the locale files.
const removedMessage = () =>
  t(
    'This card was removed while the popup was open. Your text was copied to the clipboard.' as any
  );
const changedMessage = () => t('This card changed while you were editing it.' as any);
const copiedMessage = () => t('Your text was copied to the clipboard.' as any);

function copyText(text: string): Promise<boolean> {
  try {
    return navigator.clipboard.writeText(text).then(
      () => true,
      () => false
    );
  } catch {
    return Promise.resolve(false);
  }
}

function isTextEditing(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  if (!el || typeof el.closest !== 'function') return false;
  return (
    el.isContentEditable ||
    el.tagName === 'TEXTAREA' ||
    (el.tagName === 'INPUT' && (el as HTMLInputElement).type === 'text') ||
    !!el.closest('.cm-editor')
  );
}

/**
 * The card popup. It edits one card at a time and can step to the previous or
 * next card of the same lane.
 *
 * Saving never trusts the item or path the popup was opened with: the board
 * may have changed underneath (sync, another pane, archiving). Every save looks
 * the card up by id in the current board and decides via `decideSave`:
 * unchanged → skip; edited and still the same → save to its current position;
 * edited elsewhere too → ask (ConflictModal); gone → copy the text to the
 * clipboard and say so, never write.
 *
 * Every way of closing (Done, Mod+Enter, Escape, close button, backdrop) goes
 * through `close()`, which resolves the draft first and only then closes; a
 * dismissed conflict prompt leaves the popup open with the draft intact.
 */
export class CardModal extends Modal {
  private draft: CardDraft;
  /** The card's raw text when it was loaded into the popup. */
  private originalRaw: string;
  private phase: Phase = 'open';
  /** Events already acted on (the scope and the capture listener can both see one). */
  private handledKeys = new WeakSet<KeyboardEvent>();

  constructor(
    app: App,
    private ctx: KanbanContextProps,
    private item: Item,
    // Kept for the frozen constructor signature; saves re-resolve the path by id.
    private path: Path
  ) {
    super(app);
    this.load(item, path);
  }

  private load(item: Item, path: Path) {
    this.item = item;
    this.path = path;
    this.originalRaw = item.data.titleRaw;
    this.draft = new CardDraft(parseCardParts(item.data.titleRaw));
  }

  onOpen() {
    this.modalEl.addClass(c('card-modal'));

    // Two layers on purpose. The scope entries stop Obsidian from running a
    // global hotkey bound to the same keys (e.g. Mod+Enter "toggle checkbox",
    // which would act on the popup's notes editor). The capture listener runs
    // before CodeMirror sees the key, so Mod+Enter in the notes closes instead
    // of inserting a line break. `handledKeys` makes sure only one acts.
    const viaScope = (evt: KeyboardEvent) => (this.handleShortcut(evt) ? false : undefined);
    this.scope.register(['Mod'], 'Enter', viaScope);
    this.scope.register(['Alt'], 'ArrowLeft', viaScope);
    this.scope.register(['Alt'], 'ArrowRight', viaScope);
    this.modalEl.addEventListener('keydown', this.onKeyDownCapture, true);

    this.renderPopup();
  }

  onClose() {
    this.modalEl.removeEventListener('keydown', this.onKeyDownCapture, true);
    // Defensive: if something closed the modal without going through close(),
    // resolve the draft without prompting rather than dropping it.
    if (this.phase !== 'closing') this.resolveWithoutPrompt();
    this.phase = 'closed';

    render(null, this.contentEl);
    this.contentEl.empty();
  }

  close() {
    if (this.phase === 'closed') return;
    if (this.phase === 'closing') return super.close();
    if (this.phase === 'busy') return;

    this.resolveDraft((proceed, removed) => {
      if (proceed || removed) this.finishClose();
    });
  }

  private finishClose() {
    this.phase = 'closing';
    super.close();
  }

  // ---- Navigation ---------------------------------------------------------

  private navigate(dir: -1 | 1) {
    if (this.phase !== 'open') return;

    const before = getSiblings(this.ctx.stateManager.state, this.item.id);
    if (!before || !(dir < 0 ? before.prev : before.next)) return;

    this.resolveDraft((proceed, removed) => {
      if (removed) return this.finishClose();
      if (!proceed) return;

      // Re-read the board: saving, or an external change during the prompt,
      // may have moved things.
      const board = this.ctx.stateManager.state;
      const after = getSiblings(board, this.item.id);
      const target = after && (dir < 0 ? after.prev : after.next);
      const next = findItem(board, target ? target.id : this.item.id);

      if (!next) return this.finishClose();
      // Without a target we stay on this card, re-seeded from the board so
      // what was just saved is the new baseline.
      this.load(next.item, next.path);
      this.renderPopup();
    });
  }

  // ---- Saving -------------------------------------------------------------

  /**
   * Deal with the draft, then call `done(proceed, removed)`:
   * `proceed` = the draft is resolved and the popup may move on;
   * `removed` = the card no longer exists (text was handed to the clipboard).
   * May call back synchronously, or later after the conflict prompt.
   */
  private resolveDraft(done: (proceed: boolean, removed: boolean) => void) {
    const found = this.findCurrent();
    const decision = decideSave({
      draftDirty: this.draft.isDirty(),
      originalRaw: this.originalRaw,
      currentRaw: found?.item.data.titleRaw,
      cardExists: !!found,
    });

    switch (decision) {
      case 'skip':
        return done(true, !found);
      case 'save':
        this.write(found);
        return done(true, false);
      case 'orphan':
        this.handOver(removedMessage());
        return done(false, true);
      case 'conflict':
        this.phase = 'busy';
        new ConflictModal(this.app, (choice: ConflictChoice) => {
          // The popup was force-closed meanwhile; onClose already handled the draft.
          if (this.phase === 'closed') return;
          this.phase = 'open';
          this.applyConflictChoice(choice, done);
        }).open();
    }
  }

  private applyConflictChoice(
    choice: ConflictChoice,
    done: (proceed: boolean, removed: boolean) => void
  ) {
    if (choice === 'cancel') return done(false, false);

    if (choice === 'copy') {
      this.handOver(copiedMessage());
      return done(true, false);
    }

    if (choice === 'theirs') return done(true, false);

    // 'mine': look again, the board may have changed while the prompt was up.
    const fresh = this.findCurrent();
    if (!fresh) {
      this.handOver(removedMessage());
      return done(false, true);
    }
    this.write(fresh);
    done(true, false);
  }

  /** Close-time fallback with no prompt: a conflict keeps the board's version and hands ours over. */
  private resolveWithoutPrompt() {
    const found = this.findCurrent();
    const decision = decideSave({
      draftDirty: this.draft.isDirty(),
      originalRaw: this.originalRaw,
      currentRaw: found?.item.data.titleRaw,
      cardExists: !!found,
    });

    if (decision === 'save') this.write(found);
    else if (decision === 'orphan') this.handOver(removedMessage());
    else if (decision === 'conflict') this.handOver(`${changedMessage()} ${copiedMessage()}`);
  }

  private findCurrent(): CardLocation | null {
    return findItem(this.ctx.stateManager.state, this.item.id);
  }

  /** Write the draft over the card as it is *now* (current item, current path). */
  private write(current: CardLocation) {
    const { stateManager, boardModifiers } = this.ctx;
    boardModifiers.updateItem(
      current.path,
      stateManager.updateItemContent(current.item, this.draft.serialize())
    );
  }

  /** Put the draft on the clipboard and tell the user; if copying fails, show the text itself. */
  private handOver(message: string) {
    const text = this.draft.serialize();
    copyText(text).then((ok) => {
      if (ok) {
        new Notice(message, 10000);
      } else {
        console.error('Kanban: could not copy card text to the clipboard:\n' + text);
        new Notice(`${t('Could not copy to the clipboard. Your text:' as any)}\n\n${text}`, 0);
      }
    });
  }

  // ---- Keyboard -----------------------------------------------------------

  private onKeyDownCapture = (evt: KeyboardEvent) => {
    this.handleShortcut(evt);
  };

  private shortcutFor(evt: KeyboardEvent): Shortcut | null {
    if (evt.isComposing) return null;
    const mod = Platform.isMacOS ? evt.metaKey : evt.ctrlKey;

    if (evt.key === 'Enter' && mod && !evt.shiftKey && !evt.altKey) return 'save';

    if (
      (evt.key === 'ArrowLeft' || evt.key === 'ArrowRight') &&
      evt.altKey &&
      !evt.metaKey &&
      !evt.ctrlKey &&
      !evt.shiftKey
    ) {
      // On macOS Option+Arrow moves by word in text; leave it to the field.
      if (Platform.isMacOS && isTextEditing(evt.target)) return null;
      return evt.key === 'ArrowLeft' ? 'prev' : 'next';
    }

    return null;
  }

  /** Returns true if the event is a popup shortcut (and was consumed). */
  private handleShortcut(evt: KeyboardEvent): boolean {
    const action = this.shortcutFor(evt);
    if (!action) return false;

    evt.preventDefault();
    evt.stopPropagation();
    if (this.handledKeys.has(evt)) return true;
    this.handledKeys.add(evt);

    if (action === 'save') this.close();
    else this.navigate(action === 'prev' ? -1 : 1);
    return true;
  }

  // ---- Rendering ----------------------------------------------------------

  private renderPopup() {
    render(
      <KanbanContext.Provider value={this.ctx}>
        <CardPopup
          draft={this.draft}
          itemId={this.item.id}
          onPrev={() => this.navigate(-1)}
          onNext={() => this.navigate(1)}
          onDone={() => this.close()}
        />
      </KanbanContext.Provider>,
      this.contentEl
    );
  }
}
