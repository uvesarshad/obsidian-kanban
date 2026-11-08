/**
 * What to do with the card popup's draft when it is closed or left.
 *
 * - `skip`:     nothing was edited; write nothing (even if the card changed or
 *               vanished meanwhile, the other version simply stands).
 * - `orphan`:   edited, but the card no longer exists on the board; never
 *               write anywhere, hand the text back to the user instead.
 * - `conflict`: edited, and the card's text also changed elsewhere since the
 *               popup opened; ask which version to keep.
 * - `save`:     edited, card unchanged elsewhere; write the draft.
 */
export type SaveDecision = 'skip' | 'save' | 'conflict' | 'orphan';

export interface SaveDecisionInput {
  draftDirty: boolean;
  /** The card's raw text when the popup opened (or switched to it). */
  originalRaw: string;
  /** The card's raw text on the board now; ignored when the card is gone. */
  currentRaw: string | null | undefined;
  cardExists: boolean;
}

export function decideSave({
  draftDirty,
  originalRaw,
  currentRaw,
  cardExists,
}: SaveDecisionInput): SaveDecision {
  if (!draftDirty) return 'skip';
  if (!cardExists) return 'orphan';
  if (currentRaw !== originalRaw) return 'conflict';
  return 'save';
}
