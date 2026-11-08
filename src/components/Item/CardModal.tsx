import { App, Modal } from 'obsidian';
import { render } from 'preact/compat';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { Path } from 'src/dnd/types';
import { t } from 'src/lang/helpers';
import { getTaskStatusDone } from 'src/parsers/helpers/inlineMetadata';

import { MarkdownEditor } from '../Editor/MarkdownEditor';
import { Icon } from '../Icon/Icon';
import { KanbanContext, KanbanContextProps } from '../context';
import { c } from '../helpers';
import { Item } from '../types';
import {
  CardParts,
  ChecklistEntry,
  checklistProgress,
  parseCardParts,
  serializeCardParts,
} from './cardParts';

interface CardPopupProps {
  initial: CardParts;
  onChange: (parts: CardParts) => void;
  onDone: () => void;
}

function CardPopup({ initial, onChange, onDone }: CardPopupProps) {
  const [title, setTitle] = useState(initial.title);
  const [checklist, setChecklist] = useState<ChecklistEntry[]>(initial.checklist);
  const notesRef = useRef(initial.notes);
  const pendingFocus = useRef<number | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  // The notes editor is created once and keeps the first callback it was given,
  // so it must read the current title/checklist through a ref, not a closure.
  const live = useRef({ title, checklist });
  live.current = { title, checklist };

  // Keep the modal's "latest values" in sync so closing it always saves.
  useEffect(() => {
    onChange({ title, notes: notesRef.current, checklist });
  }, [title, checklist]);

  useEffect(() => {
    // Open ready to type, but don't pop the keyboard on a card that has a title.
    if (!initial.title) titleRef.current?.focus();
  }, []);

  useEffect(() => {
    if (pendingFocus.current === null) return;
    const inputs = listRef.current?.querySelectorAll<HTMLInputElement>('input[type="text"]');
    inputs?.[pendingFocus.current]?.focus();
    pendingFocus.current = null;
  }, [checklist]);

  const updateEntry = useCallback((index: number, patch: Partial<ChecklistEntry>) => {
    setChecklist((list) => list.map((entry, i) => (i === index ? { ...entry, ...patch } : entry)));
  }, []);

  const insertEntry = useCallback((index: number) => {
    pendingFocus.current = index;
    setChecklist((list) => {
      const next = list.slice();
      next.splice(index, 0, { checked: false, checkChar: ' ', text: '' });
      return next;
    });
  }, []);

  const removeEntry = useCallback((index: number) => {
    pendingFocus.current = Math.max(0, index - 1);
    setChecklist((list) => list.filter((_, i) => i !== index));
  }, []);

  const { done, total } = checklistProgress(checklist);

  return (
    <div className={c('card-popup')}>
      <input
        ref={titleRef}
        type="text"
        className={c('card-popup-title')}
        value={title}
        placeholder={t('Card title')}
        onInput={(e) => setTitle((e.target as HTMLInputElement).value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            (e.target as HTMLElement)
              .closest(`.${c('card-popup')}`)
              ?.querySelector<HTMLElement>('.cm-content')
              ?.focus();
          }
        }}
      />

      <div className={c('card-popup-section-header')}>{t('Notes')}</div>
      <MarkdownEditor
        className={c('card-popup-notes')}
        placeholder={t('Add notes...')}
        value={initial.notes}
        onEnter={() => false}
        onEscape={() => {}}
        onSubmit={onDone}
        onChange={(update) => {
          if (update.docChanged) {
            notesRef.current = update.state.doc.toString();
            onChange({ ...live.current, notes: notesRef.current });
          }
        }}
      />

      <div className={c('card-popup-section-header')}>
        <span>{t('Checklist')}</span>
        {total > 0 && (
          <span className={c('card-popup-progress')}>
            {done}/{total}
          </span>
        )}
      </div>

      {total > 0 && (
        <div
          className={c('card-popup-progress-bar')}
          style={{ '--progress': `${Math.round((done / total) * 100)}%` } as any}
        />
      )}

      <div ref={listRef} className={c('card-popup-checklist')}>
        {checklist.map((entry, i) => (
          <div key={i} className={c('card-popup-check-row')}>
            <input
              type="checkbox"
              checked={entry.checked}
              onChange={(e) => {
                const checked = (e.target as HTMLInputElement).checked;
                updateEntry(i, {
                  checked,
                  checkChar: checked ? getTaskStatusDone() : ' ',
                });
              }}
            />
            <input
              type="text"
              className={entry.checked ? 'is-done' : ''}
              value={entry.text}
              placeholder={t('Checklist item')}
              onInput={(e) => updateEntry(i, { text: (e.target as HTMLInputElement).value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  insertEntry(i + 1);
                } else if (e.key === 'Backspace' && entry.text === '') {
                  e.preventDefault();
                  removeEntry(i);
                }
              }}
            />
            <a className="clickable-icon" aria-label={t('Delete')} onClick={() => removeEntry(i)}>
              <Icon name="lucide-trash-2" />
            </a>
          </div>
        ))}
      </div>

      <button className={c('card-popup-add')} onClick={() => insertEntry(checklist.length)}>
        <Icon name="lucide-plus" /> {t('Add checklist item')}
      </button>

      <div className={c('card-popup-footer')}>
        <button className="mod-cta" onClick={onDone}>
          {t('Done')}
        </button>
      </div>
    </div>
  );
}

export class CardModal extends Modal {
  private latest: CardParts;
  private original: string;

  constructor(
    app: App,
    private ctx: KanbanContextProps,
    private item: Item,
    private path: Path
  ) {
    super(app);
    this.latest = parseCardParts(item.data.titleRaw);
    // Compare against the normalised form so opening and closing an untouched
    // card never rewrites it.
    this.original = serializeCardParts(this.latest);
  }

  onOpen() {
    this.modalEl.addClass(c('card-modal'));

    render(
      <KanbanContext.Provider value={this.ctx}>
        <CardPopup
          initial={this.latest}
          onChange={(parts) => (this.latest = parts)}
          onDone={() => this.close()}
        />
      </KanbanContext.Provider>,
      this.contentEl
    );
  }

  onClose() {
    // Unmount first so the notes editor is torn down before we save.
    render(null, this.contentEl);
    this.contentEl.empty();

    const next = serializeCardParts(this.latest);
    if (next === this.original) return;

    const { stateManager, boardModifiers } = this.ctx;
    boardModifiers.updateItem(this.path, stateManager.updateItemContent(this.item, next));
  }
}
