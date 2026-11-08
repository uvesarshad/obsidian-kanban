/**
 * Chunked board parsing.
 *
 * WHY
 * mdast-util-from-markdown@1.3.1 turns micromark events into a tree. Its
 * `prepareList` step splices into the whole document's event array once per
 * list item, so one parse costs roughly (list items x document events). Cards
 * with popup notes and checklists add both nested list items and events, so a
 * big board got 5-9x slower than a plain one (audit 26-11-08, finding A3).
 *
 * WHAT
 * The board is cut into pieces at line starts where a fresh parse is known to
 * give the same result as the one-pass parse: before a top-level ATX heading
 * (a lane) and, inside long lanes, before every Nth top-level `- ` card. Each
 * piece is parsed on its own, positions are shifted into whole-board offsets
 * and lines, and the pieces' top-level nodes are joined. Where a cut fell
 * inside one `-` list, the two halves of that list are joined back into one
 * list node. The result is the same tree the one-pass parse returns (checked
 * node for node in test/parse, except list/listItem `spread`, which nothing
 * reads), so astToUnhydratedBoard and listItemToItemData run unchanged.
 *
 * WHY THE CUTS ARE SAFE
 * A line starting at column 0 with `#`..`######` + space (ATX heading) or with
 * `-` + space + text (a bullet item with content) always starts a new block in
 * CommonMark: it cannot be a lazy paragraph line, it interrupts paragraphs, and
 * it closes every open container (list items need indentation, block quotes
 * need `>`). Parsing from that line is then the same as parsing it in place,
 * except where an earlier top-level block swallows the line. Every such case
 * is checked after the piece before the cut is parsed, and the cut is dropped
 * (the two pieces are parsed together) when:
 *   - the piece before it ends in a code or HTML block, at top level or as the
 *     last block of its last card (an open one can own the next line, or take
 *     the trailing blank lines differently than when the next line closes it),
 *   - the board starts with `---` and the first piece has no frontmatter node
 *     (the frontmatter may run past the cut),
 *   - the piece after it does not start with the expected heading/list node.
 * One more state is shared across the whole document: link reference
 * definitions (`[x]: url`) change how `[x]` parses anywhere. A board that has
 * any definition is parsed in one pass instead.
 *
 * CACHE (BoardPieceCache)
 * Each board keeps the parsed trees of its pieces from the last parse, keyed by
 * the piece text. Settings that change tokenizing (date and time triggers) clear
 * it. Everything else that goes into a card is redone on every parse, cached or
 * not: vault lookups (link targets, linked-page metadata, embed stats) run on
 * the tree after tokenizing, and listItemToItemData (move-tags, move-dates,
 * inline-metadata position, date colors relative to today, ...) runs on the
 * joined tree as before. So a cache hit only skips micromark, and setting or
 * vault changes cannot leave stale card data behind. Card data itself is not
 * cached, because it depends on the vault and on the current date.
 *
 * Known, unread difference: list/listItem `spread` (loose vs tight) is not
 * recomputed for a list joined across a cut. Nothing reads it.
 *
 * When cuts keep failing (an unclosed top-level fence or HTML comment early in
 * a board), merges take 1, 2, 4, ... more pieces each time, so the worst case
 * is about two one-pass parses rather than one per piece.
 *
 * MEASURED 26-11-08 (node 24.18, Apple M5, synthetic boards from
 * test/parse/boards.ts; parse + astToUnhydratedBoard + hydrateBoard, no prior
 * state; `node test/parse/bench/run.mjs`, 5 fresh processes x 5 runs, all
 * variants interleaved). The machine was shared with other heavy jobs (load
 * 9-45), so the minimum is the headline; medians are in brackets and noisy.
 *
 *   board (ms)                 | before        | per-lane only | final, cold  | cache hit  | 1 card edited
 *   1 lane x 1000, plain       |   69 (81)     |   71 (85)     |  54 (59)     | 20 (21)    | 20 (24)
 *   10 lanes x 200, plain      |  184 (242)    |  113 (126)    | 106 (120)    | 39 (41)    | 40 (43)
 *   1 lane x 1000, notes       |  548 (2272)   |  584 (1433)   | 193 (378)    | 42 (66)    | 42 (83)
 *   5 lanes x 200, notes       |  273 (989)    |  109 (141)    |  86 (101)    | 21 (22)    | 22 (24)
 *   10 lanes x 200, notes      | 1293 (8412)   |  331 (2264)   | 240 (1230)   | 56 (562)   | 58 (621)
 *
 * "per-lane only" = cuts at headings only (step 1 alone; it does nothing for a
 * single long lane). "final" = also cut every DEFAULT_CARDS_PER_PIECE cards; a
 * sweep of 4/8/16/24/48 was flat from 4 to 24 and worse at 48. "cache hit" =
 * same text again (vault change, refresh); "1 card edited" re-tokenizes one
 * piece. The piece cache keeps the trees alive: ~3.7 MB for 1000 plain cards,
 * ~8.4 MB for 1000 cards with notes, ~15.6 MB for 2000 with notes, freed with
 * the board's ListFormat.
 */
import { Content, List, Parent, Root } from 'mdast';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { StateManager } from 'src/StateManager';

import {
  BoardParseOptions,
  VaultLinkRef,
  getDeferredBoardParseOptions,
  getTokenizerSettingsKey,
  parseBoardAstMonolithic,
  resolveVaultLinks,
} from './markdownExtensions';

/** Cut a long lane before every Nth card. Tuned with test/parse/bench. */
export const DEFAULT_CARDS_PER_PIECE = 16;

type CutKind = 'start' | 'heading' | 'card';

export interface BoardPiece {
  start: number;
  end: number;
  /** 1-based line number of `start`. */
  line: number;
  /** What the line at `start` is. */
  kind: CutKind;
}

interface ParsedPiece {
  text: string;
  root: Root;
  vaultRefs: VaultLinkRef[];
  /** Offset and line the tree's positions currently start at. */
  offset: number;
  line: number;
  /** Parse generation that last used this tree (a tree is used once per parse). */
  usedIn: number;
}

export interface BoardParseStats {
  pieces: number;
  hits: number;
  misses: number;
  mergedCuts: number;
  fellBack: boolean;
}

export class BoardPieceCache {
  tokenizerKey: string | null = null;
  entries = new Map<string, ParsedPiece>();
  generation = 0;
  /** Counters for the last parse (read by tests and the benchmark). */
  stats: BoardParseStats = { pieces: 0, hits: 0, misses: 0, mergedCuts: 0, fellBack: false };

  clear() {
    this.entries.clear();
    this.tokenizerKey = null;
  }
}

const HASH = 35; // #
const DASH = 45; // -
const SPACE = 32;
const TAB = 9;
const LF = 10;
const CR = 13;

function isLineEnd(code: number) {
  return code === LF || code === CR || Number.isNaN(code);
}

/** `#`..`######` then space, tab or end of line. */
function isAtxHeadingStart(md: string, i: number) {
  let n = 0;
  while (md.charCodeAt(i + n) === HASH) n++;
  if (n < 1 || n > 6) return false;
  const next = md.charCodeAt(i + n);
  return next === SPACE || next === TAB || isLineEnd(next);
}

/** `-` then space/tab then some text on the same line, and not a thematic break. */
function isCardStart(md: string, i: number) {
  const afterMarker = md.charCodeAt(i + 1);
  if (afterMarker !== SPACE && afterMarker !== TAB) return false;

  let j = i + 1;
  let dashes = 1;
  let onlyDashes = true;
  let hasContent = false;

  for (;;) {
    const code = md.charCodeAt(j);
    if (isLineEnd(code)) break;
    if (code === DASH) dashes++;
    else if (code !== SPACE && code !== TAB) onlyDashes = false;
    if (code !== SPACE && code !== TAB) hasContent = true;
    j++;
  }

  if (!hasContent) return false;
  // `- - -`, `- --` etc. are thematic breaks, not list items.
  if (onlyDashes && dashes >= 3) return false;
  return true;
}

/**
 * Find the candidate cut points. Pure text scan; the cuts are verified against
 * the parsed pieces afterwards (see parseBoardAstChunked).
 */
export function findBoardPieces(md: string, cardsPerPiece = DEFAULT_CARDS_PER_PIECE) {
  const pieces: BoardPiece[] = [];
  const len = md.length;

  let pieceStart = 0;
  let pieceLine = 1;
  let pieceKind: CutKind = 'start';
  let cards = 0;
  let line = 1;
  let i = 0;

  const cut = (kind: CutKind) => {
    pieces.push({ start: pieceStart, end: i, line: pieceLine, kind: pieceKind });
    pieceStart = i;
    pieceLine = line;
    pieceKind = kind;
  };

  while (i < len) {
    if (i > 0) {
      const code = md.charCodeAt(i);
      if (code === HASH && isAtxHeadingStart(md, i)) {
        cut('heading');
        cards = 0;
      } else if (code === DASH && isCardStart(md, i)) {
        if (cards >= cardsPerPiece) {
          cut('card');
          cards = 0;
        }
        cards++;
      }
    }

    // Advance to the next line start. micromark counts \r\n, \r and \n as one
    // line ending each; so does this.
    let j = i;
    while (j < len) {
      const code = md.charCodeAt(j);
      if (code === LF || code === CR) break;
      j++;
    }
    if (j >= len) break;
    i = md.charCodeAt(j) === CR && md.charCodeAt(j + 1) === LF ? j + 2 : j + 1;
    line++;
  }

  i = len;
  pieces.push({ start: pieceStart, end: len, line: pieceLine, kind: pieceKind });

  return pieces;
}

function shiftPositions(node: any, offsetDelta: number, lineDelta: number) {
  const pos = node.position;
  if (pos) {
    if (pos.start) {
      pos.start.offset += offsetDelta;
      pos.start.line += lineDelta;
    }
    if (pos.end) {
      pos.end.offset += offsetDelta;
      pos.end.line += lineDelta;
    }
  }

  const children = node.children;
  if (children) {
    for (let i = 0, len = children.length; i < len; i++) {
      shiftPositions(children[i], offsetDelta, lineDelta);
    }
  }
}

function moveTo(parsed: ParsedPiece, offset: number, line: number) {
  const offsetDelta = offset - parsed.offset;
  const lineDelta = line - parsed.line;
  if (offsetDelta !== 0 || lineDelta !== 0) {
    shiftPositions(parsed.root, offsetDelta, lineDelta);
    parsed.offset = offset;
    parsed.line = line;
  }
}

/** Definitions can only sit directly in the root, list items and block quotes. */
function hasDefinition(node: Parent): boolean {
  for (const child of node.children as Content[]) {
    if (child.type === 'definition') return true;
    if (child.type === 'list' || child.type === 'listItem' || child.type === 'blockquote') {
      if (hasDefinition(child as Parent)) return true;
    }
  }
  return false;
}

/** Is it safe to parse `next` separately from what comes before it? */
function isValidCut(
  md: string,
  prev: BoardPiece,
  prevTree: Root,
  next: BoardPiece,
  nextTree: Root
) {
  const first = nextTree.children[0];
  if (!first || first.position.start.offset !== next.start) return false;
  if (next.kind === 'heading' && first.type !== 'heading') return false;
  if (next.kind === 'card' && first.type !== 'list') return false;

  // Frontmatter must close inside the first piece.
  if (prev.start === 0 && md.startsWith('---') && prevTree.children[0]?.type !== 'yaml') {
    return false;
  }

  // A code or HTML block that may still be open at the end of the piece can own
  // the next line (top level) or take the trailing blank lines differently than
  // when the next line closes it (inside a card). Open blocks are always on the
  // last-child chain, so check every node on it. Closed and indented blocks are
  // caught too; that only costs a merge.
  let node: any = prevTree.children[prevTree.children.length - 1];
  while (node) {
    if (node.type === 'code' || node.type === 'html') return false;
    node = node.children?.[node.children.length - 1];
  }

  return true;
}

/** Does this card cut continue the list that ends the previous piece? */
function continuesList(md: string, last: Content | undefined): last is List {
  if (!last || last.type !== 'list' || last.ordered) return false;
  const firstItem = last.children[0];
  return !!firstItem && md.charCodeAt(firstItem.position.start.offset) === DASH;
}

/**
 * Parse board markdown into the same tree as a one-pass parse, in pieces.
 * Falls back to the one-pass parse when the board cannot be split safely.
 */
export function parseBoardAstChunked(
  stateManager: StateManager,
  md: string,
  cache?: BoardPieceCache,
  cardsPerPiece = DEFAULT_CARDS_PER_PIECE
): Root {
  const pieceCache = cache ?? new BoardPieceCache();
  const tokenizerKey = getTokenizerSettingsKey(stateManager);

  if (pieceCache.tokenizerKey !== tokenizerKey) {
    pieceCache.entries.clear();
    pieceCache.tokenizerKey = tokenizerKey;
  }

  const generation = ++pieceCache.generation;
  const stats: BoardParseStats = (pieceCache.stats = {
    pieces: 0,
    hits: 0,
    misses: 0,
    mergedCuts: 0,
    fellBack: false,
  });

  let refs: VaultLinkRef[] = [];
  let options: BoardParseOptions | null = null;

  const getParsed = (piece: BoardPiece): ParsedPiece => {
    const text = md.slice(piece.start, piece.end);
    const cached = pieceCache.entries.get(text);

    if (cached && cached.usedIn !== generation) {
      stats.hits++;
      cached.usedIn = generation;
      moveTo(cached, piece.start, piece.line);
      return cached;
    }

    stats.misses++;
    if (!options) {
      options = getDeferredBoardParseOptions(stateManager, (ref) => refs.push(ref));
    }

    refs = [];
    const root = fromMarkdown(text, options);
    const parsed: ParsedPiece = {
      text,
      root,
      vaultRefs: refs,
      offset: 0,
      line: 1,
      usedIn: generation,
    };
    moveTo(parsed, piece.start, piece.line);

    if (!cached) pieceCache.entries.set(text, parsed);
    return parsed;
  };

  try {
    const pieces = findBoardPieces(md, cardsPerPiece);
    // `growth`: how many further candidates the next merge into this part takes.
    const parts: Array<{ piece: BoardPiece; parsed: ParsedPiece; growth: number }> = [];
    let k = 0;

    while (k < pieces.length) {
      let piece = pieces[k];
      let next = k + 1;
      let parsed = getParsed(piece);
      let growth = 0;

      while (parts.length) {
        const prev = parts[parts.length - 1];
        if (isValidCut(md, prev.piece, prev.parsed.root, piece, parsed.root)) break;

        // Drop the cut: parse the previous piece and this one together. When
        // merges keep failing (an unclosed code fence or HTML comment runs on),
        // take 1, 2, 4, ... more candidates each time, so the total work stays
        // within about twice one parse of the merged text.
        stats.mergedCuts++;
        parts.pop();
        next = Math.min(pieces.length, next + prev.growth);
        piece = {
          start: prev.piece.start,
          end: pieces[next - 1].end,
          line: prev.piece.line,
          kind: prev.piece.kind,
        };
        growth = Math.max(1, prev.growth * 2);
        parsed = getParsed(piece);
      }

      parts.push({ piece, parsed, growth });
      k = next;
    }

    stats.pieces = parts.length;

    if (md.includes(']:') && parts.some(({ parsed }) => hasDefinition(parsed.root))) {
      stats.fellBack = true;
      pieceCache.entries.clear();
      return parseBoardAstMonolithic(stateManager, md);
    }

    // Keep only the trees this parse used.
    const keep = new Map<string, ParsedPiece>();
    for (const { parsed } of parts) {
      if (!keep.has(parsed.text)) keep.set(parsed.text, parsed);
    }
    pieceCache.entries = keep;

    // Vault lookups, in document order, as the one-pass parse runs them.
    for (const { parsed } of parts) {
      resolveVaultLinks(stateManager, parsed.vaultRefs);
    }

    // Join the pieces' top-level nodes.
    const children: Content[] = [];
    let ownList: List | null = null;

    for (const { piece, parsed } of parts) {
      const nodes = parsed.root.children;
      let from = 0;

      if (piece.kind === 'card' && children.length) {
        const last = children[children.length - 1];

        if (continuesList(md, last)) {
          const head = nodes[0] as List;

          if (last !== ownList) {
            // Copy, so the cached tree's list node is never changed.
            ownList = {
              ...last,
              children: last.children.slice(),
              position: { start: last.position.start, end: last.position.end },
            };
            children[children.length - 1] = ownList;
          }

          ownList.children.push(...head.children);
          ownList.position.end = head.position.end;
          ownList.spread = ownList.spread || head.spread;
          from = 1;
        }
      }

      for (let i = from; i < nodes.length; i++) children.push(nodes[i]);
    }

    const firstRoot = parts[0].parsed.root;
    const lastRoot = parts[parts.length - 1].parsed.root;

    return {
      type: 'root',
      children,
      position: { start: firstRoot.position.start, end: lastRoot.position.end },
    };
  } catch (e) {
    // A bug here must not take the board down: use the one-pass parse, which
    // rethrows anything that is wrong with the board itself.
    console.warn('Kanban: chunked parse failed, using the one-pass parse', e);
    stats.fellBack = true;
    pieceCache.clear();
    return parseBoardAstMonolithic(stateManager, md);
  }
}
