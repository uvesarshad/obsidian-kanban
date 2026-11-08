import { describe, expect, it } from 'vitest';

import {
  addTag,
  clearAssignee,
  clearDate,
  clearTime,
  getAssignee,
  getDate,
  getTags,
  getTime,
  normalizeTag,
  removeTag,
  setAssignee,
  setDate,
  setTime,
} from '../src/components/Item/cardMeta';

const D = { trigger: '@', format: 'YYYY-MM-DD' };
const T = { trigger: '@@', format: 'HH:mm' };
const nov8 = new Date(2026, 10, 8, 12, 0, 0);
const dec1 = new Date(2026, 11, 1, 12, 0, 0);

const ymd = (d: Date | null) =>
  d &&
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

describe('date', () => {
  it('reads nothing from a title without a date', () => {
    expect(getDate('Fix bug', D)).toBeNull();
    expect(getDate('', D)).toBeNull();
  });

  it('appends a date and reads it back', () => {
    const out = setDate('Fix bug', nov8, D);
    expect(out).toBe('Fix bug @{2026-11-08}');
    expect(ymd(getDate(out, D))).toBe('2026-11-08');
  });

  it('replaces an existing date in place', () => {
    expect(setDate('A @{2026-01-01} B #tag', dec1, D)).toBe('A @{2026-12-01} B #tag');
    expect(setDate('@{2026-01-01} A', dec1, D)).toBe('@{2026-12-01} A');
  });

  it('is idempotent', () => {
    const once = setDate('Fix bug', nov8, D);
    expect(setDate(once, nov8, D)).toBe(once);
  });

  it('collapses duplicate date tokens', () => {
    expect(setDate('A @{2026-01-01} B @{2026-02-02}', nov8, D)).toBe('A @{2026-11-08} B');
  });

  it('works on an empty title and avoids double spaces after trailing whitespace', () => {
    expect(setDate('', nov8, D)).toBe('@{2026-11-08}');
    expect(setDate('Fix ', nov8, D)).toBe('Fix @{2026-11-08}');
  });

  it('clears the date and tidies whitespace', () => {
    expect(clearDate('Fix bug @{2026-11-08}', D)).toBe('Fix bug');
    expect(clearDate('A @{2026-11-08} B', D)).toBe('A B');
    expect(clearDate('@{2026-11-08} A', D)).toBe('A');
    expect(clearDate('@{2026-11-08}', D)).toBe('');
  });

  it('clear is a no-op when absent and set then clear restores the title', () => {
    expect(clearDate('Fix bug', D)).toBe('Fix bug');
    expect(clearDate('Fix bug  ', D)).toBe('Fix bug  ');
    expect(clearDate(setDate('Fix bug #x', nov8, D), D)).toBe('Fix bug #x');
  });

  it('respects a custom trigger and format', () => {
    const o = { trigger: '!', format: 'DD/MM/YYYY' };
    const out = setDate('A', nov8, o);
    expect(out).toBe('A !{08/11/2026}');
    expect(ymd(getDate(out, o))).toBe('2026-11-08');
    expect(getDate(out, D)).toBeNull();
  });

  it('falls back to defaults for unset (null) settings', () => {
    expect(setDate('A', nov8, { trigger: null, format: null })).toBe('A @{2026-11-08}');
    expect(getDate('A @{2026-11-08}', { trigger: null, format: null })).not.toBeNull();
  });

  it('writes and reads linked dates', () => {
    const o = { ...D, linkToDailyNote: true };
    const out = setDate('A', nov8, o);
    expect(out).toBe('A @[[2026-11-08]]');
    expect(ymd(getDate(out, o))).toBe('2026-11-08');
    expect(setDate(out, dec1, o)).toBe('A @[[2026-12-01]]');
    expect(clearDate(out, o)).toBe('A');
  });

  it('uses a custom link builder', () => {
    const o = { ...D, linkToDailyNote: true, buildLink: (s: string) => `[${s}](Daily/${s}.md)` };
    const out = setDate('A', nov8, o);
    expect(out).toBe('A @[2026-11-08](Daily/2026-11-08.md)');
    expect(ymd(getDate(out, o))).toBe('2026-11-08');
    expect(clearDate(out, o)).toBe('A');
  });

  it('switches an existing brace date to a link when the setting changed', () => {
    expect(setDate('A @{2026-01-01}', nov8, { ...D, linkToDailyNote: true })).toBe(
      'A @[[2026-11-08]]'
    );
  });

  it('ignores date-looking text in code, links and mid-word', () => {
    expect(getDate('see `@{2026-11-08}`', D)).toBeNull();
    expect(getDate('see [[note @{2026-11-08}]]', D)).toBeNull();
    expect(getDate('mail me@{2026-11-08}', D)).toBeNull();
    expect(setDate('see `@{2026-01-01}`', nov8, D)).toBe('see `@{2026-01-01}` @{2026-11-08}');
    expect(clearDate('see `@{2026-01-01}`', D)).toBe('see `@{2026-01-01}`');
  });

  it('does not treat a time token as a date', () => {
    expect(getDate('A @@{13:00}', D)).toBeNull();
    expect(setDate('A @@{13:00}', nov8, D)).toBe('A @@{13:00} @{2026-11-08}');
  });

  it('ignores an unparseable date but replaces it on set', () => {
    expect(getDate('A @{soon}', D)).toBeNull();
    expect(setDate('A @{soon}', nov8, D)).toBe('A @{2026-11-08}');
  });

  it('only touches the first line', () => {
    expect(setDate('A\n@{2026-01-01} body', nov8, D)).toBe('A @{2026-11-08}\n@{2026-01-01} body');
    expect(getDate('A\n@{2026-01-01}', D)).toBeNull();
    expect(clearDate('A\n@{2026-01-01}', D)).toBe('A\n@{2026-01-01}');
  });
});

describe('time', () => {
  it('sets, reads, replaces and clears', () => {
    let title = setTime('Fix', '13:00', T);
    expect(title).toBe('Fix @@{13:00}');
    expect(getTime(title, T)).toBe('13:00');
    title = setTime(title, '09:30', T);
    expect(title).toBe('Fix @@{09:30}');
    expect(clearTime(title, T)).toBe('Fix');
  });

  it('formats a Date with the time format', () => {
    expect(setTime('A', new Date(2026, 0, 1, 7, 5), T)).toBe('A @@{07:05}');
    expect(setTime('A', new Date(2026, 0, 1, 7, 5), { ...T, format: 'h:mm A' })).toBe(
      'A @@{7:05 AM}'
    );
  });

  it('is idempotent and a no-op when absent', () => {
    const once = setTime('A', '13:00', T);
    expect(setTime(once, '13:00', T)).toBe(once);
    expect(clearTime('A', T)).toBe('A');
    expect(getTime('A', T)).toBeNull();
  });

  it('keeps date and time independent', () => {
    const title = setTime(setDate('A', nov8, D), '13:00', T);
    expect(title).toBe('A @{2026-11-08} @@{13:00}');
    expect(clearDate(title, D)).toBe('A @@{13:00}');
    expect(clearTime(title, T)).toBe('A @{2026-11-08}');
  });

  it('ignores times in code and links', () => {
    expect(getTime('`@@{13:00}`', T)).toBeNull();
    expect(getTime('[[x @@{13:00}]]', T)).toBeNull();
  });

  it('falls back to defaults for unset settings', () => {
    expect(setTime('A', '13:00', { trigger: null, format: null })).toBe('A @@{13:00}');
  });
});

describe('tags', () => {
  it('lists tags in order without duplicates', () => {
    expect(getTags('Fix #bug and #ui #Bug')).toEqual(['bug', 'ui']);
    expect(getTags('plain')).toEqual([]);
    expect(getTags('#first')).toEqual(['first']);
    expect(getTags('nested #a/b-c ok')).toEqual(['a/b-c']);
  });

  it('adds tags, stripping a leading #', () => {
    expect(addTag('Fix', 'bug')).toBe('Fix #bug');
    expect(addTag('Fix', '#bug')).toBe('Fix #bug');
    expect(addTag('Fix #a', ' ##b ')).toBe('Fix #a #b');
    expect(addTag('', 'x')).toBe('#x');
  });

  it('rejects empty and invalid input', () => {
    expect(addTag('Fix', '')).toBe('Fix');
    expect(addTag('Fix', '#')).toBe('Fix');
    expect(addTag('Fix', 'two words')).toBe('Fix');
    expect(addTag('Fix', 'a,b')).toBe('Fix');
    expect(addTag('Fix', 'a#b')).toBe('Fix');
    expect(normalizeTag(' #ok ')).toBe('ok');
    expect(normalizeTag('no way')).toBeNull();
  });

  it('is idempotent and case-insensitive on add', () => {
    const once = addTag('Fix', 'bug');
    expect(addTag(once, 'bug')).toBe(once);
    expect(addTag(once, 'BUG')).toBe(once);
  });

  it('removes tags and tidies whitespace', () => {
    expect(removeTag('Fix #bug', 'bug')).toBe('Fix');
    expect(removeTag('Fix #bug now', 'bug')).toBe('Fix now');
    expect(removeTag('#bug Fix', '#bug')).toBe('Fix');
    expect(removeTag('Fix #bug #bug', 'bug')).toBe('Fix');
    expect(removeTag('Fix #Bug', 'bug')).toBe('Fix');
  });

  it('does not remove a longer tag that shares a prefix', () => {
    expect(removeTag('Fix #bugs', 'bug')).toBe('Fix #bugs');
    expect(removeTag('Fix #bug/sub', 'bug')).toBe('Fix #bug/sub');
  });

  it('is a no-op when absent, and add then remove restores the title', () => {
    expect(removeTag('Fix', 'bug')).toBe('Fix');
    expect(removeTag('Fix  ', 'bug')).toBe('Fix  ');
    expect(removeTag(addTag('Fix @{2026-11-08}', 'bug'), 'bug')).toBe('Fix @{2026-11-08}');
  });

  it('ignores things that only look like tags', () => {
    expect(getTags('see [[note#heading]]')).toEqual([]);
    expect(getTags('code `#x` here')).toEqual([]);
    expect(getTags('``a `#x` b``')).toEqual([]);
    expect(getTags('https://example.com/page#section')).toEqual([]);
    expect(getTags('go to https://example.com/ #real')).toEqual(['real']);
    expect(getTags('[link #nope](https://example.com)')).toEqual([]);
    expect(getTags('![[img.png#x]] and #yes')).toEqual(['yes']);
    expect(getTags('issue#12')).toEqual([]);
    expect(getTags('escaped \\#no')).toEqual([]);
    expect(getTags('# not a tag')).toEqual([]);
    expect(getTags('a #')).toEqual([]);
    expect(getTags('[due:: #x]')).toEqual([]);
  });

  it('leaves protected look-alikes alone when removing', () => {
    expect(removeTag('see [[note#bug]] #bug', 'bug')).toBe('see [[note#bug]]');
    expect(removeTag('`#bug` #bug', 'bug')).toBe('`#bug`');
  });

  it('uses an unmatched backtick as literal text', () => {
    expect(getTags('it`s #tag')).toEqual(['tag']);
  });

  it('only touches the first line', () => {
    expect(getTags('Fix\n#body')).toEqual([]);
    expect(addTag('Fix\nbody #x', 'y')).toBe('Fix #y\nbody #x');
    expect(removeTag('Fix\n#x', 'x')).toBe('Fix\n#x');
  });
});

describe('assignee', () => {
  it('reads nothing when absent', () => {
    expect(getAssignee('Fix')).toBeNull();
    expect(getAssignee('Fix [assignee:: ]')).toBeNull();
  });

  it('sets, reads, replaces and clears', () => {
    let title = setAssignee('Fix', 'Ada');
    expect(title).toBe('Fix [assignee:: Ada]');
    expect(getAssignee(title)).toBe('Ada');
    title = setAssignee(title, 'Grace Hopper');
    expect(title).toBe('Fix [assignee:: Grace Hopper]');
    expect(getAssignee(title)).toBe('Grace Hopper');
    expect(setAssignee(title, '')).toBe('Fix');
    expect(clearAssignee(title)).toBe('Fix');
  });

  it('replaces in place and keeps surrounding metadata', () => {
    expect(setAssignee('A [assignee:: Ada] #x @{2026-11-08}', 'Bob')).toBe(
      'A [assignee:: Bob] #x @{2026-11-08}'
    );
    expect(setAssignee('A [assignee:: Ada] #x', '  ')).toBe('A #x');
  });

  it('is idempotent and a no-op when clearing an absent field', () => {
    const once = setAssignee('Fix', 'Ada');
    expect(setAssignee(once, 'Ada')).toBe(once);
    expect(setAssignee('Fix', '')).toBe('Fix');
    expect(setAssignee('Fix ', '')).toBe('Fix ');
  });

  it('trims and collapses whitespace in the name', () => {
    expect(setAssignee('Fix', '  Ada   Lovelace ')).toBe('Fix [assignee:: Ada Lovelace]');
    expect(getAssignee('Fix [assignee::   Ada ]')).toBe('Ada');
  });

  it('keeps wikilink names but strips stray brackets', () => {
    expect(setAssignee('Fix', '[[Ada]]')).toBe('Fix [assignee:: [[Ada]]]');
    expect(getAssignee('Fix [assignee:: [[Ada]]]')).toBe('[[Ada]]');
    expect(setAssignee('Fix', 'A]b[c')).toBe('Fix [assignee:: Abc]');
  });

  it('removes duplicate fields and ignores code spans', () => {
    expect(setAssignee('A [assignee:: X] B [assignee:: Y]', 'Z')).toBe('A [assignee:: Z] B');
    expect(getAssignee('`[assignee:: X]`')).toBeNull();
    expect(setAssignee('`[assignee:: X]`', 'Z')).toBe('`[assignee:: X]` [assignee:: Z]');
  });

  it('leaves other inline fields alone', () => {
    expect(setAssignee('A [owner:: Ada]', 'Bob')).toBe('A [owner:: Ada] [assignee:: Bob]');
    expect(getAssignee('A [owner:: Ada]')).toBeNull();
  });

  it('only touches the first line', () => {
    expect(getAssignee('Fix\n[assignee:: X]')).toBeNull();
    expect(setAssignee('Fix\nbody', 'Ada')).toBe('Fix [assignee:: Ada]\nbody');
    expect(setAssignee('Fix\n[assignee:: X]', '')).toBe('Fix\n[assignee:: X]');
  });

  it('keeps tags inside the assignee field from being read as tags', () => {
    expect(getTags('Fix [assignee:: team #ops]')).toEqual([]);
  });
});

describe('combined title', () => {
  it('edits each token without disturbing the others', () => {
    let title = 'Ship release';
    title = setDate(title, nov8, D);
    title = setTime(title, '09:00', T);
    title = addTag(title, 'release');
    title = setAssignee(title, 'Ada');
    expect(title).toBe('Ship release @{2026-11-08} @@{09:00} #release [assignee:: Ada]');

    expect(ymd(getDate(title, D))).toBe('2026-11-08');
    expect(getTime(title, T)).toBe('09:00');
    expect(getTags(title)).toEqual(['release']);
    expect(getAssignee(title)).toBe('Ada');

    title = clearAssignee(removeTag(clearTime(clearDate(title, D), T), 'release'));
    expect(title).toBe('Ship release');
  });
});
