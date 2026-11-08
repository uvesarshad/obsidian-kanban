# Performance audit: obsidian-kanban fork (card popup) — 26-11-08

## Summary

1. The card popup is mostly cheap to run. One bug in it loses data, though: if you edit the title or checklist and then type in the notes, closing the popup restores the old title and checklist (A1).
2. The largest slowdown comes from upstream code. Every save of any note in the vault causes every open board to be fully re-read about 2 seconds later. On a 1,000-card board that blocks the app for about 50 ms, or about 350 ms when cards carry popup notes. On a 2,000-card board with notes it is over 1 second (A2).
3. The popup's storage format (notes and a checklist inside each card) makes that re-read 5–9× slower, because the markdown parser slows down faster than the board grows (A3). The full notes are also drawn on every card on the board (A6).
4. Two upstream leaks grow the longer a board stays open. Every board change stacks more drag handlers on every card, which makes drag on phones slower over time (A4). Every re-render of a card adds another resize watcher to it (A5).
5. The plugin file is 995 KB (279 KB gzipped). About 220 KB of that can be removed without losing any feature (A15).

**Counts:** 1 × P0, 6 × P1, 8 × P2 (15 findings).

### How this was measured

- **Parse timings:** the real parser (`src/parsers/List.ts`) bundled with esbuild and run in Node 24 on an Apple M5. Obsidian was stubbed and Dataview was disabled. The benchmark files are in the session scratchpad; nothing was added to the repo. The synthetic boards used realistic cards: a wikilink, a tag and a date on each. The "+notes" boards add two lines of notes and two checklist rows per card, in exactly the format the popup writes. Phones will be several times slower.
- **Bundle:** `yarn -s build` plus an esbuild metafile breakdown of the same inputs. The metafile run reproduced the shipped file to within 0.04%.
- **Not measured:** anything that needs Obsidian running (markdown rendering, layout, real drag). Findings that depend on those are reasoned from the code and labelled "estimated".

---

## Findings

### A1 — Popup drops title/checklist edits when notes are typed afterwards · **P0** · fork change

**Evidence**
- `src/components/Editor/MarkdownEditor.tsx:114-133, 267`: the editor class is built once, inside `useEffect(..., [])`. Its `onUpdate` calls the `onChange` prop **captured from the first render** and never sees a newer one.
- `src/components/Item/CardModal.tsx:100-105`: the notes `onChange` closure therefore always reads the `title` and `checklist` from when the popup **opened**. It then writes them into `this.latest` with `onChange({ title, notes, checklist })`.
- `src/components/Item/CardModal.tsx:36-38` writes the current title/checklist only when those change. The order "edit title → type notes → close" therefore saves the **original** title.

**Impact:** silent data loss on the main popup flow. Renaming a card, ticking checklist rows, adding rows and then writing a note all revert on close. It only works out if the title or checklist is touched again after the last notes keystroke. Board size makes no difference.

**Fix:** never let the editor callback rebuild the whole parts object. Keep title, checklist and notes each in a ref that is updated as it changes. Build the saved value from those refs in `onClose`, or have the notes callback only set `notesRef` and call a stable `commit()` that reads all three refs. Separately, make `MarkdownEditor` call the latest `onChange` through a ref, so other callers can't hit the same trap. Add a regression test for "title edit, then notes edit, then close".

---

### A2 — Any note change anywhere re-parses every open board · **P1** · upstream (fork amplifies via A3)

**Evidence**
- `src/main.ts:529-559`: `notifyFileChange` is debounced by 2000 ms and wired to `vault.on('modify')`, `metadataCache.on('changed')` and `dataview:metadata-change`. These fire for **every file in the vault**.
- It calls `onFileMetadataChange()` on every open board other than the changed file. That leads to `reparseBoardFromMd()` (`src/StateManager.ts:352-363`), then `getParsedBoard(view.data)` (a full markdown parse of the board), then `diff` against current state (`src/parsers/List.ts:47-75`).
- No check is made that the changed file is linked from the board. The debounce only keeps the last file argument.

**Measured cost of one re-parse plus diff (desktop, Node):**

| Board | Per re-parse |
|---|---|
| 500 cards, plain | ~21 ms |
| 1,000 cards, plain | ~55–59 ms |
| 2,000 cards, plain | ~130–140 ms |
| 1,000 cards with popup notes/checklists | ~300–1,000 ms (median ~900 ms in the 3-rep mixed run) |

**Impact:** each typing pause in any other note causes a main-thread freeze on every open board, about 2 seconds later. Obsidian autosaves while you type. With two big boards open the cost doubles. On mobile, multiply by roughly 3–5×. Users see this as periodic stutter while writing notes that have nothing to do with the board.

**Fix:**
- Only re-parse when the changed file is the board itself or is referenced by a card. The parser already resolves every link: collect each card's resolved `fileAccessor` paths into a per-board set during parse and test against it.
- For linked-file metadata changes, re-hydrate only the affected cards with `hydrateItem`. There is no need to re-parse the markdown at all, because the board text did not change.
- Run the work in `requestIdleCallback`.

---

### A3 — Board parse slows down faster than the board grows; popup notes multiply it · **P1** · upstream parser, fork amplifies

**Evidence**
- Measured full-parse times, each in a fresh process, median of 9 runs:

| Board | Plain cards | Cards with popup notes/checklist |
|---|---|---|
| 1 lane × 250 | 13 ms | 35 ms |
| 1 lane × 500 | — | 101 ms |
| 1 lane × 1,000 | 47 ms | 358 ms |
| 5 lanes × 200 (1,000 cards) | 45 ms | 344 ms |
| 10 lanes × 200 (2,000 cards) | 117 ms | 1,051 ms |

- A CPU profile of the notes board puts **~1,180 ms of self time in `prepareList`** from `mdast-util-from-markdown@1.3.1`, against ~21 ms in the plugin's own `getDiff`. `prepareList` calls `events.splice(...)` into the whole document's event array once per list item, nested ones included, so the cost grows roughly with list items × total events.
- The popup format (`src/components/Item/cardParts.ts:1-12`, `serializeCardParts` at 61-72) adds notes lines and nested `- [ ]` rows to every card. That multiplies both factors.

**Impact:** board open, every external change (A2) and every forced refresh get 5–9× slower once cards carry popup content. A 2,000-card board with notes takes over 1 s to parse on a fast desktop.

**Fix (in order of effort):**
1. Parse per lane: split the markdown at `## ` headings and parse each lane separately. This turns one big quadratic into several small ones.
2. Cache each card's parsed `ItemData` by its raw text plus a settings hash. Unchanged cards then skip micromark entirely on re-parse.
3. Try `mdast-util-from-markdown@2` / `micromark@4`. It is ESM-only and needs the extensions ported, so benchmark it with the scratch harness before committing.

---

### A4 — Drag handlers pile up on every card with every board change · **P1** · upstream

**Evidence**
- `src/components/Item/Item.tsx:194-197`: `DraggableItem` passes an **inline** ref callback. Preact therefore calls the old ref with `null` and the new ref with the element on every re-render. See `node_modules/preact/src/diff/children.js:100-108`, and `diff/index.js:546-553`, which ignores any returned cleanup (Preact 10.20.2).
- `src/dnd/managers/DragManager.ts:349-475`: `bindHandle(el)` adds `pointerdown` and `touchstart` listeners every time it gets an element. The cleanup it **returns** (471-474) is discarded, and `unbind.current` (347, 351-352) is never assigned anything but a no-op. Nothing is ever removed.
- Every `DraggableItem` re-renders on every board change, because the search context is rebuilt from the board (A9; `Item.tsx:183`).
- Result: after *k* board edits each card carries *k*+1 handler pairs.

**Impact:**
- **Mouse:** the first handler calls `preventDefault()` (380-381). The other *k* return at line 358. That is wasted work, but small.
- **Touch** (phones and tablets): `preventDefault` is skipped for touch, so **every** stale handler runs.
  - Each one starts its own 500 ms long-press timer and its own window listeners (393-403, 459-461).
  - After the long press, `dragStart` fires *k* times, and every move frame runs `dragMove` and the hit-testing in `calculateDragIntersect` *k* times.
  - Drag on mobile gets steadily slower the longer the board has been open and edited.
- **Memory:** grows with cards × edits. For example, 500 cards × 200 edits is about 200k closures.
- Lanes use a stable `ref={bindHandle}` (`src/components/Lane/LaneHeader.tsx:137`), so they are not affected.

**Fix:** in `useDragHandle`, store the returned cleanup in `unbind.current` and run it before rebinding, or skip if already bound to the same element. In `DraggableItem`, memoize the combined ref with `useCallback`. Fixing A9 also removes most of the re-renders.

---

### A5 — Each card re-render adds another ResizeObserver and two listeners · **P1** · upstream (fork saves trigger it)

**Evidence**
- `src/components/MarkdownRenderer/MarkdownRenderer.tsx:192-199`: `set()` calls `unload()` then `load()`, which runs `render()` (88-156).
- Each `render()` does three things on the **same, long-lived** `containerEl`:
  - creates `new ResizeObserver` and observes it (107-127),
  - adds a capture `click` listener (129-143),
  - adds a capture `contextmenu` listener (145-155).
- None of these are registered with the Component (`this.register`), so `unload()` never removes them. The previous observer is overwritten without `disconnect()`.

**Impact:**
- Every content change to a card adds one more observer and two more listeners to it. That includes each popup save, each inline edit, each external change, and every card shifted by A10.
- Resizing the window, a pane or a lane fires all of them. Each observer callback calls `getBoundingClientRect()`.
- Cost grows with session length. It is also one observer per card even with no edits, unlike the dnd layer, which shares a single observer (`src/dnd/managers/DndManager.ts:26`).

**Fix:** create the observer and listeners once (in the constructor, or guarded by a flag), or register `observer.disconnect()` and the listener removals via `this.register(...)` so `unload()` cleans them. Better: one shared ResizeObserver per view, keyed by element.

---

### A6 — Card face renders the entire note body and checklist · **P1** · fork change

**Evidence**
- `src/components/Item/ItemContent.tsx:283, 291` renders `item.data.title`, which is the whole card body.
- The popup stores notes and checklist inside that body (`src/components/Item/cardParts.ts:1-12`).
- `KanbanView.prerender` (`src/KanbanView.tsx:79-99`) renders that full markdown for **every** card before the board appears (A8).

**Impact:**
- Card height, markdown render time, embeds, and the DOM kept in `previewCache` all scale with note length. This works against the reason for having a popup.
- On a board where most cards have a paragraph of notes, initial open and scrolling cost several times more DOM. This is estimated: rendering cost can't be measured outside Obsidian.
- The parse side is measured in A3.

**Fix:** render a "face" on the board, meaning the first line plus compact badges: checklist `done/total`, a notes icon, date and tags. Keep the full markdown for the popup. Two ways to do it:
- derive `faceTitle` in `listItemToItemData` and render that, or
- hide everything after the first block with CSS. This is cheaper, but it still pays the render cost.

Keep the full text in `titleSearch` so search still finds note content.

---

### A7 — Popup saves to the position the card had when it was opened · **P1** · fork change

**Evidence**
- `src/components/Item/Item.tsx:76-78` passes the current `item` and `path` into `new CardModal(...)`.
- `src/components/Item/CardModal.tsx:206-216` writes `boardModifiers.updateItem(this.path, stateManager.updateItemContent(this.item, next))` on close, with no check that `this.path` still points at that card.

**Impact:**
- If the board changes while the popup is open, closing it **overwrites a different card**, or throws if the path is gone. Things that change the board meanwhile include Obsidian Sync or git pulling a new version, an edit in a markdown pane of the same file, an archive trim (`src/components/Kanban.tsx:148-164`), or a re-parse after an external modify.
- It also uses the stale `item`, so a check-state change made elsewhere is reverted.
- This is not a speed problem. It is a correctness risk in the save path the audit was asked to review.

**Fix:** on close, look the card up by `item.id` in `stateManager.state` to get its current path. If it is missing, keep the text and show a notice instead of saving blindly. Build the update from the **current** item.

---

### A8 — Opening a board renders every card's markdown before showing anything · **P2** · upstream

**Evidence**
- `src/StateManager.ts:89-97`: `newBoard` awaits `view.prerender(board)` before `setState`.
- `src/KanbanView.tsx:79-99`: every card is queued.
- `src/helpers/util.ts:34-74`: the queue renders 5 at a time and yields every 50 ms.
- `src/components/Kanban.tsx:181-186` shows a spinner until all of it is done.
- Every rendered card stays in `previewCache`, even off-screen.

**Impact:** time-to-board grows linearly with card count and with card content (A6). This is estimated: with Obsidian's renderer at roughly 0.5–2 ms per card, a 1,000-card board would wait about 0.5–2 s. Memory holds the full rendered DOM for every card.

**Fix:** prerender only what is likely visible, for example the first ~30 cards of each lane. Render the rest lazily. `MarkdownRenderer` already creates a renderer on mount when none is cached (`MarkdownRenderer.tsx:292-301`), and visibility events already exist (`EntityManager.ts:75-103`).

---

### A9 — Every board change re-renders every card wrapper, even with no search · **P2** · upstream

**Evidence**
- `src/components/helpers.ts:357-402`: `useSearchValue` is memoized on `board`, so a new context object is created on every board change.
- `src/components/Kanban.tsx:205-216` provides it.
- `Items` and `DraggableItem` read it (`src/components/Item/Item.tsx:183, 231`), so `memo` cannot skip them.
- `Droppable` also re-renders, because its `children` vnode is new each time.
- `ItemInner` is still skipped by `memo`.

**Impact:** about N light renders per change, for example ~1,000 component calls for ticking one checkbox on a 1,000-card board. This is estimated at roughly 10–30 ms on desktop. It is also what drives the leak in A4.

**Fix:** when the query is empty, return one stable object that doesn't depend on `board`. Split the stable `search()` function into its own context. Only `Items` needs to know about the match set; pass `isMatch` down as a prop.

---

### A10 — External edits shift card identity for everything below an insertion · **P2** · upstream

**Evidence**
- `src/parsers/List.ts:53-71` diffs the new board against the old **by position**, using `src/helpers/patch.ts:62-174`. When a list grows, items are compared index by index.
- Measured: inserting one card at the top of a 200-card lane externally gave **201 of 201** items in that lane new objects. A single text edit correctly changed 1.

**Impact:** a sync or markdown-pane edit that adds a card near the top re-renders every card below it. Each one also adds another observer (A5).

**Fix:** before the positional diff, match cards between old and new by `blockId` or by a hash of the raw text, then diff matched pairs.

---

### A11 — On desktop the destroyed editor stays "active" after the popup closes · **P2** · upstream code, more exposed by the fork

**Evidence**
- `src/components/Editor/MarkdownEditor.tsx:142-155`: on focus, the editor sets `view.activeEditor` and `app.workspace.activeEditor`.
- The cleanup that clears them (249-262) runs **only if `Platform.isMobile`**.
- `src/main.ts:747-761` then copies the stale `view.activeEditor` back into `workspace.activeEditor` on every leaf activation.

**Impact:** one dead CodeMirror instance and its DOM stay in memory per board after any card editor closes. Editor commands, hotkeys and other plugins that read `activeEditor` can target a destroyed editor after the popup closes. The memory is bounded, but it is a correctness smell.

**Fix:** clear both references on every platform when the editor unmounts.

---

### A12 — Subscription bookkeeping leaks and is O(N²) on teardown · **P2** · upstream

**Evidence**
- `src/StateManager.ts:186-191` pushes `(state) => setState(state)` but removes `setState`, which is a different function, so it is never removed.
  - With split panes on the same board, a closed pane's whole component tree stays referenced and keeps receiving updates until the last pane of that board closes.
- `src/StateManager.ts:197-214`: every `useSetting` subscriber is pushed into an array and removed with `Array.remove`, which is a linear search plus splice. Cards make roughly 8–15 `useSetting` calls each (`src/components/Item/*`, `MarkdownRenderer.tsx:233-234`).
  - Closing a board, or switching board ↔ list (cards are re-keyed by view, `Item.tsx:240`), costs about N²/2 element shifts per setting key. That is about 0.5M shifts per key for 1,000 cards.

**Impact:** extra memory and stale updates with split panes, and a few tens of ms of extra teardown on very large boards (estimated).

**Fix:** keep the exact receiver function and remove that one, using a `Set` instead of arrays for both lists.

---

### A13 — Table view re-renders every row on every mouse move while resizing a column · **P2** · upstream

**Evidence**
- `src/components/Table/Table.tsx:96-111` uses `columnResizeMode: 'onChange'`, so the table state changes on every pointer move.
- The body (198-223) maps every row and cell, with no row virtualization.

**Impact:** with 1,000 cards × 4–8 columns, that is 4–8k cell vnodes per move. Column resizing visibly lags on large boards (estimated).

**Fix:** switch to `'onEnd'`, or use TanStack's recommended pattern: put column widths in CSS variables on the table and memoize the body while resizing. Consider windowing rows for 500+ cards.

---

### A14 — Single click opens the popup, so double-click and selection checks misfire · **P2** · fork change

**Evidence**
- `src/components/Item/Item.tsx:112-136` opens the popup on the first `click`.
- `onDblClick` (103-106, 151) can therefore never run on the card: the second click lands on the modal or its backdrop.
- `window.getSelection()` (line 131) reads the main window, not a popout window.

**Impact:** a double-click (old muscle memory) mounts a full Obsidian editor and then usually closes it at once via the backdrop: a wasted editor build and teardown, plus a flash. Inline editing is now only reachable from the context menu. In popout windows, a text selection inside the card doesn't prevent opening.

**Fix:** make the behaviour a setting (see the suggestions section). If both gestures are kept, open on `click` only when `e.detail === 1`, after a short delay that a `dblclick` cancels. Use `e.view.getSelection()`.

---

### A15 — Bundle: 995 KB main.js, of which ~220 KB is avoidable · **P2** · upstream (plus tooling)

**Measured:**
- `yarn -s build` gives `main.js` 995,256 B (279 KB gzipped) and `styles.css` 63,417 B (10.7 KB gzipped).
- The production build has no sourcemap. Minify and tree-shaking are on, target is `es2018` (`esbuild.config.mjs:228-235`).
- Compiling the file takes ~10 ms in V8 on desktop (cold, lazy parse). Expect several times that on phones.

**Largest contributors (esbuild metafile, minified bytes):**

| Contributor | Size | Note |
|---|---|---|
| `obsidian-dataview` | 112.6 KB | Only `getAPI()` is used (`src/parsers/List.ts:3`, `src/helpers/patch.ts:3`, `src/components/Item/MetadataTable.tsx:4`). The package entry pulls in all of Dataview. |
| App locales `src/lang/locale` | 104.7 KB | All 24 imported eagerly (`src/lang/helpers.ts:1-24`). |
| `choices.js` | 77.0 KB | Settings UI only (`src/settingHelpers.ts:1`), but loaded at startup. |
| flatpickr l10n | 63.3 KB | The index pulls in all 67 locales; `src/components/Editor/datePickerLocale.ts:7-31` maps only 21. |
| `moment` (second copy) | 59.3 KB | Direct `import moment from 'moment'` in `MarkdownRenderer.tsx:4`, `Table/helpers.tsx:11`, `helpers/patch.ts:2`. Obsidian already ships moment. The bundled copy also ignores the user's moment locale. |
| `src/components/Editor` (flatpickr core etc.) | 56.5 KB | |
| `@tanstack/table-core` | 51.8 KB | |
| `rrule` | 44.5 KB | One call: `RRule.fromText` (`src/parsers/helpers/inlineMetadata.ts:399`). |
| `micromark-core-commonmark` | 27.1 KB | |
| `preact` | 23.3 KB | |
| `buffer-es6.mjs` polyfill | 21.6 KB | |

The fork's own additions (`CardModal`, `cardParts`, popup styles) are a few KB at most. They are part of the 29 KB `src/components/Item` group, and the popup adds 29 selector occurrences to CSS.

**Fix:**
- Replace `getAPI` with `app.plugins.plugins.dataview?.api` and keep the dataview package for types only (`import type`). Saves about 110 KB.
- Import `moment` from `obsidian` everywhere. Saves about 59 KB and fixes the locale mismatch.
- Import only the 21 flatpickr locales actually mapped. Saves about 40 KB.
- Optional: load `choices.js` and `rrule` lazily.
- Raise `target` to `es2020` or later (Obsidian's Electron and mobile WebViews support it).
- Add `metafile: true` and a size report to the prod build so regressions show up.

---

## Checked and fine

These items were in the brief or were suspected, and turned out not to be problems:

- **`kanbanContext` in `openCard` deps** (`Item.tsx:76-78`) does **not** defeat `memo`.
  - `ItemInner` already reads `KanbanContext` (line 50), so it re-renders whenever the context value changes, deps or not.
  - The value is memoized (`Kanban.tsx:170-177`) and only changes with file path, `date-colors` or `tag-colors`.
  - `openCard` otherwise changes only when `item` or `path` change, which re-render the card anyway.
- **Per-card handler cost:** three extra closures per `ItemInner` render. Preact attaches one proxy listener per event type per element and swaps handlers in place, so new handler identities cause no DOM listener churn. This is negligible even at thousands of cards. `useItemMenu` doesn't list `openCard` in its deps; the only stale value it could hold is an identical `ctx`, which is harmless.
- **Popup mount/unmount:**
  - `render(null, contentEl)` runs Preact hook cleanups synchronously, so `MarkdownEditor`'s cleanup (`view.plugin.removeChild(editor)`) runs before `contentEl.empty()`.
  - There is no editor leak per open, apart from the desktop `activeEditor` reference in A11.
  - One full Obsidian editor is built per open. That is a one-off cost per click and fine.
- **Extra parse on close:** `updateItemContent` on one card measured about 0.1 ms. `parseCardParts` plus `serializeCardParts` on a 50-row checklist took under 0.05 ms. The save then serializes the whole board, which is the same as any other edit and also cheap (rough timing: about 1 ms for 1,000 cards).
- **CardPopup re-render frequency:** each title or checklist keystroke re-renders the popup only, O(rows), with no board work. Notes keystrokes call `doc.toString()` (O(note length)) and assign a field, with no re-render. `key={i}` on checklist rows is fine with controlled inputs and has no performance cost.
- **CSS:** the popup styles and `cursor: pointer` are trivial. The existing `:has(.markdown-source-view)` selectors are scoped to cards and lanes.
- **Drag and drop core:** pointer moves are rAF-throttled (`DragManager.ts:405`). Resize and intersection observers are shared (`DndManager.ts:26`, `ScrollManager.ts:78`), and only visible entities are hit-tested. This is fine, apart from A4.
- **Search:** one O(N) pass per debounced (250 ms) query (`Kanban.tsx:130-146`, `helpers.ts:357-402`). This is fine.
- **Settings and date-color work during parse** (`hydrateBoard.ts:15-97`, one regex set and color function per card) is dwarfed by micromark (A3).

---

## Feature suggestions, enhancements & upgrades

### (a) Card popup

- **Checklist progress on the card face** (`3/5` badge or thin bar): the most useful at-a-glance signal, and the natural fix for A6.
- **Notes preview toggle in the popup** (rendered markdown ↔ editor): read-mostly cards open faster and links and embeds become clickable.
- **Date, tags and assignee fields in the popup**, writing the same inline syntax the board already parses. This makes metadata discoverable without learning the `@{}` and `#` triggers.
- **Drag to reorder checklist rows**, reusing the plugin's own dnd or plain pointer events. Reordering currently means retyping.
- **Keyboard shortcuts:** Mod+Enter to save and close, Esc to close, Alt+↑/↓ to move a checklist row, Mod+Shift+Enter for a new row. These speed up keyboard-first users.
- **Setting: click opens popup vs double-click edits inline**, defaulting to the popup. Resolves A14 without forcing one workflow.
- **Prev/next card navigation inside the popup** (←/→ through the lane): helps reviewing a lane without closing and reopening.
- **Card templates** (default checklist per lane, for example a "Definition of done"). Cheap given the existing template support for new notes.
- **Localise the new strings:** "Card title", "Notes", "Checklist", "Add checklist item", "Open card" and others exist only in `en.ts`. Other locales fall back to English.
- **Conflict-safe save:** if the card changed on disk while the popup was open, show a merge or keep-mine prompt (pairs with A7).

### (b) Other plugin features

- Collapse or "compact card" mode per lane (title only), which also helps on large boards.
- WIP-limit warnings on lanes (max items already exists; add a visual warning state).
- Per-card "last moved" timestamp for cycle-time and ageing hints.
- A Bases or Dataview-friendly export of card metadata, for queries across boards.

### (c) Dependency and tooling upgrades noticed

- **Bundle trims from A15:** load Dataview's API at runtime, use Obsidian's `moment`, import only the needed flatpickr locales, and consider lazy-loading `choices.js` and `rrule`.
- **Locale bug:** `src/lang/helpers.ts:22` imports Ukrainian from `./locale/tr`, so Ukrainian users get Turkish.
- **Unused dependencies:** `fast-json-patch`, `immutable-json-patch` and `mdast-util-to-markdown` are never imported in `src/`. Drop them to cut install size and confusion.
- **`mdast-util-from-markdown` 1.3 → 2.x** (with micromark 4) is ESM-only and changes the extension API. Benchmark it against A3 before switching.
- **esbuild 0.19 → 0.2x:** faster builds, and adds `metafile` analysis in CI. `esbuild-plugin-less` 1.3.3 → 1.3.39.
- **`preact` 10.20 → 10.2x** (stay on 10.x; v11 is a breaking change). Check whether the newer 10.x releases honour ref cleanup return values. If they do, the A4 pattern becomes safe, but fix A4 explicitly either way.
- **`obsidian` typings 1.5.7 → 1.14:** gives typed access to `activeEditor`, `workspace` and other APIs now accessed through `as any` casts.
- **`@tanstack/react-table` 8.16 → 8.21** (stay on v8; v9 is breaking): includes resize performance work relevant to A13.
- **`typescript-eslint` 5 → 8, `eslint` 8 → 9 with flat config,** plus `eslint-plugin-react-hooks`. The `exhaustive-deps` rule would have flagged A1's pattern and the missing `openCard` dependency.
- **`@types/node` 14:** align with the Electron Node version, or remove it if unused.
