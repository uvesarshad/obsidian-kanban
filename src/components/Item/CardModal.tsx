import { App, Modal } from 'obsidian';
import { render } from 'preact/compat';
import { Path } from 'src/dnd/types';

import { KanbanContext, KanbanContextProps } from '../context';
import { c } from '../helpers';
import { Item } from '../types';
import { CardPopup } from './CardPopup';
import { CardDraft } from './cardDraft';
import { parseCardParts } from './cardParts';

export class CardModal extends Modal {
  private draft: CardDraft;

  constructor(
    app: App,
    private ctx: KanbanContextProps,
    private item: Item,
    private path: Path
  ) {
    super(app);
    this.draft = new CardDraft(parseCardParts(item.data.titleRaw));
  }

  onOpen() {
    this.modalEl.addClass(c('card-modal'));

    render(
      <KanbanContext.Provider value={this.ctx}>
        <CardPopup draft={this.draft} onDone={() => this.close()} />
      </KanbanContext.Provider>,
      this.contentEl
    );
  }

  onClose() {
    // Unmount first so the notes editor is torn down before we save.
    render(null, this.contentEl);
    this.contentEl.empty();

    if (!this.draft.isDirty()) return;

    const { stateManager, boardModifiers } = this.ctx;
    boardModifiers.updateItem(
      this.path,
      stateManager.updateItemContent(this.item, this.draft.serialize())
    );
  }
}
