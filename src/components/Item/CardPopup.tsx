import { EditorView } from '@codemirror/view';
import { useContext, useRef } from 'preact/hooks';
import { t } from 'src/lang/helpers';

import { Icon } from '../Icon/Icon';
import { KanbanContext } from '../context';
import { c } from '../helpers';
import { MetaFields } from './MetaFields';
import { NotesEditor } from './NotesEditor';
import { TitleEditor } from './TitleEditor';
import { CardDraft } from './cardDraft';
import { CardSiblings, getSiblings } from './cardLookup';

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
          aria-label={t('Previous card')}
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
          aria-label={t('Next card')}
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
  const notesRef = useRef<EditorView>(null);

  return (
    <div className={c('card-popup')}>
      {siblings && siblings.count > 1 && (
        <CardNav siblings={siblings} onPrev={onPrev} onNext={onNext} />
      )}

      {/* Every section is keyed by card so stepping to another card starts it fresh
          (the editors are seeded only once, on mount). */}
      <TitleEditor
        key={`title-${itemId}`}
        draft={draft}
        onEnter={() => notesRef.current?.focus()}
        onDone={onDone}
      />

      <MetaFields key={`meta-${itemId}`} draft={draft} />

      <div className={c('card-popup-section-header')}>
        <span>{t('Notes')}</span>
      </div>
      <NotesEditor key={`notes-${itemId}`} draft={draft} editorRef={notesRef} onDone={onDone} />

      <div className={c('card-popup-footer')}>
        <button className="mod-cta" onClick={onDone}>
          {t('Done')}
        </button>
      </div>
    </div>
  );
}
