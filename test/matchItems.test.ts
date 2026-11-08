// A10: cards keep their identity across an external edit that moves them.
import { describe, expect, it, vi } from 'vitest';

import './parse/globals';
import { withExtraObsidianClasses } from './parse/obsidianMock';

vi.mock('obsidian', async (orig) => withExtraObsidianClasses(await orig()));
vi.mock('obsidian-daily-notes-interface', () => ({}));
vi.mock('choices.js', () => ({ default: class {} }));

const { alignBoards, alignItems, matchItems } = await import('src/helpers/matchItems');
const { ListFormat } = await import('src/parsers/List');
const { makeStateManager } = await import('./parse/boards');

const card = (titleRaw: string, extra: { blockId?: string; checkChar?: string } = {}) => ({
  data: { titleRaw, checkChar: ' ', ...extra },
});
const cards = (...texts: string[]) => texts.map((t) => card(t));

describe('matchItems', () => {
  it('maps identical lanes to themselves', () => {
    expect(matchItems(cards('a', 'b', 'c'), cards('a', 'b', 'c'))).toEqual([0, 1, 2]);
  });

  it('handles empty lanes', () => {
    expect(matchItems([], [])).toEqual([]);
    expect(matchItems([], cards('a', 'b'))).toEqual([-1, -1]);
    expect(matchItems(cards('a', 'b'), [])).toEqual([]);
  });

  it('follows a card inserted at the top', () => {
    expect(matchItems(cards('a', 'b', 'c'), cards('new', 'a', 'b', 'c'))).toEqual([-1, 0, 1, 2]);
  });

  it('follows a card deleted from the middle', () => {
    expect(matchItems(cards('a', 'b', 'c', 'd'), cards('a', 'c', 'd'))).toEqual([0, 2, 3]);
  });

  it('follows a reorder', () => {
    expect(matchItems(cards('a', 'b', 'c'), cards('c', 'a', 'b'))).toEqual([2, 0, 1]);
  });

  it('maps duplicates in order', () => {
    expect(matchItems(cards('x', 'a', 'x', 'x'), cards('x', 'x', 'a', 'x'))).toEqual([0, 2, 1, 3]);
    // One more duplicate than before: the extra one is the last, and it is new.
    expect(matchItems(cards('x', 'x'), cards('x', 'x', 'x', 'x'))).toEqual([0, 1, -1, -1]);
  });

  it('prefers block ids over text', () => {
    const old = [card('one', { blockId: 'b1' }), card('two', { blockId: 'b2' })];
    const next = [card('two (edited)', { blockId: 'b2' }), card('one', { blockId: 'b1' })];
    expect(matchItems(old, next)).toEqual([1, 0]);
  });

  it('lets a block id win over identical text elsewhere', () => {
    const old = [card('same'), card('same', { blockId: 'b1' })];
    const next = [card('same', { blockId: 'b1' }), card('same')];
    expect(matchItems(old, next)).toEqual([1, 0]);
  });

  it('keeps identity when only the text of one card changed', () => {
    expect(matchItems(cards('a', 'b', 'c'), cards('a', 'b edited', 'c'))).toEqual([0, 1, 2]);
  });

  it('keeps identity when the check state changed', () => {
    const old = [card('a'), card('b')];
    const next = [card('b', { checkChar: 'x' }), card('a')];
    expect(matchItems(old, next)).toEqual([1, 0]);
  });

  it('prefers an exact text and check match over a text-only match', () => {
    const old = [card('t', { checkChar: 'x' }), card('t')];
    const next = [card('t'), card('t', { checkChar: 'x' })];
    expect(matchItems(old, next)).toEqual([1, 0]);
  });

  it('claims each old card at most once', () => {
    const match = matchItems(cards('a', 'b', 'c'), cards('z', 'a', 'y', 'b', 'x'));
    const used = match.filter((i) => i !== -1);
    expect(new Set(used).size).toBe(used.length);
  });
});

describe('alignItems', () => {
  it('lines the old cards up with the new ones and records the real order', () => {
    const old = cards('a', 'b', 'c');
    const next = cards('new', 'a', 'b', 'c');
    const aligned = alignItems(old, next);
    expect(aligned.old).toEqual([old[0], old[1], old[2]]);
    expect(aligned.next.map((c) => c.data.titleRaw)).toEqual(['a', 'b', 'c', 'new']);
    expect(aligned.order).toEqual([1, 2, 3, 0]);
    expect(aligned.isIdentity).toBe(false);
  });

  it('puts old cards with no counterpart at the tail of the old side', () => {
    const old = cards('a', 'b', 'c');
    const aligned = alignItems(old, cards('c', 'a'));
    expect(aligned.old.map((c) => c.data.titleRaw)).toEqual(['c', 'a', 'b']);
    expect(aligned.next.map((c) => c.data.titleRaw)).toEqual(['c', 'a']);
  });

  it('is the identity when nothing moved', () => {
    expect(alignItems(cards('a', 'b'), cards('a', 'b')).isIdentity).toBe(true);
    expect(alignItems(cards('a', 'b'), cards('a', 'b', 'c')).isIdentity).toBe(true);
    expect(alignItems(cards('a', 'b', 'c'), cards('a', 'b')).isIdentity).toBe(true);
    expect(alignItems(cards('a', 'b'), cards('a', 'b edited')).isIdentity).toBe(true);
  });
});

describe('alignBoards', () => {
  it('leaves boards alone when no lane moved', () => {
    const board = { children: [{ children: cards('a', 'b') }] };
    const next = { children: [{ children: cards('a', 'b') }] };
    const aligned = alignBoards(board, next);
    expect(aligned.old).toBe(board);
    expect(aligned.next).toBe(next);
    expect(aligned.restore(board)).toBe(board);
  });

  it('restores the real card order after patching', () => {
    const old = { children: [{ children: cards('a', 'b', 'c') }, { children: cards('z') }] };
    const next = {
      children: [{ children: cards('c', 'a', 'new', 'b') }, { children: cards('z') }],
    };
    const aligned = alignBoards(old, next);
    // Stand in for diff + patch: the patched lane holds the new cards.
    const patched = { children: aligned.next.children.map((lane) => ({ ...lane })) };
    const restored = aligned.restore(patched);
    expect(restored.children[0].children.map((c) => c.data.titleRaw)).toEqual([
      'c',
      'a',
      'new',
      'b',
    ]);
    expect(restored.children[1]).toBe(patched.children[1]);
  });
});

describe('ListFormat.mdToBoard keeps card identity (integration)', () => {
  const HEAD = '---\n\nkanban-plugin: board\n\n---\n\n';
  const TAIL = '\n%% kanban:settings\n```\n{"kanban-plugin":"board"}\n```\n%%';
  const board = (lanes: Record<string, string[]>) =>
    HEAD +
    Object.entries(lanes)
      .map(([title, texts]) => `## ${title}\n\n${texts.map((t) => `- [ ] ${t}\n`).join('')}\n`)
      .join('') +
    TAIL;

  const texts = (n: number) => Array.from({ length: n }, (_, i) => `Card number ${i}`);
  const itemsOf = (b: any, lane = 0) => b.children[lane].children as any[];

  function parseTwice(before: string, after: string) {
    const sm = makeStateManager() as any;
    const format = new ListFormat(sm);
    const first = format.mdToBoard(before);
    sm.state = first;
    const second = format.mdToBoard(after);
    return { first, second };
  }

  it('inserting at the top of a 200-card lane makes 1 new object and reuses 200', () => {
    const cardsBefore = texts(200);
    const { first, second } = parseTwice(
      board({ Todo: cardsBefore }),
      board({ Todo: ['Brand new card', ...cardsBefore] })
    );

    const before = new Set(itemsOf(first));
    const after = itemsOf(second);
    expect(after).toHaveLength(201);
    expect(after.filter((item) => before.has(item))).toHaveLength(200);
    expect(after.filter((item) => !before.has(item))).toHaveLength(1);
    expect(after[0].data.titleRaw).toBe('Brand new card');
    expect(after.slice(1).map((i) => i.data.titleRaw)).toEqual(cardsBefore);
    expect(after.slice(1).map((i) => i.id)).toEqual(itemsOf(first).map((i) => i.id));
  });

  it('deleting from the middle reuses everything else', () => {
    const cardsBefore = texts(50);
    const cardsAfter = cardsBefore.filter((_, i) => i !== 10);
    const { first, second } = parseTwice(board({ Todo: cardsBefore }), board({ Todo: cardsAfter }));
    const before = new Set(itemsOf(first));
    expect(itemsOf(second)).toHaveLength(49);
    expect(itemsOf(second).every((item) => before.has(item))).toBe(true);
  });

  it('an edited card keeps its id and is the only new object', () => {
    const cardsBefore = texts(20);
    const cardsAfter = cardsBefore.slice();
    cardsAfter[5] = 'Card number 5, edited';
    const { first, second } = parseTwice(board({ Todo: cardsBefore }), board({ Todo: cardsAfter }));
    const before = new Set(itemsOf(first));
    const after = itemsOf(second);
    expect(after.filter((item) => !before.has(item))).toHaveLength(1);
    expect(after[5].id).toBe(itemsOf(first)[5].id);
    expect(after[5].data.titleRaw).toBe('Card number 5, edited');
  });

  it('a reorder reuses every card and puts them in the new order', () => {
    const { first, second } = parseTwice(
      board({ Todo: ['a', 'b', 'c'] }),
      board({ Todo: ['c', 'a', 'b'] })
    );
    const [a, b, c] = itemsOf(first);
    expect(itemsOf(second)).toEqual([c, a, b]);
    expect(itemsOf(second).map((i) => i.id)).toEqual([c.id, a.id, b.id]);
  });

  it('moving a card between lanes still works (new object there, gone here)', () => {
    const { second } = parseTwice(
      board({ Todo: ['a', 'b'], Done: ['c'] }),
      board({ Todo: ['a'], Done: ['c', 'b'] })
    );
    expect(itemsOf(second, 0).map((i) => i.data.titleRaw)).toEqual(['a']);
    expect(itemsOf(second, 1).map((i) => i.data.titleRaw)).toEqual(['c', 'b']);
  });

  it('matches a fresh parse of the new text, ids aside', () => {
    const cardsBefore = texts(30);
    const cardsAfter = ['Top', ...cardsBefore.slice(0, 10), 'Edited', ...cardsBefore.slice(11)];
    const { second } = parseTwice(board({ Todo: cardsBefore }), board({ Todo: cardsAfter }));
    const fresh = new ListFormat(makeStateManager() as any).mdToBoard(board({ Todo: cardsAfter }));
    const strip = (items: any[]) => JSON.parse(JSON.stringify(items.map((i) => i.data)));
    expect(strip(itemsOf(second))).toEqual(strip(itemsOf(fresh)));
  });

  it('an externally edited card gets fresh search text (and only that card)', () => {
    const cardsBefore = ['Alpha card', 'Beta card', 'Gamma card'];
    const sm = makeStateManager() as any;
    const format = new ListFormat(sm);
    const first = format.mdToBoard(board({ Todo: cardsBefore }));
    sm.state = first;
    const second = format.mdToBoard(
      board({ Todo: ['Alpha card', 'Beta renamed zebra', 'Gamma card'] })
    );

    const [a, b, c] = itemsOf(second);
    expect(b.data.titleSearch).toContain('zebra');
    expect(b.data.titleSearch).not.toContain('beta card');
    expect(b.data.titleSearchRaw).toContain('zebra');
    expect(a.data.titleSearch).toContain('alpha');
    expect(c.data.titleSearch).toContain('gamma');
    // untouched cards are the very same objects
    expect(a).toBe(itemsOf(first)[0]);
    expect(c).toBe(itemsOf(first)[2]);
  });

  it('search text follows an edit made in the card notes too', () => {
    const sm = makeStateManager() as any;
    const format = new ListFormat(sm);
    const first = format.mdToBoard(board({ Todo: ['Task\n  old notes'] }));
    sm.state = first;
    const second = format.mdToBoard(board({ Todo: ['Task\n  quokka notes'] }));
    expect(itemsOf(second)[0].data.titleSearch).toContain('quokka');
    expect(itemsOf(second)[0].data.titleSearch).not.toContain('old notes');
  });
});
