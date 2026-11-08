import { CardBody, serializeCardBody } from './cardBody';

type Listener = () => void;

/**
 * Single source of truth for the card popup's current values.
 *
 * UI pieces (some of which, like the CodeMirror editors, keep the first
 * callback they were given) must read and write through this object rather
 * than through captured values, so one field's edit can never overwrite
 * another's. Framework-free on purpose.
 */
export class CardDraft {
  private current: CardBody;
  private readonly original: string;
  private listeners = new Set<Listener>();

  constructor(initial: CardBody) {
    this.current = { title: initial.title, notes: initial.notes };
    // Compare against the normalised form so an untouched card is never dirty.
    this.original = serializeCardBody(this.current);
  }

  get parts(): CardBody {
    return this.current;
  }

  get title() {
    return this.current.title;
  }

  get notes() {
    return this.current.notes;
  }

  setTitle(title: string) {
    if (title === this.current.title) return;
    this.set({ ...this.current, title });
  }

  setNotes(notes: string) {
    if (notes === this.current.notes) return;
    this.set({ ...this.current, notes });
  }

  serialize(): string {
    return serializeCardBody(this.current);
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

  private set(next: CardBody) {
    this.current = next;
    // Copy so a listener unsubscribing mid-notify is safe.
    Array.from(this.listeners).forEach((l) => l());
  }
}
