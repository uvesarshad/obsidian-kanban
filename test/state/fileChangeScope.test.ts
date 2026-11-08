import { describe, expect, it, vi } from 'vitest';

import {
  FileChangeContext,
  LinkIndexBoard,
  LinkIndexItem,
  buildBoardLinkIndex,
  decideFileChangeScope,
  metadataKeysDependOnOtherFiles,
  normalizeLinkName,
  queueFileChange,
  scheduleIdle,
} from '../../src/helpers/fileChangeScope';

type Meta = LinkIndexItem['data']['metadata'];

const item = (metadata: Meta = {}): LinkIndexItem => ({ data: { metadata } });
const board = (...lanes: LinkIndexItem[][]): LinkIndexBoard => ({
  children: lanes.map((children) => ({ children })),
});

const linked = (path: string, isEmbed = false) =>
  item({
    file: { path },
    fileAccessor: { target: path.replace(/\.md$/, ''), isEmbed },
    fileMetadata: isEmbed ? undefined : { status: { value: 'x' } },
  });

const HOUR = 60 * 60 * 1000;
const NOW = new Date(2026, 10, 8, 10, 30).getTime();

function ctx(b: LinkIndexBoard | null, overrides: Partial<FileChangeContext> = {}) {
  return {
    boardPath: 'Boards/Board.md',
    index: b ? buildBoardLinkIndex(b) : null,
    dependsOnAnyFile: false,
    hasDateColors: false,
    lastFullParseAt: NOW - 5 * 60 * 1000,
    now: NOW,
    ...overrides,
  } satisfies FileChangeContext;
}

const B = board([item(), linked('Notes/A.md')], [linked('Notes/B.md', true), item()]);

describe('buildBoardLinkIndex', () => {
  it('collects resolved paths and unresolved link names', () => {
    const idx = buildBoardLinkIndex(
      board([
        linked('Notes/A.md'),
        item({ fileAccessor: { target: 'Missing/Thing', isEmbed: false } }),
      ])
    );
    expect([...idx.linkedPaths]).toEqual(['Notes/A.md']);
    expect([...idx.unresolvedTargets]).toEqual(['thing']);
    expect(idx.hasUnattributedMetadata).toBe(false);
    expect(idx.hasDatedItems).toBe(false);
  });

  it('flags metadata it cannot attribute and dated cards', () => {
    const idx = buildBoardLinkIndex(
      board([
        item({
          file: { path: 'B.md' },
          fileAccessor: { target: 'B', isEmbed: true },
          fileMetadata: {},
        }),
        item({ date: {} }),
      ])
    );
    expect(idx.hasUnattributedMetadata).toBe(true);
    expect(idx.hasDatedItems).toBe(true);
  });
});

describe('decideFileChangeScope', () => {
  it("ignores the board's own file (handled by the view, as before)", () => {
    expect(decideFileChangeScope(ctx(B), [{ path: 'Boards/Board.md' }])).toEqual({ kind: 'none' });
  });

  it('does nothing for an unrelated file', () => {
    expect(decideFileChangeScope(ctx(B), [{ path: 'Journal/Today.md' }])).toEqual({ kind: 'none' });
  });

  it('re-hydrates only the linked files that changed', () => {
    const scope = decideFileChangeScope(ctx(B), [
      { path: 'Journal/Today.md' },
      { path: 'Notes/A.md' },
      { path: 'Notes/B.md' },
      { path: 'Boards/Board.md' },
    ]);
    expect(scope.kind).toBe('rehydrate');
    expect(scope.kind === 'rehydrate' && [...scope.paths].sort()).toEqual([
      'Notes/A.md',
      'Notes/B.md',
    ]);
  });

  it('re-parses when the board has no usable state', () => {
    expect(decideFileChangeScope(ctx(null), [{ path: 'x.md' }]).kind).toBe('reparse');
  });

  it('re-parses for any change when metadata may depend on other files (Dataview file.*)', () => {
    const scope = decideFileChangeScope(ctx(B, { dependsOnAnyFile: true }), [{ path: 'x.md' }]);
    expect(scope).toEqual({ kind: 'reparse', reason: 'cross-file-metadata' });
  });

  it('still ignores only-own-file changes even when conservative rules apply', () => {
    const scope = decideFileChangeScope(ctx(null, { dependsOnAnyFile: true }), [
      { path: 'Boards/Board.md' },
    ]);
    expect(scope.kind).toBe('none');
  });

  it('re-parses when a card has metadata it cannot attribute', () => {
    const b = board([
      item({
        file: { path: 'B.md' },
        fileAccessor: { target: 'B', isEmbed: true },
        fileMetadata: {},
      }),
    ]);
    expect(decideFileChangeScope(ctx(b), [{ path: 'x.md' }]).kind).toBe('reparse');
  });

  it('re-parses on a newly created file (link resolution may change)', () => {
    expect(decideFileChangeScope(ctx(B), [{ path: 'New.md', isNew: true }]).kind).toBe('reparse');
  });

  it('re-parses when a changed file matches an unresolved card link', () => {
    const b = board([item({ fileAccessor: { target: 'Projects/Plan', isEmbed: false } })]);
    expect(decideFileChangeScope(ctx(b), [{ path: 'Elsewhere/plan.md' }]).kind).toBe('reparse');
    expect(decideFileChangeScope(ctx(b), [{ path: 'Elsewhere/Other.md' }]).kind).toBe('none');
  });

  describe('date colours', () => {
    const dated = board([item({ date: {} })]);

    it('re-parses once the last full parse is from an earlier hour', () => {
      const c = ctx(dated, { hasDateColors: true, lastFullParseAt: NOW - HOUR });
      expect(decideFileChangeScope(c, [{ path: 'x.md' }])).toEqual({
        kind: 'reparse',
        reason: 'stale-date-colors',
      });
    });

    it('does nothing within the same hour', () => {
      const c = ctx(dated, { hasDateColors: true });
      expect(decideFileChangeScope(c, [{ path: 'x.md' }]).kind).toBe('none');
    });

    it('does nothing without date colours or without dated cards', () => {
      const stale = { lastFullParseAt: NOW - 3 * HOUR };
      expect(decideFileChangeScope(ctx(dated, stale), [{ path: 'x.md' }]).kind).toBe('none');
      expect(
        decideFileChangeScope(ctx(B, { ...stale, hasDateColors: true }), [{ path: 'x.md' }]).kind
      ).toBe('none');
    });
  });
});

describe('helpers', () => {
  it('normalizeLinkName keeps the last segment, lower-cased, without .md', () => {
    expect(normalizeLinkName('A/B/My Note.md')).toBe('my note');
    expect(normalizeLinkName('image.PNG')).toBe('image.png');
  });

  it('metadataKeysDependOnOtherFiles only with Dataview and file.* keys', () => {
    expect(metadataKeysDependOnOtherFiles(['file.inlinks'], true)).toBe(true);
    expect(metadataKeysDependOnOtherFiles(['file'], true)).toBe(true);
    expect(metadataKeysDependOnOtherFiles(['file.inlinks'], false)).toBe(false);
    expect(metadataKeysDependOnOtherFiles(['status', 'filed'], true)).toBe(false);
  });

  it('queueFileChange batches by path and keeps isNew sticky', () => {
    const pending = new Map();
    queueFileChange(pending, 'a.md', true);
    queueFileChange(pending, 'a.md');
    queueFileChange(pending, 'b.md');
    expect([...pending.values()]).toEqual([
      { path: 'a.md', isNew: true },
      { path: 'b.md', isNew: false },
    ]);
  });

  it('scheduleIdle prefers requestIdleCallback and falls back to setTimeout', () => {
    const fn = () => {};
    const ric = vi.fn();
    const st = vi.fn();
    scheduleIdle({ requestIdleCallback: ric, setTimeout: st }, fn);
    expect(ric).toHaveBeenCalledWith(fn, { timeout: 2000 });
    expect(st).not.toHaveBeenCalled();

    scheduleIdle({ setTimeout: st }, fn);
    expect(st).toHaveBeenCalledWith(fn, 0);
  });
});
