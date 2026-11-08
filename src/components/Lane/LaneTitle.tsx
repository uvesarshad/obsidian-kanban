import { EditorView, ViewUpdate } from '@codemirror/view';
import classcat from 'classcat';
import { Dispatch, StateUpdater, useCallback, useContext, useEffect, useRef } from 'preact/hooks';
import { laneTitleWithMaxItems } from 'src/helpers';
import { t } from 'src/lang/helpers';

import { MarkdownEditor, allowNewLine } from '../Editor/MarkdownEditor';
import { Icon } from '../Icon/Icon';
import { MarkdownRenderer } from '../MarkdownRenderer/MarkdownRenderer';
import { KanbanContext } from '../context';
import { c } from '../helpers';
import { EditState, EditingState, isEditing } from '../types';
import { getWipState } from './wip';

export interface LaneTitleProps {
  title: string;
  maxItems?: number;
  editState: EditState;
  setEditState: Dispatch<StateUpdater<EditState>>;
  onChange: (str: string) => void;
  id: string;
}

export function LaneLimitCounter({
  maxItems,
  itemCount,
  editState,
}: {
  maxItems: number;
  itemCount: number;
  editState: EditState;
}) {
  const { stateManager } = useContext(KanbanContext);
  const hideCount = stateManager.getSetting('hide-card-count');

  if (hideCount || isEditing(editState)) return null;

  const wip = getWipState(itemCount, maxItems);
  // Never colour alone: the state also has an icon and a text label.
  const wipLabel =
    wip === 'over'
      ? `${t('List is over its card limit' as any) || 'List is over its card limit'} (${itemCount}/${maxItems})`
      : wip === 'full'
        ? `${t('List has reached its card limit' as any) || 'List has reached its card limit'} (${itemCount}/${maxItems})`
        : undefined;

  return (
    <div
      className={classcat([
        c('lane-title-count'),
        {
          'wip-exceeded': wip === 'over',
          'wip-full': wip === 'full',
        },
      ])}
      data-wip={wip === 'none' ? undefined : wip}
      aria-label={wipLabel}
    >
      {wip !== 'none' && (
        <Icon
          className={c('wip-icon')}
          name={wip === 'over' ? 'lucide-alert-triangle' : 'lucide-alert-circle'}
        />
      )}
      {itemCount}
      {maxItems > 0 && (
        <>
          <span className={c('lane-title-count-separator')}>/</span>
          <span className={c('lane-title-count-limit')}>{maxItems}</span>
        </>
      )}
    </div>
  );
}

export function LaneTitle({ maxItems, editState, setEditState, title, onChange }: LaneTitleProps) {
  const { stateManager } = useContext(KanbanContext);
  const titleRef = useRef<string | null>(null);

  useEffect(() => {
    if (editState === EditingState.complete) {
      if (titleRef.current !== null) onChange(titleRef.current);
      titleRef.current = null;
    } else if (editState === EditingState.cancel && titleRef.current !== null) {
      titleRef.current = null;
    }
  }, [editState]);

  const onUpdate = useCallback((update: ViewUpdate) => {
    if (update.docChanged) {
      titleRef.current = update.state.doc.toString().trim();
    }
  }, []);
  const onEnter = useCallback(
    (cm: EditorView, mod: boolean, shift: boolean) => {
      if (!allowNewLine(stateManager, mod, shift)) {
        setEditState(EditingState.complete);
        return true;
      }
    },
    [setEditState, stateManager]
  );
  const onSubmit = useCallback(() => setEditState(EditingState.complete), [setEditState]);
  const onEscape = useCallback(() => setEditState(EditingState.cancel), [setEditState]);

  return (
    <div className={c('lane-title')}>
      {isEditing(editState) ? (
        <MarkdownEditor
          editState={editState}
          className={c('lane-input')}
          onChange={onUpdate}
          onEnter={onEnter}
          onEscape={onEscape}
          onSubmit={onSubmit}
          value={laneTitleWithMaxItems(title, maxItems)}
        />
      ) : (
        <div className={c('lane-title-text')}>
          <MarkdownRenderer markdownString={title} />
        </div>
      )}
    </div>
  );
}
