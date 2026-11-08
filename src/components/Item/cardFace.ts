import { checklistProgress, parseCardParts } from './cardParts';

/**
 * The card "face": what the board shows for a card in 'summary' mode. The full
 * card body (notes, checklist) lives in the card popup; the face only needs the
 * title line and a few badges. This is derived at render time from the card's
 * hydrated text and its raw markdown, so no parser has to change.
 */

export type CardFaceMode = 'summary' | 'full';

/** Unset (null/undefined) or unknown values behave like the default, 'summary'. */
export function normalizeCardFaceMode(value: unknown): CardFaceMode {
  return value === 'full' ? 'full' : 'summary';
}

export interface CardFace {
  /** Markdown to render on the board for this card. */
  faceTitle: string;
  /** The raw card has non-checklist, non-empty lines after the first line. */
  hasNotes: boolean;
  checklist: { done: number; total: number };
  /** faceTitle is shorter than the full hydrated text (lines were left out). */
  truncated: boolean;
}

const lineBreak = /\r\n|\r|\n/;

// A first line that opens a construct which only closes on a later line cannot be
// rendered on its own, so the whole text is shown instead.
function opensMultiLineConstruct(line: string): boolean {
  if (/^\s*(```|~~~)/.test(line)) return true; // fenced code
  if (/^\s*\|/.test(line)) return true; // table
  if (/^\s*\$\$/.test(line) && !/^\s*\$\$.+\$\$\s*$/.test(line)) return true; // math block
  if (/^\s*%%/.test(line) && !/%%.*%%/.test(line.trim().slice(2))) return true; // comment
  if (/^\s*<!--/.test(line) && !line.includes('-->')) return true; // html comment
  return false;
}

export function getCardFace(title: string, titleRaw: string): CardFace {
  const text = title ?? '';
  const raw = titleRaw ?? '';

  // parseCardParts splits on \n only, so normalise \r\n first or checklist
  // lines keep a trailing \r and stop matching.
  const parts = parseCardParts(raw.replace(/\r\n?/g, '\n'));
  const checklist = checklistProgress(parts.checklist);
  const hasNotes = parts.notes.trim() !== '';

  const lines = text.split(lineBreak);
  const first = lines[0] ?? '';

  if (opensMultiLineConstruct(first)) {
    return { faceTitle: text, hasNotes, checklist, truncated: false };
  }

  const truncated = lines.slice(1).some((l) => l.trim() !== '');

  return { faceTitle: first, hasNotes, checklist, truncated };
}

/**
 * The markdown a card should be rendered from on the board, given the display
 * mode. Anything that pre-renders cards (so the renderer cache holds the same
 * text the card component will ask for) should use this.
 */
export function getCardMarkdown(title: string, titleRaw: string, mode: unknown): string {
  return normalizeCardFaceMode(mode) === 'full' ? title : getCardFace(title, titleRaw).faceTitle;
}
