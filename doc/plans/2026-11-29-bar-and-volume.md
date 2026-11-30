# Top bar on narrow screens, and sound volume

Status: approved by the user on 2026-11-29 ("plan and implement the 3 ideas").

Goal: the restaurant top bar fits one row from 1024 px, the phone top bar is shorter, and sound gets a volume choice. UI and docs only: no changes in `src/sim`, `src/content`, `src/harness` or `src/persist`.

Rules: one commit per step after `npm run typecheck`, `npm run lint`, `npm test`. Before each commit: `git fetch origin main`, rebase onto `origin/main`, push `HEAD:main`. Never force-push. Existing design tokens and components only; 44 px touch targets on touch, AA contrast, never colour alone, visually hidden text stays in the accessible name, no layout shift when values change, keyboard access with visible focus. Touch grid gestures, the phone cue overlay, stat disclosures and the single page scroller below 1024 px stay as they are. Allowed status values: `todo`, `done`, `verified`, `failed`, `blocked`. Working folder: `D:\Coding\project\Kitchen-Line-worktrees\bar-sound`.

## Steps

### Step 1: Restaurant top bar on one row from 1024 px
- Status: `verified`
- Progress: 2026-11-29: built-in browser with `?cheat=restaurant`, state set through the dev session. Before: 170 px high at 1024 (two rows of stats and buttons; the full bar needed up to 1655 px). After at 1024: one row, 126 px (128 px at some service ticks, as at 1260 and up). Needed width against 992 px available: typical build 883; widest build (run 12, day 100, $999,999.99, "Fish and chips", Autumn) 956; widest over service, sampled every 150 ticks, 897. Day stays visible. 1260 and 1280 px unchanged (widest 1206, typical 1130, available 1228 at 1260).

From 1024 to 1259 px, on top of the compact treatment: "Open for service" reads "Open" (full accessible name kept), labels whose value explains itself are visually hidden (Money, Rating, Time; Day only if needed), tighter spacing. One row at 1024 px in build and service with a wide case (run 12, $1,000,000.00, longest dish name in the trend, longest season); if it cannot fit without hiding essential state, report the measurements. 1260 px and up unchanged.

### Step 2: Shorter phone top bar (up to 600 px)
- Status: `verified`
- Progress: 2026-11-29: three row groups in `TopBar.tsx` (`display: contents` above 600 px). Built-in browser, `?cheat=restaurant`, bar heights at 375 and 360 px: before 257 px (typical build), 245 (typical service), 301 (run 12 wide case build), 249 (wide service); after 170 px in every case, swept over runs 1, 2 and 12, money from $0.05 to compact billions, and the whole service day, with rows of 36, 36 and 46 px and no button under 44 px. 320 px: no sideways scroll; rows wrap (222 to 251 px in build, 170 to 239 px in service, so a long phase word or large money can add a row during service at 320 px only). 768 px keeps the earlier flow.

Target three rows plus the day bar, about 180 px or less at 375 x 667 in the restaurant build phase: (1) Day, Money, Rating, Time; (2) Season, Trend, phase badge; (3) primary action, speed control, settings. Label shortening as in Step 1 where needed; buttons keep 44 px touch targets. Check 360 and 375 px (320 px: no sideways scroll, wrapping allowed), build and service, run 2 or later, large money. Values changing during service must not change the number of rows.

### Step 3: Sound volume
- Status: `verified` (audibility not checked by ear)
- Progress: 2026-11-29: `src/ui/sound/volume.ts` (levels 0.05 / 0.12 / 0.3, parsing, disabled reason), `setGain` on the device, `setVolume` on the controller (preview: the purchase cue, through the throttle), radio items in the settings menu; unit tests. Clip bound: 3 voices x peak 0.8 x 0.3 = 0.72. Built-in browser at 375 x 667: off shows the three items disabled with "Turn Sound on first" and arrows skip them; keyboard on, High and Low set the master gain to 0.3 and 0.05, the preview started two oscillators, the menu stayed open, the value was stored and read after a reload; menu 190 x 292 px, inside the screen at 375 and 320 px, same height on and off. The "not available" state was only unit tested.

Settings menu: Volume Low / Medium / High as `menuitemradio` items (`aria-checked`, not colour alone), reachable with the arrow keys, disabled with a visible reason while sound is off or unavailable. Medium is the current master gain 0.12 (default), Low about 0.05, High about 0.3 (note peaks times 3 voices must not clip). Stored per browser under `kitchen-line.volume.v1` (invalid or blocked storage reads as Medium), not in the save or the meta. A change applies at once and plays one existing cue as a preview; the menu stays open and fits on screen at 375 x 667. Unit tests for controller and device; GAME_DESIGN section 10 (sound text only).

## Follow-up (approved by the user 2026-11-29, "implement the 3 new ideas")

### Step 4: Trend multiplier on phones
- Status: `verified`
- Progress: 2026-11-29: up to 600 px the multiplier shows beside the dish name. At 360 px with "Fish and chips" (text edited in the DOM) the second row stays one line (302 of 328 px used in the build phase); bar 170 px.

### Step 5: Tile line wraps on tablets and narrow desktops
- Status: `verified`
- Progress: 2026-11-29: from 601 to 1535 px the line under the grid wraps in two reserved lines. At 1024 x 768 normal texts fit; a station holding three items still ends in "…" (full text in the tooltip and for screen readers). Cost: the 8 x 6 grid at 1024 x 768 is about one text line shorter. Three lines were tried and rejected because they shrank the grid further.

### Step 6: Goals folded on phones
- Status: `verified`
- Progress: 2026-11-29: up to 600 px the goals panel starts as its title, count and a Show button (46 px, was 186 px at 375), so the grid starts 140 px higher; wider screens unchanged. Deviation from the earlier cue design: the closing / critic cue, which lay over the goals, is now pinned to the bottom of the screen (with extra page padding and the toast above it), because it would have covered the new button and the orders. Checked at 375 and 320 px; the closing cue was checked with injected markup, not by playing to closing time.

## Follow-up 2 (approved by the user 2026-11-29, "implement the 3 new ideas")

### Step 7: Goals panel choice remembered
- Status: `verified`
- Progress: 2026-11-29: `src/ui/goalsFold.ts`, key `kitchen-line.goals-open.v1` (per browser, folded by default, blocked storage tolerated), unit tests. Built-in browser at 375 px: opening stores it and it is still open after a reload.

### Step 8: Closest goal on the folded panel
- Status: `verified`
- Progress: 2026-11-29: up to 600 px the folded panel shows the unfinished goal with the highest percent (first of equals), its progress text and bar; panel 83 px (was 46). On a new game this is the reputation goal (3.0 of 4.0 stars reads as 75%).

### Step 9: Shorter tutorial card on phones
- Status: `verified`
- Progress: 2026-11-29: up to 600 px finished and later steps sit behind one "All steps" button beside "Hide hints". At 375 x 667 the first step's card is 232 px (before: 465 px of content scrolling in 300 px) and the grid starts at 631 px (699 with the new goal line and the old card). 320 px: no sideways scroll. 800 and 1280 px unchanged.

## Follow-up 3 (approved by the user 2026-12-01, "go with ideas")

### Step 10: Closest goal by progress made
- Status: `verified`
- Progress: 2026-12-01: the folded panel picks the goal with the most progress counted from a new game's start (the rating goal counts from 3.0 stars); the bar still shows the absolute percent, as in the open panel. Unit tests; on a new game it is now "Serve your first dish". A franchise perk that starts the rating higher still counts as progress.

### Step 11: No empty order slots outside service on phones
- Status: `verified`
- Progress: 2026-12-01: up to 600 px the slot row is hidden unless the phase is service (title and note stay). The content below moves down once when service opens.

### Step 12: Notices shrink on phones
- Status: `verified`
- Progress: 2026-12-01: after 6 s (`useShrunk.ts`) the critic notice shows "CRITIC visits today" (one line, 52 px) and the closing notice "Closing soon (n s)" beside its button (54 px at 360, was 83; two rows at 320). The full text stays in the accessibility tree; wider screens unchanged. Built-in browser at 320, 360 and 1280 px.

## Follow-up 4 (approved by the user 2026-12-01, "go with ideas")

### Step 13: Tap a notice to show its full text
- Status: `verified`
- Progress: 2026-12-01: a clear button over the notice text (phones only, dotted underline, `aria-expanded`) switches between short and full; after a tap the choice stays until the notice changes. Built-in browser at 375 px: critic notice 52 px short, 70 px full; the close button is still reachable. The closing notice's button was not tapped in the browser.

### Step 14: Smaller shift when service opens
- Status: `verified`
- Progress: 2026-12-01: the earlier idea offered two designs, neither of which removes the shift without giving back the space; chosen instead: during service the note line is visually hidden on phones, so the strip grows by 29 px at opening (46 to 75) instead of about 56, and keeps one height all service.

### Step 15: Tutorial below the grid while placing
- Status: `verified`
- Progress: 2026-12-01: up to 600 px, with a build tool selected the card moves below the grid (CSS `order`; DOM and focus order unchanged). At 375 x 667 the grid top goes from about 583 to 340 px and a tile can be clicked without scrolling.
