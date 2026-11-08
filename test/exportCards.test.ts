import moment from 'moment';
import { describe, expect, it } from 'vitest';

import type { Board, Item, Lane } from '../src/components/types';
import {
  boardToExportMarkdown,
  cardToExportLine,
  exportFileName,
} from '../src/helpers/exportCards';

const now = new Date('2026-11-08T12:00:00.000Z');
const opts = { boardName: 'Board', now };

function card(titleRaw: string, extra: Partial<Item['data']> = {}, metadata: any = {}): Item {
  return {
    id: 'i' + Math.random(),
    type: 'item',
    accepts: [],
    children: [],
    data: {
      checked: false,
      checkChar: ' ',
      title: titleRaw.split('\n')[0],
      titleRaw,
      titleSearch: '',
      titleSearchRaw: '',
      metadata,
      ...extra,
    },
  } as any;
}

function lane(title: string, items: Item[]): Lane {
  return { id: 'l' + title, type: 'lane', accepts: [], data: { title }, children: items } as any;
}

function board(lanes: Lane[], archive: Item[] = []): Board {
  return {
    id: 'b',
    type: 'board',
    accepts: [],
    data: { archive, errors: [], settings: {}, frontmatter: {}, isSearching: false },
    children: lanes,
  } as any;
}

const line = (item: Item, laneName = 'To do') => cardToExportLine(item, laneName, opts);

// A Dataview-like reader: every `[key:: value]` on a line (values may hold [[wikilinks]]).
function readFields(l: string) {
  const out: Record<string, string> = {};
  const re = /\[([\w-]+):: ((?:\[\[[^\]]*\]\]|[^[\]])*)\]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(l))) out[m[1]] = m[2];
  return out;
}

describe('boardToExportMarkdown', () => {
  it('writes frontmatter only for an empty board', () => {
    expect(boardToExportMarkdown(board([]), opts)).toBe(
      [
        '---',
        'kanban-export: true',
        'source: "[[Board]]"',
        'exported: 2026-11-08T12:00:00.000Z',
        '---',
        '',
      ].join('\n')
    );
  });

  it('writes a heading per lane, including empty lanes, in board order', () => {
    const md = boardToExportMarkdown(
      board([lane('To do', [card('B'), card('A')]), lane('Done', []), lane('Doing', [card('C')])]),
      opts
    );

    expect(md).toBe(
      [
        '---',
        'kanban-export: true',
        'source: "[[Board]]"',
        'exported: 2026-11-08T12:00:00.000Z',
        '---',
        '',
        '## To do',
        '',
        '- [ ] B [lane:: To do] [board:: [[Board]]]',
        '- [ ] A [lane:: To do] [board:: [[Board]]]',
        '',
        '## Done',
        '',
        '## Doing',
        '',
        '- [ ] C [lane:: Doing] [board:: [[Board]]]',
        '',
      ].join('\n')
    );
  });

  it('is deterministic: same input gives identical output', () => {
    const b = board([lane('L', [card('x #t')])]);
    expect(boardToExportMarkdown(b, opts)).toBe(boardToExportMarkdown(b, opts));
  });

  it('puts archived cards last under an Archive heading with lane Archive', () => {
    const md = boardToExportMarkdown(
      board([lane('To do', [card('Live')])], [card('Old', { checked: true, checkChar: 'x' })]),
      opts
    );
    const lines = md.trimEnd().split('\n');

    expect(lines.slice(-3)).toEqual([
      '## Archive',
      '',
      '- [x] Old [lane:: Archive] [board:: [[Board]]]',
    ]);
    expect(md.indexOf('Live')).toBeLessThan(md.indexOf('Old'));
  });

  it('omits the Archive section when nothing is archived', () => {
    expect(boardToExportMarkdown(board([lane('A', [])]), opts)).not.toContain('Archive');
  });

  it('honours a custom exported timestamp and escapes the board name in YAML', () => {
    const md = boardToExportMarkdown(board([]), {
      boardName: 'My "big" board',
      now: new Date('2027-01-02T03:04:05.000Z'),
    });
    expect(md).toContain('source: "[[My \\"big\\" board]]"');
    expect(md).toContain('exported: 2027-01-02T03:04:05.000Z');
  });

  it('strips characters that cannot appear in a wikilink from the board name', () => {
    const md = boardToExportMarkdown(board([lane('A', [card('x')])]), {
      boardName: 'A [b]|c#d',
      now,
    });
    expect(md).toContain('source: "[[A bcd]]"');
    expect(md).toContain('[board:: [[A bcd]]]');
  });
});

describe('cardToExportLine', () => {
  it('exports every field in the documented order', () => {
    const item = card(
      'Card title #b #a [assignee:: Sam] @{2026-11-08} @@{14:30}\nSecret notes\n- [x] one\n- [ ] two\n- [x] three',
      {},
      {
        date: moment('2026-11-08', 'YYYY-MM-DD'),
        time: moment('14:30', 'HH:mm'),
        tags: ['#a', '#b'],
      }
    );

    expect(line(item)).toBe(
      '- [ ] Card title [lane:: To do] [due:: 2026-11-08] [time:: 14:30] [tags:: #a, #b] [checklist:: 2/3] [assignee:: Sam] [board:: [[Board]]]'
    );
  });

  it('never includes the notes body', () => {
    const l = line(card('Title\nTop secret notes\nmore notes\n- [ ] todo'));
    expect(l).not.toContain('secret');
    expect(l).not.toContain('more notes');
    expect(l).not.toContain('todo');
  });

  it('uses [x] for checked cards', () => {
    expect(line(card('Done thing', { checked: true, checkChar: 'x' }))).toMatch(
      /^- \[x\] Done thing /
    );
    expect(line(card('Open thing'))).toMatch(/^- \[ \] Open thing /);
  });

  it('writes no due/time/tags/checklist/assignee fields when absent', () => {
    expect(readFields(line(card('Plain')))).toEqual({ lane: 'To do', board: '[[Board]]' });
  });

  it('omits checklist when there are no checklist lines', () => {
    expect(line(card('T\njust a note'))).not.toContain('checklist');
  });

  it('counts only top-level checklist rows, reporting 0/N when none are done', () => {
    expect(readFields(line(card('T\n- [ ] a\n- [ ] b'))).checklist).toBe('0/2');
  });

  it('formats dates with ISO by default and honours dateFormat', () => {
    const item = card('T', {}, { date: moment('2026-03-04', 'YYYY-MM-DD') });
    expect(readFields(line(item)).due).toBe('2026-03-04');
    expect(readFields(cardToExportLine(item, 'L', { ...opts, dateFormat: 'DD/MM/YYYY' })).due).toBe(
      '04/03/2026'
    );
  });

  it('ignores an invalid date', () => {
    const item = card('T', {}, { date: moment('nonsense', 'YYYY-MM-DD') });
    expect(readFields(line(item)).due).toBeUndefined();
  });

  it('cuts date and time tokens out of the title, with custom triggers', () => {
    const item = card(
      'Pay rent !{2026-11-08} !!{09:00}',
      {},
      {
        date: moment('2026-11-08', 'YYYY-MM-DD'),
        time: moment('09:00', 'HH:mm'),
      }
    );
    const l = cardToExportLine(item, 'L', { ...opts, dateTrigger: '!', timeTrigger: '!!' });
    expect(l.startsWith('- [ ] Pay rent [lane:: L]')).toBe(true);
    expect(readFields(l).time).toBe('09:00');
  });

  it('takes tags from the title when metadata has none, and dedupes case-insensitively', () => {
    const l = line(card('Fix #Bug #bug #ui'));
    expect(readFields(l).tags).toBe('#Bug, #ui');
    expect(l.startsWith('- [ ] Fix [lane:: To do]')).toBe(true);
  });

  it('does not treat a # inside a link or code as a tag', () => {
    const l = line(card('See `#nope` and [[Page#Heading]]'));
    expect(readFields(l).tags).toBeUndefined();
    expect(l).toContain('`#nope`');
    expect(l).toContain('[[Page#Heading]]');
  });

  it('strips markdown links to their text but keeps wikilinks', () => {
    const l = line(
      card('Read [the docs](https://example.com/a_(b)) and [[Some Note|alias]] ![pic](p.png)')
    );
    expect(l).toContain('Read the docs');
    expect(l).toContain('[[Some Note|alias]]');
    expect(l).toContain('pic');
    expect(l).not.toContain('https://');
    expect(l).not.toContain('](');
  });

  it('turns embeds into plain links', () => {
    expect(line(card('![[Diagram.png]] review'))).toMatch(/^- \[ \] \[\[Diagram\.png\]\] review /);
  });

  it('keeps a wikilink assignee and strips it from the title', () => {
    const l = line(card('Task [assignee:: [[Sam Lee]]]'));
    expect(readFields(l).assignee).toBe('[[Sam Lee]]');
    expect(l.startsWith('- [ ] Task [lane:: To do]')).toBe(true);
  });

  it('collapses whitespace and only uses the first line as the title', () => {
    const l = line(card('  Spaced    out   title  \r\nnotes'));
    expect(l.startsWith('- [ ] Spaced out title [lane')).toBe(true);
  });

  it('survives an empty title', () => {
    const l = line(card(''));
    expect(l).toBe('- [ ] [lane:: To do] [board:: [[Board]]]');
  });

  describe('special characters', () => {
    it('defuses :: in the title so it cannot create fields', () => {
      const l = line(card('Fix [urgent:: yes] and a::b and key:: value'));
      expect(Object.keys(readFields(l)).sort()).toEqual(['board', 'lane']);
      expect(l).toContain('Fix [urgent: : yes]');
    });

    it('keeps a stray ] in the title from corrupting the trailing fields', () => {
      const l = line(card('Weird ] title [ with brackets'));
      expect(readFields(l)).toEqual({ lane: 'To do', board: '[[Board]]' });
      expect(l.startsWith('- [ ] Weird ] title [ with brackets [lane:: To do]')).toBe(true);
    });

    it('replaces brackets and :: in lane names so the lane field stays intact', () => {
      const l = line(card('x'), 'Q4 [urgent] :: [[Next]]');
      expect(readFields(l).lane).toBe('Q4 (urgent) : : Next');
    });

    it('defuses :: in the assignee value', () => {
      const f = readFields(line(card('x [assignee:: Sam a::b]')));
      expect(f.assignee).toBe('Sam a: :b');
    });

    it('leaves an assignee field the parser cannot read in the title, defused', () => {
      const l = line(card('x [assignee:: Sam [admin] a::b]'));
      expect(Object.keys(readFields(l)).sort()).toEqual(['board', 'lane']);
      expect(l).toContain('[assignee: : Sam [admin] a: :b]');
    });

    it('drops separators from tags so the tag list stays parseable', () => {
      const l = line(card('x', {}, { tags: ['#a,b', '#c]d', '#'] }));
      expect(readFields(l).tags).toBe('#ab, #cd');
    });

    it('keeps unicode, emoji and markdown-looking characters in titles', () => {
      const l = line(card('Überprüfung *wichtig* 🚀 — 日本語 | pipe'));
      expect(l).toContain('Überprüfung *wichtig* 🚀 — 日本語 | pipe');
    });
  });
});

describe('lane headings', () => {
  it('writes lane names with markdown links reduced to text', () => {
    const md = boardToExportMarkdown(
      board([lane('[[Plan|Planning]] & [site](https://x.y)', [])]),
      opts
    );
    expect(md).toContain('\n## Planning & site\n');
  });

  it('collapses multi-line lane titles into one heading', () => {
    const md = boardToExportMarkdown(board([lane('Two\nlines', [])]), opts);
    expect(md).toContain('\n## Two lines\n');
  });

  it('copes with an empty lane title', () => {
    const md = boardToExportMarkdown(board([lane('', [card('x')])]), opts);
    expect(md).toContain('\n##\n');
    expect(md).toContain('- [ ] x [board:: [[Board]]]');
  });
});

describe('multi-line cards', () => {
  it('exports one line per card regardless of notes and checklist', () => {
    const md = boardToExportMarkdown(
      board([
        lane('A', [
          card('One\nnotes line 1\nnotes line 2\n- [x] a\n- [ ] b'),
          card('Two\n\n\n```\n- [ ] in fence\n```'),
        ]),
      ]),
      opts
    );
    const cards = md.split('\n').filter((l) => l.startsWith('- ['));

    expect(cards).toHaveLength(2);
    expect(md).not.toContain('notes line');
    expect(md).not.toContain('in fence');
    expect(cards[0]).toContain('[checklist:: 1/2]');
    expect(cards[1]).not.toContain('checklist');
  });
});

describe('exportFileName', () => {
  it('uses an en dash and the .md extension', () => {
    expect(exportFileName('My Board')).toBe('My Board – cards.md');
  });
});
