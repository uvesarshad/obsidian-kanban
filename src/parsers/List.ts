import { isPlainObject } from 'is-plain-object';
import { TFile } from 'obsidian';
import { StateManager } from 'src/StateManager';
import { Board, Item } from 'src/components/types';
import { getAPI } from 'src/helpers/dataviewApi';
import { alignBoards } from 'src/helpers/matchItems';

import { diff, diffApply } from '../helpers/patch';
import { BoardPieceCache } from './chunkedParse';
import { BaseFormat } from './common';
import {
  astToUnhydratedBoard,
  boardToMd,
  newItem,
  reparseBoard,
  updateItemContent,
} from './formats/list';
import { hydrateBoard, hydratePostOp } from './helpers/hydrateBoard';
import { parseMarkdown } from './parseMarkdown';

const generatedKeys: Array<string | number> = [
  'id',
  'date',
  'time',
  // `titleSearch` is rebuilt by hydration (it also holds linked-page metadata, so it
  // never equals a fresh parse). `titleSearchRaw` is pure parse output and MUST be
  // diffed, or an externally edited card keeps its old search text.
  'titleSearch',
  'file',
];

export class ListFormat implements BaseFormat {
  stateManager: StateManager;
  /** Parsed pieces of this board's markdown, reused by the next parse. */
  pieceCache = new BoardPieceCache();

  constructor(stateManager: StateManager) {
    this.stateManager = stateManager;
  }

  newItem(content: string, checkChar: string, forceEdit?: boolean) {
    return newItem(this.stateManager, content, checkChar, forceEdit);
  }

  updateItemContent(item: Item, content: string) {
    return updateItemContent(this.stateManager, item, content);
  }

  boardToMd(board: Board) {
    return boardToMd(board);
  }

  mdToBoard(md: string) {
    const { ast, settings, frontmatter } = parseMarkdown(this.stateManager, md, this.pieceCache);
    const newBoard = astToUnhydratedBoard(this.stateManager, settings, frontmatter, ast, md);
    const { state } = this.stateManager;
    const dv = getAPI();

    if (!this.stateManager.hasError() && state) {
      // Line cards up by identity first (A10), so an insertion near the top of a
      // lane doesn't make every card below it look edited.
      const aligned = alignBoards(state, newBoard);

      const ops = diff(
        aligned.old,
        aligned.next,
        (path) => {
          return generatedKeys.includes(path.last());
        },
        (val: any) => {
          if (!val) return String(val);
          if (val instanceof TFile) return val.path;
          if (isPlainObject(val) || Array.isArray(val)) return String(val);
          if (dv && !dv.value.isObject(val)) return dv.value.toString(val);
          return String(val);
        }
      );

      const patchedBoard = diffApply(aligned.old, ops) as Board;

      return aligned.restore(hydratePostOp(this.stateManager, patchedBoard, ops));
    }

    return hydrateBoard(this.stateManager, newBoard);
  }

  reparseBoard() {
    return reparseBoard(this.stateManager, this.stateManager.state);
  }
}
