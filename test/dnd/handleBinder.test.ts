import { describe, expect, it } from 'vitest';

import {
  HandleEventTarget,
  attachDragHandleListeners,
  createHandleBinder,
} from '../../src/dnd/util/handleBinder';

// Minimal event target that records live listeners per event type.
class FakeTarget implements HandleEventTarget {
  listeners = new Map<string, Set<(e: any) => void>>();

  addEventListener(type: string, listener: (e: any) => void) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(listener);
  }

  removeEventListener(type: string, listener: (e: any) => void) {
    this.listeners.get(type)?.delete(listener);
  }

  count(type: string) {
    return this.listeners.get(type)?.size ?? 0;
  }

  dispatch(type: string, e: any = {}) {
    for (const l of this.listeners.get(type) ?? []) l(e);
  }
}

// Mirrors useDragHandle: each bind creates fresh handler closures, exactly like
// the real code does per element.
function makeBinder() {
  let pointerDowns = 0;
  const bind = createHandleBinder<FakeTarget>((el) =>
    attachDragHandleListeners(
      el,
      () => pointerDowns++,
      () => {}
    )
  );
  return { bind, pointerDowns: () => pointerDowns };
}

// What Preact does to a ref callback whose identity changes on every render
// (node_modules/preact/src/diff/children.js): old ref(null), then new ref(el).
function simulateInlineRefRerender(bind: (el: FakeTarget | null) => void, el: FakeTarget) {
  bind(null);
  bind(el);
}

describe('createHandleBinder', () => {
  it('binding the same element N times leaves exactly one listener pair', () => {
    const { bind, pointerDowns } = makeBinder();
    const el = new FakeTarget();

    for (let i = 0; i < 50; i++) bind(el);

    expect(el.count('pointerdown')).toBe(1);
    expect(el.count('touchstart')).toBe(1);

    el.dispatch('pointerdown');
    expect(pointerDowns()).toBe(1);
  });

  it('survives the null/el ref cycle of many re-renders with one listener pair', () => {
    const { bind, pointerDowns } = makeBinder();
    const el = new FakeTarget();
    bind(el);

    for (let i = 0; i < 200; i++) simulateInlineRefRerender(bind, el);

    expect(el.count('pointerdown')).toBe(1);
    expect(el.count('touchstart')).toBe(1);
    el.dispatch('pointerdown');
    expect(pointerDowns()).toBe(1);
  });

  it('ref(null) removes the listeners', () => {
    const { bind } = makeBinder();
    const el = new FakeTarget();

    bind(el);
    bind(el);
    bind(null);

    expect(el.count('pointerdown')).toBe(0);
    expect(el.count('touchstart')).toBe(0);
    expect(bind.boundElement).toBeNull();

    // A second null is harmless.
    bind(null);
    expect(el.count('pointerdown')).toBe(0);
  });

  it('binding a different element moves the listeners', () => {
    const { bind } = makeBinder();
    const a = new FakeTarget();
    const b = new FakeTarget();

    bind(a);
    bind(b);

    expect(a.count('pointerdown')).toBe(0);
    expect(a.count('touchstart')).toBe(0);
    expect(b.count('pointerdown')).toBe(1);
    expect(b.count('touchstart')).toBe(1);
    expect(bind.boundElement).toBe(b);

    // And back again.
    bind(a);
    expect(a.count('pointerdown')).toBe(1);
    expect(b.count('pointerdown')).toBe(0);
  });

  it('can rebind after being cleared', () => {
    const { bind } = makeBinder();
    const el = new FakeTarget();

    bind(el);
    bind(null);
    bind(el);

    expect(el.count('pointerdown')).toBe(1);
    expect(el.count('touchstart')).toBe(1);
  });
});
