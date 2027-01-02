# Kitchen Line — Game Design

Living design document. Source of truth for rules, numbers, and first-playable scope. The portfolio brief is [docs/ideas/kitchen-line.md](../../docs/ideas/kitchen-line.md).

Last updated: 2027-01-02

Every rule is tagged:

- **[confirmed]** — decided by the user
- **[provisional]** — a default to build and test with; may change after playtesting
- **[later]** — agreed direction, not in the first playable
- **[open]** — undecided; see section 13

## 1. Concept

A restaurant game in two halves. The player builds an automated kitchen line on a 2D top-down grid (back of house), and runs the restaurant's menu, prices, and reputation (front of house). The menu decides what the line must produce; the line decides what the menu can be. **[confirmed]**

The player never cooks by hand. **[confirmed]**

## 2. Pillars

1. **The menu drives the factory.** Each dish is a recipe tree; tycoon choices become building problems.
2. **Readable, cozy automation.** Small kitchens; the whole line fits on screen and bottlenecks are visible.
3. **Demand moves.** A finished line does not stay optimal; redesign is part of the loop.
4. **Grow from a stall to a chain.** The first playable covers stall → small restaurant; the chain stage (8.1) follows the restaurant end screen; after the chain is built the player can franchise out and start a new run with permanent perks (8.2).

## 3. Core loop

1. Pick dishes for the menu and set their prices.
2. Build or rebuild the line so it can produce those dishes.
3. Open for service. Customers arrive, order, wait, eat, pay, and review.
4. Read the results (sales, lost customers, waste, reviews) and find the bottleneck.
5. Spend profit on new stations, more kitchen space, and new recipes. Repeat.

Building happens while service is paused or running. **[provisional: building is allowed during service, but new machines take a few seconds to come online]**

## 4. Time and service

- The game runs on a fixed simulation tick. **[confirmed: tick-based]** Provisional: 10 ticks per second at 1× speed, with 2× and 4× speed and pause.
- A day is one service: open → lunch rush → quiet → dinner rush → close. **[provisional]** Provisional length: about 4 real minutes at 1×.
- Between days: an end-of-day summary, then the build/menu phase with no time pressure. **[provisional]**
- Overnight cleanup: when the day ends, everything still held on the line (belts, routing buffers, station and assembler inputs and outputs, the pass shelf) is thrown away, so every day starts with an empty kitchen. It counts as spoiled waste of the ending day and the summary lists it separately as "left at close". Pantry cooldowns are untouched. **[provisional, 2026-11-22]** The Night shelf house rule (8.2, 2026-12-01) keeps the pass shelves out of this cleanup.
- Offline progress: see "While you are away" below. The missed days are not simulated; the player is paid a share of the last finished day.

### While you are away

**[provisional]** (2026-12-28, user approved). Restaurant tier only, and only once a day has been finished.

- One away shift is `AWAY_SHIFT_HOURS` = 2 real hours. At most `AWAY_SHIFT_CAP` = 4 shifts (8 hours) are paid for one absence; a part shift pays nothing.
- One shift pays `round(AWAY_PERCENT x max(0, flagship profit of the last day + that day's nets of the branches still open))` with `AWAY_PERCENT` = 15, so a full absence pays about three fifths of a day's profit.
- Money only: no day, tick, random draw, goal, `totals` or `chainProfit` change. Away income does not count toward goals, profit or franchise points.
- The time away is counted from the last save (on load) or from the moment the tab was hidden (on return). A negative or unreadable difference pays nothing. Changing the device clock can cheat it; accepted, because it is capped. Every save restarts the clock.
- Measured (2026-12-28, 20 journey seeds, a full absence every 5th day): chain end screen median 26 (max 31) with `--away` against 29 (max 31) without; with `--dining` and `--managers` too, 27 (max 30). No loss days (doc/plans/2026-12-28-balance.md).

## 5. Back of house: the kitchen grid

### 5.1 Grid

- Top-down square grid. **[confirmed: 2D grid]** Provisional start size: 8 × 6 tiles (stall); expansions buy extra rows/columns up to about 16 × 12 in the first playable.
- One building per tile, except multi-tile stations (2 × 1) where noted. Rotate in four directions.

### 5.2 Items

- Every ingredient and dish is a visible item that moves tile by tile on the tick. **[confirmed]**
- A belt tile holds at most 2 items (one per half). **[provisional]**
- Items have a freshness timer. Fresh ingredients that expire on the line become waste. **[provisional: in the first playable, only fresh produce and finished dishes spoil]**
- Dish pack (2026-11-24): two more raw ingredients, fish (150 cents per item, fresh: spoils like tomato and lettuce) and cheese (60 cents, does not spoil). Fried fish is a processed item. **[provisional]**
- Seasons (2026-11-24): one more raw ingredient, pumpkin (40 cents per item, does not spoil). Its pantry price moves with the season (section 7). **[provisional]**
- Drinks pack (2026-12-06): three more items. Lemon (raw, 40 cents per item, fresh) and fruit (raw, 60 cents, fresh) are pantry items; chopped fruit is a processed item (chopper). Lemonade and smoothie are finished drinks that spoil like dishes. **[provisional]**
- Oven pack (2026-12-06): five more items. Dough (raw, 30 cents per item, does not spoil) is a pantry item; rolled dough (chopper) and crust (oven) are processed items. Pizza and garlic bread are finished dishes that spoil like dishes. **[provisional]**
- Dessert pack (2026-12-17): three more items. Milk (raw, 40 cents per item, fresh) is a pantry item; ice cream (freezer) and sundae (assembler) are finished desserts. Unlike dishes they melt: `MELT_SPOIL_TICKS` = 300 (half a dish's 600, and under the 450-tick pass drop), so the player has to make them close to demand. The sundae uses the existing fruit and chopped fruit (drinks pack), so no other raw item is added. **[provisional]**
- Pasta line (2026-12-28): one more item, fresh pasta (processed: the boiler makes it from rolled dough; it does not spoil), and two finished dishes, spaghetti and mac and cheese, that spoil like other dishes. No new raw item: the line starts from dough. **[provisional]**
- Sushi line (2026-12-31): one more raw ingredient, cucumber (40 cents per item, fresh: spoils like other produce), and two processed items, sliced cucumber and sliced fish (chopper; both spoil like sliced tomato). The finished dishes, fish sushi and cucumber roll, go off after `SUSHI_SPOIL_TICKS` = 300 (half a dish's 600, as desserts), so the line has to make only what it can sell. **[provisional]**

### 5.3 Buildings (first playable)

| Building | Function | Provisional notes |
| --- | --- | --- |
| Pantry (input) | Emits one ingredient type at a set rate; costs money per item | Stocked automatically; cost charged on emit. It can be paused and resumed by the player (one pantry in the Inspector, all pantries at once, or Pause one by one then a click on each pantry); a paused pantry emits nothing, charges nothing and keeps its cooldown frozen, in any phase (2026-11-22, click mode 2026-11-23) |
| Conveyor | Moves items one tile per N ticks | Base speed; faster belt is an upgrade |
| Splitter / merger | Splits one lane into two, or merges two into one | Round-robin |
| Filter | Sends one item type left, the rest straight | Needed once the line carries several ingredients |
| Chopper | 1 input → 1 processed output (e.g. tomato → sliced tomato) | |
| Stove | Cooks (raw patty → cooked patty, rice → cooked rice) | Slower; the usual bottleneck |
| Fryer | Fries (potato strips → fries) | |
| Assembler (2 × 1) | Combines up to 3 inputs into a dish per recipe | Recipe selected per station |
| Pass (output) | Takes finished dishes and serves them to waiting orders | Unmatched dishes wait on the pass and spoil. The shelf holds at most 4 of each dish. A 5th copy is refused (the belt backs up and the pantries stop buying) unless a different dish waits right behind it on the feeding belt, or the oldest copy is 45 s old (longer with the Cold room house rule, 8.2); then the oldest is thrown away (counted as spoiled waste) and the new one takes its place. So a one-dish line stops buying when nothing sells, and an unsold dish cannot jam a mixed belt (2026-11-20, refined 2026-11-22). One extra pass can be bought at the restaurant tier ($400, at most 2 in total); it serves dishes like the first, and either pass can be sold while another remains (2026-11-23) |
| Bin | Destroys items | Counts as waste |
| Pro stations (restaurant tier) | A faster variant of the fryer, stove, oven and assembler: it needs 2/3 of the base time per item or dish, rounded up (fryer 6 s to 4 s, stove 6 s to 4 s, oven 6 s to 4 s, assembler 3 s to 2 s) | **[provisional]** About twice the base price (fryer $80, stove $120, oven $140, assembler $100), restaurant tier only, placed from Build as its own tile like the fast belt (no separate purchase). Selling refunds the full price. Everything else works like the base station; a second kitchen money sink (2026-11-24; pro oven 2026-12-07, not built by the scripted player) |
| Blender (restaurant tier) | 1 input → 1 drink (lemon → lemonade, chopped fruit → smoothie), 40 ticks each | **[provisional]** $50, restaurant tier only, placed from Build with no number key. No pro variant. Starter kits (8.2) leave it out; branch blueprints (8.1) include it (2026-12-06) |
| Oven (restaurant tier) | 1 input → 1 output, 60 ticks (6 s): rolled dough → crust, dough → garlic bread | **[provisional]** $70, restaurant tier only, placed from Build with no number key. Pro oven: see the pro stations row (2026-12-07). Starter kits (8.2) leave it out; branch blueprints (8.1) include it (2026-12-06). One oven caps a line near 40 pizzas a day |
| Freezer (restaurant tier) | 1 input → 1 output, 60 ticks (6 s): milk → ice cream | **[provisional]** (2026-12-17) $60, restaurant tier only, placed from Build with no number key. No pro variant. Starter kits (8.2) leave it out; branch blueprints (8.1) include it. Only the Dessert pack's ice cream uses it. |
| Boiler (restaurant tier) | 1 input → 1 output, 60 ticks (6 s): rolled dough → fresh pasta | **[provisional]** (2026-12-28) $65, restaurant tier only, placed from Build with no number key. No pro variant. Starter kits (8.2) leave it out; branch blueprints (8.1) include it. Only the pasta line uses it. |

### 5.4 Recipes

- A dish is a recipe tree of ingredients and processing steps. **[confirmed concept]**
- First playable target: one street-food set of about 6 dishes (for example fries, burger, rice bowl, salad, soup, sandwich), sharing ingredients so lines can overlap. **[provisional]**
- New recipes are bought with money between days. **[provisional]**
- Dish pack (2026-11-24), two restaurant-tier dishes on known buildings. **[provisional]** Fish and chips: fish goes through the fryer (60 ticks, like fries) into fried fish, then an assembler combines fried fish and fries, so it competes with fries for the fryer; reference price $9.00, unlock $120. Cheeseburger: an assembler variant of the burger (bun, cooked patty, cheese); reference price $10.00, unlock $150. A dish can name a tier it needs (`requiresTier`); it can only be unlocked, shown in the Menu and Upgrades tabs and wanted by customers from that tier on.
- Seasonal dishes (2026-11-24, restaurant tier, one per season, built on known buildings, section 9). **[provisional]** Spring roll (assembler: cooked rice + chopped lettuce; reference $6.50, popularity 3, unlock $80). Fish taco (assembler: fried fish + chopped lettuce + sliced tomato; reference $10.00, popularity 3, unlock $120). Pumpkin soup (stove: pumpkin to pumpkin soup, 60 ticks, a station dish like soup; reference $6.00, popularity 3, unlock $80). Beef stew (assembler: cooked patty + potato strips; reference $8.50, popularity 3, unlock $100). A seasonal dish names its season (`DishDef.season`).
- Drinks (2026-12-06, restaurant tier). **[provisional]** Lemonade (blender: lemon, 40 ticks; reference $1.50, unlock $60) and smoothie (chopper: fruit to chopped fruit, 20 ticks, then blender: chopped fruit, 40 ticks; reference $2.50, unlock $90). The prices are low on purpose: a customer's budget is 100 to 160% of the first dish, so a drink above about half the dish price is rarely affordable (measured 2026-12-06). A drink is an add-on (`DishDef.addOn`): it is never ordered on its own and is not in the taste pool, the trend pool or the critic's choice. It reaches the same pass as a dish and sits on the shelf like one; the sale rule is in 6.2.
- Oven pack (2026-12-06, restaurant tier). **[provisional]** "Bake first, top second": the oven only bakes, an ordinary assembler tops. Dough is first rolled on the chopper (dough to rolled dough, 20 ticks, like any chopper recipe), the oven bakes rolled dough into crust (60 ticks), and an assembler combines crust, sliced tomato and cheese into a pizza (3 inputs; reference $14.00, popularity 3, unlock $150, ingredient cost $1.30). Garlic bread is made by the oven alone: dough straight into garlic bread (60 ticks; reference $1.50, was $5.00 as a dish and $3.00 as the first side; unlock $80, ingredient cost $0.30). Since 2026-12-07 it is a side: an add-on (`DishDef.addOn` plus `DishDef.side`), never ordered on its own, not in the taste pool, the trend pool or the critic's choice (sale rule 6.2). A station picks its recipe by the incoming item, so dough on the chopper side and dough on the oven side never collide; the longer chain (pantry, chopper, oven, assembler) is the point of the pack. Both name the restaurant tier and no season; pizza is a normal dish.
- Dessert pack (2026-12-17, restaurant tier). **[provisional]** Ice cream (freezer: milk, 60 ticks; reference $2.00, unlock $60) and sundae (assembler: ice cream + chopped fruit; reference $3.50, unlock $90) are a third add-on group, "Dessert" (`DishDef.dessert`, next to `addOn`). Like drinks and sides they are sold on top of a dish and have no taste weight. They melt (`MELT_SPOIL_TICKS` 300), so a dessert line should run close to demand: slower pantry intervals or a pantry pause (4) near the end of the day.
- Pasta line (2026-12-28, restaurant tier). **[provisional]** Dough is rolled on the chopper (as for pizza), the boiler cooks rolled dough into fresh pasta (60 ticks), and an assembler makes spaghetti (fresh pasta + sliced tomato; reference $9.00, popularity 2, unlock $120, ingredient cost $0.70) or mac and cheese (fresh pasta + cheese; reference $11.00, popularity 2, unlock $150, ingredient cost $0.90). Both are normal dishes with no season and no season or branch-area taste percents. Nothing changes until a dish is unlocked. **[provisional]** (2026-12-30) The day summary suggests a second boiler when the kitchen has one, it worked at least 90% of service, customers gave up waiting and a pasta dish lost some of them. The counts are not saved, so a reloaded summary shows no hint.
- Sushi line (2026-12-31, restaurant tier). **[provisional]** No new building: rice goes through the stove into cooked rice as before; the chopper slices cucumber and fish (20 ticks, like any chopper recipe; fish can still be fried in the fryer instead); an assembler makes fish sushi (cooked rice + sliced fish; reference $12.00, popularity 2, unlock $150, ingredient cost $1.80) or a cucumber roll (cooked rice + sliced cucumber; reference $6.50, popularity 2, unlock $100, ingredient cost $0.70). Both are normal dishes with no season and no season or branch-area taste percents. The season price of fish applies as usual. Nothing changes until a dish is unlocked.

## 6. Front of house: the tycoon half

First-playable scope is menu, prices, customers, and reviews. **[confirmed]** A small dining room with waiters and plants is in since 2026-12-28 (6.7); other staff, seating and décor are **[later]**. Rent: see 6.6.

### 6.1 Menu and prices

- The player picks which unlocked dishes are on the menu (provisional cap: 4 at the stall, 6 at the restaurant).
- Each dish has a player-set price. A reference price is shown. **[provisional]**
- The restaurant cap stays 6 with the dish pack (user decision, 2026-11-24): 8 dishes compete for 6 slots. With the four seasonal dishes (seasons, 2026-11-24, cap unchanged by user decision) 12 dishes compete for 6 slots.
- Drinks (2026-12-06, user decision, provisional numbers): add-ons have their own menu cap of 2 (`DRINK_MENU_CAP`), separate from the dish cap, which stays 6. Drinks are restaurant tier only. **[provisional]**
- The oven pack (2026-12-06) makes 13 dishes (8 base and tiered, 4 seasonal, pizza) compete for 6 slots plus 2 drinks and 1 side. The cap stays 6. Pizza joins the taste and trend pools once unlocked and has season taste percents since 2026-12-07 (section 9). **[provisional]**
- Sides (2026-12-07, user decision, provisional numbers): a side is an add-on with its own menu cap of 1 (`SIDE_MENU_CAP`), counted apart from the drinks and the dishes. Garlic bread is the only side. A save with garlic bread listed as a dish still loads; it then counts as the side. **[provisional]**
- Desserts (2026-12-17, user decision, provisional numbers): the third add-on group has its own menu cap of 1 (`DESSERT_MENU_CAP`), counted apart from drinks, sides and dishes. Ice cream and sundae are the two desserts. **[provisional]**
- Pasta line (2026-12-28): spaghetti and mac and cheese are normal dishes and compete for the same 6 restaurant slots; the cap is unchanged. **[provisional]**
- Sushi line (2026-12-31): fish sushi and cucumber roll are normal dishes and compete for the same 6 restaurant slots; the cap is unchanged. **[provisional]**

### 6.2 Customers

- Customers arrive at a rate set by the time of day (rush hours) and by reputation. **[provisional]** Balance numbers (2026-11-20): mean gap 100 ticks when quiet and 30 in a rush at 3★ (about 51 customers a day at the stall). The restaurant tier multiplies the arrival rate by 2.0 (was 1.5, 2026-11-23).
- Taste pool (2026-11-24): a customer draws their liked dishes from the dishes whose tier is at or below the current tier. A dish with a `requiresTier` (the dish pack) is in the pool only when it is also unlocked, so a restaurant that never buys fish and chips never loses customers to it. The older dishes stay in the pool even when locked, as before. **[provisional]**
- Seasons change the taste pool (restaurant tier, section 9, 2026-11-24): a seasonal dish is in the pool, in the daily trend pool and in the critic's choice only in its own season, even when unlocked and on the menu. Each season also scales the taste weight of some dishes (percent of popularity; unlisted dishes 100). **[provisional]**
- Each has a taste profile (preferred dishes), a budget, and patience. They choose an affordable menu dish they like; if none, they leave. **[provisional]**
- Add-on rule (2026-12-06, sides added 2026-12-07). **[provisional]** When a customer (not the food critic) is served a dish, the first drink on the menu that waits on the shelf of any pass (the pass where the customer was served is checked first, then the others in building order; changed 2026-12-06) is offered: the customer takes it when a pure hash of the seed, the add-on, the day and the customer id is below `ADDON_PERCENT` (80 of 100) and the budget left after the dish covers the drink price. The drink leaves the shelf and its price is paid on top. No random draw is used, so arrivals and reviews are unchanged, and ratings do not change. After the drink (taken, refused or none) the first side on the menu that waits on a shelf is offered by the same rules; it must fit in the budget left after the dish and the drink. So a customer takes at most one drink and one side. Desserts (2026-12-17): after the side the first dessert on the menu that waits on a shelf is offered the same way, with the budget left after the dish, drink and side, so a customer takes at most one drink, one side and one dessert. The pure hash includes the add-on id, so each add-on's choice is independent of the others. An add-on nobody takes spoils and is dropped like a dish (a dessert melts after `MELT_SPOIL_TICKS`). Day stats show add-ons sold (all groups together) and their money. A dessert uses `DESSERT_PERCENT` (100 of 100) instead, so everyone who can afford it takes it (user decision 2026-12-20).
- An order waits at the pass. If patience runs out before the dish arrives, the customer leaves unhappy and pays nothing. **[provisional]**
- Matching order at the pass (catering, 2026-12-06, 6.5): each tick the waiting walk-in customers are matched to the shelf first; only the copies they leave behind can fill an accepted catering order. **[provisional]**
- Seating is abstract in the first playable: a fixed capacity of waiting orders (provisional: 6 at the stall). **[provisional]**
- Ready dish at a full queue (user decision 2026-12-18): a customer whose chosen dish is ready on a pass is served at once even when the queue is full. A copy counts as ready only if the customers already waiting for that dish leave it over. **[provisional]**

- Regulars (restaurant tier, 6.8): returning customers with one favourite dish, on top of the random arrivals. **[provisional]**

### 6.3 Reviews and reputation

- Each served or lost customer leaves a rating from wait time, price versus their budget, and whether they got a dish they wanted. **[provisional]**
- Reputation is a rolling average of recent ratings and scales the arrival rate. **[provisional]**
- The end-of-day summary shows sales, lost customers, waste (spoiled during the day and left at close, listed separately), average wait, and a few written reviews that name the problem ("waited forever for fries"). **[provisional]**
- Food critics (restaurant tier only, section 9): a critic's rating counts `CRITIC_RATING_WEIGHT` = 10 times in the reputation average (it is stored as 10 entries in the rolling window of 50, one review is written). A critic who leaves unserved rates 1 star counted `CRITIC_LOST_WEIGHT` = 3 times. **[provisional]**
- A missed catering order (6.5) counts as `CATERING_MISSED_STARS` = 1 star, `CATERING_MISSED_WEIGHT` = 3 times in the rolling window, like a lost critic. It draws nothing from the `reviews` stream. **[provisional]**

### 6.4 Restaurant upgrades

Bought once each in the build phase, restaurant tier only. **[provisional]** This brings decor-style upgrades forward from **[later]** in a small form; the user approved it on 2026-11-23. The menu cap stays 6; daily trends and food critics (section 9) also exist at the restaurant tier only.

| Upgrade | Effect | Cost |
| --- | --- | --- |
| Waiting bench (was "More tables", renamed 2026-12-28) | +3 waiting places | $300 |
| Street sign | +15% arrivals | $400 |
| Music | +25% customer patience | $300 |
| Nice plates | +15% customer budget | $600 |

### 6.5 Catering orders

**[PROVISIONAL]** (2026-12-06, user approved: walk-ins are served before catering; catering pays the reference price; a missed order costs 1 star counted 3 times). Restaurant tier only. On some days the restaurant is offered one catering order, for example "10 fries by 17:00". The player accepts it in the build phase; surplus copies of that dish on the pass shelf then fill it, and a completed order pays a bonus. A missed order costs reputation. Runs that never accept an order are byte-identical to before.

- Offer: a pure function of the state (`cateringOffer`). Only at the restaurant tier and only on days after the upgrade day (`tierDay`). A day has an offer when the FNV-1a hash of `seed|catering|day` modulo `CATERING_DAY_MODULUS` (3) is 0. The dish is picked from the menu entries that are not add-ons and are in season, in menu order (hash of `seed|cateringDish|day` modulo their number; no candidate, no offer). The amount is `CATERING_QTY_MIN` (6) plus a hash of `seed|cateringQty|day` modulo the span up to `CATERING_QTY_MAX` (12). No random draw. The offer follows the menu, so it can change while the player edits the menu in the build phase; accepting freezes it.
- Pay: each delivered copy pays `round(refPrice x CATERING_PAY_PERCENT / 100)` (100: the dish's reference price, not the menu price). A completed order also pays a bonus of `round(amount x refPrice x CATERING_BONUS_PERCENT / 100)` (100: first measured at 50, tuned once on 2026-12-06 because catering was only 2.5% of restaurant sales) once.
- Deadline: day tick `CATERING_DUE_TICK` = 1380, the start of the dinner rush (clock 17:19).
- Accepting: the `setCatering` command, build phase only; it is rejected with "wrong phase" elsewhere and with "no catering offer" when nothing is offered. Accepting twice changes nothing; cancelling in the build phase removes it. The stall tier and test days never have an offer.
- Filling: after the walk-ins are matched each tick (the order is served second, also when nobody waits), the oldest copies of the dish on the shelves of the passes (building id order) go to the order until the amount is reached. Catering money is added to the day's money and sales but not to served customers, per-dish sales or totals (goal 5 cannot be gamed); it counts in profit and goal 7.
- Missed: at the deadline an unfilled order is missed (reputation, 6.3). Copies already delivered stay paid. At the end of the day any order still open counts as missed, then the order is removed from the state and a summary is kept in the day stats.
- Two-dish orders (2026-12-17, user approved, provisional): on a catering day with at least two candidate dishes, `hashText(seed|cateringPair|day) % CATERING_PAIR_MODULUS` (2) = 0 makes the order a pair: two lines. The first dish is picked as before; the second is `(i + 1 + hash(seed|cateringDish2|day) % (n - 1)) % n` (i = the first dish's index among the n candidates), so it differs from the first. Each line's amount is `CATERING_PAIR_QTY_MIN` (4) plus a hash of `seed|cateringQty|day` (line 1) or `seed|cateringQty2|day` (line 2) modulo the span up to `CATERING_PAIR_QTY_MAX` (8; 7 in round 0, raised once in the tuning round of 2026-12-17). Each line pays its own reference price per delivered copy; the bonus is the sum of the two lines' bonuses and is paid once, only when both lines are full. Lines are filled in order, line 1 then line 2, each tick. If any line is short at the deadline the whole order is missed (one reputation hit); copies already delivered stay paid. The single-dish order is unchanged and no random draw is added. The Menu tab also shows a read-only "Next catering day: day N" line (pure, computed from the same hash; no stored notice). **[provisional]**
- Numbers: all in `src/sim/constants.ts` (comment "GAME_DESIGN 6.5"): `CATERING_DAY_MODULUS` 3, `CATERING_QTY_MIN` 6, `CATERING_QTY_MAX` 12, `CATERING_DUE_TICK` 1380, `CATERING_PAY_PERCENT` 100, `CATERING_BONUS_PERCENT` 100, `CATERING_MISSED_STARS` 1, `CATERING_MISSED_WEIGHT` 3.
- Pair measurement (2026-12-17, 20 journey seeds, scripted player with `--catering`, pair quantities 4 to 8): 84% of accepted orders completed (two-dish orders 82%), catering money 2.7% of restaurant sales, no loss days, reputation 4.14, restaurant end screen median 16 / max 17, chain end screen median 28 / max 30 (no catering 28 / 31). The scripted player still accepts catering only with `--catering` (meta run 2 maximum is later by one rank-up seed). Detail in the plan.
- Pair numbers: `CATERING_PAIR_MODULUS` 2, `CATERING_PAIR_QTY_MIN` 4, `CATERING_PAIR_QTY_MAX` 8 (src/sim/constants.ts, comment "GAME_DESIGN 6.5"). Measurement: see the changelog and `doc/plans/2026-12-17-catering-pairs.md`.
- Measured (20 journey seeds, scripted player that accepts every offer): 75% of accepted orders completed, catering money 3.2% of restaurant sales, no loss days, mean reputation 4.133 against 4.137, the restaurant end screen a day earlier (median day 16, max 17) and the chain end screen the same at the median (28) but one day later at the maximum (32 against 31). Because of that maximum the scripted player accepts catering only with `--catering`. Update 2026-12-07 (smarter scripted player, no rule or number changed): it declines rice bowl and pumpkin soup offers (their lines cannot fill an order: the rice bowl line is stove-bound, 7 of 28 orders done), runs the accepted dish's line at the fastest pantry interval, and with `--catering` also sets the day's boosted pantry intervals after the branch policy and waits a day to open a branch whose test day earns under $250 (a branch copies the pantry intervals and keeps its opening-day test result). Over 20 journey seeds: 91% of accepted orders completed, 2.7% of restaurant sales, no loss days, reputation 4.14, restaurant end screen median 16 (max 17), chain end screen median 28 and max 31 (no catering 28 / 31). Completion is above and the share below the plan's bands, so it stays opt-in.

### 6.6 Flagship rent

**[provisional]** (2026-12-28, user approved). Restaurant tier only.

- The flagship pays rent every night, starting the night of the upgrade: `FLAGSHIP_RENT` base $20 plus $10 per kitchen expansion owned ($30 at 10 x 8, $40 at 12 x 9, $60 at 16 x 12). It is scaled by the prestige rent percent, like branch rent (8.2).
- Rent (and later wages) never pushes cash below zero: `paid = min(due, max(0, money))`, so the player can always recover. The day records what was paid.
- Rent counts in the day's profit, and so in goals 6 and 7, chain goal 3 and franchise earnings. Branch test days exclude it.
- Numbers in `src/content/rent.ts`. Stall runs are unchanged; restaurant runs change on purpose. Old restaurant saves pay from their next day end.
- Measured (2026-12-28, 20 journey seeds): restaurant end screen median 17 (max 18), chain end screen median 28 (max 30), no loss days, mean rent $37.58 a restaurant day.

### 6.7 Dining room and waiters

**[provisional]** (2026-12-28, user approved). Restaurant tier only; changed in the build phase only.

- A separate room of 6 x 4 tiles with the door at column 1, row 2 (tile (0,1)), which must stay free. The kitchen grid is not affected.
- Table $60 and plant $25, one tile each, refunded 100% when removed. Removing is not part of build undo.
- A table is **reachable** when it touches (4 directions) a free tile connected to the door. A reachable table is **cosy** when it touches a plant.
- Waiters: 0 to 3 (`WAITER_MAX`), $15 each per night (`WAITER_WAGE`), no hiring fee. Each serves 4 reachable tables (`TABLES_PER_WAITER`), cosy ones first, then in placement order. Unreachable tables are served by nobody.
- Tip percent: 1 per served table, 2 if cosy. A customer who would rate 4 or more stars (`TIP_MIN_STARS`) pays `round(menu price x tip percent / 100)` extra. It counts in the day's sales and is also recorded as tips. Food critics and catering never tip.
- Every 2 served tables add 1 waiting place, at most 6 in total.
- Wages are paid at day end after rent, with the same cash floor (6.6), and count in profit.
- Branches have no dining room. No random draws: without a dining room a run is the same as before.
- Numbers in `src/content/dining.ts` (room, costs) and `src/sim/constants.ts`.
- Measured (2026-12-28, 20 journey seeds, `--dining`): a day with waiters pays $107.78 tips against $43.21 wages (net $64.57; target $30 to $80), tips are 13.2% of flagship sales (8 to 15%), 6.2 patience losses a restaurant day (at most 6.5), restaurant end screen median 17 (max 18), no loss days. **Missed:** chain end screen median 29 (max 32) against 28 (max 30) without the dining room. No tuning (either plan step would break the tip targets or add to the cost); the scripted player furnishes only with `--dining`.

### 6.8 Regulars

**[provisional]** (2027-01-02, user approved). Restaurant tier only. A dish served well enough wins a **regular**: a named customer who comes every day for that one dish. The menu choice it adds: is this dish worth keeping on, at this price, every day? At most 5 regulars, one per dish, against 6 menu slots. Numbers in `src/sim/constants.ts` (comment "GAME_DESIGN 6.8").

| Constant | Value | Meaning |
| --- | --- | --- |
| `REGULAR_MAX` | 5 | Regulars at most; never two for the same dish |
| `REGULAR_JOIN_FIVE_STARS` | 8 | 5-star plates of one dish in one day to win its regular |
| `REGULAR_START_HEARTS` / `REGULAR_MAX_HEARTS` | 2 / 5 | |
| `REGULAR_TIP_PER_HEART` | 100 cents | A happy visit tips $1 per heart held before the visit |
| `REGULAR_HAPPY_STARS` | 4 | Stars for a happy visit |
| `REGULAR_PATIENCE` | 300 ticks | Lowest normal patience. Scaled like other customers (Music +25%, Gold -20%) |
| `REGULAR_BUDGET_PERCENT` | 130 | Of the reference price, then scaled by Nice plates |
| `REGULAR_ARRIVE_FROM` / `REGULAR_ARRIVE_SPAN` | 240 / 1500 | Arrival tick 240 to 1739, so every visit ends before closing |
| `REGULAR_ID_OFFSET` | 2,000,000,000 | Customer id = offset + regular id |
| `REGULAR_STREAK_MIN` | 3 | Regulars needed for a day to count toward the streak |

- **Joining** (day end, at most one a night): candidates are menu dishes with at least 8 five-star plates from ordinary customers that day and no regular yet. The one with the most plates wins; ties go to menu order. Critics, regulars, add-ons and seasonal dishes never count. No chance roll.
- **Visiting** (every day from the next one), at a tick picked by a hash of the seed, the regular and the day: no random stream.

| What happens | Hearts | Money | Rating |
| --- | --- | --- | --- |
| Served, 4 or 5 stars ("happy") | +1, max 5 | Menu price + $1 per heart | As normal |
| Served, 3 stars or fewer ("unhappy") | No change | Menu price | As normal |
| Patience runs out ("lost") | -1 | None | 1 star, as normal |
| Dish off the menu, or price above budget ("home") | -1 | None | None. Not counted as a customer |

- A regular orders only the favourite, ignores the queue cap like the critic, and has no priority at the pass.
- At 0 hearts the regular leaves at day end and the place is free.
- Without Nice plates, a price above 117% of reference costs a star and a price above 130% keeps them home.
- **Streak:** a day counts when there were at least 3 regulars before the night's changes and every one had a happy visit. Any other day resets it to 0.

| System | Effect |
| --- | --- |
| Stall tier | No effect; byte-identical |
| Reputation | A visit is one ordinary rating, no extra weight |
| Trends | Favourites ignore the trend. Trendsetter pays its bonus on a regular's sale; the tip is not multiplied |
| Critics | No effect on critic days, timing or choice. A critic is still served first. A Press pass write-up pays on a regular's sale |
| Seasons | Seasonal dishes never win a regular; season taste percents do not affect visits |
| Dining room | Its tip applies as for any customer, in addition |
| Add-ons | A regular can take one like any customer |
| Catering | No rule effect; the order still gets what walk-ins leave |
| Goals | A visit counts as a customer and a sale (goals 5 and 6); tips count as profit (goal 7) |
| Branches | No effect; branches have no regulars and test-day results are identical |
| Franchise | Regulars do not carry over. Tips only count through run earnings |
| Gold | The -20% patience applies |
| Away income | No visits, no heart loss. The payout follows the last day's profit, which includes tips |

**Optional goals** (group "Regulars"; they trigger no end screen and pay no cash):

| Id | Label | Unit | Done |
| --- | --- | --- | --- |
| `regulars-3` | Win 3 regulars | count | At day end |
| `regulars-streak` | Keep every regular happy 5 days in a row | count | At day end |
| `regulars-hearts` | Have 5 regulars at 5 hearts | count | At day end |

**Measured** (2027-01-02, 20 seeds, scripted player): restaurant end screen median day 17 (17 before regulars), chain end screen day 27 (29 before), 25 to 28 with away, dining and managers in any mix tried. Tips $18.18 a restaurant day (2.7% of sales), mean reputation 4.19, no loss days. By default all 20 seeds win 3 regulars, 17 reach the streak goal and 20 the hearts goal; no regular ever leaves. Full table in `doc/plans/2027-01-02-regulars.md`.

## 7. Economy

- Money comes from dish sales. Costs are ingredients (charged at the pantry), building purchases, and kitchen expansions. **[provisional]**
- Catering money (6.5, 2026-12-06): each delivered copy pays the dish's reference price and a completed order pays a bonus on top. It is money in (counted in the day's sales and profit and in goal 7) but not a served customer: it does not count in served, per-dish sales or goal 5. **[provisional]**
- No loans. Wages are only the dining room's waiters (6.7); other staff is **[later]**. Branches pay rent every night (8.1) and so does the flagship at the restaurant tier (6.6). **[provisional]**
- Bankruptcy: if money runs out, pantries stop emitting until there is cash, so the player can always recover by selling buildings. No game-over in the first playable. **[provisional]**

- Seasonal pantry prices (restaurant tier only, 2026-11-24, section 9): the pantry charge for an ingredient is its base cost times the season's percent, rounded to whole cents; the stall always pays base prices. **[provisional]** With the Fixed-price supplier house rule (8.2, 2026-12-01) every ingredient costs `round(base x 90 / 100)` at both tiers and the season percents are ignored.

## 8. Progression and win state

- Milestone goals move the player from **stall** to **small restaurant** (bigger grid, more menu slots, more customers). **[confirmed: milestone goals]** Provisional milestone examples: serve 100 dishes, reach 4★ reputation, earn a set total profit.
- Restaurant goal 5 (provisional): sell 5 different dishes, at least 10 of each (`GOAL_DISH_SALES`), in one day. It is checked on the day in progress and on a finished day at day end, so it needs a real production line for each dish; a long menu alone does not complete it. Goal 6 is unchanged.
- Restaurant goal 7 (provisional, 2026-11-23): earn $5,000 profit at the restaurant tier (profit counted from the moment of the upgrade; an old restaurant save without that mark counts all its profit). The "Ready to expand" end screen comes after goal 7, not after goal 6.
- Chain of branches: **[provisional]**, see 8.1 (user decision 2026-11-24). Franchise comes after it. **[later]**
- Franchise prestige: sell the chain and restart. **[confirmed as the long-term structure; the slice built so far (starting-state perks, a free recipe book, a three-slot library of saved kitchens and, since 2026-12-01, rule perks with two slots per run) is [provisional], see 8.2]**
- The first playable ends at the restaurant tier with a "you're ready to expand" end screen, which is now the midpoint: after "Keep playing" the chain stage (8.1) opens. **[provisional]**

- Optional goals (2027-01-02): a "Regulars" group (6.8) that is not needed for any end screen. **[provisional]**

### 8.1 Chain stage

**[provisional]**, approved by the user on 2026-11-24. The numbers live in `sim/constants.ts` and `content/branchAreas.ts`.

- The chain stage opens after the restaurant end screen (`state.won`). There is no new tier: the flagship stays a restaurant. The player can open up to `BRANCH_MAX` = 3 branches, or 4 from prestige tier 2 (8.2; Branches tab, build phase only). The goal "Open 3 branches" stays 3 (`CHAIN_GOAL_BRANCHES`).
- A **blueprint** is a snapshot of the flagship kitchen: grid size, buildings and their settings (buffers emptied, status idle, pantries running), menu with prices and unlocked dishes. Its value is the sum of the selling prices of its buildings. A blueprint is a copy of the kitchen to another location. It is NOT grid copy/paste (that is a separate building tool, section 13).
- A branch runs its blueprint automatically. The restaurant upgrades (sign, music, tables, plates) do NOT apply to branches: only the kitchen does.
- **Sites.** Each branch gets one fixed next site: a hash of the seed, "area" and the number of branches open now picks it among the areas no open branch uses, and it is shown before buying. Areas (demand is a percent of the normal arrival rate):

| Area | Demand | Rent per night |
| --- | --- | --- |
| Quiet suburb | 80% | $60 |
| College town | 100% | $90 |
| Riverside | 110% | $110 |
| Old town | 120% | $140 |
| Station square | 140% | $190 |

- **Cost.** Opening costs the blueprint's value (about $1,550 for the first-playable kitchens) plus a fee: $1,000, $2,000, $3,000 for branch 1, 2, 3 and $2,000 for the 4th (tier 2 up, 8.2) (`BRANCH_OPEN_FEES`; the number counts the branches open now). A **refit** (copy the current flagship kitchen to the branch again) costs $250 (`BRANCH_REFIT_FEE`) plus any increase in blueprint value. A refit with an unchanged kitchen is refused. An open that would not make money is refused.
- **Retest** (2027-01-01). **[provisional]** Between days (build phase, chain stage) the player can pay `BRANCH_RETEST_FEE` = $50 to run a branch's test day again without changing its kitchen. It tests the branch's current blueprint (not the flagship's kitchen) with its local menu and manager, on today's day, reputation and house rules. The result replaces `expected`, higher or lower, and the test day of the season factor becomes today. A retest that would not make money (test profit minus rent minus wage zero or less) is refused and costs nothing, and so is a second test on the same day (a branch already opened, refitted or retested today). When the season has changed since the test day, the branch card says so and that a retest may change the result.
- **Closing a branch** (user decision 2026-11-25). Between days (build phase) the player can close any branch after a confirm dialog. It refunds `BRANCH_CLOSE_REFUND_PERCENT` = 50% of the value of the blueprint the branch runs now (integer cents, rounded down). The opening fee and any refit fees are lost, and the slot and the site are free again. The refund only raises the money, like selling a building: it is not part of any day's profit, and the branches' total net (`chainProfit`) is unchanged. Chain goals already done stay done and the "Chain built" screen does not show again. Closing cannot be undone.
- **Paused pantries** (user decision 2026-12-28). A branch copy keeps the pantries the player has paused, so it does not buy what the flagship does not. When every pantry is paused (the closing-time habit) they all start running. Saved and starter kitchens never carry a pause. **[provisional]**
- **Test day.** Opening or refitting runs one full headless day of the blueprint (pantries paused for the last `CLOSING_SOON_TICKS`, like the harness player), at the site's demand, with the flagship's current reputation and day. The result (profit, sales, served, customers) is stored as the branch's `expected`. The open is refused ("branch would lose money") when expected profit minus the night's rent is zero or less. The test day uses its own random stream (seed + branch id), so the flagship's draws never change, and it has no critic.
- **Season factor (2026-11-24, provisional).** The night also scales with the season (section 9): `round(expected profit x noise x P(season of the night) / (100 x P(season of the branch's test day)))`, where P is the season's `branchPercent`. The test day already sees its own season (it runs at the flagship's day), so the factor is relative. When the two percents are equal the result is exactly the old formula.
- **Every night** each branch adds `round(expected profit x noise / 100) - rent` to the money (rent is scaled by the prestige tier, `round(rent x rentPercent / 100)`, 100% at tier 0; 8.2; the open check and the profitable check use the scaled rent too), where noise is 90 to 110 (`BRANCH_NOISE_PERCENT` = 10) from a hash of seed, night, branch and day (no random stream, nothing stored beyond the day summary). The day summary shows each branch's net and rent.
- Measured (2026-12-28, 20 journey seeds): branch net per night median $338.59 before tastes, $331.04 with tastes, $361.45 with managers and the best price level (after wages); no branch below zero on an average night; chain end screen median 28, 29 and 28 days.
- **Goals (chain).** 1) Open 3 branches. 2) Branches earn $5,000 net in total (`chainProfit`). 3) $1,000 in one day (flagship profit plus the branch nets of that day; was $1,200 until the 2026-11-24 harness measurement, see the chain plan: with $1,200 three of 20 seeds needed 40 days or more, because the flagship makes about $350 to $530 a night and the three branches about $500 to $600 together). Goals 2 and 3 are only done in the summary phase. When all three are done the "Chain built" end screen shows (measured with the scripted player, 20 seeds: median day 31, max 35, about 2.1 h of service at 1x).
- Without branches nothing changes: a run that never opens a branch has identical hashes and results.
- **Local tastes** (2026-12-28, provisional). Every site has its own tastes and spending, applied in the test day of every branch there, managed or not. A taste percent scales the dish's taste weight (popularity; unlisted dishes 100%), a budget percent scales the customers' budget. The flagship is not affected; a stored result changes only when a branch is opened, refitted or retested.

| Site | Taste percent | Budget |
| --- | --- | --- |
| Quiet suburb | soup 125, salad 125, fries 75 | 100% |
| College town | fries 125, rice bowl 125, salad 75 | 90% |
| Riverside | fish and chips 150, salad 125, soup 75 | 100% |
| Old town | soup 150, sandwich 125 | 110% |
| Station square | sandwich 150, fries 125, soup 75 | 100% |

- **Manager** (2026-12-28, provisional). One per branch, `MANAGER_WAGE` = $20 a night, no hiring fee, hired or dismissed between days. The wage is taken in the night with the rent (not scaled by prestige) and counts in the branch's net. A manager (1) narrows the night noise from 90-110% to 100-110% and (2) unlocks the branch's local menu.
- **Local menu** (2026-12-28, provisional). With a manager the player can switch off any dish of the branch's blueprint menu (at least one main dish stays) and set a price level of 90, 100 or 110% of the blueprint prices, rounded to 10 cents and kept inside the normal price limits (6.1). Applying costs `BRANCH_MENU_FEE` = $50 and reruns the test day; it is refused when the test profit minus rent minus wage is zero or less. A refit keeps the local menu and drops switched-off dishes that left the blueprint menu (if that would leave no main dish, nothing stays switched off). Dismissing the manager restores the standard menu and, when a local menu was in effect, reruns the test day for free; this is always allowed, even with a poor result. The stored blueprint stays the pure flagship copy, so "Up to date", the refit cost and the closing refund do not change.

### 8.2 Franchise

**[provisional]**, approved by the user on 2026-11-24 (recipe book free and automatic; tutorial only in the first ever run, see 13). Starter kitchen perk and the three-slot blueprint library added 2026-11-24. User decision of 2026-12-01: rule perks ("House rules" below) are added; this replaces the 2026-11-24 decision "starting-state perks only, no rule perks". Numbers live in `sim/constants.ts` (`FRANCHISE_*`) and `content/perks.ts`.

- **Franchise out.** Once `chainWon`, in the build or won phase, the player can sell the chain and start run N+1: a new stall (day 1, new seed). Nothing of the old run carries over except the meta progress below. The Franchise modal is the only place perks are bought (between runs).
- **Franchise points (FP).** `franchisePoints(state, defs)` is the sum of four parts, plus a fifth "Prestige bonus" from tier 1 (see Prestige tiers below), each shown in the modal: chain built 10; earnings 1 per $1,000 of (`totals.profit` + `chainProfit`), capped at 25; speed `max(0, 40 - totals.days)`, capped at 10; reputation 2 per full star above 3 (`floor(rep) - 3`, times 2, at least 0). A typical run 1 gives about 36 FP, the maximum is 49 at tier 0 (85 at tier 3 with the bonus). Unspent points carry over.
- **Perks** (permanent levels, cost in FP per level). The four perks in this table change the starting state only, never a rule (rule perks are under House rules below).

| Perk | Effect | Levels and cost (FP) |
| --- | --- | --- |
| Seed money | +$250 start cash per level | 3: 6 / 9 / 12 (start $400 / $650 / $900) |
| Good name | 4 of the 10 starting virtual ratings are 4 stars (reputation 3.4, then 3.8) | 2: 5 / 8 |
| Bigger stall | Start with expansion 1 (10 x 8), applied for free | 1: 10 |
| Starter kitchen | Day 1 starts with a saved stall kitchen of your choice already built (see below), free | 1: 8 |

- **Starter kitchen and the blueprint library** (user decisions 2026-11-24, **[provisional]**). When the player upgrades stall to restaurant, `upgradeTier` captures the stall kitchen as it is at that moment (`GameState.stallKit`, a blueprint as in 8.1: grid size and expansion, buildings with buffers emptied, status idle, pantries running, menu with prices, unlocked dishes; stall buildings only). The **library** (`MetaState.library`, `LIBRARY_SLOTS` = 3 slots, each empty or `{ run, kit }`) holds the saved kitchens across runs. Saving is **manual**: at franchise out the modal shows "Save this run's kitchen" with the run's kit (buildings, value) and one choice: slot 1, 2 or 3 (each shows what is there; an occupied slot is overwritten) or "Don't save". Default: the first empty slot; with a full library the default is "Don't save" (the player must pick a slot to overwrite). A run that never upgraded has no kit and the choice is hidden. `recordFranchise(meta, state, defs, { saveSlot })` does the saving, in the same atomic franchise-out (meta written first, then the new run). The perk `starterKit` is **one purchase** (8 FP, lowered from 14 FP on 2026-11-25) and needs at least one saved kitchen, counting the one being saved in this franchise out ("Upgrade to a restaurant in a run first" when nothing can be saved). Once the perk is owned, the modal lists the saved kitchens ("Run 2, fries + salad, 21 buildings, value $607.00", no text input) as a radio list plus "None"; the choice is stored as `MetaState.activeKit` (a slot, or null for none) and by default is the most recently saved kitchen (highest run). `applyFranchiseStart` installs the chosen kitchen on day 1 of the new run: grid, buildings (they replace the pre-placed pass and pantry; ids continue after the highest one), the saved menu with its prices, and the saved stall dishes as unlocked. It is **free**: the start cash is only $150 and could not pay for it, so the FP price is the cost. A Bigger stall grid is kept (the kit is placed in it). Defensive: only stall buildings (`requiresTier` stall, no fast belt, no pro station, at most the one pre-placed pass), stall expansions, tiles that match the footprints and stall dishes survive; a kit that does not fit is not installed and nothing throws. With an empty meta, perks without a kit, or a kit without the perk (or "None" chosen), the run is exactly `createGame` (same `stateHash`). An older meta file with the single `starterKit` is read as library slot 1 (run = the last history run, or 1) and moves into `library` at the next franchise out.
- **Recipe book.** The union of dishes unlocked in franchised runs, counting only dishes without `requiresTier` (stall dishes; `setMenu` does not check the tier, so restaurant dishes would skip the climb). Book dishes start unlocked. It is free and automatic: no points are spent.
- **Seeds.** Run 1 keeps the seed `kitchen-line`; run N uses `kitchen-line-runN`. `createRun(defs, baseSeed, meta)` is `createGame(defs, runSeed)` plus the starting-state changes (money, ratings, unlocked dishes, grid size and expansion, events cleared). These starting-state changes add no `GameState` field and no tick rule (only House rules add the optional `GameState.rules`, below): with an empty meta run 1 is exactly the old game (same `stateHash`).
- **Meta save.** A second key, `kitchen-line.meta.v1` (a bad file is kept under `.corrupt` and an empty meta is used): `{ version: 1, savedAt, meta }`, with `meta` = `runsCompleted`, `points`, `perks` (id to level), `recipeBook` (dish ids), `history` (last 100 runs: run, seed, days, profit, chainProfit, points), the optional `activeRules` (House rules below) and the optional `library` (3 slots of `{ run, kit }` or null; each kit is a blueprint checked like a branch blueprint), `activeKit` (slot or null) and the legacy `starterKit` (read only; absent in newer files, so no version bump). Franchising is refused when the history already holds the current state's seed (so a reloaded tab cannot pay twice).
- **Warnings.** A saved kitchen that cannot be built in this version is marked in the Franchise modal, cannot be chosen to start a run, and does not count when selling the Starter kitchen perk. A meta file that fails to load shows a dismissible banner (the game runs with an empty meta).
- **Prestige tiers** are below (2026-12-16). Nothing else is planned after them.

#### Prestige tiers

**[provisional]**, user decision 2026-12-16 (no **[confirmed]** rule changes: "Franchise prestige: sell the chain and restart" stays). Numbers live in `content/prestige.ts`; plan: [plans/2026-12-16-prestige-tiers.md](plans/2026-12-16-prestige-tiers.md). Perks cost 114 FP in total and a run earns about 38, so the points ran out of things to buy; tiers are the sink.

| Tier | Name | Cost (FP) | Branch rent | FP earned | Patience | House-rule slots | Branch limit |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | none | 0 | 100% | 100% | 100% | 2 (`RULE_SLOTS`) | 3 (`BRANCH_MAX`) |
| 1 | Bronze | 40 | 125% | 125% | 100% | 3 | 3 |
| 2 | Silver | 60 | 150% | 150% | 100% | 3 | 4 (4th opening fee $2,000) |
| 3 | Gold | 80 | 175% | 175% | 80% (-20%) | 3 | 4 |

- **Rank up.** In the Franchise modal between runs (after a confirm step) the player can buy the next tier with FP. It is refused when the top tier is reached, when the points are short, or when the current tier has no franchised run yet (a chain must be finished at your current tier first; tier 0 counts any franchised run). Tiers include the lower ones' effects. Stored as `MetaState.prestige` (absent = 0); a run copies it into `GameState.prestige` (only above 0).
- **Play tier** (user decision 2026-12-17, replaces "No step down"; provisional). The tier reached never goes down, but a run can be played at any tier from 0 up to the one reached. The Franchise modal has a radio group "Play next run at" (each option shows its rent, FP bonus, rule slots, branch limit and, at Gold, the patience change; the reached tier is marked "reached"). The choice is stored as the optional `MetaState.playTier` (absent = the tier reached; ranking up clears it) and every effect follows the played tier: `GameState.prestige` is the played tier, so rent, the FP bonus, the house-rule slots, the branch limit and the Gold patience change all use it; rule picks above the played tier's slots are disabled ("3 slots from Bronze"). The top bar badge shows the played tier and, when lower, a muted "(Silver reached)". Anti-farming holds without new rules: the FP bonus uses the played tier; ranking up needs a franchised run at the current (reached) tier or above, so runs below it never qualify; one seed per run number as before.
- **Challenge.** Branch rent and flagship rent (6.6): `round(rent x rentPercent / 100)` (8.1). Goal targets are unchanged. **Gold also has impatient ordinary customers (user decision 2026-12-17, provisional):** every ordinary customer's patience is `PrestigeTierDef.patienceDelta` = -20% (`scalePercent` after the draw, so no random draw is added or moved; it adds to the restaurant upgrade Music, +25% - 20% = +5%). Food critics keep their own patience (`CRITIC_PATIENCE`, Press pass). Measured with the scripted player (2026-12-17, 20 seeds, 3 runs at Gold, plan doc/plans/2026-12-17-gold-challenge.md): the chain end screen median is 30 / 25 / 24 against 31 / 24 / 24 with rent only and every seed finishes with no loss day, so for the scripted player the effect is within noise (-15 is the same). It applies at every tier of the run (stall, restaurant, branch test days) and is shown next to the rent in the Franchise modal, the end screen and the top bar badge tooltip. **Bonus.** The FP formula gains the 5th part "Prestige bonus" = `floor(base x (pointsPercent - 100) / 100)` where `base` is the sum of the four parts; the maximum becomes 85 (tier 3: 49 + 36).
- A run at tier 0 has no `prestige` field and is exactly the old game (same `stateHash`). Old saves and meta files load; older builds cannot read files with the new fields.
- Measured with the scripted player (2026-12-16, 20 seeds, 5 runs per seed, plan section Results): a tier 1 run finishes the chain 0 to +1 day later than the same run number without prestige (median 22 to 23, max 26), a tier 2 run +1, no loss days, and a tier run earns 45 to 57 FP against 37. The harness player ranks up first when it can afford it and never saves points for a tier (Bronze after run 2 or 3, Silver after run 4); it opens no 4th branch before the chain end screen (the opt-in `--fourth-branch` plays on after it; measured 2026-12-17, not worth it, plan section "4th branch").

#### House rules (rule perks)

**[provisional]**, user decision 2026-12-01. Numbers live in `sim/constants.ts` (`RULE_*`) and `content/perks.ts`; plan: [plans/2026-12-01-rule-perks.md](plans/2026-12-01-rule-perks.md).

- A rule perk changes a rule of the game for one whole run. It is bought with franchise points like any perk, in the Franchise modal, and **owned rules are permanent**.
- **Slots.** Only `RULE_SLOTS` = 2 owned rules can be on in a run (3 from prestige tier 1, see Prestige tiers). They are chosen only in the Franchise modal at franchise out, are fixed for the whole run and are saved in the run (`GameState.rules`, rule perk id to level). No command changes them, and undo keeps them. Without a stored choice (`MetaState.activeRules`) the owned rules in the table's order are on, the first two. A rule bought during a franchise out can be switched on right away.
- A run with an empty meta, or with only starting perks, has no `rules` field and is exactly the old game (same `stateHash`). No rule draws a random number or changes the draw order. Old saves and meta files load.
- **Branches.** A branch test day uses the flagship's rules; branch nights use the stored expectation as before.

| Rule | Effect | Levels and cost (FP) |
| --- | --- | --- |
| Cold room | Spoiling items (fresh produce and finished dishes) last +50% per level: shelf life = `round(spoilTicks x (100 + 50L) / 100)`. The pass drop age (45 s, 5.3) is stretched by the same percent: 67.5 s at level 1, 90 s at level 2. The immediate drop for a different dish waiting behind is unchanged | 2: 8 / 8 |
| Night shelf | The overnight cleanup (4) skips pass shelves. Kept dishes keep their age, so they can still spoil the next morning | 1: 8 |
| Fixed-price supplier | Every ingredient costs `round(base x 90 / 100)`; the season's pantry price percents are ignored (7) | 1: 8 |
| Trendsetter | Each sale of the day's trend dish pays its menu price plus `round(price x 20 / 100)` (restaurant tier, 9). Demand, the customer's choice and the rating are unchanged | 1: 8 |
| Press pass | Critic patience is 360 ticks instead of 240, and a served critic's rating counts 15 times instead of 10; a lost critic still counts 3 times (9). Write-up (2026-12-03): when a served critic leaves 4 or more stars, every sale the next day pays `RULE_WRITEUP_PERCENT` = 30% extra (`GameState.writeUpDay`, restaurant tier; it adds to a Trendsetter bonus). Arrivals are not changed. A lost critic or 1 to 3 stars gives no write-up | 1: 8 |

Starting perks cost 58 FP in total and rules 56 FP; a first run earns about 36 FP (at most 49).

Measured with the scripted player (20 seeds, run 2, one rule given free; table and verdicts in the plan, 2026-12-01): median chain day 23 without a rule; Supplier 22 (ingredient cost -9%), Night shelf 23 (food left at close -76%), Press pass 23 with the write-up price bonus (sales +5%; the player loses no critic either way), Trendsetter 22 with the 20% price bonus (sales +6%; it was 27 with the earlier x3 demand), Cold room 23 (spoiled in service -62% against a -25% target, once it also delayed the pass drop; food left at close rose from 16 to 40 a day, so all waste together fell 23%; before the drop delay it was -3%). When the scripted player buys rules with its own points (2026-12-04, 20 seeds, kitchen first, leftover the old way; plan section "Scripted player buys rules"), Trendsetter + Press pass (16 points) finishes the chain fastest (median day 22, mean 21.9, against 23 and 23.5 for the seed-money + good-name spend, sales +10%), and Trendsetter alone gets day 22 too; Cold room, Night shelf and Supplier alone do not beat it. Choosing the rules per seed from the kitchen's own run-1 numbers (plan section "Rule choice by kitchen need", 2026-12-04) picked Trendsetter + Press pass in all 20 seeds and tied that result (day 22, mean 21.9).

## 9. Demand that moves

- Lunch and dinner rushes in every day. **[provisional: first playable]**
- Daily trends, restaurant tier only. **[provisional]** Each day one dish is "in demand": its taste weight is doubled (`TREND_WEIGHT_FACTOR` = 2) when a customer draws what they like, so more customers want it. The trend is picked from the dishes the player has unlocked (not only those on the menu, so adding the trend dish to the menu is the decision), by a hash of the seed and the day number: no random stream, no saved field, same seed and day give the same trend. At least 2 unlocked dishes are needed. It is announced in the build phase (Menu tab and top bar) and the day summary shows how many of that dish were served. The stall tier has no trends. If the player unlocks a dish before opening, the trend may change, because the pool changed. Approved by the user on 2026-11-24. The Trendsetter house rule (8.2, changed 2026-12-02) leaves the weight alone and makes each sale of the trend dish pay 20% extra.
- Food critics, restaurant tier only. **[provisional]** On about one restaurant day in six a critic visits (`CRITIC_DAY_MODULUS` = 5: a hash of seed and day picks the days, and two days in a row are never both critic days). The visit is announced the day before (build phase and day summary: "A critic visits tomorrow") and is shown on the day itself. The first possible critic day is the day after the upgrade to restaurant, so it can always be announced. One extra customer, the critic, arrives at a fixed tick inside the dinner rush (hash of seed and day, within `CRITIC_ARRIVAL_SPAN` = 300 ticks of the rush start; no random draw, so the normal arrivals do not change). The critic orders the menu dish with the highest popularity (ties: first on the menu) and ignores the queue cap and the budget (it counts as a customer), is served before other customers who want the same dish, and has higher standards: patience `CRITIC_PATIENCE` = 240 ticks (normal 300 to 600) and the usual wait and price penalties, with the budget set to `CRITIC_BUDGET_PERCENT` = 120 percent of the dish's reference price, so a price over 108 percent of reference costs a star. Their rating counts 10 times in reputation (6.3). A critic who cannot order (empty menu) or gives up counts as a 1-star rating weighted 3. The day summary shows "Critic: N stars (served / lost)". The stall tier has no critics. Approved by the user on 2026-11-23/24. The Press pass house rule (8.2, 2026-12-01) gives the critic 360 ticks of patience and counts a served critic's rating 15 times; a served critic who leaves 4 or more stars also makes every sale the next day pay 30% extra (write-up, 2026-12-03).
- Catering days, restaurant tier only. **[provisional]** Like critic days, they are picked by a hash of the seed and the day (`CATERING_DAY_MODULUS` = 3, about one day in three, after the upgrade day); no random stream. Details in 6.5.
- Catering pairs (2026-12-17, provisional): about half of the catering days offer two dishes instead of one (6.5); the Menu tab also shows the next catering day.

- Seasons, restaurant tier only. **[provisional]** Approved by the user on 2026-11-24 (any-time unlock and menu listing, orders only in season; four seasonal dishes plus the new ingredient pumpkin; branches feel the season through a small night ratio; menu cap stays 6). The calendar is a pure function of the day: `seasonIndex = floor((day - 1) / 7) mod 4` (`SEASON_DAYS` = 7): Spring, Summer, Autumn, Winter, then again. No random stream, no saved field. The stall tier has no seasons, and a run without season defs behaves as before. Spring is the baseline: its only effects are cheaper lettuce, dear pumpkin and its dish. A seasonal dish can be unlocked and put on the menu at any time at the restaurant tier, but customers only want it in its season: off-season it is left out of the taste pool, the trend pool and the critic's choice. Nothing edits the menu automatically. Each season has pantry price percents (section 7), taste percents (6.2: taste weight is popularity x percent / 100, trend x2 on top) and a branch night percent (8.1). Unlisted entries count as 100.

| Season | Pantry price (percent) | Taste (percent) | Branch night | Seasonal dish |
| --- | --- | --- | --- | --- |
| Spring | lettuce 75, pumpkin 200 | none | 100 | Spring roll |
| Summer | tomato 75, lettuce 75, fish 125, pumpkin 200 | salad 150, sandwich 125, soup 50, pizza 90 | 105 | Fish taco |
| Autumn | potato 75, tomato 125, pumpkin 100 | soup 150, rice bowl 125, salad 75 | 100 | Pumpkin soup |
| Winter | tomato 150, lettuce 150, rice 75, patty 90, pumpkin 200 | soup 200, rice bowl 125, burger 125, pizza 125, salad 50, sandwich 75 | 95 | Beef stew |

## 10. Presentation

- Clean flat shapes and icons: colored tiles, simple machine shapes, emoji or icon ingredients. **[confirmed]**
- Drinks (2026-12-06, provisional): Build has a Blender tile (restaurant tier, no number key); the Menu tab shows a "Drinks (n/2)" group under the dishes with its own cap message; the day summary has an "Add-ons sold" key-value row (count and money).
- Catering (2026-12-06, provisional): the Menu tab shows a "Catering order" card at the top in the build phase when the next day has an offer (Dish, Amount, Due by, Pays per dish, Bonus if complete, If missed) with one Accept / Cancel button; during service an Orders-strip chip shows "Catering <dish> 7/12, due 17:00", then "done" (check) or "missed" (cross); the day summary has a "Catering" row (only when an order existed).
- The line must make problems visible: backed-up belts, idle stations, and spoiling items are marked (icon plus color, never color alone). **[provisional]**
- Franchise (8.2, provisional): the "Chain built" end screen gets a "Franchise out" button that opens the Franchise modal: points earned this run broken into the four parts, the points balance, the starting perks with level, cost and a buy button (disabled with the reason), the House rules (8.2: the same cards plus a "Use in run N" toggle and the slots used out of 2; a disabled toggle says why), the recipe book, and one primary "Start run N" button. The top bar shows "Run N" from run 2 on; in a run with house rules that stat opens a list of the rules and their effects, at the same width. The modal is the only place perks are bought, and where the run's kitchen is saved into the blueprint library and the kitchen for the next run is chosen (see below). **[provisional]**
- The tycoon panels (menu, prices, upgrades, summary, goals, and after the restaurant end screen the Branches tab: next site, cost, expected nightly net, open and refit) are regular UI beside or over the grid, following the global UI/UX guide (tabular figures, key-value rows, one primary action). **[provisional]** The Upgrades tab is the shop: the restaurant tier, kitchen size, and recipe unlocks. The fast belt and the pro stations are placed from Build; Upgrades only shows when those tiles are unlocked. The Menu tab lists dishes the player already owns.
- Sound (user decision 2026-11-25): short synthesized blips, **off by default**, switched in the settings menu ("Sound: On / Off", remembered per browser, not part of the save). A volume choice in the same menu, Low / Medium / High (master gain 0.05 / 0.12 / 0.3, default Medium, also remembered per browser and not part of the save; disabled while sound is off or unavailable; changing it plays the purchase cue as a preview). Cues: sale, customer lost, spoiled or binned food (throttled), day end, goal or end screen, and the tier, kitchen size, upgrade and branch purchases. Repeats are spaced out and at most 3 cues sound at once, so 4x speed stays calm; silent while the page is hidden. No information is given by sound alone. **[provisional]**
- Feedback animation (user decision 2026-11-25): a rising "+$X.XX" and a short flash at the pass that sells, a flash on the tile where food spoils, and a breathing outline around stations that are processing. All of it is extra: progress bars, status badges and the bin mark stay. With the system's reduced-motion setting none of these four is drawn (checked live). While paused no outline pulses and no new effect starts; a label or flash already showing finishes its short life. Belt movement is not changed. **[provisional]**

- Station throughput (2026-12-28, user decision). **[provisional]** The Inspector shows, for a pantry, station, assembler or pass, how many items it put out (for a pass, how many dishes arrived) in the current or last service, and the share of service ticks it spent working, blocked (output stuck) or waiting (for a pass: stocked or empty). The figures are counted by the UI while the game runs, are not saved and change no rule; after a load they count from that moment and say so.

- Day history (2026-12-28, user decision). **[provisional]** The game keeps the last 30 finished days (day, profit, customers served, customers, reputation at the end of the day) in the save and shows them on the Goals tab as a profit chart with a table. It is a record only: no rule reads it and it is left out of the state hash. Saves from before it start with an empty history.

- Regulars (6.8, provisional): the Menu tab lists them with hearts, next tip and status; the dish row and the order strip mark the favourite; the day summary has a "Regulars" section. Hearts use the good colour and always come with a number. **[provisional]**

## 11. Tech

- TypeScript, React, and Vite, the same stack as trading-sim. React for menus and panels; a canvas renderer (PixiJS or plain Canvas 2D, planner's choice) for the grid. **[confirmed]**
- The simulation is a pure, headless module (state + tick → state) with no rendering dependencies, so it can be unit-tested, run faster than real time, and later used for offline catch-up and balance runs. **[provisional]**
- Save: local browser storage, one save slot, in the first playable. **[provisional]** A second key, `kitchen-line.meta.v1`, holds the franchise meta progress (8.2); it survives "New game" of a run and is validated like the main save.

## 12. First-playable scope

In:

- One location (see the 2026-11-24 note below: the chain stage 8.1 opens more) growing from stall (8 × 6) to small restaurant, with a second pass and four restaurant upgrades (6.4) to spend cash on
- The buildings in 5.3, about 6 dishes, menu and prices
- Customers with taste, budget, patience; rush hours; reputation and reviews
- End-of-day summary and milestone goals
- Visible-item belts on a fixed tick, pause and speed controls
- One local save

Out (later): offline progress, seating layout, staff, décor, flagship rent. In after the first playable (8.1, 8.2, user decisions 2026-11-24): branches and blueprints across locations, and franchise prestige (starting-state perks, and rule perks since 2026-12-01). Grid copy/paste is in since 2026-12-28 (section 13).

The **[confirmed]** "one location in the first playable" rule ended on 2026-11-24 by user decision: the chain stage may open up to 3 branches after the restaurant end screen. The first-playable path itself (stall to restaurant) is unchanged.

Success criteria for the first playable: a new player can build a working line for one dish in under 5 minutes, and finding and fixing a bottleneck feels satisfying. **[provisional]**

## 13. Open questions

Resolved on 2026-11-19 (confirmed by the user; details in [plans/2026-11-19-first-playable.md](plans/2026-11-19-first-playable.md) section 3):

- Building during service: allowed. New non-belt buildings take 30 ticks to come online. The menu and prices are locked during service. **[confirmed]**
- Spoilage: only fresh produce and finished dishes spoil. **[confirmed]**
- Undo (last 50 build actions) and drag-to-draw belts are in. **[confirmed]** Copy/paste of a rectangle of buildings is in (user decision 2026-12-28, replaces "Copy/paste is [later]"). **[provisional]** The player copies a rectangle and pastes it somewhere else: every building fully inside it except the pass, with its settings (direction, fast or pro variant, filter item, assembler recipe, pantry ingredient, interval and paused) but not the items in it. Paste follows the placing rules (build phase and service), charges full price, is all-or-nothing (a blocked or off-grid tile, a locked building or recipe, or too little money refuses it) and is one undo step. The block cannot be rotated.
- Tutorial (2026-11-24 user decision, see below): partly pre-built start (pass, potato pantry, Fries on the menu). The checklist stays until a Salad is served: build the Fries line and open for service, finish the day and read the summary, add Salad to the menu (its price starts at the reference price), then build a second line into the north side of the pass. Ghost tiles suggest each layout and can be dismissed. If that salad line costs more than the player has when the step starts, the game adds the difference once. **[confirmed]**
  - 2026-11-24 user decision (franchise, 8.2): the tutorial is shown only in the first ever run. In a franchised run (run 2 and later) the checklist is hidden and the one-time salad top-up (`tutorialHelp`) is not offered. Run 1 is unchanged.
- Numbers: the plan's section 2.5 table, tuned with the harness. **[provisional]**
- Customers still waiting at closing leave without a rating. **[confirmed]**
- Selling a building refunds 100% in the first playable. **[confirmed]**

No open questions remain for the first playable.

## 14. Changelog

- 2027-01-02: Regulars (6.8; user-approved plan, provisional numbers, no **[confirmed]** rule changed). At the restaurant tier a dish served well wins a returning customer with hearts and tips, plus three optional goals. Stall runs are byte-identical; restaurant runs change on purpose. No save version bump, no random draw. Plan: `doc/plans/2027-01-02-regulars.md`.
- 2027-01-01: On phones, the critic and closing notices stay pinned at the bottom, and the page now scrolls in the area above them so buttons and stats stay clear, including mid-scroll. UI only.
- 2027-01-01: User-approved Retest button (8.1, provisional number, no **[confirmed]** rule): for `BRANCH_RETEST_FEE` = $50 a branch reruns its test day with its own blueprint, local menu and manager. Runs that never retest are unchanged; the scripted player does not use it; no save version bump.
- 2026-12-31: The day summary counts unmatched customers whose first choice was off the menu and who could not pay for a listed backup (`lostBackup`, saved with the day); when they are at least half, it suggests keeping a cheap main. No rule or draw changed.
- 2026-12-31: Sushi line (user-approved plan; 5.2, 5.4, 6.1; provisional numbers, no **[confirmed]** rule changed). Cucumber, sliced cucumber, sliced fish, fish sushi and cucumber roll; both sushi dishes go off in 300 ticks; no new building. Runs that never unlock them are unchanged; no save version bump. Measured with the opt-in `--sushi` over 20 seeds at these prices: restaurant end screen median day 17 (as without), chain end screen median day 31 (29 without), no loss days. Plan: `doc/plans/2026-12-31-sushi.md`.
- 2026-12-28: User decision (8.1, no **[confirmed]** rule): branch copies keep paused pantries paused (all paused: all run). Branches opened before this keep their copy until refitted.
- 2026-12-28: Pasta line (user-approved plan; 5.2, 5.3, 5.4, 6.1; provisional numbers, no **[confirmed]** rule changed). Boiler ($65, restaurant tier), fresh pasta, spaghetti and mac and cheese. Runs that never unlock them are unchanged; no save version bump. Measured with the opt-in `--pasta` over 20 seeds at these prices: restaurant end screen median day 17 (as without), chain end screen median day 30 (29 without), no loss days. Plan: `doc/plans/2026-12-28-pasta.md`.
- 2026-12-30: The merger warning (the "!" belt and the day summary sentence) no longer counts dishes that spoiled or were dropped on a pass shelf: that is over-supply, which a merger does not fix (user-approved; no **[confirmed]** rule changed). Each day records them in `shelfByItem`, saved with the day's numbers; older saves load unchanged.
- 2026-12-28: Balance pass (user request, no **[confirmed]** rule): `AWAY_PERCENT` 20 to 15, so every combination of the new systems reaches the chain end screen at a median of day 26 to 29 (plan doc/plans/2026-12-28-balance.md).
- 2026-12-28: User approved the "systems" plan, Stage C2: section 8.1 gains local tastes (every branch), branch managers and local menus (they leave **[later]**), provisional numbers. Hashes change only once a branch opens. Plan: `doc/plans/2026-12-28-systems.md`.

- 2026-12-28: User approved the "systems" plan, Stage B: new 6.7 "Dining room and waiters" (provisional; waiters and plants leave **[later]**), the upgrade "More tables" is renamed "Waiting bench" (6.4). Runs without a dining room are byte-identical. Plan: `doc/plans/2026-12-28-systems.md`.

- 2026-12-28: User approved the "systems" plan, Stage C1: new 6.6 "Flagship rent" (flagship rent leaves **[later]**), provisional numbers. Restaurant hashes change on purpose. Plan: `doc/plans/2026-12-28-systems.md`.

- 2026-12-28: User approved the "systems" plan (no **[confirmed]** rule changed): section 4 gains "While you are away" (offline progress leaves **[later]**). Away pay is cash only; runs that never collect are byte-identical. Plan: `doc/plans/2026-12-28-systems.md`.

- 2026-12-28: User decision: day history chart (10, provisional, 30 days). No rule, number or hash change.
- 2026-12-28: User decision: per-station throughput in the Inspector (10, provisional). Counted in the UI, not saved; no rule or hash change.
- 2026-12-28: User decision: copy/paste of a rectangle of buildings (13, provisional). Built from ordinary place commands, so no rule, number or hash changes. Plan: doc/plans/2026-12-28-tools.md.
- 2026-12-21: The Franchise out dialog focuses its heading, shows what resets and what carries over, and keeps points left, play tier and the sell actions in a sticky footer. Nested confirms restore focus to the control that opened them.
- 2026-12-19: The day summary shows one next step beneath the headline stats, using available evidence to distinguish menu gaps from pricing.
- 2026-12-19: Before opening, the kitchen lists menu items without a production route to a pass. You can keep building or open anyway.

- 2026-12-17: Play tier (8.2; user decision, provisional, no **[confirmed]** rule). A run can be played below the tier reached (radio group in the Franchise modal, `MetaState.playTier`); reverses "no step down". Plan: doc/plans/2026-12-17-play-tier.md.

- 2026-12-17: Gold challenge (8.2; user decision, provisional number, no **[confirmed]** rule). Ordinary customers at Gold have 20% less patience (`patienceDelta` -20), on top of 175% rent. Reverses the 2026-12-16 "challenge is branch rent only". Plan: doc/plans/2026-12-17-gold-challenge.md.

- 2026-12-20: User decision (6.2, provisional number, no **[confirmed]** rule): a dessert is taken by 100 of 100 customers who can afford it (was 80). Only runs with a dessert on the menu change.
- 2026-12-19: User decision (8.1, 8.2, provisional number, no **[confirmed]** rule): the 4th branch opening fee drops from $4,000 to $2,000 so it pays back faster. Only runs that open a 4th branch change.
- 2026-12-16: Prestige tiers (8.1, 8.2; user decision, provisional numbers, no **[confirmed]** rule). Three tiers bought with FP (40 / 60 / 80): branch rent +25% / +50% / +75%, FP earned +25% / +50% / +75% (a 5th part, max 49 to 85), a 3rd house-rule slot from tier 1 and a 4th branch from tier 2 (the chain goal stays 3 branches). Tier 0 runs are byte-identical. Plan: doc/plans/2026-12-16-prestige-tiers.md.

- 2026-12-16: Garlic bread side price $3.00 to $1.50 (5.4, 6.1; user-approved tuning, provisional, no **[confirmed]** rule). A $3.00 side on $3.00 fries is only affordable to customers whose budget came from a dearer dish. Measured on `garlicBreadLine` (seed demo, 5 days): $3.00 sold 58 sides (11.6 a day, $174, waste 55); $2.00 sold 69 (13.8 a day, $138, waste 44); $1.50 sold 80 (16 a day, $120, waste 33). $1.50 chosen (most sides, margin still $1.20 over the $0.30 ingredients). `pizzaLine` unchanged; runs that never unlock garlic bread are byte-identical.
- 2026-12-07: Garlic bread is a side add-on (5.4, 6.1, 6.2; user decision, provisional numbers, no **[confirmed]** rule). Own side cap of 1, offered after the drink, one of each per customer, reference price $3.00 (was $5.00; lowered to $1.50 on 2026-12-16, see the entry above). The dev layout `garlicBreadLine` gained a fries line. Measured there (seed demo, 5 days): 9 to 13 sides sold a day for 37 or 38 served customers. Runs that never unlock garlic bread are byte-identical.
- 2026-12-07: Pro oven and pizza season taste (5.3, 6.1, 9; provisional numbers, no **[confirmed]** rule). Pro oven: $140, restaurant tier, 40 ticks (base 60), like the other pro stations; the scripted player does not build it. Pizza taste 90 in summer and 125 in winter; garlic bread has none. Runs that never unlock pizza are byte-identical. Also corrected: only starter kits leave the blender and oven out, branch blueprints include them. The hover text merges identical item lines. Plan: `doc/plans/2026-12-07-oven-followups.md`.
- 2026-12-06: Oven pack (5.2, 5.3, 5.4, 6.1; provisional numbers, no **[confirmed]** rule). New Oven station (restaurant tier, $70, 80 ticks, no pro variant, left out of stall kits and blueprints) with pizza (dough rolled on the chopper, baked to crust, assembler with sliced tomato and cheese) and garlic bread (oven alone). Menu cap stays 6. Plan: `doc/plans/2026-12-06-oven.md`. Runs that never build an Oven are byte-identical. Final numbers after one tuning round (20 journey seeds): pizza $14.00 (was $11.00), oven 60 ticks (was 80), the scripted player's pizza pantries at 40 ticks (was 80). Measured: pizza 24 a day and 15.4% of restaurant sales, no loss days, restaurant end screen median day 16 (17 without pizza), chain end screen median day 29 / max 31 (28 / 31 without pizza): the pizza line makes every branch dearer (a branch costs the value of the kitchen it copies), so the chain end screen is a day later at the median and the scripted player builds pizza only with `--pizza`. Variant `--pizza-for-soup` (the soup leaves the menu all year, so pizza also sells in autumn): chain end screen median 26 / max 28, pizza 23.8% of sales; not the default because it misses the 5-12% share target.
- 2026-12-06: Catering orders (new 6.5, 6.2, 6.3, 7, 9, 10; provisional numbers, no **[confirmed]** rule). One catering offer on about one restaurant day in three, accepted in the build phase, filled from the pass shelf after the walk-ins, paying the reference price per copy plus a bonus on completion (100% of the order value after one tuning round, was 50%); a missed order costs 1 star counted 3 times. Measured over 20 journey seeds: 75% of accepted orders completed, 3.2% of restaurant sales, no loss days, reputation unchanged, restaurant end screen a day earlier, chain end screen same at the median but one day later at the maximum, so the scripted player accepts orders only with `--catering`. Plan: `doc/plans/2026-12-06-catering.md`.
- 2026-12-07: Scripted player and catering (6.5; no rule or number changed). The player declines offers its line cannot fill and fixes two branch problems under `--catering`; chain end screen median 28, max 31 as without catering, completion 91%, share 2.7%, so it stays opt-in. Plan: `doc/plans/2026-12-06-catering.md`.
- 2026-12-06: Drinks pack (5.2, 5.3, 5.4, 6.1, 6.2, 10; provisional numbers, no **[confirmed]** rule). Lemonade and smoothie add-ons on a new Blender station, menu cap 2 separate from the dish cap of 6, restaurant tier only, sold alongside a dish by a hash rule with no RNG draw. Plan: `doc/plans/2026-12-06-drinks.md`. Measured over 20 journey seeds (final numbers: lemonade $1.50, smoothie $2.50, 80%): drinks sold 16 a day and 1.4% of restaurant sales, no loss days, end screen day 17 as before, chain end screen median day 29 (max 34 against 33). The planned +5-10% restaurant sales is not reached (best variant 1.8%): a drink only sells with a dish from the same pass and the budget left after a dish is at most 60% of its price. The scripted player therefore builds drinks only with `--drinks`. Update 2026-12-06 (user decision): a drink is taken from any pass's shelf, the lemon pantry runs at 40 ticks, and drinks then sell 45 a day, 7.1% of restaurant sales, chain end screen median day 28; the player builds them by default (`--no-drinks` turns it off).
- 2026-12-18: User decision (6.2, no **[confirmed]** rule): a full queue no longer turns away a customer whose chosen dish is ready on a pass (study doc/plans/2026-12-18-queue-study.md). Runs that never meet that case are unchanged.
- 2026-12-03: User decision (Press pass, provisional numbers, no **[confirmed]** rule): Press pass keeps the 360-tick patience and the 15x rating weight and gains a write-up: a served critic who leaves 4 or more stars makes every sale the next day pay 30% extra (`RULE_WRITEUP_PERCENT`, restaurant tier). The scripted player lost no critic, so the old effect could not be felt. More arrivals (+25%, +50%) were tried first and gave only +1% sales, because the kitchen is at capacity. Plan: doc/plans/2026-12-01-rule-perks.md.
- 2026-12-02: User decision (Trendsetter, provisional numbers, no **[confirmed]** rule): Trendsetter no longer triples the trend dish's demand; sales of that dish pay 20% extra instead, because x3 demand overran line capacity and made the rule a penalty.
- 2026-12-01: User decision (Cold room, provisional numbers, no **[confirmed]** rule): Cold room also stretches the full-shelf pass drop age (5.3) by its shelf-life percent, because a longer shelf life alone changed almost nothing (about 99% of the scripted player's in-service waste was pass drops).
- 2026-12-04: User decision (Night shelf and Fixed-price supplier price, provisional): both cost 8 franchise points instead of 10. Plan: doc/plans/2026-12-01-rule-perks.md.
- 2026-12-04: User decision (Cold room price, provisional): level 2 costs 8 franchise points instead of 12 (16 in all), because the scripted player buying it gained nothing for 20 points. Plan: doc/plans/2026-12-01-rule-perks.md.
- 2026-12-01: User decision (rule perks, provisional numbers, no **[confirmed]** rule): 8.2 gains "House rules": five rule perks (Cold room, Night shelf, Fixed-price supplier, Trendsetter, Press pass), two slots per run, chosen at franchise out and fixed for the run, used by branch test days. This replaces the 2026-11-24 decision "starting-state perks only, no rule perks"; prestige tiers stay **[later]**. Notes in 4, 7, 9, 10 and 12. Runs without rules keep identical hashes; old saves and meta files load. Plan: doc/plans/2026-12-01-rule-perks.md.
- 2026-11-29: User decision (sound volume, provisional numbers, no **[confirmed]** rule): section 10 gains a Low / Medium / High volume choice; Medium is the earlier level. UI only. Plan: doc/plans/2026-11-29-bar-and-volume.md.
- 2026-11-28: Feedback animation built (section 10, provisional, user decision 2026-11-25). Drawing only, no `src/sim` change. Plan: doc/plans/2026-11-25-feedback.md.
- 2026-11-25: User decision (sound, provisional, no **[confirmed]** rule): section 10 gains generated sound cues, off by default. No `src/sim` change. Plan: doc/plans/2026-11-25-feedback.md.
- 2026-11-25: User decision (close a branch, provisional numbers, no **[confirmed]** rule): 8.1 gains "Closing a branch" (refund 50% of the blueprint value, opening fee lost, slot freed); "selling a branch" leaves [later]. Runs that never close a branch are unchanged.
- 2026-11-25: User decision (provisional number, no **[confirmed]** rule): the Starter kitchen perk costs 8 FP instead of 14 (8.2). Franchise runs only; run 1 and every layout are unchanged.
- 2026-11-24: User decision (starter kitchen, provisional numbers, no **[confirmed]** rule): new franchise perk "Starter kitchen" (14 FP) in 8.2. The upgrade to restaurant saves the stall kitchen (`stallKit`); franchising keeps the latest one as `meta.starterKit`; the perk installs it free on day 1 of the next run. Optional fields only: runs that never upgrade, and all stall layouts, keep identical hashes; old saves and meta files load. The multi-slot blueprint library stays **[later]**. Plan: doc/plans/2026-11-24-starter-kit.md.
- 2026-11-24: User decision (blueprint library, provisional numbers, no **[confirmed]** rule): the single starter kitchen becomes a library of `LIBRARY_SLOTS` = 3 saved kitchens in the meta (optional `library` and `activeKit`; an old `starterKit` reads as slot 1, no version bump). Saving is manual at franchise out (a slot to fill or overwrite, or "Don't save"; default the first empty slot); the perk stays one 14 FP purchase and the player picks which saved kitchen starts the next run (default the newest). No `GameState` change, so all layout hashes are unchanged. Plan: doc/plans/2026-11-24-blueprint-library.md.

- 2026-11-24: User decision (franchise prestige, provisional numbers; touches one **[confirmed]** rule): new section 8.2. After "Chain built" the player can franchise out into run N+1 with franchise points, three starting-state perks (seed money, good name, bigger stall), a free recipe book of stall dishes, and a second save key `kitchen-line.meta.v1`. No rule perks; the blueprint library stays **[later]**. The **[confirmed]** tutorial rule (section 13) is changed by the user's decision: the tutorial is shown only in the first ever run, and later runs get no salad top-up. Run 1 with an empty meta is unchanged (same hashes). Plan: doc/plans/2026-11-24-franchise.md.

- 2026-11-24: User decision (restaurant tier only, no **[confirmed]** rule): seasons replace "Seasonal menus [later]" in section 9 as **[provisional]**. Four 7-day seasons cycle by day number; each shifts pantry prices (7), taste weights (6.2) and branch nights (8.1) and has one seasonal dish (5.4) wanted only in its season; new ingredient pumpkin (5.2). Any-time unlock and menu listing, orders only in season; menu cap stays 6 (6.1). Pure function of the day (no stream, no state field, no save change). Stall runs are unchanged; restaurant hashes change on purpose. Plan: doc/plans/2026-11-24-seasons.md.

- 2026-11-24: User decision (ends the **[confirmed]** "one location" rule; chain stage, provisional numbers): after the restaurant end screen the player can open up to 3 branches (8.1). Each runs a blueprint snapshot of the flagship kitchen, adds its nightly profit minus rent to the day summary, and has chain goals and a "Chain built" end screen. Blueprints are a copy across locations, not grid copy/paste: the **[confirmed]** "Copy/paste is [later]" rule (section 13) is not changed. Branch rent is the only rent; flagship rent stays **[later]**. Without branches all hashes and fixtures are unchanged.

- 2026-11-24: Dish pack (provisional numbers, no **[confirmed]** rule changed): fish and chips and cheeseburger at the restaurant tier, new ingredients fish and cheese, `DishDef.requiresTier` and the taste-pool rule in 6.2. Menu cap stays 6 (user decision). Stall draws are identical; restaurant hashes change (more dishes in the pool once unlocked).
- 2026-11-24: Pro stations (5.3, 10; provisional numbers, no **[confirmed]** rule): pro fryer, stove and assembler at the restaurant tier, 2/3 of the base time, about 2x the price, placed from Build like the fast belt, 100% refund. Optional `pro` flag on the building, absent unless set, so stall hashes are unchanged.

- 2026-11-23: Pantry pause click mode (section 5.3, no new rule). Build has "Pause one by one": each click on a pantry toggles it, so several can be stopped without opening the Inspector. Hovering a build item no longer replaces the Inspector while a building is selected.

- 2026-11-23: User approved the "Restaurant growth" slice (plan doc/plans/2026-11-23-restaurant-growth.md; no **[confirmed]** rule changed): a second pass at the restaurant tier ($400, 5.3), restaurant arrival factor 1.5 to 2.0 (6.2), four restaurant upgrades (new 6.4, brought forward from **[later]** decor), restaurant goal 7 and the end screen after it (8).

- 2026-11-23: Tutorial salad step (confirmed rule in section 13). When that step is current and the suggested line costs more than the player has, the game adds the difference once (`tutorialHelp`, capped by `TUTORIAL_HELP_CAP`). A bad day can no longer leave the line unaffordable. New game clears the one-time flag.

- 2026-11-24: User decision (restaurant tier only, no **[confirmed]** rule): daily trends move from **[later]** to **[provisional]** in section 9. One unlocked dish a day has double taste weight (`TREND_WEIGHT_FACTOR` = 2 in `sim/constants.ts`), chosen from a hash of seed and day. Stall runs are unchanged; restaurant hashes change on purpose.

- 2026-11-22: Closing-time warning (UI only, no rule or number change). `CLOSING_SOON_TICKS` = 600 in `constants.ts`: in the last 600 ticks (was 400; a 5-day sweep of 200, 400, 600 showed profit rises with the lead and served customers do not change) of service the top bar warns that items left on the line are thrown away and offers a one-click pantry pause; the scripted harness player pauses at the same point.

- 2026-11-22: Upgrades tab (presentation, section 10, no new rule or number). Restaurant tier, kitchen expansions and recipe unlocks move off Goals and Menu onto an Upgrades tab. The fast belt stays a Build-tab tile; the new tab only shows that it unlocks with the restaurant tier.

- 2026-11-22: Tutorial extended (confirmed rule in section 13). The checklist no longer stops at the first Fries sale. It continues through the day summary, adding Salad to the menu, and serving one Salad, with ghost tiles for a second line on the north side of the pass.

- 2026-11-22: User decision (production-line control, no **[confirmed]** rule): overnight cleanup. At day end every item still held anywhere on the line is thrown away and counted as spoiled waste of the ending day (`wasteSpoiled`, `spoiledByItem`; the new `wasteOvernight` / `overnightByItem` say how much of it was left at close). This replaces the Q6 note "items on belts stay into the next day" for items; leftover customers were already dropped. Reason: a flooded kitchen carried its stock into the next day and pantries kept buying ingredients nobody needed.
- 2026-11-22: User decision (production-line control, no **[confirmed]** rule): a pantry can be paused and resumed, in any phase including mid-service. A paused pantry emits nothing, charges nothing and keeps its cooldown frozen (status "Paused"). One pantry is toggled in the Inspector; a top-bar control pauses or resumes all pantries at once. Old saves load with every pantry running.

- 2026-11-22: Restaurant goal 5 changed (provisional numbers, no **[confirmed]** rule): from "have 5 dishes on the menu" to "sell 5 different dishes, 10+ of each, in one day" (`GOAL_DISH_SALES` = 10 in `sim/constants.ts`). The goal id `menu-5` is kept so old saves still load. Goal 6 is unchanged.

- 2026-11-22: User decision after the re-measure (rule change in 5.3, no **[confirmed]** rule): the pass drop is no longer unconditional. A full shelf (4 of a dish) refuses a 5th copy (back-pressure, so the pantries stop buying) unless a different dish waits right behind it on the feeding belt, or the oldest copy is `PASS_DROP_AGE_TICKS` (450 ticks, 45 s, provisional) old; then the oldest copy is dropped. Reason: the always-accepting shelf removed the free back-pressure, so pantries overbought and saladLine / sandwichLine lost money (-$20 / -$102 over 5 days). Measured (20 seeds): 20/20 finish with the pantry throttle and 0 loss days, 19/20 without it; saladLine / sandwichLine 5-day profit $112 / $98.
- 2026-11-22: User decision after the journey simulation (rule change in 5.3, no **[confirmed]** rule): the pass shelf is non-blocking. It still holds at most 4 of each dish (`PASS_SHELF_CAP`), but a 5th copy is accepted and the oldest unsold copy of that dish is thrown away and counted as spoiled waste, instead of the dish being refused and jamming the belt. Reason: with 5 dishes sharing pass sides only 16/30 simulated runs could finish.

- 2026-11-20: Balance pass (plan Step 18). Only provisional numbers changed, no **[confirmed]** rule: arrival gaps 150 / 50 → 100 / 30 ticks (about 31 → 51 customers a day at 3★), customer budget 90–140% → 100–160% of the first-choice dish's reference price, finished dishes spoil after 600 ticks (was 300) in 5.2, fryer 4 s → 6 s in 5.3. One small rule change in 5.3: the pass shelf holds up to 4 of each dish (was 4 dishes in total). Evidence is in the plan's Step 18 Progress line.

- 2026-11-19: The user confirmed the first-playable plan's section 3 decisions. Section 13 is resolved; the plan's numbers are the provisional defaults.

- 2026-11-19: First design doc. Confirmed by the user: TypeScript + React + Vite with a canvas grid; visible items moving on a fixed tick; first-playable tycoon depth is menu, prices, customers, and reviews; offline progress later; clean shapes and icons; milestone goals with franchise prestige later; one location in the first playable. Remaining rules are provisional defaults.

- 2026-11-24: User decision (restaurant tier only, no **[confirmed]** rule): food critics move from **[later]** to **[provisional]** in section 9 (approved 2026-11-23/24). A critic visits about one restaurant day in six, announced the day before, rated with weight 10 in reputation (6.3), lost critic 1 star weight 3. Numbers in `sim/constants.ts`. Stall runs are unchanged; restaurant hashes change on purpose.
- 2026-12-17: Catering pairs (6.5, 9; user approved, provisional numbers). About half of the catering days offer two dishes (4 to 7 copies each, bonus once when both are full, any short line misses the order), plus a read-only "Next catering day" line in the Menu tab. Plan: `doc/plans/2026-12-17-catering-pairs.md`. Measured: 84% completion, 2.7% of restaurant sales, chain end screen 28 / 30; opt-in (`--catering`).
- 2026-12-17: Dessert pack (5.2, 5.3, 5.4, 6.1, 6.2; user approved, provisional numbers). Freezer ($60, restaurant tier), milk, ice cream and sundae as a third add-on group with its own menu cap of 1 and a melt time of 300 ticks; offered after the drink and side. Plan: `doc/plans/2026-12-17-dessert.md`. Prices tuned once from $1.50 / $2.50 to $2.00 / $3.50 after measuring (a dessert sells about 4 a day however cheap it is, so only the price moves the share): 1.0 to 1.1% of restaurant sales over 20 journey and meta seeds with `--dessert`, 0 loss days, restaurant end screen day 17 / 18 as before, chain end screen median 1 day later in meta run 1 (29 against 28), so the scripted player builds the line only with `--dessert`.
