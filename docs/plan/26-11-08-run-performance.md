# Run manifest: performance task list

> Task list: [26-11-08-tasks-performance](./26-11-08-tasks-performance.md)
> Branch: `perf-tasks` (local only; never pushed; never committed to `main`)

Verification (Main runs these on the integrated tree after every wave): `yarn -s typecheck`, `yarn -s lint`, `yarn -s test`, `yarn -s build`.

Hotspots (only Main edits): `package.json`, `yarn.lock`, `tsconfig.json`, `esbuild.config.mjs`, `vitest.config.ts`, `test/stubs/*`, `src/lang/locale/*` (except where granted), `src/styles.less` (agents append their own block only inside their granted region), `docs/plan/*`, `README.md`.

## Decisions taken without asking (defaults)

- Click-to-open vs double-click-to-edit is a **setting** (`card-click-action`: `popup` default, `inline`).
- Per-lane compact mode and per-lane card templates are stored in the **board's own settings block**, keyed by lane title. No new file format.
- "Last moved" timestamp is **opt-in** (`track-last-moved`, default off) and written as an inline field on the card, because it changes the user's markdown.
- "Bases/Dataview-friendly export" = a command that writes a note listing every card with inline fields (lane, due date, tags, checklist progress).
- New popup labels are translated by model into all locales; flagged as machine translation for native review.
- Major-version dependency jumps are avoided (stay on preact 10, tanstack v8). `mdast-util-from-markdown` 2.x only if it benchmarks faster and the extensions port cleanly; otherwise recorded as rejected with numbers.

## Wave plan (outline; each wave detailed only when it starts)

| Wave | Tasks | Notes |
|---|---|---|
| 0 | C1, C2 | contracts: popup module split + draft model; new settings keys |
| 1 | A1+A11, A4+A9, A2+A12, A3, A5 | disjoint areas: popup/editor, dnd/Item/search, StateManager/main, parser, renderer |
| 2 | A10, A14+click-setting, A8, A13, popup-checklist (reorder, row shortcuts) | |
| 3 | A6+progress badge, notes-preview, meta-fields, popup-nav+shortcuts+A7+conflict-safe-save, card-templates | |
| 4 | compact-mode, WIP-warning, last-moved, export, A15+bundle trims+locale bug | |
| 5 | dependency upgrades (Main, serial), unused deps | package.json is a hotspot |
| 6 | localisation of new strings, docs pass (D1) | |

## Wave 0

### C1 — popup module split + draft model
- tier: S · wave: 0 · depends_on: — · isolation: worktree · status: pending · strikes: 0
- owns: `src/components/Item/CardModal.tsx`, `src/components/Item/CardPopup.tsx` (new), `src/components/Item/ChecklistEditor.tsx` (new), `src/components/Item/NotesEditor.tsx` (new), `src/components/Item/MetaFields.tsx` (new, renders nothing yet), `src/components/Item/cardDraft.ts` (new), `src/components/Item/cardParts.ts`, `test/cardDraft.test.ts`, `test/cardParts.test.ts`
- reads: `src/components/Item/**`, `src/components/Editor/MarkdownEditor.tsx`
- acceptance: typecheck/lint/test/build green; behaviour identical to today; new test proves "edit title → edit notes → edit checklist → serialize" keeps all three (the A1 bug can't recur by construction).

### C2 — new settings keys
- tier: S · wave: 0 · depends_on: — · isolation: worktree · status: pending · strikes: 0
- owns: `src/Settings.ts` # grant, `src/StateManager.ts` # grant (settings reads only), `src/parsers/common.ts` # grant (setting keys list), `src/lang/locale/en.ts` # grant
- adds keys: `card-click-action` ('popup'|'inline', default 'popup', UI dropdown), `track-last-moved` (boolean, default false, UI toggle), `compact-lanes` (string[], board-level, no global UI), `lane-card-templates` (Record<string,string>, board-level, no global UI). All persisted in the board's settings block.
- acceptance: typecheck/lint/test/build green; a test proves the keys survive a settings write/read round-trip.

## Later waves
Detailed when they start. Statuses are tracked here as they run.
