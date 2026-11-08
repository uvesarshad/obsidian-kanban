import { App, Modal } from 'obsidian';
import { t } from 'src/lang/helpers';

import { c } from '../helpers';

/**
 * - `mine`:   write the popup's version over the card.
 * - `theirs`: leave the card as it is now on the board, drop the popup's edits.
 * - `copy`:   like `theirs`, but the popup's text goes to the clipboard first.
 * - `cancel`: dismissed (Escape, close button, backdrop); go back to editing.
 */
export type ConflictChoice = 'mine' | 'theirs' | 'copy' | 'cancel';

/**
 * Asked when a card changed elsewhere (sync, another pane, an external edit)
 * while the popup had unsaved edits to it. Stacks on top of the card popup,
 * which stays open (draft intact) until a choice is made.
 */
export class ConflictModal extends Modal {
  private choice: ConflictChoice = 'cancel';
  private reported = false;

  constructor(
    app: App,
    private onChoose: (choice: ConflictChoice) => void
  ) {
    super(app);
  }

  onOpen() {
    this.modalEl.addClass(c('conflict-modal'));
    this.titleEl.setText(t('This card changed while you were editing it.' as any));
    this.contentEl.createEl('p', {
      text: t('Choose which version to keep.' as any),
    });

    const buttons = this.contentEl.createDiv(c('conflict-modal-buttons'));
    const add = (label: string, choice: ConflictChoice, cls?: string) => {
      const button = buttons.createEl('button', { text: label, cls });
      button.addEventListener('click', () => {
        this.choice = choice;
        this.close();
      });
    };

    add(t('Copy mine to clipboard' as any), 'copy');
    add(t('Keep the other version' as any), 'theirs');
    // Deliberately no auto-focus: the Enter/Mod+Enter that closed the popup
    // must not be able to pick an answer by key repeat.
    add(t('Keep my version' as any), 'mine', 'mod-cta');
  }

  onClose() {
    this.contentEl.empty();
    if (this.reported) return;
    this.reported = true;
    this.onChoose(this.choice);
  }
}
