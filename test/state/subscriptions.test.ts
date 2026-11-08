import { describe, expect, it, vi } from 'vitest';

import { StateManager } from '../../src/StateManager';

// Only the subscription bookkeeping is under test. Stub StateManager's heavier imports
// (parser, UI helpers), which need a browser/Obsidian runtime just to load.
vi.mock('../../src/components/helpers', () => ({}));
vi.mock('../../src/parsers/List', () => ({}));
vi.mock('../../src/parsers/common', () => ({}));
vi.mock('../../src/parsers/helpers/hydrateBoard', () => ({}));
vi.mock('../../src/parsers/helpers/inlineMetadata', () => ({}));
vi.mock('../../src/settingHelpers', () => ({}));

// Bypass the constructor (it needs a live view); only the subscription bookkeeping is exercised.
function bareManager(): StateManager {
  const sm = Object.create(StateManager.prototype) as StateManager;
  sm.stateReceivers = new Set();
  sm.settingsNotifiers = new Map();
  return sm;
}

describe('StateManager subscriptions (A12)', () => {
  it('state unsubscribe removes exactly the receiver that was added', () => {
    const sm = bareManager();
    const a = vi.fn();
    const b = vi.fn();
    const offA = sm.subscribeState(a);
    sm.subscribeState(b);

    offA();
    sm.stateReceivers.forEach((r) => r({} as any));

    expect(a).not.toHaveBeenCalled();
    expect(b).toHaveBeenCalledTimes(1);
    expect(sm.stateReceivers.size).toBe(1);
  });

  it('leaves no residue after every subscriber unsubscribes', () => {
    const sm = bareManager();
    const offs: Array<() => void> = [];

    for (let i = 0; i < 1000; i++) {
      offs.push(sm.subscribeState(() => {}));
      offs.push(sm.subscribeSetting('date-format', () => {}));
      offs.push(sm.subscribeSetting('tag-colors', () => {}));
    }

    expect(sm.stateReceivers.size).toBe(1000);
    expect(sm.settingsNotifiers.get('date-format').size).toBe(1000);

    offs.forEach((off) => off());
    offs.forEach((off) => off()); // double unsubscribe is harmless

    expect(sm.stateReceivers.size).toBe(0);
    expect(sm.settingsNotifiers.size).toBe(0);
  });

  it('notifies remaining setting subscribers in subscription order', () => {
    const sm = bareManager();
    const calls: string[] = [];
    sm.subscribeSetting('date-format', () => calls.push('a'));
    const offB = sm.subscribeSetting('date-format', () => calls.push('b'));
    sm.subscribeSetting('date-format', () => calls.push('c'));

    offB();
    sm.settingsNotifiers.get('date-format').forEach((fn) => fn());

    expect(calls).toEqual(['a', 'c']);
  });

  it('a subscriber that unsubscribes during notification does not skip its neighbour', () => {
    const sm = bareManager();
    const calls: string[] = [];
    // eslint-disable-next-line prefer-const
    let offA: () => void;
    offA = sm.subscribeSetting('date-format', () => {
      calls.push('a');
      offA();
    });
    sm.subscribeSetting('date-format', () => calls.push('b'));

    sm.settingsNotifiers.get('date-format').forEach((fn) => fn());

    expect(calls).toEqual(['a', 'b']);
  });
});
