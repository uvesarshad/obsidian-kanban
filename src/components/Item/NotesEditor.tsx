import { EditorView } from '@codemirror/view';
import { MutableRefObject } from 'preact/compat';
import { useRef } from 'preact/hooks';
import { t } from 'src/lang/helpers';

import { MarkdownEditor } from '../Editor/MarkdownEditor';
import { c } from '../helpers';
import { CardDraft } from './cardDraft';

interface NotesEditorProps {
  draft: CardDraft;
  /** Lets the popup move focus here (Enter in the title). */
  editorRef?: MutableRefObject<EditorView>;
  onDone: () => void;
}

/**
 * The card's notes: everything after the title line, in one always-mounted
 * live-preview editor. Checklist lines, headings and the like are plain
 * markdown typed here; there is no separate mode, preview or checklist.
 */
export function NotesEditor({ draft, editorRef, onDone }: NotesEditorProps) {
  // The editor is created once with the initial text and owns its own state
  // afterwards; it must not be re-seeded from the draft on every keystroke.
  const initial = useRef(draft.notes);

  return (
    <MarkdownEditor
      className={c('card-popup-notes')}
      editorRef={editorRef}
      placeholder={t('Add notes...')}
      value={initial.current}
      // Enter keeps its normal meaning in notes (new line / continue the list).
      onEnter={() => false}
      onEscape={() => {}}
      onSubmit={onDone}
      // The editor keeps the first onChange it receives, so this only ever
      // touches the draft object, never captured values.
      onChange={(update) => {
        if (update.docChanged) draft.setNotes(update.state.doc.toString());
      }}
    />
  );
}
