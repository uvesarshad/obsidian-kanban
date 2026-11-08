import { beforeAll, describe, expect, it, vi } from 'vitest';

import { KanbanSettings, settingKeyLookup } from '../src/Settings';
import { StateManager } from '../src/StateManager';
import { settingsToCodeblock } from '../src/parsers/common';
import { parseMarkdown } from '../src/parsers/parseMarkdown';

// src/lang/helpers.ts reads window.localStorage at import time; provide a minimal
// browser-ish global before the plugin modules load.
vi.hoisted(() => {
  const g = globalThis as any;
  g.window = g;
  g.activeWindow = g;
  g.localStorage = { getItem: () => null, setItem: () => undefined };
});

// The shared obsidian stub lacks a few base classes that UI modules (pulled in
// transitively by StateManager) extend at import time.
vi.mock('obsidian', async (importOriginal) => {
  const orig: any = await importOriginal();
  class Inert {}
  const extra = Object.fromEntries(
    [
      'EditorSuggest',
      'ItemView',
      'TextFileView',
      'PluginSettingTab',
      'Plugin',
      'Notice',
      'SuggestModal',
      'FuzzySuggestModal',
      'WorkspaceLeaf',
      'Scope',
      'FileView',
      'TAbstractFile',
    ].map((k) => [k, Inert])
  );
  return { ...extra, ...orig };
});

// choices.js touches `document` at import time (used only by settings-tab widgets).
vi.mock('choices.js', () => ({ default: class {} }));

// This CJS dependency require()s 'obsidian' directly, which bypasses the vite alias
// to the stub, so replace it wholesale (the settings code never calls into it).
vi.mock('obsidian-daily-notes-interface', () => ({
  getDailyNoteSettings: () => ({}),
  getDateFromFile: () => null,
  getAllDailyNotes: () => ({}),
  createDailyNote: () => undefined,
}));

// settingsToCodeblock writes the `%% kanban:settings` block; parseMarkdown reads it
// back (via extractSettingsFooter) and hands the result to compileSettings.
const boardSettings: KanbanSettings = {
  'kanban-plugin': 'board',
  'card-click-action': 'inline',
  'track-last-moved': true,
  'compact-lanes': ['Backlog', 'Done: "archive" & more'],
  'lane-card-templates': {
    Backlog: '**Context**\n\n- [ ] first step\n\n```\ncode\n```',
    'Weird `title` %%': 'x',
  },
  'lane-colors': {
    Backlog: 'var(--color-blue)',
    'Weird `title` %%': '#ff8800',
  },
};

// A real StateManager. Its constructor kicks off an async registerView() that needs a
// live Obsidian view, so hand it an inert view and wait for it to settle; the board
// itself is never parsed here (shouldParseData path errors are swallowed by setError).
const noopView: any = new Proxy(
  { file: { path: 'Board.md' } },
  {
    get: (t: any, k) => (k in t ? t[k] : () => undefined),
  }
);

const fakeApp: any = { internalPlugins: { plugins: {} }, plugins: { plugins: {} } };

async function makeStateManager(globalSettings: KanbanSettings = {}): Promise<StateManager> {
  const sm = new StateManager(fakeApp, noopView, '', () => undefined, () => globalSettings);
  await new Promise((res) => setTimeout(res, 50));
  sm.state = undefined as any;
  sm.compiledSettings = {};
  return sm;
}

function roundTrip(settings: KanbanSettings, sm: StateManager) {
  const md = [
    '---',
    '',
    '---',
    '',
    '## Backlog',
    '',
    '- [ ] a card',
    settingsToCodeblock({ data: { settings } } as any),
  ].join('\n');

  return { md, parsed: parseMarkdown(sm, md) };
}

describe('settings block round-trip', () => {
  let sm: StateManager;
  beforeAll(async () => {
    sm = await makeStateManager();
  });

  it('registers the new keys as known setting keys', () => {
    for (const k of [
      'card-click-action',
      'track-last-moved',
      'compact-lanes',
      'lane-card-templates',
      'lane-colors',
    ] as const) {
      expect(settingKeyLookup.has(k)).toBe(true);
    }
  });

  it('preserves all four keys through settingsToCodeblock -> parseMarkdown', () => {
    const { md, parsed } = roundTrip(boardSettings, sm);

    expect(md).toContain('%% kanban:settings');
    expect(parsed.settings['card-click-action']).toBe('inline');
    expect(parsed.settings['track-last-moved']).toBe(true);
    expect(parsed.settings['compact-lanes']).toEqual(boardSettings['compact-lanes']);
    expect(parsed.settings['lane-card-templates']).toEqual(boardSettings['lane-card-templates']);
    expect(parsed.settings['lane-colors']).toEqual(boardSettings['lane-colors']);
  });

  it('is stable across a second write/read', () => {
    const first = roundTrip(boardSettings, sm).parsed.settings;
    const second = roundTrip(first, sm).parsed.settings;
    expect(second).toEqual(first);
  });

  it('keeps empty array / object values', () => {
    const { parsed } = roundTrip(
      { 'compact-lanes': [], 'lane-card-templates': {}, 'lane-colors': {} },
      sm
    );
    expect(parsed.settings['compact-lanes']).toEqual([]);
    expect(parsed.settings['lane-card-templates']).toEqual({});
    expect(parsed.settings['lane-colors']).toEqual({});
  });
});

describe('StateManager setting access', () => {
  it('returns defaults when nothing is set', async () => {
    const sm = await makeStateManager();
    sm.compileSettings();

    expect(sm.getSetting('card-click-action')).toBe('popup');
    expect(sm.getSetting('track-last-moved')).toBe(false);
    // Unset keys come back as null/undefined (existing getGlobalSetting fallback): "none".
    expect(sm.getSetting('compact-lanes') ?? undefined).toBeUndefined();
    expect(sm.getSetting('lane-card-templates') ?? undefined).toBeUndefined();
    expect(sm.getSetting('lane-colors') ?? undefined).toBeUndefined();
  });

  it('reads parsed board values, typed', async () => {
    const sm = await makeStateManager();
    sm.state = { data: { settings: boardSettings } } as any;
    sm.compileSettings();

    const click: 'popup' | 'inline' | undefined = sm.getSetting('card-click-action');
    const lanes: string[] | undefined = sm.getSetting('compact-lanes');
    const templates: Record<string, string> | undefined = sm.getSetting('lane-card-templates');

    expect(click).toBe('inline');
    expect(sm.getSetting('track-last-moved')).toBe(true);
    expect(lanes).toEqual(boardSettings['compact-lanes']);
    expect(templates).toEqual(boardSettings['lane-card-templates']);
    const colors: Record<string, string> | undefined = sm.getSetting('lane-colors');
    expect(colors).toEqual(boardSettings['lane-colors']);
  });

  it('falls back to global values, with board values taking precedence', async () => {
    const sm = await makeStateManager({ 'card-click-action': 'inline', 'track-last-moved': true });
    sm.compileSettings();
    expect(sm.getSetting('card-click-action')).toBe('inline');
    expect(sm.getSetting('track-last-moved')).toBe(true);

    sm.state = { data: { settings: { 'card-click-action': 'popup' } } } as any;
    sm.compileSettings();
    expect(sm.getSetting('card-click-action')).toBe('popup');
  });
});
