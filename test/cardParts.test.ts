import { describe, expect, it } from 'vitest';

import { parseCardParts, serializeCardParts } from '../src/components/Item/cardParts';

describe('cardParts', () => {
  it('round-trips title, notes and checklist', () => {
    const raw = 'Fix bug\nsome notes\n- [ ] one\n- [x] two';
    expect(serializeCardParts(parseCardParts(raw))).toBe(raw);
  });

  it('keeps indented checkboxes and fenced code in the notes', () => {
    const raw = 'T\n  - [ ] indented\n```\n- [ ] in code\n```\n- [ ] real';
    const parts = parseCardParts(raw);
    expect(parts.checklist).toHaveLength(1);
    expect(serializeCardParts(parts)).toBe(raw);
  });
});
