const lineBreak = /\r\n|\r|\n/;

export interface NameAndRest {
  /** The first line of the card, without its line break. */
  name: string;
  /**
   * Everything after the name, starting with the line break that ended it
   * (so `name + rest` is always the original text). Empty for a one-line card.
   */
  rest: string;
}

/**
 * Splits raw card text into its name (first line) and the rest (notes,
 * checklist, ...). Works with \n, \r\n and \r line breaks.
 */
export function splitNameAndRest(titleRaw: string): NameAndRest {
  const raw = titleRaw ?? '';
  const match = lineBreak.exec(raw);
  if (!match) return { name: raw, rest: '' };
  return { name: raw.slice(0, match.index), rest: raw.slice(match.index) };
}

/**
 * Puts an edited name back in front of the untouched rest. The name is kept on
 * one line: line breaks inside it (e.g. from pasting) become single spaces, and
 * surrounding whitespace is trimmed. `rest` is appended exactly as given.
 */
export function joinNameAndRest(name: string, rest: string): string {
  const oneLine = (name ?? '')
    .split(lineBreak)
    .map((part) => part.trim())
    .filter(Boolean)
    .join(' ');
  return oneLine + (rest ?? '');
}
