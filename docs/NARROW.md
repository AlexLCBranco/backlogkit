# Smaller windows: what each page gives up (BL-91)

The rules and the order of what gives way are calendarkit's `docs/NARROW.md` (CK-201): first the empty space, then the
second-rank things (to a hover or a click), then the columns. **Never:** a project's name, an item's number, its sentence,
a question to the owner, a button. BacklogKit has no public version, so only the owner's own windows are checked.

## The sizes

| Window | Width | Heights checked |
|---|---|---|
| the big window | 1900 | 870 |
| between | 1536, 1366 | 890 |
| the small monitor (1280 x 1024), whole | 1280 | 890, 650 |
| half of the big screen | 960 | 870, 650 |
| half of the small screen | 640 | 870, 650 |

The small monitor's page is 1280 x 889 in a full browser window (measured for CK-201, 2026-12-31).

## The steps

All in `src/narrow.css`; the header's are in `src/nav.css`. Under 1540 px: small monitor. Under 1200: half of a big screen.
Under 760: half of a small screen. Under 560: a phone (not one of the owner's windows here; it must not break).

## What each page drops

| Page | Small monitor (1280) | Half a big screen (960) | Half a small screen (640) |
|---|---|---|---|
| Header | nothing | room between the tabs | each tab's name goes under its icon; "Go anywhere" is an icon; "read 15:40" |
| Every page | the empty line under the header; the version gets a strip of its own | the same | also the word "What" before the project chips |
| Home, run list | nothing | the second "built" | the version of a built line (hover); a long stop ends in "…" (click it) |
| Home, batches | nothing | the project's name on each item (it is in the heading); "not on the run list" beside its own button | "2nd", "3rd"; a long heading ends in "…" (hover) |
| Home, "Run these" | nothing | what a batch frees (click the row) | the time and the number of items (click the row) |
| Home, last sessions | nothing | a long row ends in "…" (click it) | the same |
| Runner | the empty sides | nothing more | the bars, but for the batch being built; a long "built" line ends in "…" (hover) |
| Projects | one card less in a row | two cards in a row | one card in a row |
| Ideas | the empty side | nothing more | nothing: the buttons stand over the words, which take the whole width |
| Build order | the empty side | nothing more | nothing more |
| Public vs private | nothing | nothing | the room around ticks |
| Built, Going public, Graveyard | nothing | nothing | nothing |

## The check

`e2e/fit.spec.ts` opens every page at every size above, also with a menu, a panel or a dialog open, and lists what does
not fit (`e2e/fit.ts`). A new page goes on its list; the data is `tests/fit-fixtures.ts`.
