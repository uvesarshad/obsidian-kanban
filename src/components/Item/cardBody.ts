/**
 * The card popup edits two parts of a card: the title (first line) and the
 * notes (everything after it). The notes are never interpreted: checklist
 * lines, headings, nested bullets and code fences are just markdown the notes
 * editor shows live. That is what makes the notes impossible to lose or hide:
 * whatever sits after the first line is what the editor shows, and what comes
 * back out of it is written verbatim after the title.
 *
 * Only two things are normalised: CRLF becomes LF, and blank lines before and
 * after the notes are trimmed (the first notes line keeps its indentation).
 *
 * The board's card face reads the same text through `cardParts.ts`; that file
 * is separate on purpose and is not used by the popup.
 */

export interface CardBody {
  title: string;
  notes: string;
}

const isBlank = (line: string) => line.trim() === '';

/** Drop whitespace-only lines from both ends; every other line is kept exactly. */
export function trimBlankLines(text: string): string {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  let start = 0;
  let end = lines.length;
  while (start < end && isBlank(lines[start])) start++;
  while (end > start && isBlank(lines[end - 1])) end--;
  return lines.slice(start, end).join('\n');
}

export function parseCardBody(titleRaw: string): CardBody {
  const text = titleRaw.replace(/\r\n?/g, '\n');
  const idx = text.indexOf('\n');
  if (idx === -1) return { title: text, notes: '' };
  return { title: text.slice(0, idx), notes: trimBlankLines(text.slice(idx + 1)) };
}

export function serializeCardBody(body: CardBody): string {
  const title = body.title.replace(/\s*\n+\s*/g, ' ').trim();
  const notes = trimBlankLines(body.notes);
  return notes ? `${title}\n${notes}` : title;
}
