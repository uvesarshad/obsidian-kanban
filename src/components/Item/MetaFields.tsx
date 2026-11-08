import { moment } from 'obsidian';
import { useContext, useState } from 'preact/hooks';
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
  getDate,
  getTags,
  getTime,
  normalizeTag,
  removeTag,
  setDate,
  setTime,
} from './cardMeta';
import { useDraft } from './useDraft';

/** What `<input type="date">` and `<input type="time">` read and write. */
const NATIVE_DATE = 'YYYY-MM-DD';
const NATIVE_TIME = 'HH:mm';

interface NativeFieldProps {
  icon: string;
  type: 'date' | 'time';
  /** Value in the native input's format, or '' when unset. */
  value: string;
  label: string;
  clearLabel: string;
  onPick: (value: string) => void;
  onClear: () => void;
}

/**
 * A native date / time input with a clear button. Native inputs work inside an
 * Obsidian modal (no floating picker to position or stack above it) and on mobile.
 */
function NativeField({ icon, type, value, label, clearLabel, onPick, onClear }: NativeFieldProps) {
  return (
    <span className={`${c('popup-meta-chip')} ${value ? 'is-set' : 'is-empty'}`}>
      <label className={c('popup-meta-chip-main')}>
        <Icon name={icon} />
        <input
          type={type}
          className={c('popup-meta-native')}
          value={value}
          aria-label={label}
          title={label}
          onChange={(e) => {
            const next = (e.target as HTMLInputElement).value;
            if (next) onPick(next);
            else onClear();
          }}
        />
      </label>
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
          if (e.isComposing) return;
          if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) {
            e.preventDefault();
            e.stopPropagation();
            commit();
          } else if (e.key === ' ' || e.key === ',') {
            // Tags cannot contain spaces; treat the key as "done typing this tag".
            e.preventDefault();
            commit();
          }
        }}
      />
      <button
        type="button"
        className={c('popup-meta-tag-add')}
        aria-label={t('Add tag')}
        disabled={!text.trim()}
        onClick={commit}
      >
        <Icon name="lucide-plus" />
      </button>
    </span>
  );
}

export function MetaFields({ draft }: { draft: CardDraft }) {
  const { title } = useDraft(draft);
  const { stateManager } = useContext(KanbanContext);

  // Same settings the board's own date picker uses, so the stored tokens are identical.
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
  const parsedTime = time ? moment(time, timeOpts.format || undefined) : null;

  return (
    <div className={c('popup-meta')}>
      <NativeField
        icon="lucide-calendar"
        type="date"
        value={date ? moment(date).format(NATIVE_DATE) : ''}
        label={t('Add date')}
        clearLabel={t('Remove date')}
        onPick={(value) => {
          const picked = moment(value, NATIVE_DATE, true);
          // While the year is still being typed the input reports years like 0002.
          if (!picked.isValid() || picked.year() < 1000) return;
          draft.setTitle(setDate(draft.title, picked.toDate(), dateOpts));
        }}
        onClear={() => draft.setTitle(clearDate(draft.title, dateOpts))}
      />

      <NativeField
        icon="lucide-clock"
        type="time"
        value={parsedTime && parsedTime.isValid() ? parsedTime.format(NATIVE_TIME) : ''}
        label={t('Add time')}
        clearLabel={t('Remove time')}
        onPick={(value) => {
          const picked = moment(value, NATIVE_TIME);
          if (!picked.isValid()) return;
          draft.setTitle(
            setTime(draft.title, picked.format(timeOpts.format || NATIVE_TIME), timeOpts)
          );
        }}
        onClear={() => draft.setTitle(clearTime(draft.title, timeOpts))}
      />

      <TagsField draft={draft} title={title} />
    </div>
  );
}
