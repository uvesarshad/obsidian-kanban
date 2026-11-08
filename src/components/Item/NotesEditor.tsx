import { useRef } from 'preact/hooks';
import { t } from 'src/lang/helpers';

import { MarkdownEditor } from '../Editor/MarkdownEditor';
import { c } from '../helpers';
import { CardDraft } from './cardDraft';

interface NotesEditorProps {
  draft: CardDraft;
  onDone: () => void;
}

export function NotesEditor({ draft, onDone }: NotesEditorProps) {
  // The editor is created once with the initial text and owns its own state
  // afterwards; it must not be re-seeded from the draft on every keystroke.
  const initial = useRef(draft.notes);

  return (
    <>
      <div className={c('card-popup-section-header')}>{t('Notes')}</div>
      <MarkdownEditor
        className={c('card-popup-notes')}
        placeholder={t('Add notes...')}
        value={initial.current}
        onEnter={() => false}
        onEscape={() => {}}
        onSubmit={onDone}
        // The editor keeps the first onChange it receives, so this only ever
        // touches the draft object, never captured values.
        onChange={(update) => {
          if (update.docChanged) draft.setNotes(update.state.doc.toString());
        }}
      />
    </>
  );
}
