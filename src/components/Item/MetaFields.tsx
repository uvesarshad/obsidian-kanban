import { moment } from 'obsidian';
import { useContext, useEffect, useState } from 'preact/hooks';
import { buildLinkToDailyNote } from 'src/helpers';
import { t } from 'src/lang/helpers';

import { Icon } from '../Icon/Icon';
import { KanbanContext } from '../context';
import { c } from '../helpers';
import { CardDraft } from './cardDraft';
import {
  DateOptions,
  TimeOptions,
  addTag,
  clearDate,
  clearTime,
  getAssignee,
  getDate,
  getTags,
  getTime,
  normalizeTag,
  removeTag,
  setAssignee,
  setDate,
  setTime,
} from './cardMeta';
import { constructDatePicker, constructTimePicker } from './helpers';
import { useDraft } from './useDraft';

function anchorOf(el: HTMLElement) {
  const rect = el.getBoundingClientRect();
  return {
    win: (el.ownerDocument.defaultView || window) as Window,
    coordinates: { x: rect.left, y: rect.bottom + 4 },
  };
}

interface ChipProps {
  icon: string;
  label: string;
  value?: string;
  clearLabel: string;
  onOpen: (target: HTMLElement) => void;
  onClear: () => void;
}

/** A value chip (or a subdued "Add ..." button when empty) with a small clear button. */
function PickerChip({ icon, label, value, clearLabel, onOpen, onClear }: ChipProps) {
  return (
    <span className={`${c('popup-meta-chip')} ${value ? 'is-set' : 'is-empty'}`}>
      <button
        type="button"
        className={c('popup-meta-chip-main')}
        onClick={(e) => onOpen(e.currentTarget as HTMLElement)}
      >
        <Icon name={icon} />
        <span className={c('popup-meta-chip-label')}>{value || label}</span>
      </button>
      {value && (
        <button
          type="button"
          className={c('popup-meta-chip-clear')}
          aria-label={clearLabel}
          onClick={onClear}
        >
          <Icon name="lucide-x" />
        </button>
      )}
    </span>
  );
}

function TagsField({ draft, title }: { draft: CardDraft; title: string }) {
  const [text, setText] = useState('');
  const [invalid, setInvalid] = useState(false);
  const tags = getTags(title);

  const commit = () => {
    if (!text.trim()) {
      setInvalid(false);
      return;
    }
    if (!normalizeTag(text)) {
      setInvalid(true);
      return;
    }
    draft.setTitle(addTag(draft.title, text));
    setText('');
    setInvalid(false);
  };

  return (
    <span className={c('popup-meta-tags')}>
      {tags.map((tag) => (
        <span key={tag} className={`${c('popup-meta-chip')} is-set is-tag`}>
          <span className={c('popup-meta-chip-main')}>#{tag}</span>
          <button
            type="button"
            className={c('popup-meta-chip-clear')}
            aria-label={t('Remove tag')}
            onClick={() => draft.setTitle(removeTag(draft.title, tag))}
          >
            <Icon name="lucide-x" />
          </button>
        </span>
      ))}
      <input
        type="text"
        className={`${c('popup-meta-input')} ${c('popup-meta-tag-input')} ${invalid ? 'is-invalid' : ''}`}
        value={text}
        placeholder={t('Add tag')}
        aria-label={t('Add tag')}
        autoCapitalize="off"
        autoCorrect="off"
        // Preact's types want the lowercase DOM attribute name.
        // eslint-disable-next-line react/no-unknown-property
        spellcheck={false}
        onInput={(e) => {
          setText((e.target as HTMLInputElement).value);
          setInvalid(false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            e.stopPropagation();
            commit();
          } else if (e.key === ' ' || e.key === ',') {
            // Tags cannot contain spaces; treat the key as "done typing this tag".
            e.preventDefault();
            commit();
          }
        }}
        onBlur={commit}
      />
    </span>
  );
}

function AssigneeField({ draft, title }: { draft: CardDraft; title: string }) {
  const current = getAssignee(title) ?? '';
  const [text, setText] = useState(current);

  // Follow outside changes (e.g. the title line was edited by hand) without
  // fighting the user's own typing, which round-trips through trimming.
  useEffect(() => {
    if (current !== text.trim()) setText(current);
  }, [current]);

  return (
    <label className={`${c('popup-meta-assignee')} ${current ? 'is-set' : 'is-empty'}`}>
      <Icon name="lucide-user" />
      <input
        type="text"
        className={`${c('popup-meta-input')} ${c('popup-meta-assignee-input')}`}
        value={text}
        placeholder={t('Add assignee')}
        aria-label={t('Add assignee')}
        onInput={(e) => {
          const next = (e.target as HTMLInputElement).value;
          setText(next);
          draft.setTitle(setAssignee(draft.title, next));
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            e.stopPropagation();
            (e.target as HTMLInputElement).blur();
          }
        }}
      />
    </label>
  );
}

export function MetaFields({ draft }: { draft: CardDraft }) {
  const { title } = useDraft(draft);
  const { stateManager } = useContext(KanbanContext);

  const dateOpts: DateOptions = {
    trigger: stateManager.getSetting('date-trigger'),
    format: stateManager.getSetting('date-format'),
    linkToDailyNote: stateManager.getSetting('link-date-to-daily-note'),
    buildLink: (formatted) => buildLinkToDailyNote(stateManager.app, formatted),
  };
  const timeOpts: TimeOptions = {
    trigger: stateManager.getSetting('time-trigger'),
    format: stateManager.getSetting('time-format'),
  };

  const date = getDate(title, dateOpts);
  const time = getTime(title, timeOpts);
  const displayFormat = stateManager.getSetting('date-display-format');

  return (
    <div className={c('popup-meta')}>
      <PickerChip
        icon="lucide-calendar"
        label={t('Add date')}
        value={date ? moment(date).format(displayFormat || undefined) : undefined}
        clearLabel={t('Remove date')}
        onOpen={(target) => {
          const { win, coordinates } = anchorOf(target);
          constructDatePicker(
            win,
            stateManager,
            coordinates,
            (dates) => {
              if (dates[0]) draft.setTitle(setDate(draft.title, dates[0], dateOpts));
            },
            date || undefined
          );
        }}
        onClear={() => draft.setTitle(clearDate(draft.title, dateOpts))}
      />

      <PickerChip
        icon="lucide-clock"
        label={t('Add time')}
        value={time || undefined}
        clearLabel={t('Remove time')}
        onOpen={(target) => {
          const { win, coordinates } = anchorOf(target);
          constructTimePicker(
            win,
            stateManager,
            coordinates,
            (opt) => draft.setTitle(setTime(draft.title, opt, timeOpts)),
            time ? moment(time, timeOpts.format || undefined) : undefined
          );
        }}
        onClear={() => draft.setTitle(clearTime(draft.title, timeOpts))}
      />

      <TagsField draft={draft} title={title} />
      <AssigneeField draft={draft} title={title} />
    </div>
  );
}
