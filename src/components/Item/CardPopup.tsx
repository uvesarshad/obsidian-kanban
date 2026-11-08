import { useEffect, useRef } from 'preact/hooks';
import { t } from 'src/lang/helpers';

import { c } from '../helpers';
import { ChecklistEditor } from './ChecklistEditor';
import { MetaFields } from './MetaFields';
import { NotesEditor } from './NotesEditor';
import { CardDraft } from './cardDraft';
import { useDraft } from './useDraft';

interface CardPopupProps {
  draft: CardDraft;
  onDone: () => void;
}

export function CardPopup({ draft, onDone }: CardPopupProps) {
  const { title } = useDraft(draft);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Open ready to type, but don't pop the keyboard on a card that has a title.
    if (!draft.title) titleRef.current?.focus();
  }, []);

  return (
    <div className={c('card-popup')}>
      <input
        ref={titleRef}
        type="text"
        className={c('card-popup-title')}
        value={title}
        placeholder={t('Card title')}
        onInput={(e) => draft.setTitle((e.target as HTMLInputElement).value)}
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

      <MetaFields draft={draft} />
      <NotesEditor draft={draft} onDone={onDone} />
      <ChecklistEditor draft={draft} />

      <div className={c('card-popup-footer')}>
        <button className="mod-cta" onClick={onDone}>
          {t('Done')}
        </button>
      </div>
    </div>
  );
}
