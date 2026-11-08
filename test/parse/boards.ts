// Board fixtures for the parser tests and benchmark: a fake StateManager with a
// small fake vault, a synthetic board generator (same card format as the audit's
// A3 benchmark), a seeded random board generator built from risky line types,
// and hand-written edge cases.

export interface FakeFile {
  path: string;
  basename: string;
  extension: string;
  stat: { mtime: number; ctime: number; size: number };
}

export interface FakeVault {
  files: Map<string, FakeFile>;
  frontmatter: Map<string, Record<string, unknown>>;
}

export function makeVault(): FakeVault {
  const files = new Map<string, FakeFile>();
  const frontmatter = new Map<string, Record<string, unknown>>();
  const add = (name: string, fm: Record<string, unknown>) => {
    const file: FakeFile = {
      path: `Notes/${name}.md`,
      basename: name,
      extension: 'md',
      stat: { mtime: 1700000000000 + name.length, ctime: 1690000000000, size: 100 + name.length },
    };
    files.set(name, file);
    files.set(`${name}.md`, file);
    frontmatter.set(file.path, fm);
  };
  add('Project Alpha', { status: 'active', owner: 'sam' });
  add('Meeting', { status: 'done' });
  add('Some Note 1', { status: 'draft' });
  add('Other 2', { owner: 'kim' });
  add('2026-11-03', {});
  return { files, frontmatter };
}

export type Settings = Record<string, any>;

export const defaultSettings: Settings = {
  'date-trigger': '@',
  'time-trigger': '@@',
  'date-format': 'YYYY-MM-DD',
  'time-format': 'HH:mm',
  'date-display-format': 'YYYY-MM-DD',
  'date-colors': [
    { isToday: true, color: 'red' },
    { isBefore: true, color: 'grey' },
    { distance: 3, unit: 'days', direction: 'after', color: 'blue' },
  ],
  'tag-colors': [],
  'metadata-keys': [
    {
      metadataKey: 'status',
      label: 'Status',
      shouldHideLabel: false,
      containsMarkdown: false,
    },
    { metadataKey: 'owner', label: 'Owner', shouldHideLabel: false, containsMarkdown: false },
  ],
  'move-tags': true,
  'move-dates': true,
  'move-task-metadata': true,
  'inline-metadata-position': 'body',
};

export function makeStateManager(settings: Settings = {}, vault: FakeVault = makeVault()) {
  const current: Settings = { ...defaultSettings, ...settings };
  return {
    settings: current,
    vault,
    state: null as any,
    file: { path: 'Boards/board.md' },
    app: {
      plugins: { enabledPlugins: new Set<string>(), plugins: {} },
      metadataCache: {
        getFirstLinkpathDest: (link: string) => vault.files.get(link) ?? null,
        getFileCache: (file: FakeFile) => {
          const fm = vault.frontmatter.get(file.path);
          return fm ? { frontmatter: fm, tags: [{ tag: '#linked' }] } : null;
        },
      },
    },
    getSetting: (k: string) => current[k],
    getGlobalSetting: (k: string) => current[k],
    compileSettings() {},
    hasError: () => false,
    setError(e: Error) {
      throw e;
    },
  };
}

const FRONTMATTER = '---\n\nkanban-plugin: board\n\n---\n\n';
const SETTINGS = '\n%% kanban:settings\n```\n{"kanban-plugin":"board"}\n```\n%%';

/** The audit's synthetic board (A3): plain cards, or cards with popup notes and a checklist. */
export function makeBoard(lanes: number, perLane: number, withNotes: boolean) {
  let md = FRONTMATTER;
  let n = 0;
  for (let l = 0; l < lanes; l++) {
    md += `## Lane ${l}\n\n`;
    for (let i = 0; i < perLane; i++, n++) {
      md += `- [ ] Card ${n} with [[Some Note ${n}]] #tag${n % 7} @{2026-11-${String((n % 28) + 1).padStart(2, '0')}}`;
      if (withNotes) {
        md += `\n\tSome notes line one for card ${n}, with **bold** and a link [[Other ${n}]].\n\tSecond line of notes.\n\t- [ ] sub task a\n\t- [x] sub task b`;
      }
      md += '\n';
    }
    md += '\n\n';
  }
  return md + SETTINGS;
}

// --- Seeded random boards ------------------------------------------------------

export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

const cardTexts = [
  'Plain card',
  'Card with #tag and #other/tag',
  'Due @{2026-11-03} at @@{10:30}',
  'Date link @[[2026-11-03]]',
  'Link to [[Project Alpha]] and [[Missing Note|alias]]',
  'Embed ![[Meeting]] here',
  'Markdown [link](Meeting.md) and [web](https://example.com/x.md)',
  'Block id card ^abc123',
  'Inline [status:: doing] and (owner:: sam)',
  'Task fields 📅 2026-11-04 ⏫',
  '**bold** _em_ `code` <span>html</span>',
  '[ ]',
  'Escaped \\## not heading',
  '[foo] reference-looking text',
  'Trailing spaces  ',
  'Unicode ✓ ünïcödé #tåg',
];

const noteLines = [
  'Some notes, with **bold** and [[Other 2]].',
  '- [ ] checklist row',
  '- [x] done row',
  '- [ ] nested parent\n\t\t- [ ] nested child',
  '```\n## not a lane inside code\n- [ ] not a card\n```',
  '~~~js\nconst x = 1;\n~~~',
  '> quoted note\n> - [ ] quoted task',
  '1. ordered\n2. list',
  '<div>inline html</div>',
  '',
  '    indented code in notes',
  '| a | b |\n| - | - |',
];

/** Lines placed at column 0 between cards / lanes: the cases most likely to break a cut. */
const topLevelLines = [
  '',
  '',
  'lazy continuation line',
  '```\n## fake lane in top-level code\n- [ ] fake card\n```',
  '````\n```\n## still code\n```\n````',
  '~~~\n- [ ] tilde code\n~~~',
  '<div>\n## inside html block\n</div>',
  '<!--\n## inside comment\n- [ ] commented card\n-->',
  '    indented code\n    ## not lane',
  '> ## quoted heading\n> - [ ] quoted card',
  '* star list item',
  '+ plus list item',
  '1. ordered item',
  '- - -',
  '---',
  'Setext lane\n===',
  'para\n---',
  '- ',
  '-',
  '#tag-line not heading',
  '####### seven hashes',
  '### Sub heading',
  '# Top heading',
  '%% comment %%',
  '**Complete**',
  '***',
];

export interface RandomBoardOptions {
  lanes?: number;
  maxCards?: number;
  risky?: number; // probability of a risky top-level line after a card
  eol?: '\n' | '\r\n' | '\r';
  indent?: string;
}

export function makeRandomBoard(seed: number, opts: RandomBoardOptions = {}) {
  const r = rng(seed);
  const pick = <T>(xs: T[]) => xs[Math.floor(r() * xs.length)];
  const indent = opts.indent ?? (r() < 0.5 ? '\t' : '    ');
  const lanes = opts.lanes ?? 1 + Math.floor(r() * 6);
  const maxCards = opts.maxCards ?? 12;
  const risky = opts.risky ?? 0.15;

  const lines: string[] = ['---', '', 'kanban-plugin: board', '', '---', ''];

  for (let l = 0; l < lanes; l++) {
    lines.push(`## Lane ${l}${r() < 0.2 ? ' (5)' : ''}`, '');
    if (r() < 0.2) lines.push('**Complete**');
    const cards = Math.floor(r() * maxCards);
    for (let c = 0; c < cards; c++) {
      const check = r() < 0.3 ? 'x' : r() < 0.1 ? '/' : ' ';
      lines.push(`- [${check}] ${pick(cardTexts)} ${c}`);
      const notes = Math.floor(r() * 4);
      for (let n = 0; n < notes; n++) {
        const note = pick(noteLines);
        lines.push(...note.split('\n').map((x) => (x ? indent + x : x)));
      }
      if (r() < 0.15) lines.push('');
      if (r() < risky) lines.push(...pick(topLevelLines).split('\n'));
    }
    lines.push('', '');
  }

  if (r() < 0.5) {
    lines.push('***', '', '## Archive', '');
    const archived = Math.floor(r() * 5);
    for (let c = 0; c < archived; c++) lines.push(`- [x] Archived ${pick(cardTexts)} ${c}`);
    lines.push('');
  }

  lines.push('', '%% kanban:settings', '```', '{"kanban-plugin":"board"}', '```', '%%');

  return lines.join(opts.eol ?? '\n');
}

// --- Hand-written edge cases ----------------------------------------------------

function board(body: string) {
  return FRONTMATTER + body + SETTINGS;
}

function cards(n: number, prefix = 'Card') {
  return Array.from(
    { length: n },
    (_, i) => `- [ ] ${prefix} ${i}\n\tnote ${i}\n\t- [ ] row ${i}`
  ).join('\n');
}

export const edgeCases: Record<string, string> = {
  basic: board(
    '## Todo\n\n- [ ] One #tag\n- [x] Two @{2026-11-03}\n\n\n## Doing (3)\n\n- [ ] Three [[Project Alpha]]\n\n\n## Done\n\n**Complete**\n- [x] Four\n\n\n***\n\n## Archive\n\n- [x] Old card\n- [x] Older card\n'
  ),
  emptyLanes: board('## A\n\n\n\n## B\n\n\n\n## A\n\n\n\n## B\n\n\n\n'),
  duplicateLanes: board(`## Same\n\n${cards(3)}\n\n\n## Same\n\n${cards(3)}\n\n\n`),
  longLaneManyCuts: board(`## Long\n\n${cards(120)}\n\n\n## Next\n\n${cards(5)}\n`),
  topLevelFenceWithHeadings: board(
    `## A\n\n${cards(30)}\n\n\`\`\`\n## Not a lane\n- [ ] not a card\n\`\`\`\n\n## B\n\n${cards(3)}\n`
  ),
  fenceBetweenCards: board(
    `## A\n\n${cards(30)}\n\`\`\`\n- [ ] inside fence 1\n- [ ] inside fence 2\n## inside fence\n\`\`\`\n${cards(30, 'After')}\n`
  ),
  unclosedTopLevelFence: board(
    `## A\n\n${cards(30)}\n\n\`\`\`\n## Swallowed\n${cards(30, 'Gone')}\n`
  ),
  longerFence: board(
    `## A\n\n${cards(26)}\n\`\`\`\`\n\`\`\`\n## still code\n- [ ] still code\n\`\`\`\n\`\`\`\`\n${cards(26)}\n## B\n\n- [ ] b\n`
  ),
  tildeFence: board(`## A\n\n${cards(26)}\n~~~\n## code\n- [ ] code\n~~~\n## B\n\n${cards(26)}\n`),
  fenceInsideCard: board(
    `## A\n\n${cards(25)}\n- [ ] Card with code\n\t\`\`\`\n\t## indented in code\n\t- [ ] indented card in code\n\t\`\`\`\n${cards(25, 'More')}\n`
  ),
  unclosedFenceInsideCard: board(
    `## A\n\n${cards(25)}\n- [ ] Card with open code\n\t\`\`\`\n\tcode\n${cards(30, 'More')}\n## B\n\n- [ ] b\n`
  ),
  // Found by the random-edit test: an unclosed fence inside the last card of a
  // piece (`~~~ edited` is not a closing fence), then blank lines, then a cut.
  unclosedFenceInLastCardBeforeLane: board(
    `## A\n\n${cards(20)}\n- [x] Embed ![[Meeting]] here\n\t~~~js\n\tconst x = 1;\n\t~~~ edited\n\n\n## B\n\n${cards(20)}\n`
  ),
  unclosedFenceInCardBeforeCardCut: board(
    `## A\n\n${cards(15)}\n- [ ] Open fence\n\t\`\`\`\n\tcode\n\n\n${cards(30, 'After')}\n`
  ),
  htmlBlockBeforeHeading: board(
    `## A\n\n${cards(3)}\n<div>\n## In html\n</div>\n\n## B\n\n${cards(3)}\n`
  ),
  htmlCommentSpanning: board(
    `## A\n\n${cards(30)}\n<!--\n## commented lane\n${cards(30, 'Commented')}\n-->\n## B\n\n${cards(3)}\n`
  ),
  htmlBlockBetweenCards: board(
    `## A\n\n${cards(25)}\n<div>\n${cards(25, 'InHtml')}\n</div>\n${cards(5)}\n`
  ),
  frontmatterWithHashComment: `---\n# just a comment\n## also a comment\nkanban-plugin: board\n---\n\n## A\n\n${cards(3)}\n${SETTINGS}`,
  frontmatterWithDashLines: `---\nkanban-plugin: board\n- [ ] not a card\n---\n\n## A\n\n${cards(30)}\n${SETTINGS}`,
  crlf: board(
    `## A\n\n${cards(40)}\n\n\n## B\n\n${cards(5)}\n\n***\n\n## Archive\n\n- [x] old\n`
  ).replace(/\n/g, '\r\n'),
  crOnly: board(`## A\n\n${cards(40)}\n\n\n## B\n\n${cards(5)}\n`).replace(/\n/g, '\r'),
  mixedEol: board(`## A\r\n\r\n${cards(30)}\r\n## B\n\n${cards(30)}\r## C\r\n- [ ] c\n`),
  lazyLines: board(
    `## A\n\n${cards(24)}\n- [ ] Lazy card\ncontinues lazily\n- [ ] next\nlazy again\n${cards(24)}\n`
  ),
  otherMarkers: board(
    `## A\n\n${cards(25)}\n* star item\n* star two\n- [ ] dash after star\n+ plus\n1. ordered\n- [ ] dash after ordered\n${cards(25)}\n`
  ),
  starLane: board(
    `## A\n\n* [ ] star card 1\n* [ ] star card 2\n- [ ] dash card\n\n## B\n\n+ [ ] plus\n`
  ),
  thematicBreaks: board(
    `## A\n\n${cards(25)}\n- - -\n${cards(25)}\n---\n${cards(25)}\n***\n${cards(3)}\n`
  ),
  setext: board(
    `## A\n\n${cards(25)}\n\nSetext Lane\n===========\n\n${cards(25)}\n\nOther\n---\n${cards(3)}\n`
  ),
  emptyItems: board(`## A\n\n${cards(25)}\n-\n- \n-\t\n${cards(25)}\n`),
  definitions: board(
    `## A\n\n- [ ] see [foo] and [bar][foo]\n\n## B\n\n[foo]: https://example.com\n\n- [ ] x\n`
  ),
  definitionInCard: board(
    `## A\n\n${cards(25)}\n- [foo]: https://example.com\n${cards(5)}\n\n## B\n\n- [ ] [foo]\n`
  ),
  colonBracketNoDefinition: board(
    `## A\n\n- [ ] [[Meeting]]: notes\n- [ ] [x]: y\n\n## B\n\n- [ ] b\n`
  ),
  quotes: board(
    `## A\n\n${cards(25)}\n> ## quoted\n> - [ ] quoted card\n${cards(25)}\n## B\n\n> quote then\n- [ ] dash\n`
  ),
  headingLevels: board(
    `# Board title\n\n## A\n\n${cards(3)}\n\n### Sub\n\n${cards(3)}\n\n#### Deep\n- [ ] d\n####### seven\n#tag line\n`
  ),
  headingInsideCard: board(
    `## A\n\n- [ ] Card\n\t## heading in card\n\t- [ ] row\n- ## heading card\n`
  ),
  indentedCode: board(
    `## A\n\n${cards(25)}\n\n    indented code\n    - [ ] not card\n\n${cards(25)}\n`
  ),
  noTrailingNewline: FRONTMATTER + `## A\n\n${cards(30)}`,
  noSettings: FRONTMATTER + `## A\n\n${cards(30)}\n\n## B\n\n- [ ] b\n`,
  tabsAndSpaces: board(
    `## A\n\n- [ ] tabbed\n\t\tdouble tab\n    four spaces\n  two spaces\n-\tTab after marker\n${cards(30)}\n`
  ),
  completeMarker: board(
    `## Done\n\n**Complete**\n${cards(30)}\n\n## Also\n\n**Complete**\n\n- [x] spaced\n`
  ),
  settingsComment: board(
    `## A\n\n${cards(3)}\n\n%% kanban:settings\n## not a lane\n%%\n\n## B\n\n- [ ] b\n`
  ),
  archiveOnly: board('***\n\n## Archive\n\n- [x] a\n- [x] b\n'),
  links: board(
    `## A\n\n- [ ] [[Project Alpha]] [[Meeting#Section|alias]] ![[Some Note 1]] [md](Meeting.md) [web](https://x.y/z.md) ![img](Other%202.md)\n- [ ] @[[2026-11-03]] @{2026-11-03} @@{09:15} #a #b/c ^blk1\n- [ ] [status:: doing] [owner:: kim] 📅 2026-11-04\n${cards(30)}\n`
  ),
  bigBlankRuns: board(
    `## A\n\n\n\n\n${cards(25)}\n\n\n\n\n${cards(25)}\n\n\n\n\n## B\n\n\n\n- [ ] b\n`
  ),
  looseList: board(
    `## A\n\n${Array.from({ length: 60 }, (_, i) => `- [ ] loose ${i}\n\n\tpara ${i}\n`).join('\n')}\n`
  ),
};
