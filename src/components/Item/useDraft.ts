import { useEffect, useState } from 'preact/hooks';

import { CardDraft } from './cardDraft';

/** Re-render the calling component whenever the draft changes. */
export function useDraft(draft: CardDraft) {
  const [, setVersion] = useState(0);

  useEffect(() => draft.subscribe(() => setVersion((v) => v + 1)), [draft]);

  return draft.parts;
}
