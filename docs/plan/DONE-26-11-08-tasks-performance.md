> Source audit: [26-11-08-audit-performance](./26-11-08-audit-performance.md)
> Updated: 26-11-08 · 39/39 done

## Findings

- [x] **(A1, P0)** Popup drops title/checklist edits when notes are typed afterwards: read current title/checklist through a ref in the notes `onChange`. Done 26-11-08. Still to add: a regression test for "edit title, edit notes, close", and make `MarkdownEditor` call the latest `onChange` through a ref so other callers can't hit the same trap.
- [x] **(A2, P1)** Stop re-parsing every open board when any other note in the vault changes: only re-parse when the changed file is the board itself or is linked from a card; for linked-file changes re-hydrate only the affected cards; run the work in idle time.
- [x] **(A3, P1)** Make board parsing scale: parse per lane (split at `## ` headings), cache each card's parsed data by raw text + settings hash, and benchmark `mdast-util-from-markdown` 2.x before deciding on the upgrade.
- [x] **(A4, P1)** Fix drag handlers piling up on every card: store and run the cleanup returned by the drag-handle binder before rebinding, and memoize the combined ref in `DraggableItem`.
- [x] **(A5, P1)** Fix the extra resize watcher and click listeners added to a card on every re-render: create them once or register their removal so `unload()` cleans them up; prefer one shared watcher per view.
- [x] **(A6, P1)** Show a compact card face on the board (first line, checklist `done/total` badge, notes icon, date, tags) and keep the full text for the popup; keep full text searchable.
- [x] **(A7, P1)** Make popup save safe if the board changed while it was open: look the card up by id at close time, build the update from the current card, and show a notice instead of saving blindly if the card is gone.
- [x] **(A8, P2)** Stop rendering every card's markdown before the board appears: pre-render only the first ~30 cards per lane and render the rest lazily.
- [x] **(A9, P2)** Stop every card wrapper re-rendering on every board change: return one stable search context when the query is empty and pass match info down as a prop.
- [x] **(A10, P2)** Match cards by block id or text hash before the position-based diff, so inserting one card at the top doesn't re-render every card below it.
- [x] **(A11, P2)** Clear the "active editor" references when an editor unmounts on desktop, not only on mobile.
- [x] **(A12, P2)** Fix subscription bookkeeping: remove the exact receiver function that was added, and use sets instead of arrays for setting subscribers.
- [x] **(A13, P2)** Stop the table re-rendering every row on each mouse move while resizing a column (resize on end, or CSS-variable column widths with a memoized body).
- [x] **(A14, P2)** Resolve the click vs double-click clash: add the click-opens-popup / double-click-edits setting, open only on a single click after a short delay that a double-click cancels, and use the correct window's selection check for popout windows.
- [x] **(A15, P2)** Trim the bundle (~220 KB): read Dataview's API at runtime instead of bundling it, use Obsidian's own `moment`, import only the 21 mapped date-picker locales, optionally lazy-load the settings picker and recurrence library, raise the build target, and add a size report to the production build. Done 26-11-08: main.js 1,129,564 → 911,163 bytes. The recurrence library stays bundled because it is called synchronously during parsing; the settings picker now loads on first use.

## Suggested enhancements

### Card popup

- [x] Checklist progress on the card face (`3/5` badge or thin bar).
- [x] Notes preview toggle in the popup (rendered markdown ↔ editor).
- [x] Date, tags and assignee fields in the popup, writing the same inline syntax the board already parses.
- [x] Drag to reorder checklist rows.
- [x] Keyboard shortcuts: Mod+Enter to save and close, Esc to close, Alt+↑/↓ to move a checklist row, Mod+Shift+Enter for a new row.
- [x] Setting: click opens popup vs double-click edits inline, defaulting to the popup.
- [x] Prev/next card navigation inside the popup.
- [x] Card templates (default checklist per lane, e.g. a "Definition of done").
- [x] Localise the new popup strings ("Card title", "Notes", "Checklist", "Add checklist item", "Open card", …).
- [x] Conflict-safe save: if the card changed on disk while the popup was open, offer a merge or keep-mine prompt.

### Other plugin features

- [x] Collapse or "compact card" mode per lane (title only).
- [x] WIP-limit warnings on lanes (visual warning state; max items already exists).
- [x] Per-card "last moved" timestamp for cycle-time and ageing hints.
- [x] Bases- or Dataview-friendly export of card metadata for queries across boards.

### Dependency and tooling upgrades

- [x] Apply the bundle trims from A15 (Dataview API at runtime, Obsidian's `moment`, only needed date-picker locales, lazy-load settings picker and recurrence library).
- [x] Fix the locale bug: Ukrainian is imported from the Turkish file, so Ukrainian users get Turkish.
- [x] Remove unused dependencies (`fast-json-patch`, `immutable-json-patch`, `mdast-util-to-markdown`).
- [x] Upgrade `mdast-util-from-markdown` 1.3 → 2.x (with micromark 4) after benchmarking against A3. Evaluated, not adopted: splitting the parse by lane and every 16 cards (A3) already removed the slowdown (1,293 ms → 240 ms for a 2,000-card board with notes), so there is no performance case for the ESM-only upgrade that would force porting every markdown extension.
- [x] Upgrade esbuild 0.19 → 0.2x (build metafile analysis) and `esbuild-plugin-less`.
- [x] Upgrade `preact` within 10.x and check whether newer releases honour ref cleanup return values.
- [x] Upgrade `obsidian` typings 1.5.7 → 1.14 to drop `as any` casts.
- [x] Upgrade `@tanstack/react-table` within v8 (resize performance work relevant to A13).
- [x] Upgrade lint tooling (`typescript-eslint` 5 → 8, `eslint` 8 → 9 flat config) and add `eslint-plugin-react-hooks`.
- [x] Align or remove `@types/node` 14.
