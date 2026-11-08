// Differential tests: the chunked parser must return exactly what the old
// one-pass parser returns (A3, docs/plan/26-11-08-audit-performance.md).
import { describe, expect, it, vi } from 'vitest';

import './globals';
import { withExtraObsidianClasses } from './obsidianMock';

vi.mock('obsidian', async (orig) => withExtraObsidianClasses(await orig()));
vi.mock('obsidian-daily-notes-interface', () => ({}));
vi.mock('choices.js', () => ({ default: class {} }));

const { BoardPieceCache, findBoardPieces } = await import('src/parsers/chunkedParse');
const { edgeCases, makeBoard, makeRandomBoard, makeStateManager, makeVault, rng } = await import(
  './boards'
);
const {
  astChunked,
  astMonolithic,
  boardShape,
  outcome,
  parseBoardChunked,
  parseBoardMonolithic,
  treeShape,
} = await import('./oracle');

const PIECE_SIZES = [1, 2, 3, 7, undefined, Infinity];

/** Deep equality; JSON first because vitest's toEqual is slow on big trees. */
function expectSame(got: unknown, want: unknown) {
  if (JSON.stringify(got) === JSON.stringify(want)) return;
  expect(got).toEqual(want);
}

function expectSameParse(md: string, cardsPerPiece?: number, settings?: Record<string, any>) {
  const sm = makeStateManager(settings);
  const cache = new BoardPieceCache();

  const oldTree = outcome(() => treeShape(astMonolithic(sm, md)));
  const newTree = outcome(() => treeShape(astChunked(sm, md, cache, cardsPerPiece)));
  expectSame(newTree, oldTree);

  const oldBoard = outcome(() => boardShape(parseBoardMonolithic(sm, md)));
  const newBoard = outcome(() => boardShape(parseBoardChunked(sm, md)));
  expectSame(newBoard, oldBoard);

  return cache.stats;
}

describe('chunked parse matches the one-pass parse', () => {
  for (const [name, md] of Object.entries(edgeCases)) {
    it(`edge case: ${name}`, () => {
      for (const size of PIECE_SIZES) expectSameParse(md, size);
    });
  }

  it('synthetic boards from the audit benchmark', () => {
    for (const notes of [false, true]) {
      for (const [lanes, per] of [
        [1, 60],
        [3, 40],
        [5, 25],
      ]) {
        for (const size of [2, undefined, Infinity]) {
          expectSameParse(makeBoard(lanes, per, notes), size);
        }
      }
    }
  });

  it('seeded random boards (risky top-level lines between cards)', () => {
    const r = rng(42);
    for (let seed = 1; seed <= 250; seed++) {
      const eol = seed % 7 === 0 ? '\r\n' : seed % 11 === 0 ? '\r' : '\n';
      const md = makeRandomBoard(seed, { eol, risky: seed % 3 === 0 ? 0.5 : 0.15 });
      const size = 1 + Math.floor(r() * 6);
      expectSameParse(md, size);
    }
  });

  it('with move-tags/move-dates off and metadata in the title', () => {
    const settings = {
      'move-tags': false,
      'move-dates': false,
      'move-task-metadata': false,
      'inline-metadata-position': 'metadata-table',
    };
    for (const name of ['links', 'basic', 'longLaneManyCuts']) {
      expectSameParse(edgeCases[name], 3, settings);
    }
    for (let seed = 500; seed < 540; seed++) expectSameParse(makeRandomBoard(seed), 2, settings);
  });

  it('with other date/time triggers', () => {
    const settings = { 'date-trigger': '📅', 'time-trigger': '⏰' };
    const md = edgeCases.links.replace(/@@\{/g, '⏰{').replace(/@\{/g, '📅{');
    expectSameParse(md, 2, settings);
  });

  it('errors the same way on broken boards', () => {
    const missingEmbed = edgeCases.basic.replace('- [ ] One', '- [ ] One ![x](Nowhere.md)');
    expectSameParse(missingEmbed, 1);
    expectSameParse('no frontmatter\n## A\n- [ ] a', 1);
    expectSameParse('---\nkanban-plugin: board\n## never closed\n- [ ] a\n', 1);
  });

  it('falls back to one pass when the board has link definitions', () => {
    const stats = expectSameParse(edgeCases.definitions, 1);
    expect(stats.fellBack).toBe(true);
    const noDefs = expectSameParse(edgeCases.colonBracketNoDefinition, 1);
    expect(noDefs.fellBack).toBe(false);
  });

  it('actually splits the boards it is meant to split', () => {
    const stats = expectSameParse(makeBoard(4, 100, true));
    expect(stats.fellBack).toBe(false);
    expect(stats.mergedCuts).toBe(0);
    expect(stats.pieces).toBeGreaterThan(10);
  });

  it('drops unsafe cuts instead of splitting inside code or html', () => {
    for (const name of ['unclosedTopLevelFence', 'htmlCommentSpanning', 'fenceBetweenCards']) {
      const stats = expectSameParse(edgeCases[name], 1);
      expect(stats.mergedCuts).toBeGreaterThan(0);
    }
  });
});

describe('piece finder', () => {
  it('cuts at headings and every Nth card, and counts lines like micromark', () => {
    const md = '---\na: b\n---\n## A\r\n- [ ] 1\r- [ ] 2\n- [ ] 3\n## B\n- - -\n- \n- [ ] 4';
    const pieces = findBoardPieces(md, 2);
    expect(
      pieces.map((p) => [p.kind, md.slice(p.start, p.end).split(/\r\n|\r|\n/)[0], p.line])
    ).toEqual([
      ['start', '---', 1],
      ['heading', '## A', 4],
      ['card', '- [ ] 3', 7],
      ['heading', '## B', 8],
    ]);
  });
});

describe('piece cache', () => {
  function parseTwice(md1: string, md2: string, sm = makeStateManager()) {
    const cache = new BoardPieceCache();
    parseBoardChunked(sm, md1, cache);
    const second = parseBoardChunked(sm, md2, cache);
    return { second, stats: { ...cache.stats }, sm, cache };
  }

  it('re-parsing unchanged text skips tokenizing and gives the same board', () => {
    const md = makeBoard(5, 60, true);
    const { second, stats, sm } = parseTwice(md, md);
    expect(stats.misses).toBe(0);
    expect(stats.hits).toBe(stats.pieces);
    expect(boardShape(second)).toEqual(boardShape(parseBoardMonolithic(sm, md)));
  });

  it('editing one card re-tokenizes only its piece', () => {
    const md = makeBoard(5, 60, true);
    const edited = md.replace('Card 130 with', 'Card 130 was edited, with');
    const { second, stats, sm } = parseTwice(md, edited);
    expect(stats.misses).toBe(1);
    expect(boardShape(second)).toEqual(boardShape(parseBoardMonolithic(sm, edited)));
  });

  it('inserting a card shifts later pieces but stays identical', () => {
    const md = makeBoard(3, 60, true);
    const inserted = md.replace('## Lane 0\n\n', '## Lane 0\n\n- [ ] New first card\n');
    const { sm } = parseTwice(md, inserted);
    expect(treeShape(astChunked(sm, inserted))).toEqual(treeShape(astMonolithic(sm, inserted)));
    const cache = new BoardPieceCache();
    parseBoardChunked(sm, md, cache);
    expect(boardShape(parseBoardChunked(sm, inserted, cache))).toEqual(
      boardShape(parseBoardMonolithic(sm, inserted))
    );
    // Swap the order of lanes: every piece is a hit at a new offset.
    const lanes = inserted.split(/(?=^## )/m);
    const swapped = [lanes[0], lanes[2], lanes[1], ...lanes.slice(3)].join('');
    expect(treeShape(astChunked(sm, swapped, cache))).toEqual(
      treeShape(astMonolithic(sm, swapped))
    );
  });

  it('random edits over random boards stay identical across many cached re-parses', () => {
    const r = rng(7);
    for (let seed = 1; seed <= 30; seed++) {
      const sm = makeStateManager();
      const cache = new BoardPieceCache();
      let md = makeRandomBoard(seed, { maxCards: 30 });
      for (let step = 0; step < 5; step++) {
        const lines = md.split('\n');
        const at = 6 + Math.floor(r() * (lines.length - 6));
        const op = r();
        if (op < 0.33) lines.splice(at, 1);
        else if (op < 0.66) lines.splice(at, 0, `- [ ] inserted ${step} #t${step}`);
        else lines[at] = lines[at] + ' edited';
        md = lines.join('\n');
        const size = 1 + Math.floor(r() * 4);
        const got = outcome(() => treeShape(astChunked(sm, md, cache, size)));
        expectSame(
          got,
          outcome(() => treeShape(astMonolithic(sm, md)))
        );
        expectSame(
          outcome(() => boardShape(parseBoardChunked(sm, md, cache))),
          outcome(() => boardShape(parseBoardMonolithic(sm, md)))
        );
      }
    }
  });

  it('settings applied after tokenizing take effect on cache hits', () => {
    const md = edgeCases.links;
    const sm = makeStateManager();
    const cache = new BoardPieceCache();
    parseBoardChunked(sm, md, cache);

    for (const [key, value] of [
      ['move-tags', false],
      ['move-dates', false],
      ['move-task-metadata', false],
      ['inline-metadata-position', 'metadata-table'],
      ['date-display-format', 'DD/MM/YYYY'],
      ['metadata-keys', []],
    ] as const) {
      sm.settings[key] = value;
      const got = parseBoardChunked(sm, md, cache);
      expect(cache.stats.misses).toBe(0);
      expect(boardShape(got)).toEqual(boardShape(parseBoardMonolithic(sm, md)));
    }
  });

  it('changing the date or time trigger clears the cache', () => {
    const md = edgeCases.links;
    const sm = makeStateManager();
    const cache = new BoardPieceCache();
    parseBoardChunked(sm, md, cache);
    sm.settings['date-trigger'] = '📅';
    const got = parseBoardChunked(sm, md, cache);
    expect(cache.stats.hits).toBe(0);
    expect(boardShape(got)).toEqual(boardShape(parseBoardMonolithic(sm, md)));
  });

  it('vault changes show up on cache hits (linked metadata, new and deleted files)', () => {
    const vault = makeVault();
    const sm = makeStateManager({}, vault);
    const md = edgeCases.links;
    const cache = new BoardPieceCache();
    parseBoardChunked(sm, md, cache);

    vault.frontmatter.set('Notes/Project Alpha.md', { status: 'blocked', owner: 'lee' });
    vault.files.delete('Meeting');
    vault.files.set('Missing Note', {
      path: 'Notes/Missing Note.md',
      basename: 'Missing Note',
      extension: 'md',
      stat: { mtime: 1, ctime: 1, size: 1 },
    });
    vault.frontmatter.set('Notes/Missing Note.md', { status: 'new' });

    const got = parseBoardChunked(sm, md, cache);
    expect(cache.stats.misses).toBe(0);
    expect(boardShape(got)).toEqual(boardShape(parseBoardMonolithic(sm, md)));

    // And directly: a card linking one note picks up that note's new metadata.
    const single =
      '---\nkanban-plugin: board\n---\n\n## A\n\n- [ ] see [[Project Alpha]]\n- [ ] see [[Meeting]]\n';
    const cache2 = new BoardPieceCache();
    const before = parseBoardChunked(sm, single, cache2);
    expect(before.children[0].children[0].data.metadata.fileMetadata.status.value).toBe('blocked');
    expect(before.children[0].children[1].data.metadata.fileMetadata).toBeUndefined();
    vault.frontmatter.set('Notes/Project Alpha.md', { status: 'shipped' });
    vault.files.set('Meeting', vault.files.get('Meeting.md'));
    const after = parseBoardChunked(sm, single, cache2);
    expect(cache2.stats.misses).toBe(0);
    expect(after.children[0].children[0].data.metadata.fileMetadata.status.value).toBe('shipped');
    expect(after.children[0].children[1].data.metadata.fileMetadata.status.value).toBe('done');
  });

  it('does not let a later parse change an earlier board', () => {
    const sm = makeStateManager();
    const cache = new BoardPieceCache();
    const md = makeBoard(2, 30, true);
    const first = parseBoardChunked(sm, md, cache);
    const before = JSON.stringify(boardShape(first));
    parseBoardChunked(sm, md.replace('## Lane 0\n\n', '## Lane 0\n\n- [ ] shift\n'), cache);
    expect(JSON.stringify(boardShape(first))).toBe(before);
  });
});
