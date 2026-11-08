import { moment } from 'obsidian';

/**
 * Pure helpers that read and edit the inline metadata tokens (date, time, tags,
 * assignee) in a card's title line.
 *
 * Every function takes the title string and returns a new one; nothing here
 * touches the DOM, the plugin state or the clock. Only the FIRST line of the
 * string is ever read or changed - the popup passes the title, but a multi-line
 * string is tolerated and its remaining lines are returned untouched.
 *
 * Tokens that merely look like metadata are left alone when they sit inside an
 * inline code span, a wikilink / markdown link, a bare URL, or (for tags and
 * dates) a Dataview inline field.
 */

export interface DateOptions {
  /** Date trigger setting; unset settings (null) fall back to '@'. */
  trigger?: string | null;
  /** Moment format of the stored date; falls back to 'YYYY-MM-DD'. */
  format?: string | null;
  /** `link-date-to-daily-note`: write `@[[2026-11-08]]` instead of `@{2026-11-08}`. */
  linkToDailyNote?: boolean | null;
  /** How to render a linked date. Defaults to a plain wikilink. */
  buildLink?: (formatted: string) => string;
}

export interface TimeOptions {
  /** Time trigger setting; unset settings (null) fall back to '@@'. */
  trigger?: string | null;
  /** Moment format of the stored time; falls back to 'HH:mm'. */
  format?: string | null;
}

export const ASSIGNEE_KEY = 'assignee';

const DEFAULT_DATE_TRIGGER = '@';
const DEFAULT_DATE_FORMAT = 'YYYY-MM-DD';
const DEFAULT_TIME_TRIGGER = '@@';
const DEFAULT_TIME_FORMAT = 'HH:mm';

// Same terminator set the plugin's own tag parser uses (parsers/extensions/tag.ts).
const TAG_TERMINATORS = `\\u2000-\\u206F\\u2E00-\\u2E7F'!"#$%&()*+,.:;<=>?@^\`{|}~\\[\\]\\\\\\s`;
const TAG_NAME_RE = new RegExp(`^[^${TAG_TERMINATORS}]+$`);
const TAG_TOKEN_SRC = `(^|\\s)#([^${TAG_TERMINATORS}]+)`;

// ---------------------------------------------------------------------------
// Low-level text helpers
// ---------------------------------------------------------------------------

type Range = [number, number];

function escapeRe(str: string) {
  return str.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&');
}

function splitFirstLine(text: string): [string, string] {
  const idx = text.indexOf('\n');
  return idx === -1 ? [text, ''] : [text.slice(0, idx), text.slice(idx)];
}

/** Run `fn` on the first line only and re-attach the rest unchanged. */
function onFirstLine(text: string, fn: (line: string) => string): string {
  const [line, rest] = splitFirstLine(text);
  const next = fn(line);
  return next === line ? text : next + rest;
}

function codeSpanRanges(line: string): Range[] {
  const ranges: Range[] = [];
  let i = 0;

  while (i < line.length) {
    if (line[i] !== '`') {
      i++;
      continue;
    }

    let runEnd = i;
    while (line[runEnd] === '`') runEnd++;
    const len = runEnd - i;

    // The span closes at the next run of exactly the same length.
    let j = runEnd;
    let closeEnd = -1;
    while (j < line.length) {
      if (line[j] !== '`') {
        j++;
        continue;
      }
      let end = j;
      while (line[end] === '`') end++;
      if (end - j === len) {
        closeEnd = end;
        break;
      }
      j = end;
    }

    if (closeEnd === -1) {
      // Unmatched run is literal text.
      i = runEnd;
    } else {
      ranges.push([i, closeEnd]);
      i = closeEnd;
    }
  }

  return ranges;
}

function regexRanges(line: string, re: RegExp, accept?: (m: RegExpExecArray) => boolean) {
  const ranges: Range[] = [];
  const g = new RegExp(re.source, 'g');
  let m: RegExpExecArray | null;
  while ((m = g.exec(line))) {
    if (m[0].length === 0) {
      g.lastIndex++;
      continue;
    }
    if (!accept || accept(m)) ranges.push([m.index, m.index + m[0].length]);
  }
  return ranges;
}

const WIKILINK_RE = /!?\[\[[^\]]*\]\]/;
const MDLINK_RE = /!?\[[^\]]*\]\([^)]*\)/;
const URL_RE = /[a-zA-Z][a-zA-Z0-9+.-]*:\/\/\S+/;
const INLINE_FIELD_RE = /\[[\w .-]+?::(?:\[\[[^\]]*\]\]|[^[\]])*\]/;

interface ProtectOptions {
  /** Links directly after this trigger are date tokens, not ordinary links. */
  dateTrigger?: string;
  /** Protect Dataview inline fields (not wanted when looking for the field itself). */
  fields?: boolean;
}

function protectedRanges(line: string, opts: ProtectOptions = {}): Range[] {
  const { dateTrigger, fields } = opts;

  const isDateLink = (m: RegExpExecArray) => {
    if (!dateTrigger) return false;
    const start = m.index;
    const trigStart = start - dateTrigger.length;
    if (trigStart < 0 || line.slice(trigStart, start) !== dateTrigger) return false;
    return trigStart === 0 || /\s/.test(line[trigStart - 1]);
  };

  const ranges = [
    ...codeSpanRanges(line),
    ...regexRanges(line, WIKILINK_RE, (m) => !isDateLink(m)),
    ...regexRanges(line, MDLINK_RE, (m) => !isDateLink(m)),
    ...regexRanges(line, URL_RE),
  ];

  if (fields) ranges.push(...regexRanges(line, INLINE_FIELD_RE));

  return ranges;
}

function inside(ranges: Range[], idx: number) {
  return ranges.some(([s, e]) => idx >= s && idx < e);
}

interface Token {
  /** Start of the token itself (after any leading whitespace). */
  start: number;
  end: number;
  match: RegExpExecArray;
}

/**
 * Find tokens matching `src` (whose group 1 is the `(^|\s)` prefix) that do not
 * start inside a protected range.
 */
function findTokens(line: string, src: string, ranges: Range[], flags = ''): Token[] {
  const re = new RegExp(src, `g${flags}`);
  const tokens: Token[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    if (m[0].length === 0) {
      re.lastIndex++;
      continue;
    }
    const start = m.index + m[1].length;
    if (inside(ranges, start)) continue;
    tokens.push({ start, end: m.index + m[0].length, match: m });
  }
  return tokens;
}

/** Remove [start, end) and tidy the whitespace around the hole. */
function removeRange(line: string, start: number, end: number) {
  let before = line.slice(0, start);
  let after = line.slice(end);

  if (before.trim() === '') {
    before = '';
    after = after.replace(/^[ \t]+/, '');
  } else if (after === '' || /^\s/.test(after)) {
    before = before.replace(/[ \t]+$/, '');
  }

  return before + after;
}

/** Append `token` to the end of the line, separated by one space. */
function appendToken(line: string, token: string) {
  if (line.trim() === '') return token;
  return /\s$/.test(line) ? line + token : `${line} ${token}`;
}

/**
 * Replace the first of `tokens` with `replacement` and drop the others, or append
 * the replacement when there are none.
 */
function upsertToken(line: string, tokens: Token[], replacement: string) {
  if (tokens.length === 0) return appendToken(line, replacement);

  // Remove duplicates back to front so earlier offsets stay valid.
  let result = line;
  for (let i = tokens.length - 1; i >= 1; i--) {
    result = removeRange(result, tokens[i].start, tokens[i].end);
  }
  const first = tokens[0];
  return result.slice(0, first.start) + replacement + result.slice(first.end);
}

function removeTokens(line: string, tokens: Token[]) {
  let result = line;
  for (let i = tokens.length - 1; i >= 0; i--) {
    result = removeRange(result, tokens[i].start, tokens[i].end);
  }
  return result;
}

// ---------------------------------------------------------------------------
// Date
// ---------------------------------------------------------------------------

function dateSettings(opts: DateOptions = {}) {
  return {
    trigger: opts.trigger || DEFAULT_DATE_TRIGGER,
    format: opts.format || DEFAULT_DATE_FORMAT,
    link: !!opts.linkToDailyNote,
    buildLink: opts.buildLink || ((s: string) => `[[${s}]]`),
  };
}

// The parser accepts all three spellings whatever the link setting says, so we read all three.
function dateTokenSrc(trigger: string) {
  return `(^|\\s)${escapeRe(trigger)}(?:\\[\\[([^\\]]+)\\]\\]|\\[([^\\]]+)\\]\\([^)]+\\)|\\{([^}]+)\\})`;
}

function dateTokens(line: string, trigger: string) {
  return findTokens(
    line,
    dateTokenSrc(trigger),
    protectedRanges(line, { dateTrigger: trigger, fields: true })
  );
}

function timeTokens(line: string, trigger: string) {
  const src = `(^|\\s)${escapeRe(trigger)}\\{([^}]+)\\}`;
  return findTokens(line, src, protectedRanges(line, { fields: true }));
}

/** The card's date, or null when there is none (or it does not parse). */
export function getDate(title: string, opts?: DateOptions): Date | null {
  const { trigger, format } = dateSettings(opts);
  const [line] = splitFirstLine(title);

  for (const token of dateTokens(line, trigger)) {
    const content = token.match[2] ?? token.match[3] ?? token.match[4];
    const parsed = moment(content, format);
    if (parsed.isValid()) return parsed.toDate();
  }

  return null;
}

/** Insert or replace the date token. Any extra date tokens are collapsed into it. */
export function setDate(title: string, date: Date, opts?: DateOptions): string {
  const { trigger, format, link, buildLink } = dateSettings(opts);
  const formatted = moment(date).format(format);
  const wrapped = link ? buildLink(formatted) : `{${formatted}}`;

  return onFirstLine(title, (line) =>
    upsertToken(line, dateTokens(line, trigger), `${trigger}${wrapped}`)
  );
}

export function clearDate(title: string, opts?: DateOptions): string {
  const { trigger } = dateSettings(opts);
  return onFirstLine(title, (line) => removeTokens(line, dateTokens(line, trigger)));
}

// ---------------------------------------------------------------------------
// Time
// ---------------------------------------------------------------------------

function timeSettings(opts: TimeOptions = {}) {
  return {
    trigger: opts.trigger || DEFAULT_TIME_TRIGGER,
    format: opts.format || DEFAULT_TIME_FORMAT,
  };
}

/** The time exactly as written in the card (e.g. "13:00"), or null. */
export function getTime(title: string, opts?: TimeOptions): string | null {
  const { trigger, format } = timeSettings(opts);
  const [line] = splitFirstLine(title);

  for (const token of timeTokens(line, trigger)) {
    const content = token.match[2];
    if (moment(content, format).isValid()) return content;
  }

  return null;
}

/** Insert or replace the time token. `time` is either already formatted or a Date. */
export function setTime(title: string, time: string | Date, opts?: TimeOptions): string {
  const { trigger, format } = timeSettings(opts);
  const formatted = typeof time === 'string' ? time : moment(time).format(format);

  return onFirstLine(title, (line) =>
    upsertToken(line, timeTokens(line, trigger), `${trigger}{${formatted}}`)
  );
}

export function clearTime(title: string, opts?: TimeOptions): string {
  const { trigger } = timeSettings(opts);
  return onFirstLine(title, (line) => removeTokens(line, timeTokens(line, trigger)));
}

// ---------------------------------------------------------------------------
// Tags
// ---------------------------------------------------------------------------

function tagTokens(line: string) {
  return findTokens(line, TAG_TOKEN_SRC, protectedRanges(line, { fields: true }));
}

/**
 * Turn user input into a tag name: strips leading '#', trims, and returns null when
 * the result is empty, has whitespace, or contains characters that would end a tag.
 */
export function normalizeTag(input: string): string | null {
  const name = input.trim().replace(/^#+/, '');
  return name && TAG_NAME_RE.test(name) ? name : null;
}

/** Tag names (without '#') in the order they appear, duplicates removed. */
export function getTags(title: string): string[] {
  const [line] = splitFirstLine(title);
  const seen = new Set<string>();
  const tags: string[] = [];

  for (const token of tagTokens(line)) {
    const name = token.match[2];
    const key = name.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      tags.push(name);
    }
  }

  return tags;
}

/** Append `#tag`. Invalid input and tags already present (any case) are a no-op. */
export function addTag(title: string, input: string): string {
  const name = normalizeTag(input);
  if (!name) return title;

  return onFirstLine(title, (line) => {
    const exists = tagTokens(line).some((t) => t.match[2].toLowerCase() === name.toLowerCase());
    return exists ? line : appendToken(line, `#${name}`);
  });
}

/** Remove every occurrence of the tag (matched case-insensitively). */
export function removeTag(title: string, input: string): string {
  const name = normalizeTag(input);
  if (!name) return title;

  return onFirstLine(title, (line) => {
    const matches = tagTokens(line).filter((t) => t.match[2].toLowerCase() === name.toLowerCase());
    return removeTokens(line, matches);
  });
}

// ---------------------------------------------------------------------------
// Assignee (inline field `[assignee:: Name]`)
// ---------------------------------------------------------------------------

const ASSIGNEE_SRC = `(^|\\s)\\[${ASSIGNEE_KEY}::(?:\\s*)((?:\\[\\[[^\\]]*\\]\\]|[^\\[\\]])*)\\]`;

function assigneeTokens(line: string) {
  // Do not protect inline fields here: the field is what we are looking for.
  return findTokens(line, ASSIGNEE_SRC, protectedRanges(line), 'i');
}

function cleanAssignee(name: string) {
  let value = name.replace(/\s+/g, ' ').trim();
  // Allow balanced [[wikilinks]]; any other bracket would break the field.
  if (/[[\]]/.test(value.replace(/\[\[[^[\]]*\]\]/g, ''))) {
    value = value.replace(/[[\]]/g, '').replace(/\s+/g, ' ').trim();
  }
  return value;
}

/** The assignee's name as written, or null when absent or empty. */
export function getAssignee(title: string): string | null {
  const [line] = splitFirstLine(title);

  for (const token of assigneeTokens(line)) {
    const value = token.match[2].trim();
    if (value) return value;
  }

  return null;
}

/** Write `[assignee:: Name]` on the first line. An empty name removes the field. */
export function setAssignee(title: string, name: string): string {
  const value = cleanAssignee(name);

  return onFirstLine(title, (line) => {
    const tokens = assigneeTokens(line);
    if (!value) return removeTokens(line, tokens);
    return upsertToken(line, tokens, `[${ASSIGNEE_KEY}:: ${value}]`);
  });
}

export function clearAssignee(title: string): string {
  return setAssignee(title, '');
}
