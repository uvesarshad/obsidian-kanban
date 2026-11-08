// Helpers that run the old one-pass parser (the oracle) and the chunked parser
// on the same board, and normalise their output for deep comparison.
import { Root } from 'mdast';
import { BoardPieceCache, parseBoardAstChunked } from 'src/parsers/chunkedParse';
import { astToUnhydratedBoard } from 'src/parsers/formats/list';
import { parseBoardAstMonolithic } from 'src/parsers/markdownExtensions';
import { parseMarkdown, parseMarkdownMonolithic } from 'src/parsers/parseMarkdown';

/** The pre-A3 board parse: one micromark pass over the whole board. */
export function parseBoardMonolithic(sm: any, md: string) {
  const { ast, settings, frontmatter } = parseMarkdownMonolithic(sm, md);
  return astToUnhydratedBoard(sm, settings, frontmatter, ast, md);
}

export function parseBoardChunked(sm: any, md: string, cache?: BoardPieceCache) {
  const { ast, settings, frontmatter } = parseMarkdown(sm, md, cache);
  return astToUnhydratedBoard(sm, settings, frontmatter, ast, md);
}

/** Drop generated ids so two parses of the same board compare equal. */
export function stripIds(value: any): any {
  if (Array.isArray(value)) return value.map(stripIds);
  if (value && typeof value === 'object' && value.constructor === Object) {
    const out: any = {};
    for (const key of Object.keys(value)) {
      if (key === 'id') continue;
      out[key] = stripIds(value[key]);
    }
    return out;
  }
  return value;
}

/**
 * The parts of a board the task requires to be identical: lanes (title, max
 * items, complete flag) and every item's data, the archive, settings and
 * frontmatter.
 */
export function boardShape(board: any) {
  return stripIds({
    lanes: board.children.map((lane: any) => ({ data: lane.data, items: lane.children })),
    archive: board.data.archive,
    settings: board.data.settings,
    frontmatter: board.data.frontmatter,
  });
}

/**
 * The tree, minus `spread` on `list`/`listItem` nodes (how loose a list is).
 * Nothing in the plugin reads it, and it is not recomputed when a list split
 * across two pieces is joined back. Everything else, positions included, must
 * match.
 */
export function treeShape(node: any): any {
  if (Array.isArray(node)) return node.map(treeShape);
  if (node && typeof node === 'object') {
    const isList = node.type === 'list' || node.type === 'listItem';
    const out: any = {};
    for (const key of Object.keys(node)) {
      if (key === 'spread' && isList) continue;
      out[key] = treeShape(node[key]);
    }
    return out;
  }
  return node;
}

export function astMonolithic(sm: any, md: string): Root {
  return parseBoardAstMonolithic(sm, md);
}

export function astChunked(sm: any, md: string, cache?: BoardPieceCache, cardsPerPiece?: number) {
  return parseBoardAstChunked(sm, md, cache, cardsPerPiece);
}

/** Run fn, returning either its result or the error message it threw. */
export function outcome<T>(fn: () => T): { ok: T } | { error: string } {
  try {
    return { ok: fn() };
  } catch (e) {
    return { error: String(e?.message ?? e) };
  }
}
