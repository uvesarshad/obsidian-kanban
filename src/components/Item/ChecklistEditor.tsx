import { useEffect, useRef } from 'preact/hooks';
import { t } from 'src/lang/helpers';
import { getTaskStatusDone } from 'src/parsers/helpers/inlineMetadata';

import { Icon } from '../Icon/Icon';
import { c } from '../helpers';
import { CardDraft } from './cardDraft';
import { ChecklistEntry, checklistProgress } from './cardParts';
import { useDraft } from './useDraft';

export function ChecklistEditor({ draft }: { draft: CardDraft }) {
  const { checklist } = useDraft(draft);
  const pendingFocus = useRef<number | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (pendingFocus.current === null) return;
    const inputs = listRef.current?.querySelectorAll<HTMLInputElement>('input[type="text"]');
    inputs?.[pendingFocus.current]?.focus();
    pendingFocus.current = null;
  }, [checklist]);

  const updateEntry = (index: number, patch: Partial<ChecklistEntry>) => {
    draft.updateChecklist((list) =>
      list.map((entry, i) => (i === index ? { ...entry, ...patch } : entry))
    );
  };

  const insertEntry = (index: number) => {
    pendingFocus.current = index;
    draft.updateChecklist((list) => {
      const next = list.slice();
      next.splice(index, 0, { checked: false, checkChar: ' ', text: '' });
      return next;
    });
  };

  const removeEntry = (index: number) => {
    pendingFocus.current = Math.max(0, index - 1);
    draft.updateChecklist((list) => list.filter((_, i) => i !== index));
  };

  const { done, total } = checklistProgress(checklist);

  return (
    <>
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
    </>
  );
}
