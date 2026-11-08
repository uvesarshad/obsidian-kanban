import update from 'immutability-helper';
import { App, TFile, moment } from 'obsidian';
import { useEffect, useState } from 'preact/compat';

import { KanbanView } from './KanbanView';
import { KanbanSettings, SettingRetrievers } from './Settings';
import { getDefaultDateFormat, getDefaultTimeFormat } from './components/helpers';
import { Board, BoardTemplate, Item } from './components/types';
import {
  ChangedFileInfo,
  buildBoardLinkIndex,
  decideFileChangeScope,
  metadataKeysDependOnOtherFiles,
} from './helpers/fileChangeScope';
import { ListFormat } from './parsers/List';
import {
  BaseFormat,
  frontmatterKey,
  getLinkedPageMetadata,
  shouldRefreshBoard,
} from './parsers/common';
import { hydrateItem } from './parsers/helpers/hydrateBoard';
import { getTaskStatusDone } from './parsers/helpers/inlineMetadata';
import { defaultDateTrigger, defaultMetadataPosition, defaultTimeTrigger } from './settingHelpers';

export class StateManager {
  onEmpty: () => void;
  getGlobalSettings: () => KanbanSettings;

  stateReceivers: Set<(state: Board) => void> = new Set();
  settingsNotifiers: Map<keyof KanbanSettings, Set<() => void>> = new Map();

  /** Epoch ms of the last full markdown parse (see helpers/fileChangeScope). */
  lastFullParseAt: number = 0;

  viewSet: Set<KanbanView> = new Set();
  compiledSettings: KanbanSettings = {};

  app: App;
  state: Board;
  file: TFile;

  parser: BaseFormat;

  constructor(
    app: App,
    initialView: KanbanView,
    initialData: string,
    onEmpty: () => void,
    getGlobalSettings: () => KanbanSettings
  ) {
    this.app = app;
    this.file = initialView.file;
    this.onEmpty = onEmpty;
    this.getGlobalSettings = getGlobalSettings;
    this.parser = new ListFormat(this);

    this.registerView(initialView, initialData, true);
  }

  getAView(): KanbanView {
    return this.viewSet.values().next().value;
  }

  hasError(): boolean {
    return !!this.state?.data?.errors?.length;
  }

  async registerView(view: KanbanView, data: string, shouldParseData: boolean) {
    if (!this.viewSet.has(view)) {
      this.viewSet.add(view);
    }

    // This helps delay blocking the UI until the the loading indicator is displayed
    await new Promise((res) => activeWindow.setTimeout(res, 10));

    if (shouldParseData) {
      await this.newBoard(view, data);
    } else {
      await view.prerender(this.state);
    }

    view.populateViewState(this.state.data.settings);
  }

  unregisterView(view: KanbanView) {
    if (this.viewSet.has(view)) {
      this.viewSet.delete(view);

      if (this.viewSet.size === 0) {
        this.onEmpty();
      }
    }
  }

  buildSettingRetrievers(): SettingRetrievers {
    return {
      getGlobalSettings: this.getGlobalSettings,
      getGlobalSetting: this.getGlobalSetting,
      getSetting: this.getSetting,
    };
  }

  async newBoard(view: KanbanView, md: string) {
    try {
      const board = this.getParsedBoard(md);
      await view.prerender(board);
      this.setState(board, false);
    } catch (e) {
      this.setError(e);
    }
  }

  saveToDisk() {
    if (this.state.data.errors.length > 0) {
      return;
    }

    const view = this.getAView();

    if (view) {
      const fileStr = this.parser.boardToMd(this.state);
      view.requestSaveToDisk(fileStr);

      this.viewSet.forEach((view) => {
        view.data = fileStr;
      });
    }
  }

  softRefresh() {
    this.stateReceivers.forEach((receiver) => receiver({ ...this.state }));
  }

  forceRefresh() {
    if (this.state) {
      try {
        this.compileSettings();
        this.state = this.parser.reparseBoard();

        this.stateReceivers.forEach((receiver) => receiver(this.state));
        this.settingsNotifiers.forEach((notifiers) => {
          notifiers.forEach((fn) => fn());
        });
        this.viewSet.forEach((view) => view.initHeaderButtons());
      } catch (e) {
        console.error(e);
        this.setError(e);
      }
    }
  }

  setState(state: Board | ((board: Board) => Board), shouldSave: boolean = true) {
    try {
      const oldSettings = this.state?.data.settings;
      const newState = typeof state === 'function' ? state(this.state) : state;
      const newSettings = newState?.data.settings;

      if (oldSettings && newSettings && shouldRefreshBoard(oldSettings, newSettings)) {
        this.state = update(this.state, {
          data: {
            settings: {
              $set: newSettings,
            },
          },
        });
        this.compileSettings();
        this.state = this.parser.reparseBoard();
      } else {
        this.state = newState;
        this.compileSettings();
      }

      this.viewSet.forEach((view) => {
        view.initHeaderButtons();
        view.validatePreviewCache(newState);
      });

      if (shouldSave) {
        this.saveToDisk();
      }

      this.stateReceivers.forEach((receiver) => receiver(this.state));

      if (oldSettings !== newSettings && newSettings) {
        this.settingsNotifiers.forEach((notifiers, key) => {
          if ((!oldSettings && newSettings) || oldSettings[key] !== newSettings[key]) {
            notifiers.forEach((fn) => fn());
          }
        });
      }
    } catch (e) {
      console.error(e);
      this.setError(e);
    }
  }

  /** Returns an unsubscribe function that removes exactly this receiver. */
  subscribeState(receiver: (state: Board) => void): () => void {
    this.stateReceivers.add(receiver);
    return () => {
      this.stateReceivers.delete(receiver);
    };
  }

  /** Returns an unsubscribe function; drops the key's set once it is empty. */
  subscribeSetting(key: keyof KanbanSettings, receiver: () => void): () => void {
    let notifiers = this.settingsNotifiers.get(key);

    if (!notifiers) {
      notifiers = new Set();
      this.settingsNotifiers.set(key, notifiers);
    }

    notifiers.add(receiver);

    return () => {
      const current = this.settingsNotifiers.get(key);
      if (!current) return;
      current.delete(receiver);
      if (current.size === 0) this.settingsNotifiers.delete(key);
    };
  }

  useState(): Board {
    const [state, setState] = useState(this.state);

    useEffect(() => {
      const unsubscribe = this.subscribeState((state) => setState(state));
      setState(this.state);
      return unsubscribe;
    }, []);

    return state;
  }

  useSetting<K extends keyof KanbanSettings>(key: K): KanbanSettings[K] {
    const [state, setState] = useState<KanbanSettings[K]>(this.getSetting(key));

    useEffect(() => {
      return this.subscribeSetting(key, () => setState(this.getSetting(key)));
    }, []);

    return state;
  }

  compileSettings(suppliedSettings?: KanbanSettings) {
    const globalKeys = this.getGlobalSetting('metadata-keys') || [];
    const localKeys = this.getSettingRaw('metadata-keys', suppliedSettings) || [];
    const metadataKeys = Array.from(new Set([...globalKeys, ...localKeys]));

    const dateFormat =
      this.getSettingRaw('date-format', suppliedSettings) || getDefaultDateFormat(this.app);
    const dateDisplayFormat =
      this.getSettingRaw('date-display-format', suppliedSettings) || dateFormat;

    const timeFormat =
      this.getSettingRaw('time-format', suppliedSettings) || getDefaultTimeFormat(this.app);

    const archiveDateFormat =
      this.getSettingRaw('archive-date-format', suppliedSettings) || `${dateFormat} ${timeFormat}`;

    this.compiledSettings = {
      [frontmatterKey]: this.getSettingRaw(frontmatterKey, suppliedSettings) || 'board',
      'date-format': dateFormat,
      'date-display-format': dateDisplayFormat,
      'date-time-display-format': dateDisplayFormat + ' ' + timeFormat,
      'date-trigger': this.getSettingRaw('date-trigger', suppliedSettings) || defaultDateTrigger,
      'inline-metadata-position':
        this.getSettingRaw('inline-metadata-position', suppliedSettings) || defaultMetadataPosition,
      'time-format': timeFormat,
      'time-trigger': this.getSettingRaw('time-trigger', suppliedSettings) || defaultTimeTrigger,
      'link-date-to-daily-note': this.getSettingRaw('link-date-to-daily-note', suppliedSettings),
      'move-dates': this.getSettingRaw('move-dates', suppliedSettings),
      'move-tags': this.getSettingRaw('move-tags', suppliedSettings),
      'move-task-metadata': this.getSettingRaw('move-task-metadata', suppliedSettings),
      'metadata-keys': metadataKeys,
      'archive-date-separator': this.getSettingRaw('archive-date-separator') || '',
      'archive-date-format': archiveDateFormat,
      'show-add-list': this.getSettingRaw('show-add-list', suppliedSettings) ?? true,
      'show-archive-all': this.getSettingRaw('show-archive-all', suppliedSettings) ?? true,
      'show-view-as-markdown':
        this.getSettingRaw('show-view-as-markdown', suppliedSettings) ?? true,
      'show-board-settings': this.getSettingRaw('show-board-settings', suppliedSettings) ?? true,
      'show-search': this.getSettingRaw('show-search', suppliedSettings) ?? true,
      'show-set-view': this.getSettingRaw('show-set-view', suppliedSettings) ?? true,
      'tag-colors': this.getSettingRaw('tag-colors', suppliedSettings) ?? [],
      'tag-sort': this.getSettingRaw('tag-sort', suppliedSettings) ?? [],
      'date-colors': this.getSettingRaw('date-colors', suppliedSettings) ?? [],
      'tag-action': this.getSettingRaw('tag-action', suppliedSettings) ?? 'obsidian',
      'card-click-action': this.getSettingRaw('card-click-action', suppliedSettings) ?? 'popup',
      'card-face-mode': this.getSettingRaw('card-face-mode', suppliedSettings) ?? 'summary',
      'track-last-moved': this.getSettingRaw('track-last-moved', suppliedSettings) ?? false,
    };
  }

  getSetting = <K extends keyof KanbanSettings>(
    key: K,
    suppliedLocalSettings?: KanbanSettings
  ): KanbanSettings[K] => {
    if (suppliedLocalSettings?.[key] !== undefined) {
      return suppliedLocalSettings[key];
    }

    if (this.compiledSettings?.[key] !== undefined) {
      return this.compiledSettings[key];
    }

    return this.getSettingRaw(key);
  };

  getSettingRaw = <K extends keyof KanbanSettings>(
    key: K,
    suppliedLocalSettings?: KanbanSettings
  ): KanbanSettings[K] => {
    if (suppliedLocalSettings?.[key] !== undefined) {
      return suppliedLocalSettings[key];
    }

    if (this.state?.data?.settings?.[key] !== undefined) {
      return this.state.data.settings[key];
    }

    return this.getGlobalSetting(key);
  };

  getGlobalSetting = <K extends keyof KanbanSettings>(key: K): KanbanSettings[K] => {
    const globalSettings = this.getGlobalSettings();

    if (globalSettings?.[key] !== undefined) {
      return globalSettings[key];
    }

    return null;
  };

  getParsedBoard(data: string) {
    const trimmedContent = data.trim();
    this.lastFullParseAt = Date.now();

    let board: Board = {
      ...BoardTemplate,
      id: this.file.path,
      children: [],
      data: {
        archive: [],
        settings: { [frontmatterKey]: 'board' },
        frontmatter: {},
        isSearching: false,
        errors: [],
      },
    };

    try {
      if (trimmedContent) {
        board = this.parser.mdToBoard(trimmedContent);
      }
    } catch (e) {
      console.error(e);

      board = update(board, {
        data: {
          errors: {
            $push: [{ description: e.toString(), stack: e.stack }],
          },
        },
      });
    }

    return board;
  }

  setError(e: Error) {
    this.setState(
      update(this.state, {
        data: {
          errors: {
            $push: [{ description: e.toString(), stack: e.stack }],
          },
        },
      }),
      false
    );
  }

  /** Full re-parse regardless of what changed (pre-A2 behaviour). */
  onFileMetadataChange() {
    this.reparseBoardFromMd();
  }

  /**
   * Called (batched, when idle) after files elsewhere in the vault changed. Only does the
   * work the change requires; see helpers/fileChangeScope for the rules.
   */
  onFilesChanged(changes: ChangedFileInfo[]) {
    if (!this.state || !this.getAView()) return;

    const metadataKeys = (this.getSetting('metadata-keys') || []).map((k) => k.metadataKey);
    const dataviewEnabled = !!(this.app as any).plugins?.enabledPlugins?.has('dataview');

    const scope = decideFileChangeScope(
      {
        boardPath: this.file.path,
        index: this.hasError() ? null : buildBoardLinkIndex(this.state),
        dependsOnAnyFile: metadataKeysDependOnOtherFiles(metadataKeys, dataviewEnabled),
        hasDateColors: !!this.getSetting('date-colors')?.length,
        lastFullParseAt: this.lastFullParseAt,
        now: Date.now(),
      },
      changes
    );

    if (scope.kind === 'reparse') {
      this.reparseBoardFromMd();
    } else if (scope.kind === 'rehydrate') {
      this.refreshLinkedItems(scope.paths);
    }
  }

  /**
   * Re-reads linked-page metadata for the cards whose link resolves to one of `paths`, and
   * re-hydrates only those cards. The board markdown is unchanged, so no re-parse is needed.
   * Falls back to a full re-parse if any affected link no longer resolves to the same file.
   */
  refreshLinkedItems(paths: Set<string>) {
    const board = this.state;
    let changed = false;
    let needsReparse = false;

    const lanes = board.children.map((lane) => {
      let laneChanged = false;

      const items = lane.children.map((item) => {
        const linkedPath = item.data.metadata.file?.path;
        if (!linkedPath || !paths.has(linkedPath)) return item;

        const accessor = item.data.metadata.fileAccessor;
        const file = accessor
          ? this.app.metadataCache.getFirstLinkpathDest(accessor.target, this.file.path)
          : null;

        if (!file || file.path !== linkedPath) {
          needsReparse = true;
          return item;
        }

        laneChanged = true;

        // Mirrors what the parser stores: embeds keep the file's stat, plain links carry
        // the linked page's metadata (parsers/parseMarkdown.ts).
        let next: Item;

        if (accessor.isEmbed) {
          const fileAccessor = { ...accessor, stats: file.stat } as typeof accessor;
          next = update(item, { data: { metadata: { fileAccessor: { $set: fileAccessor } } } });
        } else {
          const { fileMetadata, fileMetadataOrder } = getLinkedPageMetadata(this, file);
          next = update(item, {
            data: { metadata: { $merge: { fileMetadata, fileMetadataOrder } } },
          });
        }

        return hydrateItem(this, next);
      });

      if (!laneChanged) return lane;
      changed = true;
      return update(lane, { children: { $set: items } });
    });

    if (needsReparse) {
      this.reparseBoardFromMd();
      return;
    }

    if (changed) {
      this.setState(update(board, { children: { $set: lanes } }), false);
    }
  }

  async reparseBoardFromMd() {
    try {
      this.setState(this.getParsedBoard(this.getAView().data), false);
    } catch (e) {
      console.error(e);
      this.setError(e);
    }
  }

  async archiveCompletedCards() {
    const board = this.state;

    const archived: Item[] = [];
    const shouldAppendArchiveDate = !!this.getSetting('archive-with-date');
    const archiveDateSeparator = this.getSetting('archive-date-separator');
    const archiveDateFormat = this.getSetting('archive-date-format');
    const archiveDateAfterTitle = this.getSetting('append-archive-date');

    const appendArchiveDate = (item: Item) => {
      const newTitle = [moment().format(archiveDateFormat)];

      if (archiveDateSeparator) newTitle.push(archiveDateSeparator);

      newTitle.push(item.data.titleRaw);

      if (archiveDateAfterTitle) newTitle.reverse();

      const titleRaw = newTitle.join(' ');

      return this.parser.updateItemContent(item, titleRaw);
    };

    const lanes = board.children.map((lane) => {
      return update(lane, {
        children: {
          $set: lane.children.filter((item) => {
            const isComplete = item.data.checked && item.data.checkChar === getTaskStatusDone();
            if (lane.data.shouldMarkItemsComplete || isComplete) {
              archived.push(item);
            }

            return !isComplete && !lane.data.shouldMarkItemsComplete;
          }),
        },
      });
    });

    try {
      this.setState(
        update(board, {
          children: {
            $set: lanes,
          },
          data: {
            archive: {
              $push: shouldAppendArchiveDate
                ? await Promise.all(archived.map((item) => appendArchiveDate(item)))
                : archived,
            },
          },
        })
      );
    } catch (e) {
      this.setError(e);
    }
  }

  getNewItem(content: string, checkChar: string, forceEdit?: boolean) {
    return this.parser.newItem(content, checkChar, forceEdit);
  }

  updateItemContent(item: Item, content: string) {
    return this.parser.updateItemContent(item, content);
  }
}
