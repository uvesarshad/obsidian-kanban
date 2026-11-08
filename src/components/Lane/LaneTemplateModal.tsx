import { App, Modal } from 'obsidian';
import { t } from 'src/lang/helpers';

import { c } from '../helpers';

// New strings fall back to English until the locale files carry the key.
const tr = (text: string): string => (t(text as any) as string) || text;

/**
 * Small modal to edit the card template of one lane. Save calls `onSave` with
 * the text (empty text means "clear"); Clear calls `onSave('')`.
 */
export class LaneTemplateModal extends Modal {
  constructor(
    app: App,
    private laneTitle: string,
    private initial: string,
    private onSave: (template: string) => void
  ) {
    super(app);
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    this.modalEl.addClass(c('lane-template-modal'));

    this.titleEl.setText(tr('Card template…'));

    contentEl.createEl('p', {
      cls: c('lane-template-help'),
      text: tr('Lines after the first title line: notes and `- [ ]` checklist items'),
    });

    const textarea = contentEl.createEl('textarea', {
      cls: c('lane-template-input'),
      attr: { rows: '8', 'aria-label': this.laneTitle },
    });
    textarea.value = this.initial;
    textarea.placeholder = '- [ ] Definition of done';

    const buttons = contentEl.createDiv({ cls: c('lane-template-buttons') });

    const save = buttons.createEl('button', { cls: 'mod-cta', text: tr('Save') });
    save.onclick = () => {
      this.onSave(textarea.value);
      this.close();
    };

    const clear = buttons.createEl('button', { text: tr('Clear') });
    clear.onclick = () => {
      this.onSave('');
      this.close();
    };

    window.setTimeout(() => textarea.focus(), 0);
  }

  onClose() {
    this.contentEl.empty();
  }
}
