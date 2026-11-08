import { describe, expect, it, vi } from 'vitest';

import { delegateLatest } from '../../src/components/MarkdownRenderer/latestRef';

describe('delegateLatest', () => {
  it('calls the newest callback, not the one present when it was created', () => {
    const first = vi.fn((n: number) => 'first' + n);
    const second = vi.fn((n: number) => 'second' + n);
    const ref = { current: { onChange: first as (n: number) => string } };
    const call = delegateLatest(ref, 'onChange');

    expect(call(1)).toBe('first1');
    ref.current = { onChange: second };
    expect(call(2)).toBe('second2');
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledWith(2);
  });

  it('returns the fallback when the callback is missing', () => {
    const ref: { current: { onEnter?: () => boolean } } = { current: {} };
    const call = delegateLatest(ref, 'onEnter', false);
    expect(call()).toBe(false);
    ref.current = { onEnter: () => true };
    expect(call()).toBe(true);
  });

  it('does not throw for an optional callback that was removed', () => {
    const ref: { current: { onPaste?: (e: string) => void } } = { current: { onPaste: vi.fn() } };
    const call = delegateLatest(ref, 'onPaste');
    ref.current = {};
    expect(() => call('x')).not.toThrow();
  });
});
