// Binding logic for drag handles, kept free of DOM and Preact imports so it can
// be unit tested in plain Node (see test/dnd/handleBinder.test.ts).
//
// Preact calls a ref callback with `null` and then with the element whenever the
// ref function identity changes between renders, and once with `null` on unmount.
// It ignores anything the callback returns. A binder therefore has to own its own
// cleanup: it remembers the element it is bound to and the function that undoes
// the binding, so that
//   - binding the same element again is a no-op,
//   - binding `null` removes the listeners,
//   - binding a different element moves the listeners to it.

export interface HandleEventTarget {
  addEventListener(type: string, listener: (e: any) => void, options?: any): void;
  removeEventListener(type: string, listener: (e: any) => void, options?: any): void;
}

export type HandleBinder<T> = ((el: T | null) => void) & {
  /** The element listeners are currently attached to, if any. */
  readonly boundElement: T | null;
};

/**
 * Create a ref callback that attaches listeners via `attach` at most once per
 * element. `attach` must return a function that removes what it added.
 */
export function createHandleBinder<T>(attach: (el: T) => () => void): HandleBinder<T> {
  let boundElement: T | null = null;
  let cleanup: (() => void) | null = null;

  const bind = (el: T | null) => {
    if (el === boundElement) return;

    if (cleanup) {
      const prev = cleanup;
      cleanup = null;
      boundElement = null;
      prev();
    }

    if (!el) return;

    boundElement = el;
    cleanup = attach(el);
  };

  Object.defineProperty(bind, 'boundElement', {
    get: () => boundElement,
  });

  return bind as HandleBinder<T>;
}

/**
 * Attach the two listeners a drag handle needs and return a function that
 * removes exactly those listeners.
 */
export function attachDragHandleListeners(
  handle: HandleEventTarget,
  onPointerDown: (e: any) => void,
  onTouchStart: (e: any) => void
): () => void {
  handle.addEventListener('pointerdown', onPointerDown);
  handle.addEventListener('touchstart', onTouchStart);

  return () => {
    handle.removeEventListener('pointerdown', onPointerDown);
    handle.removeEventListener('touchstart', onTouchStart);
  };
}
