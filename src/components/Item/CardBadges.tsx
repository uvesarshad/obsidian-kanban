import { t } from 'src/lang/helpers';

import { Icon } from '../Icon/Icon';
import { c } from '../helpers';

export interface CardBadgesProps {
  checklist: { done: number; total: number };
  hasNotes: boolean;
  /** The search query matches text that the card face does not show. */
  hiddenSearchMatch?: boolean;
}

export function CardBadges({ checklist, hasNotes, hiddenSearchMatch }: CardBadgesProps) {
  const { done, total } = checklist;
  if (!total && !hasNotes) return null;

  const complete = total > 0 && done === total;

  return (
    <div
      className={`${c('item-badges')} ${c('item-progress-badges')} ${
        hiddenSearchMatch ? 'is-search-match' : ''
      }`}
    >
      {total > 0 && (
        <span
          className={`${c('item-progress')} ${complete ? 'is-complete' : ''}`}
          aria-label={t('{done} of {total} checklist items done')
            .replace('{done}', String(done))
            .replace('{total}', String(total))}
        >
          <Icon name="lucide-check-square" />
          <span className={c('item-progress-count')}>
            {done}/{total}
          </span>
        </span>
      )}
      {hasNotes && (
        <span className={c('item-notes-indicator')} aria-label={t('Has notes')}>
          <Icon name="lucide-align-left" />
        </span>
      )}
    </div>
  );
}
