import type { Moment } from 'moment';
import { moment } from 'obsidian';
import type { StateManager } from 'src/StateManager';
import type { Path } from 'src/dnd/types';
import { getEntityFromPath } from 'src/dnd/util/data';

import { DataTypes, Item } from '../components/types';

export const MOVED_FIELD_KEY = 'moved';
export const MOVED_DEFAULT_FORMAT = 'YYYY-MM-DD HH:mm';

// Matches `[moved:: value]` (whitespace tolerant around the key and separator).
const movedFieldRegex = /\[\s*moved\s*::[^\]\n]*\]/g;

// Matches a code span (n backticks ... the same n backticks) on a single line.
const codeSpanRegex = /(`+)(?!`)[^\n]*?(?<!`)\1(?!`)/g;

/**
 * Blank out code spans with same-length filler so look-alikes inside them are
 * never matched while string offsets stay valid.
 */
function maskCodeSpans(line: string) {
  return line.replace(codeSpanRegex, (m) => '\0'.repeat(m.length));
}

/**
 * Set (or replace) the `[moved:: <now>]` inline field on the first line of a card.
 * Other lines are left alone. Look-alikes inside code spans are ignored.
 * Calling it twice in the same minute returns an identical string.
 */
export function setMovedField(
  titleRaw: string,
  now: Date | Moment,
  format: string = MOVED_DEFAULT_FORMAT
): string {
  const field = `[${MOVED_FIELD_KEY}:: ${moment(now).format(format || MOVED_DEFAULT_FORMAT)}]`;

  const newlineIndex = titleRaw.indexOf('\n');
  const firstLine = newlineIndex === -1 ? titleRaw : titleRaw.slice(0, newlineIndex);
  const rest = newlineIndex === -1 ? '' : titleRaw.slice(newlineIndex);

  const masked = maskCodeSpans(firstLine);
  const matches: RegExpExecArray[] = [];
  const re = new RegExp(movedFieldRegex.source, 'g');
  let found: RegExpExecArray | null;
  while ((found = re.exec(masked))) matches.push(found);

  if (!matches.length) {
    const trimmed = firstLine.replace(/\s+$/, '');
    const tail = firstLine.slice(trimmed.length);
    return `${trimmed ? `${trimmed} ` : ''}${field}${tail}${rest}`;
  }

  // Replace the first field and drop any duplicates so there is only ever one.
  let out = '';
  let cursor = 0;
  matches.forEach((m, i) => {
    const start = m.index as number;
    const end = start + m[0].length;
    out += firstLine.slice(cursor, start);
    if (i === 0) {
      out += field;
      cursor = end;
    } else {
      // Swallow one separating space along with the duplicate.
      if (out.endsWith(' ')) out = out.slice(0, -1);
      cursor = end;
    }
  });
  out += firstLine.slice(cursor);

  return out + rest;
}

export function shouldStamp({
  enabled,
  fromLaneId,
  toLaneId,
}: {
  enabled?: boolean | null;
  fromLaneId?: string | null;
  toLaneId?: string | null;
}): boolean {
  if (!enabled) return false;
  if (fromLaneId == null || toLaneId == null) return false;
  return fromLaneId !== toLaneId;
}

/**
 * Central hook for lane moves: call it from the `transform` passed to `moveEntity`, or on the
 * moved entity before inserting it elsewhere. Non-items, a disabled setting and same-lane
 * moves return the entity unchanged. Source and destination boards may differ.
 */
export function stampLaneMove<T extends { type: string }>(
  stateManager: StateManager,
  sourceBoard: any,
  sourcePath: Path,
  destinationBoard: any,
  destinationPath: Path,
  entity: T,
  now: Date | Moment = new Date()
): T {
  if (entity.type !== DataTypes.Item) return entity;
  if (!stateManager.getSetting('track-last-moved')) return entity;

  const sourceLane = getEntityFromPath(sourceBoard, sourcePath.slice(0, -1));
  const destinationLane = getEntityFromPath(destinationBoard, destinationPath.slice(0, -1));

  if (
    !shouldStamp({
      enabled: true,
      fromLaneId: sourceLane?.id,
      toLaneId: destinationLane?.id,
    })
  ) {
    return entity;
  }

  const item = entity as unknown as Item;
  const titleRaw = setMovedField(item.data.titleRaw, now);
  if (titleRaw === item.data.titleRaw) return entity;

  return stateManager.updateItemContent(item, titleRaw) as unknown as T;
}
