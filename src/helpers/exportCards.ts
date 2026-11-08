import { App, Modal, Notice, TFile } from 'obsidian';
import type { Board, Item } from 'src/components/types';

import {
  clearAssignee,
  clearDate,
  clearTime,
  getAssignee,
  getTags,
  removeTag,
} from '../components/Item/cardMeta';
import { parseCardParts } from '../components/Item/cardParts';

/**
 * Pure conversion of a board into a note whose lines Dataview / Bases can query.
 *
 * Nothing here touches the vault, the clock or the DOM: the caller passes the
 * board, its name and "now", and gets markdown back. One line per card:
 *
 *   - [ ] Title [lane:: To do] [due:: 2026-11-08] [time:: 14:30] [tags:: #a, #b]
 *     [checklist:: 3/5] [assignee:: Sam] [board:: [[Board]]]
 *
 * (on a single line). Fields appear only when the card has a value. The card's
 * notes are never exported.
 */

export interface ExportOptions {
  /** Board note name without extension; used for `source`, `[board:: ]` and nowhere else. */
  boardName: string;
  /** Timestamp written to the `exported` frontmatter field. */
  now: Date;
  /** Moment format of the `due` field. Defaults to ISO `YYYY-MM-DD`. */
  dateFormat?: string;
  /** The board's date trigger (default '@'); needed to cut the date token out of the title. */
  dateTrigger?: string | null;
  /** The board's time trigger (default '@@'); needed to cut the time token out of the title. */
  timeTrigger?: string | null;
}

export const ARCHIVE_LANE_NAME = 'Archive';
const DEFAULT_DATE_FORMAT = 'YYYY-MM-DD';
const TIME_FORMAT = 'HH:mm';

// ---------------------------------------------------------------------------
// Text cleaning
// ---------------------------------------------------------------------------

const WIKILINK_SPLIT_RE = /(!?\[\[[^[\]]*\]\])/;
const MDLINK_RE = /!?\[([^[\]]*)\]\([^)]*\)/g;

/** `[text](url)` -> `text`, `![alt](url)` -> `alt`. Wikilinks are untouched. */
function stripMarkdownLinks(text: string) {
  return text.replace(MDLINK_RE, '$1');
}

/** `[[Page|Alias]]` -> `Alias`, `[[Page]]` -> `Page`. */
function wikilinksToText(text: string) {
  return text.replace(/!?\[\[([^[\]]*)\]\]/g, (_, inner: string) => {
    const bar = inner.indexOf('|');
    return bar === -1 ? inner : inner.slice(bar + 1);
  });
}

/** `::` anywhere in a line could start a Dataview inline field; break it up. */
function defuseFields(text: string) {
  return text.replace(/:{2,}/g, (m) => m.split('').join(' '));
}

function collapse(text: string) {
  return text.replace(/\s+/g, ' ').trim();
}

/** Card title text: wikilinks stay, markdown links become their text, `::` is defused. */
function cleanTitle(line: string) {
  return collapse(
    defuseFields(
      stripMarkdownLinks(line)
        // Embeds become plain links so the note does not transclude every file.
        .replace(/!(\[\[[^[\]]*\]\])/g, '$1')
    )
  );
}

/**
 * Text that goes inside a `[key:: value]` field. Square brackets would end the
 * field early, so they become parentheses; wikilinks may be kept whole because
 * Dataview understands them inside a value.
 */
function cleanValue(raw: string, keepWikilinks = false) {
  const text = collapse(defuseFields(stripMarkdownLinks(raw)));

  if (!keepWikilinks)
    return collapse(wikilinksToText(text).replace(/\[/g, '(').replace(/\]/g, ')'));

  return collapse(
    text
      .split(WIKILINK_SPLIT_RE)
      .map((part, i) => (i % 2 === 1 ? part : part.replace(/\[/g, '(').replace(/\]/g, ')')))
      .join('')
  );
}

function cleanTag(tag: string) {
  const name = tag.replace(/^#+/, '').replace(/[\s,[\]]/g, '');
  return name ? `#${name}` : null;
}

function cleanBoardName(name: string) {
  return collapse(name.replace(/[[\]|#^]/g, ''));
}

function yamlString(value: string) {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\s+/g, ' ')}"`;
}

function momentOrNull(m: any): any | null {
  return m && typeof m.format === 'function' && (typeof m.isValid !== 'function' || m.isValid())
    ? m
    : null;
}

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

function field(key: string, value: string | null | undefined) {
  return value ? `[${key}:: ${value}]` : null;
}

export function cardToExportLine(item: Item, laneName: string, opts: ExportOptions): string {
  const raw = item.data.titleRaw ?? '';
  const parts = parseCardParts(raw);
  const firstLine = (parts.title ?? '').replace(/\r$/, '');
  const meta = item.data.metadata ?? {};

  // Cut the metadata tokens out of the title: they are exported as fields.
  let title = firstLine;
  title = clearTime(title, { trigger: opts.timeTrigger });
  title = clearDate(title, { trigger: opts.dateTrigger });
  title = clearAssignee(title);
  const titleTags = getTags(title);
  for (const tag of titleTags) title = removeTag(title, tag);

  const date = momentOrNull(meta.date);
  const time = momentOrNull(meta.time);
  const tagSource = meta.tags && meta.tags.length ? meta.tags : titleTags;
  const seen = new Set<string>();
  const tags: string[] = [];

  for (const tag of tagSource) {
    const cleaned = cleanTag(tag);
    if (cleaned && !seen.has(cleaned.toLowerCase())) {
      seen.add(cleaned.toLowerCase());
      tags.push(cleaned);
    }
  }

  const assignee = getAssignee(firstLine);
  const total = parts.checklist.length;
  const done = parts.checklist.filter((e) => e.checked).length;

  const fields = [
    field('lane', cleanValue(laneName)),
    field('due', date ? date.format(opts.dateFormat || DEFAULT_DATE_FORMAT) : null),
    field('time', time ? time.format(TIME_FORMAT) : null),
    field('tags', tags.join(', ')),
    field('checklist', total ? `${done}/${total}` : null),
    field('assignee', assignee ? cleanValue(assignee, true) : null),
    field('board', `[[${cleanBoardName(opts.boardName)}]]`),
  ].filter(Boolean);

  const text = cleanTitle(title);
  const box = item.data.checked ? '[x]' : '[ ]';

  return ['-', box, text, ...fields].filter((s) => s !== '').join(' ');
}

// ---------------------------------------------------------------------------
// Board
// ---------------------------------------------------------------------------

function heading(name: string) {
  const text = collapse(wikilinksToText(stripMarkdownLinks(name)));
  return text ? `## ${text}` : '##';
}

/** Name of the export note for a board, always next to the board itself. */
export function exportFileName(boardName: string) {
  return `${boardName} – cards.md`;
}

export function boardToExportMarkdown(board: Board, opts: ExportOptions): string {
  const out: string[] = [
    '---',
    'kanban-export: true',
    `source: ${yamlString(`[[${cleanBoardName(opts.boardName)}]]`)}`,
    `exported: ${opts.now.toISOString()}`,
    '---',
  ];

  const section = (name: string, items: Item[]) => {
    out.push('', heading(name));
    if (items.length) out.push('');
    for (const item of items) out.push(cardToExportLine(item, name, opts));
  };

  for (const lane of board?.children ?? []) {
    section(lane.data.title ?? '', lane.children ?? []);
  }

  const archive = board?.data?.archive ?? [];
  if (archive.length) section(ARCHIVE_LANE_NAME, archive);

  return out.join('\n') + '\n';
}

// ---------------------------------------------------------------------------
// Writing the note (needs a running Obsidian; not covered by unit tests)
// ---------------------------------------------------------------------------

export interface ExportLabels {
  /** Heading of the overwrite confirmation. */
  confirmTitle: string;
  confirmButton: string;
  cancelButton: string;
  /** Prefix of the success notice; the note path is appended. */
  done: string;
}

class ConfirmOverwriteModal extends Modal {
  private chosen = false;

  constructor(
    app: App,
    private path: string,
    private labels: ExportLabels,
    private onChoice: (confirmed: boolean) => void
  ) {
    super(app);
  }

  private choose(confirmed: boolean) {
    this.chosen = true;
    this.onChoice(confirmed);
    this.close();
  }

  onOpen() {
    this.contentEl.createEl('h3', { text: this.labels.confirmTitle });
    this.contentEl.createEl('p', { text: this.path });

    const buttons = this.contentEl.createDiv({ cls: 'modal-button-container' });
    buttons
      .createEl('button', { text: this.labels.confirmButton, cls: 'mod-warning' })
      .addEventListener('click', () => this.choose(true));
    buttons
      .createEl('button', { text: this.labels.cancelButton })
      .addEventListener('click', () => this.choose(false));
  }

  onClose() {
    this.contentEl.empty();
    if (!this.chosen) this.onChoice(false);
  }
}

function confirmOverwrite(app: App, path: string, labels: ExportLabels) {
  return new Promise<boolean>((resolve) => {
    new ConfirmOverwriteModal(app, path, labels, resolve).open();
  });
}

/** Create `<board> – cards.md` next to the board, or overwrite it after confirming. */
export async function exportBoardToNote(
  app: App,
  boardFile: TFile,
  board: Board,
  opts: Omit<ExportOptions, 'boardName' | 'now'>,
  labels: ExportLabels
) {
  const folder = boardFile.parent?.path;
  const name = exportFileName(boardFile.basename);
  const path = !folder || folder === '/' ? name : `${folder}/${name}`;
  const markdown = boardToExportMarkdown(board, {
    ...opts,
    boardName: boardFile.basename,
    now: new Date(),
  });

  const existing = app.vault.getAbstractFileByPath(path);

  if (existing instanceof TFile) {
    if (!(await confirmOverwrite(app, path, labels))) return;
    await app.vault.modify(existing, markdown);
  } else if (existing) {
    // A folder sits where the note should go; never touch it.
    new Notice(path);
    return;
  } else {
    await app.vault.create(path, markdown);
  }

  new Notice(`${labels.done}: ${path}`);
}
