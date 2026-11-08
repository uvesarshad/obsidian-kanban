# Fork features

This fork adds a card popup and a few board conveniences on top of the original plugin. Everything is stored as plain markdown in the board file; boards stay readable by the original plugin.

## Card popup

By default (setting **Clicking a card**) a single click edits the card's name in place and a double-click opens the popup. The other choice keeps the original behaviour (double-click edits the whole card; the popup is available from the card menu → **Open card**). The card menu always offers **Edit card** too. While a card is being edited on the board, clicking anywhere outside it finishes the edit and keeps the text (like Enter); Esc or the card's ✕ discards it.

The popup shows the card as two things, both stored inside the card's own list item:

```
- [ ] [[Linked note]] Card title @{2026-11-08} #tag
  Notes, in normal markdown…
  - [ ] a checklist line is just markdown in the notes
```

- **Title**: a one-line live-preview editor (links show as links, not `[[ ]]`).
- **Date, time and tags**: fields above the notes that write the same inline syntax the board understands (`@{date}`, `@@{time}`, `#tag`) into the title line.
- **Notes**: one live-preview markdown editor holding everything after the title line, including checklist lines, headings and nested bullets.
- **Navigation**: previous / next card in the same list (`Alt+←/→` outside text fields).
- **Saving**: closing the popup (Done, `Mod+Enter`, `Esc`, clicking outside) saves. If the card was changed elsewhere while the popup was open you are asked which version to keep; if it was deleted, your text is copied to the clipboard instead of being written anywhere.

## Card display

**Card display** (setting): *Summary* shows the title line plus small badges (checklist `done/total`, a notes icon); *Full* shows the whole card as the original plugin does. Summary is the default.

## Lanes

- **List colors**: list menu → *Set color…* gives a list a color (preset or custom); the list header is tinted and its cards get a colored edge.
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
