/**
 * The card popup edits three parts of a card: title, notes and checklist.
 * They are all stored inside the card's own markdown (no new file format):
 *
 *   - [ ] Title line
 *     Notes lines...
 *     - [ ] checklist item
 *     - [x] done item
 *
 * Cards written by hand or by the original plugin parse fine, and cards saved
 * from the popup remain plain markdown.
 */

export interface ChecklistEntry {
  checked: boolean;
  checkChar: string;
  text: string;
}

export interface CardParts {
  title: string;
  notes: string;
  checklist: ChecklistEntry[];
}

// Trim blank lines around notes but keep the first line's indentation.
const trimNotes = (s: string) => s.replace(/^(\s*\n)+/, '').trimEnd();

const checklistRe = /^[-+*]\s+\[(.)\]\s?(.*)$/;

export function parseCardParts(titleRaw: string): CardParts {
  const lines = titleRaw.split(/\r?\n/);
  const title = lines[0] ?? '';
  const noteLines: string[] = [];
  const checklist: ChecklistEntry[] = [];

  // Only top-level checklist lines become popup checklist rows. Indented
  // checkboxes and code blocks stay in the notes so they survive untouched.
  let inFence = false;

  for (const line of lines.slice(1)) {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;

    const match = inFence ? null : line.match(checklistRe);

    if (match) {
      const checkChar = match[1];
      checklist.push({
        checked: checkChar !== ' ',
        checkChar,
        text: match[2],
      });
    } else {
      noteLines.push(line);
    }
  }

  return { title, notes: trimNotes(noteLines.join('\n')), checklist };
}

export function serializeCardParts(parts: CardParts): string {
  const out: string[] = [parts.title.replace(/\n+/g, ' ').trim()];

  const notes = trimNotes(parts.notes);
  if (notes) out.push(notes);

  for (const entry of parts.checklist) {
    out.push(`- [${entry.checked ? entry.checkChar : ' '}] ${entry.text}`.trimEnd());
  }

  return out.join('\n').trim();
}

export function checklistProgress(checklist: ChecklistEntry[]) {
  return {
    done: checklist.filter((e) => e.checked).length,
    total: checklist.length,
  };
}
