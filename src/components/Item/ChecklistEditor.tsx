import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from 'src/lang/helpers';
import { getTaskStatusDone } from 'src/parsers/helpers/inlineMetadata';

import { Icon } from '../Icon/Icon';
import { c } from '../helpers';
import { CardDraft } from './cardDraft';
import { ChecklistEntry, checklistProgress } from './cardParts';
import { move, slotToIndex } from './checklistOrder';
import { useDraft } from './useDraft';

/** Pointer travel (px) before a press on the grip turns into a drag. */
const DRAG_THRESHOLD = 4;

interface PendingFocus {
  index: number;
  selection?: [number, number];
}

interface DragSession {
  from: number;
  pointerId: number;
  startX: number;
  startY: number;
  active: boolean;
}

/** Visible drag state; only set once the pointer has moved past the threshold. */
interface DragView {
  from: number;
  /** Gap the row would be dropped into: 0..length (before row `slot`). */
  slot: number;
}

export function ChecklistEditor({ draft }: { draft: CardDraft }) {
  const { checklist } = useDraft(draft);
  const pendingFocus = useRef<PendingFocus | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const session = useRef<DragSession | null>(null);
  const [drag, setDrag] = useState<DragView | null>(null);

  useEffect(() => {
    const pending = pendingFocus.current;
    if (pending === null) return;
    pendingFocus.current = null;
    const inputs = listRef.current?.querySelectorAll<HTMLInputElement>('input[type="text"]');
    const input = inputs?.[pending.index];
    if (!input) return;
    input.focus();
    if (pending.selection) input.setSelectionRange(pending.selection[0], pending.selection[1]);
  }, [checklist]);

  const updateEntry = (index: number, patch: Partial<ChecklistEntry>) => {
    draft.updateChecklist((list) =>
      list.map((entry, i) => (i === index ? { ...entry, ...patch } : entry))
    );
  };

  const insertEntry = (index: number) => {
    pendingFocus.current = { index };
    draft.updateChecklist((list) => {
      const next = list.slice();
      next.splice(index, 0, { checked: false, checkChar: ' ', text: '' });
      return next;
    });
  };

  const removeEntry = (index: number) => {
    pendingFocus.current = { index: Math.max(0, index - 1) };
    draft.updateChecklist((list) => list.filter((_, i) => i !== index));
  };

  /** Move a row by keyboard, keeping focus (and caret) on it. */
  const moveEntry = (from: number, to: number, input: HTMLInputElement) => {
    if (to < 0 || to >= checklist.length || to === from) return;
    pendingFocus.current = {
      index: to,
      selection: [input.selectionStart ?? 0, input.selectionEnd ?? 0],
    };
    draft.updateChecklist((list) => move(list, from, to));
  };

  const focusAfterChecklist = (from: HTMLElement) => {
    const popup = from.closest(`.${c('card-popup')}`);
    const target =
      popup?.querySelector<HTMLElement>(`.${c('card-popup-footer')} button`) ??
      popup?.querySelector<HTMLElement>('.cm-content');
    target?.focus();
  };

  // --- Pointer drag (grip handle only) -----------------------------------

  const slotAt = (clientY: number) => {
    const rows = listRef.current?.children;
    if (!rows) return 0;
    let slot = 0;
    for (let i = 0; i < rows.length; i++) {
      const rect = rows[i].getBoundingClientRect();
      if (clientY > rect.top + rect.height / 2) slot = i + 1;
    }
    return slot;
  };

  const endDrag = (commit: boolean, clientY?: number) => {
    const s = session.current;
    session.current = null;
    setDrag(null);
    if (!s || !s.active || !commit || clientY === undefined) return;

    const to = slotToIndex(s.from, slotAt(clientY));
    if (to !== s.from) draft.updateChecklist((list) => move(list, s.from, to));
  };

  const onGripDown = (e: PointerEvent, index: number) => {
    if (session.current) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // Keep the browser from starting a text selection / native drag.
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    session.current = {
      from: index,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      active: false,
    };
  };

  const onGripMove = (e: PointerEvent) => {
    const s = session.current;
    if (!s || s.pointerId !== e.pointerId) return;

    if (!s.active) {
      if (Math.hypot(e.clientX - s.startX, e.clientY - s.startY) < DRAG_THRESHOLD) return;
      s.active = true;
    }

    e.preventDefault();
    const slot = slotAt(e.clientY);
    setDrag((prev) => (prev && prev.slot === slot ? prev : { from: s.from, slot }));
  };

  const onGripUp = (e: PointerEvent) => {
    const s = session.current;
    if (!s || s.pointerId !== e.pointerId) return;
    endDrag(true, e.clientY);
  };

  const onGripCancel = (e: PointerEvent) => {
    const s = session.current;
    if (!s || s.pointerId !== e.pointerId) return;
    endDrag(false);
  };

  // Escape cancels an in-flight drag without also closing the modal.
  useEffect(() => {
    if (!drag) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      endDrag(false);
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [drag !== null]);

  // Drop target is a no-op next to the dragged row itself: show no indicator.
  const dropSlot = drag && slotToIndex(drag.from, drag.slot) !== drag.from ? drag.slot : null;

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

      <div
        ref={listRef}
        className={`${c('card-popup-checklist')}${drag ? ' is-dragging' : ''}`}
        role="list"
      >
        {checklist.map((entry, i) => {
          const classes = [c('card-popup-check-row')];
          if (drag?.from === i) classes.push('is-drag-source');
          if (dropSlot === i) classes.push('is-drop-before');
          if (dropSlot === checklist.length && i === checklist.length - 1) {
            classes.push('is-drop-after');
          }

          return (
            <div key={i} className={classes.join(' ')} role="listitem">
              <span
                className={c('card-popup-grip')}
                role="button"
                aria-label={t('Drag to rearrange')}
                onPointerDown={(e) => onGripDown(e, i)}
                onPointerMove={onGripMove}
                onPointerUp={onGripUp}
                onPointerCancel={onGripCancel}
                onLostPointerCapture={onGripCancel}
              >
                <Icon name="lucide-grip-vertical" />
              </span>
              <input
                type="checkbox"
                checked={entry.checked}
                aria-label={t('Done')}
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
                aria-label={t('Checklist item')}
                placeholder={t('Checklist item')}
                onInput={(e) => updateEntry(i, { text: (e.target as HTMLInputElement).value })}
                onKeyDown={(e) => {
                  const input = e.currentTarget as HTMLInputElement;
                  const mod = e.metaKey || e.ctrlKey;

                  if (e.altKey && !mod && !e.shiftKey && e.key === 'ArrowUp') {
                    e.preventDefault();
                    moveEntry(i, i - 1, input);
                  } else if (e.altKey && !mod && !e.shiftKey && e.key === 'ArrowDown') {
                    e.preventDefault();
                    moveEntry(i, i + 1, input);
                  } else if (e.key === 'Enter' && mod && e.shiftKey) {
                    e.preventDefault();
                    insertEntry(checklist.length);
                  } else if (e.key === 'Enter') {
                    if (e.isComposing) return;
                    e.preventDefault();
                    const isLast = i === checklist.length - 1;
                    if (
                      isLast &&
                      i > 0 &&
                      entry.text.trim() === '' &&
                      checklist[i - 1].text.trim() === ''
                    ) {
                      // Two blank rows in a row: stop adding more, move on.
                      focusAfterChecklist(input);
                    } else {
                      insertEntry(i + 1);
                    }
                  } else if (e.key === 'Backspace' && entry.text === '') {
                    e.preventDefault();
                    removeEntry(i);
                  }
                }}
              />
              <a
                className="clickable-icon"
                role="button"
                tabIndex={0}
                aria-label={t('Delete')}
                onClick={() => removeEntry(i)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    removeEntry(i);
                  }
                }}
              >
                <Icon name="lucide-trash-2" />
              </a>
            </div>
          );
        })}
      </div>

      <button className={c('card-popup-add')} onClick={() => insertEntry(checklist.length)}>
        <Icon name="lucide-plus" /> {t('Add checklist item')}
      </button>
    </>
  );
}
