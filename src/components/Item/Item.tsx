import classcat from 'classcat';
import {
  JSX,
  memo,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'preact/compat';
import { StateUpdater } from 'preact/hooks';
import { Droppable, useNestedEntityPath } from 'src/dnd/components/Droppable';
import { DndManagerContext } from 'src/dnd/components/context';
import { useDragHandle } from 'src/dnd/managers/DragManager';
import { frontmatterKey } from 'src/parsers/common';

import { KanbanContext, SearchContext } from '../context';
import { c } from '../helpers';
import { EditState, EditingState, Item, isEditing } from '../types';
import { CardModal } from './CardModal';
import { ItemCheckbox } from './ItemCheckbox';
import { ItemContent } from './ItemContent';
import { useItemMenu } from './ItemMenu';
import { ItemMenuButton } from './ItemMenuButton';
import { ItemMetadata } from './MetadataTable';
import {
  decideCardClick,
  decideCardDblClick,
  getEditPopupSelector,
  getIgnoredClickSelector,
  isClickOutsideCard,
  normalizeCardClickAction,
} from './cardClick';
import { getItemClassModifiers } from './helpers';

export interface DraggableItemProps {
  item: Item;
  itemIndex: number;
  isStatic?: boolean;
  shouldMarkItemsComplete?: boolean;
  // Search state is passed down by `Items` rather than read from SearchContext,
  // so a board change only re-renders the cards whose props actually changed.
  isMatch?: boolean;
  searchQuery?: string;
}

export interface ItemInnerProps {
  item: Item;
  isStatic?: boolean;
  shouldMarkItemsComplete?: boolean;
  isMatch?: boolean;
  searchQuery?: string;
}

const ignoredClickSelector = getIgnoredClickSelector(c);
const editPopupSelector = getEditPopupSelector(c);

const ItemInner = memo(function ItemInner({
  item,
  shouldMarkItemsComplete,
  isMatch,
  searchQuery,
  isStatic,
}: ItemInnerProps) {
  const kanbanContext = useContext(KanbanContext);
  const { stateManager, boardModifiers } = kanbanContext;
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [editState, setEditState] = useState<EditState>(EditingState.cancel);
  // True while the running edit was started by a click in 'popup' mode: it edits
  // only the card's name (first line). Every other way in edits the whole card.
  const [nameOnly, setNameOnly] = useState(false);
  // Timestamp of the click that started a name edit, to recognise the second
  // click of a double-click.
  const clickEditStamp = useRef<number | null>(null);

  const clickAction = normalizeCardClickAction(stateManager.useSetting('card-click-action'));

  const dndManager = useContext(DndManagerContext);

  useEffect(() => {
    const handler = () => {
      if (isEditing(editState)) setEditState(EditingState.cancel);
    };

    dndManager.dragManager.emitter.on('dragStart', handler);
    return () => {
      dndManager.dragManager.emitter.off('dragStart', handler);
    };
  }, [dndManager, editState]);

  // Pressing anywhere outside the card finishes the edit and keeps the text,
  // like Enter. Listens on the card's own document so popout windows work, and
  // in the capture phase so nothing on the board can swallow the press.
  const editing = isEditing(editState);
  useEffect(() => {
    const card = contentRef.current;
    if (!editing || !card) return;

    const doc = card.ownerDocument;
    const onPressOutside = (e: PointerEvent) => {
      if (isClickOutsideCard(e.target as Element, card, editPopupSelector)) {
        setEditState(EditingState.complete);
      }
    };

    doc.addEventListener('pointerdown', onPressOutside, true);
    return () => doc.removeEventListener('pointerdown', onPressOutside, true);
  }, [editing]);

  useEffect(() => {
    if (item.data.forceEditMode) {
      setNameOnly(false);
      clickEditStamp.current = null;
      setEditState({ x: 0, y: 0 });
    }
  }, [item.data.forceEditMode]);

  const path = useNestedEntityPath();

  const openCard = useCallback(() => {
    new CardModal(stateManager.app, kanbanContext, item, path).open();
  }, [stateManager, kanbanContext, item, path]);

  // Used by the card menu ("Edit card"): always edits the whole card.
  const setEditStateFull = useCallback((state: StateUpdater<EditState>) => {
    setNameOnly(false);
    clickEditStamp.current = null;
    setEditState(state);
  }, []);

  const showItemMenu = useItemMenu({
    boardModifiers,
    item,
    setEditState: setEditStateFull,
    stateManager,
    path,
    openCard,
  });

  const onContextMenu: JSX.MouseEventHandler<HTMLDivElement> = useCallback(
    (e) => {
      if (isEditing(editState)) return;
      if (
        e.targetNode.instanceOf(HTMLAnchorElement) &&
        (e.targetNode.hasClass('internal-link') || e.targetNode.hasClass('external-link'))
      ) {
        return;
      }
      showItemMenu(e);
    },
    [showItemMenu, editState]
  );

  // 'popup' mode: double-click opens the popup (and drops the name edit that the
  // first click started). 'inline' mode: double-click edits the whole card.
  const onDoubleClick: JSX.MouseEventHandler<HTMLDivElement> = useCallback(
    (e) => {
      const target = e.target as HTMLElement;
      const stamp = clickEditStamp.current;
      const decision = decideCardDblClick({
        mode: clickAction,
        isStatic,
        isEditing: isEditing(editState),
        closest: (selector) => target.closest?.(selector),
        ignoredSelector: ignoredClickSelector,
        msSinceClickEdit: stamp === null ? null : e.timeStamp - stamp,
      });

      clickEditStamp.current = null;

      if (decision === 'popup') {
        // Nothing was typed in a double-click, so just drop the edit.
        setEditState(EditingState.cancel);
        openCard();
      } else if (decision === 'inline-edit') {
        setNameOnly(false);
        setEditState({ x: e.clientX, y: e.clientY });
      }
    },
    [clickAction, isStatic, editState, openCard]
  );

  const onPointerDown: JSX.PointerEventHandler<HTMLDivElement> = useCallback((e) => {
    pointerStart.current = { x: e.clientX, y: e.clientY };
  }, []);

  // 'popup' mode: a single click edits the card's name, caret where clicked.
  const onClick: JSX.MouseEventHandler<HTMLDivElement> = useCallback(
    (e) => {
      const target = e.target as HTMLElement;
      const decision = decideCardClick({
        mode: clickAction,
        isStatic,
        isEditing: isEditing(editState),
        closest: (selector) => target.closest?.(selector),
        ignoredSelector: ignoredClickSelector,
        start: pointerStart.current,
        end: { x: e.clientX, y: e.clientY },
        // The window the click happened in (popout windows have their own selection).
        selection: (e.view ?? window).getSelection()?.toString(),
      });

      if (decision === 'edit') {
        clickEditStamp.current = e.timeStamp;
        setNameOnly(true);
        setEditState({ x: e.clientX, y: e.clientY });
      }
    },
    [clickAction, isStatic, editState]
  );

  const ignoreAttr = useMemo(() => {
    if (isEditing(editState)) {
      return {
        'data-ignore-drag': true,
      };
    }

    return {};
  }, [editState]);

  return (
    <div
      ref={contentRef}
      // eslint-disable-next-line react/no-unknown-property
      onDblClick={onDoubleClick}
      onPointerDown={onPointerDown}
      onClick={onClick}
      onContextMenu={onContextMenu}
      className={c('item-content-wrapper')}
      {...ignoreAttr}
    >
      <div className={c('item-title-wrapper')} {...ignoreAttr}>
        <ItemCheckbox
          boardModifiers={boardModifiers}
          item={item}
          path={path}
          shouldMarkItemsComplete={shouldMarkItemsComplete}
          stateManager={stateManager}
        />
        <ItemContent
          item={item}
          searchQuery={isMatch ? searchQuery : undefined}
          setEditState={setEditState}
          editState={editState}
          nameOnly={nameOnly}
          isStatic={isStatic}
        />
        <ItemMenuButton editState={editState} setEditState={setEditState} showMenu={showItemMenu} />
      </div>
      <ItemMetadata searchQuery={isMatch ? searchQuery : undefined} item={item} />
    </div>
  );
});

export const DraggableItem = memo(function DraggableItem(props: DraggableItemProps) {
  const elementRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);

  const { itemIndex, isMatch, searchQuery, ...innerProps } = props;

  const bindHandle = useDragHandle(measureRef, measureRef);

  // Must keep a stable identity: a new ref function on each render makes Preact
  // call the old one with null and the new one with the element every time.
  const wrapperRef = useCallback(
    (el: HTMLDivElement | null) => {
      measureRef.current = el;
      bindHandle(el);
    },
    [bindHandle]
  );

  const classModifiers: string[] = getItemClassModifiers(innerProps.item);

  return (
    <div ref={wrapperRef} className={c('item-wrapper')}>
      <div ref={elementRef} className={classcat([c('item'), ...classModifiers])}>
        {props.isStatic ? (
          <ItemInner {...innerProps} isMatch={isMatch} searchQuery={searchQuery} isStatic={true} />
        ) : (
          <Droppable
            elementRef={elementRef}
            measureRef={measureRef}
            id={props.item.id}
            index={itemIndex}
            data={props.item}
          >
            <ItemInner {...innerProps} isMatch={isMatch} searchQuery={searchQuery} />
          </Droppable>
        )}
      </div>
    </div>
  );
});

interface ItemsProps {
  isStatic?: boolean;
  items: Item[];
  shouldMarkItemsComplete: boolean;
}

export const Items = memo(function Items({ isStatic, items, shouldMarkItemsComplete }: ItemsProps) {
  const search = useContext(SearchContext);
  const { view } = useContext(KanbanContext);
  const boardView = view.useViewState(frontmatterKey);

  return (
    <>
      {items.map((item, i) => {
        const query = search?.query;
        if (query && !search.items.has(item)) return null;
        return (
          <DraggableItem
            key={boardView + item.id}
            item={item}
            itemIndex={i}
            shouldMarkItemsComplete={shouldMarkItemsComplete}
            isStatic={isStatic}
            isMatch={query ? item.data.titleSearch.includes(query) : false}
            searchQuery={query}
          />
        );
      })}
    </>
  );
});
