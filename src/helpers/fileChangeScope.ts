/**
 * Decides how much work an open board has to do when some file in the vault changes
 * (audit 26-11-08-audit-performance, finding A2).
 *
 * Before: every vault `modify` / metadata `changed` / dataview change made every open
 * board re-read and re-parse its whole markdown ~2 s later, whether or not the board
 * referenced the changed file.
 *
 * Now each board picks one of three outcomes:
 *
 * - `none`      — the change cannot affect the board. Includes the board's own file:
 *                 own-file edits reach the board through `KanbanView.setViewData`, which
 *                 was already the case before (the old notifier skipped the own file too).
 * - `rehydrate` — the changed file is the resolved link target of one or more cards. The
 *                 board text did not change, so only those cards get their linked-page
 *                 metadata re-read and are re-hydrated (`StateManager.refreshLinkedItems`).
 * - `reparse`   — we cannot prove the board is unaffected, so it re-parses exactly as before.
 *
 * Conservative fallbacks to `reparse` (each one is a way an unrelated file could still
 * change what the board shows):
 *   1. the board has no usable parsed state (not parsed yet, or in an error state);
 *   2. the board reads Dataview `file.*` metadata keys, which can depend on other files
 *      (e.g. `file.inlinks`), and Dataview is enabled;
 *   3. a card carries linked-page metadata whose source file we cannot attribute (a card
 *      with `[[A]] ... ![[B]]` keeps A's metadata but points its accessor at B);
 *   4. the changed file is newly created, or its name matches a card link that did not
 *      resolve (link resolution may have changed);
 *   5. the board has dated cards and date colours, and the last full parse was in a
 *      different clock hour. Date colours ("today", "overdue", "within N hours") are baked
 *      into card titles at parse time; the old blanket re-parse refreshed them as a side
 *      effect of editing any note. This keeps that freshness, at most once an hour.
 *
 * Everything in this module is pure (no Obsidian runtime) so it can be unit-tested.
 */

export interface ChangedFileInfo {
  path: string;
  /** The file was created since the previous flush. */
  isNew?: boolean;
}

/** Structural subset of `Item` that the index needs. */
export interface LinkIndexItem {
  data: {
    metadata: {
      file?: { path: string } | null;
      fileAccessor?: { target: string; isEmbed: boolean } | null;
      fileMetadata?: unknown;
      date?: unknown;
      time?: unknown;
    };
  };
}

/** Structural subset of `Board` that the index needs. */
export interface LinkIndexBoard {
  children: Array<{ children: LinkIndexItem[] }>;
}

export interface BoardLinkIndex {
  /** Vault paths that cards link to and that resolved at hydrate time. */
  linkedPaths: Set<string>;
  /** Normalised last path segments of card links that did not resolve. */
  unresolvedTargets: Set<string>;
  /** Some card has linked-page metadata we can't attribute to its accessor's file. */
  hasUnattributedMetadata: boolean;
  /** Some card has a date or time. */
  hasDatedItems: boolean;
}

export interface FileChangeContext {
  boardPath: string;
  /** `null` when the board has no usable parsed state. */
  index: BoardLinkIndex | null;
  /** Board metadata may depend on arbitrary other files (see fallback 2). */
  dependsOnAnyFile: boolean;
  /** Board has date colours configured. */
  hasDateColors: boolean;
  /** Epoch ms of the last full parse; 0 if unknown. */
  lastFullParseAt: number;
  now: number;
}

export type FileChangeScope =
  | { kind: 'none' }
  | { kind: 'reparse'; reason: string }
  | { kind: 'rehydrate'; paths: Set<string> };

/** Lower-case, drop a trailing `.md`, keep only the last path segment. */
export function normalizeLinkName(pathOrTarget: string): string {
  const lastSegment = pathOrTarget.split('/').pop() ?? '';
  return lastSegment.toLowerCase().replace(/\.md$/, '');
}

export function buildBoardLinkIndex(board: LinkIndexBoard): BoardLinkIndex {
  const index: BoardLinkIndex = {
    linkedPaths: new Set(),
    unresolvedTargets: new Set(),
    hasUnattributedMetadata: false,
    hasDatedItems: false,
  };

  for (const lane of board.children) {
    for (const item of lane.children) {
      const { file, fileAccessor, fileMetadata, date, time } = item.data.metadata;

      if (date || time) index.hasDatedItems = true;

      if (fileAccessor) {
        if (file?.path) {
          index.linkedPaths.add(file.path);
        } else {
          index.unresolvedTargets.add(normalizeLinkName(fileAccessor.target));
        }
      }

      if (fileMetadata && (!fileAccessor || fileAccessor.isEmbed)) {
        index.hasUnattributedMetadata = true;
      }
    }
  }

  return index;
}

/** True when Dataview is on and a metadata key reads Dataview's implicit `file.*` fields. */
export function metadataKeysDependOnOtherFiles(
  metadataKeys: string[],
  dataviewEnabled: boolean
): boolean {
  if (!dataviewEnabled) return false;
  return metadataKeys.some((k) => k === 'file' || k.startsWith('file.'));
}

function hourBucket(ms: number) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}-${d.getHours()}`;
}

export function decideFileChangeScope(
  ctx: FileChangeContext,
  changes: ChangedFileInfo[]
): FileChangeScope {
  const relevant = changes.filter((c) => c.path !== ctx.boardPath);

  if (!relevant.length) return { kind: 'none' };

  const { index } = ctx;

  if (!index) return { kind: 'reparse', reason: 'no-parsed-state' };
  if (ctx.dependsOnAnyFile) return { kind: 'reparse', reason: 'cross-file-metadata' };
  if (index.hasUnattributedMetadata) return { kind: 'reparse', reason: 'unattributed-metadata' };
  if (relevant.some((c) => c.isNew)) return { kind: 'reparse', reason: 'new-file' };

  if (
    index.unresolvedTargets.size &&
    relevant.some((c) => index.unresolvedTargets.has(normalizeLinkName(c.path)))
  ) {
    return { kind: 'reparse', reason: 'unresolved-link' };
  }

  if (
    ctx.hasDateColors &&
    index.hasDatedItems &&
    hourBucket(ctx.lastFullParseAt) !== hourBucket(ctx.now)
  ) {
    return { kind: 'reparse', reason: 'stale-date-colors' };
  }

  const paths = new Set<string>();
  for (const c of relevant) {
    if (index.linkedPaths.has(c.path)) paths.add(c.path);
  }

  return paths.size ? { kind: 'rehydrate', paths } : { kind: 'none' };
}

/** Merge one change into the pending batch. `isNew` sticks once set. */
export function queueFileChange(
  pending: Map<string, ChangedFileInfo>,
  path: string,
  isNew: boolean = false
) {
  const existing = pending.get(path);
  pending.set(path, { path, isNew: isNew || !!existing?.isNew });
}

interface IdleWindow {
  requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  setTimeout: (cb: () => void, ms?: number) => number;
}

/** Run `fn` when the main thread is idle (within `timeout` ms), or on the next tick. */
export function scheduleIdle(win: IdleWindow, fn: () => void, timeout: number = 2000) {
  if (typeof win.requestIdleCallback === 'function') {
    win.requestIdleCallback(fn, { timeout });
  } else {
    win.setTimeout(fn, 0);
  }
}
