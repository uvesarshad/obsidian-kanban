import { CardParts, ChecklistEntry, serializeCardParts } from './cardParts';

type Listener = () => void;

/**
 * Single source of truth for the card popup's current values.
 *
 * UI pieces (some of which, like the CodeMirror notes editor, keep the first
 * callback they were given) must read and write through this object rather
 * than through captured values, so one field's edit can never overwrite
 * another's. Framework-free on purpose.
 */
export class CardDraft {
  private current: CardParts;
  private readonly original: string;
  private listeners = new Set<Listener>();

  constructor(initial: CardParts) {
    this.current = {
      title: initial.title,
      notes: initial.notes,
      checklist: initial.checklist.map((e) => ({ ...e })),
    };
    // Compare against the normalised form so an untouched card is never dirty.
    this.original = serializeCardParts(this.current);
  }

  get parts(): CardParts {
    return this.current;
  }

  get title() {
    return this.current.title;
  }

  get notes() {
    return this.current.notes;
  }

  get checklist() {
    return this.current.checklist;
  }

  setTitle(title: string) {
    this.set({ ...this.current, title });
  }

  setNotes(notes: string) {
    this.set({ ...this.current, notes });
  }

  setChecklist(checklist: ChecklistEntry[]) {
    this.set({ ...this.current, checklist });
  }

  updateChecklist(fn: (list: ChecklistEntry[]) => ChecklistEntry[]) {
    this.setChecklist(fn(this.current.checklist));
  }

  serialize(): string {
    return serializeCardParts(this.current);
  }

  isDirty(): boolean {
    return this.serialize() !== this.original;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private set(next: CardParts) {
    this.current = next;
    // Copy so a listener unsubscribing mid-notify is safe.
    Array.from(this.listeners).forEach((l) => l());
  }
}
