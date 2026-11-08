import { useContext, useEffect, useRef } from 'preact/hooks';
import { t } from 'src/lang/helpers';

import { Icon } from '../Icon/Icon';
import { KanbanContext } from '../context';
import { c } from '../helpers';
import { ChecklistEditor } from './ChecklistEditor';
import { MetaFields } from './MetaFields';
import { NotesEditor } from './NotesEditor';
import { CardDraft } from './cardDraft';
import { CardSiblings, getSiblings } from './cardLookup';
import { useDraft } from './useDraft';

interface CardPopupProps {
  draft: CardDraft;
  /** Id of the card being edited; changing it remounts every section. */
  itemId: string;
  onPrev: () => void;
  onNext: () => void;
  onDone: () => void;
}

interface CardNavProps {
  siblings: CardSiblings;
  onPrev: () => void;
  onNext: () => void;
}

function CardNav({ siblings, onPrev, onNext }: CardNavProps) {
  const { prev, next, laneTitle, index, count } = siblings;

  return (
    <div className={c('card-popup-nav')}>
      <span className={c('card-popup-nav-lane')}>{laneTitle}</span>
      <div className={c('card-popup-nav-controls')}>
        <button
          type="button"
          className={`clickable-icon ${c('card-popup-nav-button')}`}
          aria-label={t('Previous card' as any)}
          disabled={!prev}
          onClick={onPrev}
        >
          <Icon name="lucide-chevron-left" />
        </button>
        <span className={c('card-popup-nav-position')} aria-live="polite">
          {index + 1} / {count}
        </span>
        <button
          type="button"
          className={`clickable-icon ${c('card-popup-nav-button')}`}
          aria-label={t('Next card' as any)}
          disabled={!next}
          onClick={onNext}
        >
          <Icon name="lucide-chevron-right" />
        </button>
      </div>
    </div>
  );
}

export function CardPopup({ draft, itemId, onPrev, onNext, onDone }: CardPopupProps) {
  const { stateManager } = useContext(KanbanContext);
  // Live board, so the position and the ends stay right if it changes meanwhile.
  const board = stateManager.useState();
  const siblings = getSiblings(board, itemId);
  const { title } = useDraft(draft);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Open ready to type, but don't pop the keyboard on a card that has a title.
    if (!draft.title) titleRef.current?.focus();
  }, [itemId]);

  return (
    <div className={c('card-popup')}>
      {siblings && siblings.count > 1 && (
        <CardNav siblings={siblings} onPrev={onPrev} onNext={onNext} />
      )}

      <input
        ref={titleRef}
        type="text"
        className={c('card-popup-title')}
        value={title}
        placeholder={t('Card title')}
        onInput={(e) => draft.setTitle((e.target as HTMLInputElement).value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) {
            e.preventDefault();
            (e.target as HTMLElement)
              .closest(`.${c('card-popup')}`)
              ?.querySelector<HTMLElement>('.cm-content')
              ?.focus();
          }
        }}
      />

      {/* Keyed by card so stepping to another card starts every section fresh
          (the notes editor in particular is seeded only once). */}
      <MetaFields key={`meta-${itemId}`} draft={draft} />
      <NotesEditor key={`notes-${itemId}`} draft={draft} onDone={onDone} />
      <ChecklistEditor key={`check-${itemId}`} draft={draft} />

      <div className={c('card-popup-footer')}>
        <button className="mod-cta" onClick={onDone}>
          {t('Done')}
        </button>
      </div>
    </div>
  );
}
