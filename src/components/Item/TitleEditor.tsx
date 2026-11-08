import { EditorView } from '@codemirror/view';
import { useEffect, useRef } from 'preact/hooks';
import { t } from 'src/lang/helpers';

import { MarkdownEditor } from '../Editor/MarkdownEditor';
import { c } from '../helpers';
import { CardDraft } from './cardDraft';

interface TitleEditorProps {
  draft: CardDraft;
  /** Called when Enter is pressed: the title is one line, so focus moves on. */
  onEnter: () => void;
  onDone: () => void;
}

/** Replace the whole document, leaving the cursor at the end. */
function replaceDoc(cm: EditorView, text: string) {
  cm.dispatch({
    changes: { from: 0, to: cm.state.doc.length, insert: text },
    selection: { anchor: text.length },
  });
}

/**
 * The card title as a single-line live-preview editor (wikilinks render as
 * links, tags and dates as chips), so the title never shows raw markdown.
 *
 * The draft stays the single source of truth: typing writes to it, and when
 * something else changes the title (the date, time and tag fields write into
 * the title line) the editor document is replaced to match. Both directions
 * compare before writing, so they cannot loop.
 */
export function TitleEditor({ draft, onEnter, onDone }: TitleEditorProps) {
  // The editor is created once with the initial text and owns its state after.
  const initial = useRef(draft.title);
  const editorRef = useRef<EditorView>(null);

  useEffect(() => {
    const sync = () => {
      const cm = editorRef.current;
      if (cm && cm.state.doc.toString() !== draft.title) replaceDoc(cm, draft.title);
    };
    const off = draft.subscribe(sync);

    // Open ready to type, but don't pop the keyboard on a card that has a title.
    if (!draft.title) {
      const focus = () => editorRef.current?.focus();
      if (editorRef.current) focus();
      else setTimeout(focus, 0);
    }

    return off;
  }, [draft]);

  return (
    <div className={c('card-popup-title-wrapper')}>
      <MarkdownEditor
        className={c('card-popup-title-editor')}
        editorRef={editorRef}
        placeholder={t('Card title')}
        value={initial.current}
        // Enter never inserts a line break in the title (Shift+Enter neither);
        // Mod+Enter is handled by the popup before it reaches the editor.
        onEnter={(_cm, mod, shift) => {
          if (!mod && !shift) onEnter();
          return true;
        }}
        onEscape={() => {}}
        onSubmit={onDone}
        // A pasted multi-line text becomes one line.
        onPaste={(e, cm) => {
          const text = e.clipboardData?.getData('text/plain');
          if (!text || !/[\r\n]/.test(text)) return;
          e.preventDefault();
          cm.dispatch(cm.state.replaceSelection(text.replace(/\s*[\r\n]+\s*/g, ' ')));
        }}
        // The editor keeps the first onChange it receives, so this only ever
        // touches the draft object, never captured values.
        onChange={(update) => {
          if (update.docChanged) draft.setTitle(update.state.doc.toString());
        }}
      />
    </div>
  );
}
