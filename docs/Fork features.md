# Fork features

This fork adds a card popup and a few board conveniences on top of the original plugin. Everything is stored as plain markdown in the board file; boards stay readable by the original plugin.

## Card popup

Click a card to open it in a popup (setting **Clicking a card**; the other choice keeps the original "double-click to edit inline"). Inline editing is always available from the card menu → **Edit card**, and **Open card** opens the popup from the menu.

The popup edits three things, all stored inside the card's own list item:

```
- [ ] Card title [assignee:: Sam] @{2026-11-08} #tag
  Notes lines…
  - [ ] checklist item
  - [x] done item
```

- **Title and fields**: date, time, tags and assignee chips write the same inline syntax the board already understands (`@{date}`, `@@{time}`, `#tag`, `[assignee:: name]`).
- **Notes**: a markdown editor with an Edit / Preview toggle.
- **Checklist**: add, tick, delete and drag to reorder items. `Alt+↑/↓` moves the focused item, `Mod+Shift+Enter` adds an item at the end.
- **Navigation**: previous / next card in the same list (`Alt+←/→` outside text fields).
- **Saving**: closing the popup (Done, `Mod+Enter`, `Esc`, clicking outside) saves. If the card was changed elsewhere while the popup was open you are asked which version to keep; if it was deleted, your text is copied to the clipboard instead of being written anywhere.

After saving, the stored order of a card's text is always title → notes → checklist.

## Card display

**Card display** (setting): *Summary* shows the title line plus small badges (checklist `done/total`, a notes icon); *Full* shows the whole card as the original plugin does. Summary is the default.

## Lanes

- **Card limit warning**: a list with a card limit shows a "full" style at the limit and a stronger warning over it.
- **Compact cards**: list menu → *Compact cards* shows only the first line of each card in that list.
- **Card template…**: list menu → *Card template…* sets text (notes and `- [ ]` items) appended to every new card created in that list.

Compact and template settings are stored in the board's settings block, keyed by list title.

## Last moved (opt-in)

Setting **Record when a card was last moved**: when on, moving a card to a different list writes `[moved:: YYYY-MM-DD HH:mm]` on the card's first line. Archived cards are not stamped.

## Export cards to a note

Command palette → **Export cards to a note** writes `<board name> – cards.md` next to the board: one line per card with Dataview-style fields (`lane`, `due`, `tags`, `checklist`, `assignee`, `board`), grouped under a heading per list.

## Performance changes

Opening large boards renders only the cards likely to be visible first; other notes no longer trigger a full re-read of every open board; dragging, table column resizing and editing no longer accumulate listeners over a long session.
