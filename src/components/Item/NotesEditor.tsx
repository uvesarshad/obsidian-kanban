import { EditorView } from '@codemirror/view';
import classcat from 'classcat';
import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from 'src/lang/helpers';

import { MarkdownEditor } from '../Editor/MarkdownEditor';
import { MarkdownRenderer } from '../MarkdownRenderer/MarkdownRenderer';
import { c } from '../helpers';
import { CardDraft } from './cardDraft';
import {
  NotesMode,
  getLastChosenMode,
  initialNotesMode,
  rememberMode,
  shouldEnterEditOnClick,
} from './notesMode';

interface NotesEditorProps {
  draft: CardDraft;
  onDone: () => void;
}

export function NotesEditor({ draft, onDone }: NotesEditorProps) {
  // The editor is created once with the initial text and owns its own state
  // afterwards; it must not be re-seeded from the draft on every keystroke.
  // It stays mounted in both modes (hidden with CSS while previewing), so
  // switching modes can never drop or re-seed text.
  const initial = useRef(draft.notes);
  const editorRef = useRef<EditorView>(null);

  const [mode, setMode] = useState<NotesMode>(() =>
    initialNotesMode({
      notes: draft.notes,
      isNew: !draft.title.trim(),
      lastChosen: getLastChosenMode(),
    })
  );
  // The preview renderer is mounted lazily on first use and then kept (the
  // shared renderer does not release itself on unmount). It is fed a snapshot
  // of the draft taken when entering preview, so it does not re-render on
  // every keystroke while hidden.
  const [previewMounted, setPreviewMounted] = useState(mode === 'preview');
  const [previewText, setPreviewText] = useState(draft.notes);
  const focusEditorNext = useRef(false);

  const switchTo = (next: NotesMode) => {
    if (next === mode) return;
    rememberMode(next);
    if (next === 'preview') {
      setPreviewText(draft.notes);
      setPreviewMounted(true);
    } else {
      focusEditorNext.current = true;
    }
    setMode(next);
  };

  useEffect(() => {
    if (mode === 'edit' && focusEditorNext.current) {
      focusEditorNext.current = false;
      editorRef.current?.focus();
    }
  }, [mode]);

  const isPreview = mode === 'preview';
  const previewEmpty = isPreview ? !draft.notes.trim() : !previewText.trim();

  const onPreviewClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement;
    const selection = target.ownerDocument?.defaultView?.getSelection?.();
    const hasSelection = !!selection && !selection.isCollapsed;
    if (shouldEnterEditOnClick(target, hasSelection)) switchTo('edit');
  };

  const modeButton = (value: NotesMode, label: string) => (
    <button
      type="button"
      className={classcat([c('card-popup-notes-mode'), { 'is-active': mode === value }])}
      aria-pressed={mode === value}
      onClick={() => switchTo(value)}
    >
      {label}
    </button>
  );

  return (
    <>
      <div className={c('card-popup-section-header')}>
        <span>{t('Notes')}</span>
        <div className={c('card-popup-notes-modes')} role="group">
          {modeButton('edit', t('Edit' as any))}
          {modeButton('preview', t('Preview' as any))}
        </div>
      </div>
      <div className={classcat([c('card-popup-notes-edit'), { 'is-hidden': isPreview }])}>
        <MarkdownEditor
          className={c('card-popup-notes')}
          editorRef={editorRef}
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
      </div>
      <div
        className={classcat([c('card-popup-notes-preview'), { 'is-hidden': !isPreview }])}
        onClick={isPreview ? onPreviewClick : undefined}
      >
        {isPreview && previewEmpty && (
          <div className={c('card-popup-notes-placeholder')}>{t('Add notes...')}</div>
        )}
        {previewMounted && (
          <div className={classcat([{ 'is-hidden': previewEmpty }])}>
            <MarkdownRenderer
              className={c('card-popup-notes-markdown')}
              markdownString={previewText}
            />
          </div>
        )}
      </div>
    </>
  );
}
