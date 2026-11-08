import { describe, expect, it } from 'vitest';

import { RunToken } from '../../src/components/MarkdownRenderer/latestRef';

describe('RunToken', () => {
  it('only the newest run is current', () => {
    const t = new RunToken();
    const a = t.begin();
    expect(t.isCurrent(a)).toBe(true);
    const b = t.begin();
    expect(t.isCurrent(a)).toBe(false);
    expect(t.isCurrent(b)).toBe(true);
  });

  it('invalidate() supersedes an in-flight run (e.g. on unload)', () => {
    const t = new RunToken();
    const a = t.begin();
    t.invalidate();
    expect(t.isCurrent(a)).toBe(false);
  });
});
