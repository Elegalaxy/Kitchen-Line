# Study: why the restaurant queue fills (2026-12-18)

Measurement only. No rule, number or code changed. Scripted player, `--journey --seeds 20`, restaurant days, temporary probe code (discarded).

## Findings

- **Rice bowl fills the queue.** It is 19% of arrivals but 45% of the places taken when someone is turned away, and 56% of patience losses. In 61% of those moments one dish holds at least three quarters of the queue.
- **The scripted player's own throttle causes much of it.** Rice bowl and sandwich pantries run at one item per 80 ticks, to limit waste on the shared pass side.
- **Half of turned-away customers wanted a dish already on a shelf** (1902 of 3719). The queue cap is checked before shelf matching.
- It happens mostly in the two rushes (86%).

## What-ifs

Customers lost per restaurant day.

| Run | Queue full | Patience | Both | End screen, median day | Chain end, median day |
|---|---|---|---|---|---|
| Today | 6.3 | 5.2 | 11.5 | 17 | 28 |
| Throttle 40 ticks instead of 80 | 5.4 | 3.4 | 8.8 | 16 | 28 |
| Serve a ready dish even when the queue is full | 3.4 | 5.2 | 8.6 | 16 | 27 |
| Both of the above | 2.6 | 3.5 | 6.1 | 16 | 27 |
| Queue cap +6 | 1.6 | 6.6 | 8.2 | 16 | 28 |

No match stays near 1.5 in every run. No run had a day with a loss.

Not measured: waste and profit per day for the 40-tick throttle, and `--meta` / Gold runs.

## Options (open, user decision)

1. **Serve ready dishes past a full queue** (recommended). A rule change for the player too: a full queue no longer turns away someone whose food is waiting.
2. Raise the queue cap. Weakest: it mostly turns queue-full losses into patience losses.
3. Leave the rules. The throttle is only the test player's habit; a human can tune pantries already.

## Decision (2026-12-18)

User chose option 1, now in GAME_DESIGN 6.2 and `sim/customers.ts`. 20 seeds after the change: queue full 3.5 (was 6.3), patience 5.2, no match 1.5, end screen median day 16 (was 17), chain end 27 (was 28), no loss days.

## Faster shared lines, with waste and profit (2026-12-18)

After the rule change, 20 seeds, rice bowl and sandwich pantries at 40 ticks instead of 80, per restaurant day: profit $497.5 against $493.1, spoiled in service 85.3 against 66.6, left at close 18.5 against 15.2, patience losses 3.5 against 5.2, queue full 2.7 against 3.5.

Not adopted: about 1% more profit for 28% more spoilage, and at 40 ticks the scripted player's trend and catering speed-ups (which only act on lines slower than 40) would stop doing anything.
