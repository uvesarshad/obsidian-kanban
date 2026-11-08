/**
 * Helpers for code that is created once (e.g. a CodeMirror editor built in a
 * `useEffect(..., [])`) but must always call the newest version of a callback.
 */

export interface LatestRef<T> {
  current: T;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyFn = (...args: any[]) => any;

/**
 * Returns a stable function that forwards to `ref.current[key]` at call time.
 * If the callback is missing, it returns `fallback`.
 */
export function delegateLatest<T extends object, K extends keyof T>(
  ref: LatestRef<T>,
  key: K,
  fallback?: ReturnType<Extract<T[K], AnyFn>>
): (...args: Parameters<Extract<T[K], AnyFn>>) => ReturnType<Extract<T[K], AnyFn>> {
  return (...args) => {
    const fn = ref.current[key] as unknown as AnyFn | undefined;
    return fn ? fn(...args) : (fallback as ReturnType<Extract<T[K], AnyFn>>);
  };
}

/**
 * Monotonic token for async work that can be superseded. `begin()` invalidates
 * every earlier token; `isCurrent(token)` tells a continuation whether it is
 * still the newest run.
 */
export class RunToken {
  private id = 0;

  begin(): number {
    return ++this.id;
  }

  isCurrent(token: number): boolean {
    return token === this.id;
  }

  invalidate() {
    this.id++;
  }
}
