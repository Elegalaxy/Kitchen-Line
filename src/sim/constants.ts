// Rule constants for the sim. Every number here is provisional (plan section 2.5).
// Content numbers (costs, prices, recipes) live in src/content, not here.

import type { BranchPricePercent, Dir, Tier } from './types.ts'

/** GAME_DESIGN 5.1: start grid 8 x 6 (stall). */
export const START_WIDTH = 8
export const START_HEIGHT = 6
/** GAME_DESIGN 7 / plan 2.5: starting money, integer cents ($150). */
export const START_MONEY = 15000
/**
 * GAME_DESIGN 13: one tutorial top-up so a bad day cannot leave the suggested salad line
 * unaffordable. The UI asks for the shortfall only; the command refuses anything above this.
 */
export const TUTORIAL_HELP_CAP = 40000
export const START_TIER: Tier = 'stall'
/** Plan Step 2: pre-placed pass (facing W) and potato pantry (facing E). */
export const PASS_POS = { x: 7, y: 2 } as const
export const PASS_DIR: Dir = 3
export const PANTRY_POS = { x: 0, y: 2 } as const
export const PANTRY_DIR: Dir = 1
export const START_INGREDIENT = 'potato'
/** GAME_DESIGN 5.3: at most this many passes (the pre-placed one plus one bought at the restaurant tier). */
export const PASS_MAX = 2
/** GAME_DESIGN 5.3: pantry emit interval choices in ticks, default 20. */
export const PANTRY_INTERVALS: readonly number[] = [10, 20, 40, 80]
export const PANTRY_DEFAULT_INTERVAL = 20
/** GAME_DESIGN 6.3: reputation is seeded with 10 virtual ratings of 3. */
export const INITIAL_RATING_COUNT = 10
export const INITIAL_RATING_VALUE = 3
/** Plan 2.5: a building placed during service is offline for 30 ticks. */
export const WARMUP_TICKS = 30
/** Plan Step 3 / 2.5: a belt moves a half-tile step every 3 ticks (fast belt: 2). */
export const BELT_STEP_TICKS = 3
export const FAST_BELT_STEP_TICKS = 2
/**
 * GAME_DESIGN 5.3 (pro stations, provisional): a pro fryer, stove or assembler needs PRO_TICKS_NUM / PRO_TICKS_DEN
 * of the base ticks, rounded up (fryer 60 to 40, stove 60 to 40, assembler 30 to 20).
 */
export const PRO_TICKS_NUM = 2
export const PRO_TICKS_DEN = 3
/** Plan 2.5: processors hold at most 2 input items (output 1); the pass shelf holds 4 dishes. */
export const STATION_INPUT_CAP = 2
export const PASS_SHELF_CAP = 4
/**
 * GAME_DESIGN 5.3: when the shelf holds PASS_SHELF_CAP of a dish, a new copy is refused (the belt
 * backs up and the pantries stop buying) unless a different dish waits behind it on the feeding
 * belt, or the oldest copy is at least this old (45 s); then the oldest is thrown away.
 */
export const PASS_DROP_AGE_TICKS = 450
/** Plan 2.5 / GAME_DESIGN 5.3: an assembler takes 30 ticks per dish and holds up to 2 of each input. */
export const ASSEMBLER_TICKS = 30
export const ASSEMBLER_INPUT_CAP = 2
/** Plan 2.5 / GAME_DESIGN 4: a day is 2400 ticks of service (4 min at 1x). Clock shows 11:00 to 22:00. */
export const DAY_TICKS = 2400
/**
 * UI only (no sim rule uses it): the closing-time warning shows in the last 600 ticks (60 s at 1x) of service,
 * and the harness player pauses its pantries at the same point. GAME_DESIGN 4 (overnight cleanup).
 */
export const CLOSING_SOON_TICKS = 600
/** Plan 2.5: phase start ticks within a day (GAME_DESIGN 4). Each phase runs until the next start. */
export const DAY_PHASE_STARTS = [
  { phase: 'open', from: 0 },
  { phase: 'lunchRush', from: 240 },
  { phase: 'quiet', from: 840 },
  { phase: 'dinnerRush', from: 1380 },
  { phase: 'quiet', from: 1980 },
  { phase: 'closing', from: 2280 },
] as const

/**
 * Plan 2.5 / GAME_DESIGN 6.2: mean ticks between arrivals at 3 stars, stall: 100 when quiet, 30 in a rush
 * (about 51 customers a day). Step 18 balance: was 150 / 50 (about 31 a day). With 4 dishes the real
 * demand per dish is only 30 to 45 percent of customers, so 31 a day gave a fries-only stall $25 a
 * day and made the 100-dishes goal take 7+ days.
 */
export const ARRIVAL_GAP_QUIET = 100
export const ARRIVAL_GAP_RUSH = 30
/** Plan 2.5: arrival chance scales with 0.4 + 0.2 x reputation (1 star 0.6, 3 stars 1.0, 5 stars 1.4). */
export const REPUTATION_FACTOR_BASE = 0.4
export const REPUTATION_FACTOR_PER_STAR = 0.2
/** Reputation used when there are no ratings at all (cannot happen from createGame; keeps the maths total). */
export const DEFAULT_REPUTATION = 3
/**
 * Plan 2.5 / GAME_DESIGN 6.2: arrival factor per tier. Restaurant growth slice (2026-11-23): was 1.5,
 * now 2.0, so restaurant cash has a bigger crowd to serve (and somewhere to go: GAME_DESIGN 6.4).
 */
export const TIER_ARRIVAL_FACTOR: Record<Tier, number> = { stall: 1.0, restaurant: 2.0 }
/** Plan 2.5 / GAME_DESIGN 6.2: capacity of waiting orders per tier. */
export const WAITING_CAP: Record<Tier, number> = { stall: 6, restaurant: 10 }
/** Plan 2.5: patience is uniform 300 to 600 ticks from the order. */
export const PATIENCE_MIN = 300
export const PATIENCE_MAX = 600
/** Plan 2.5: each customer likes 2 to 3 dishes (capped by how many dishes exist). */
export const PREFS_MIN = 2
export const PREFS_MAX = 3
/**
 * Plan 2.5 / GAME_DESIGN 6.2: budget = reference price of the first-choice dish x a uniform 100 to 160
 * percent. Step 18 balance: was 90 to 140. With 90 to 140, 41 percent of first-choice customers had a
 * budget under the price / 0.9 and rated the dish at its REFERENCE price -1 (overpriced), and a
 * fries-first customer (budget 270 to 420) could never afford salad (450).
 */
export const BUDGET_PERCENT_MIN = 100
export const BUDGET_PERCENT_MAX = 160

/** Plan 2.5 / GAME_DESIGN 6.3: ratings are integers 1 to 5; a served customer starts at 5. */
export const RATING_MAX = 5
export const RATING_MIN = 1
/** Plan 2.5: wait over 50% of patience -1, over 80% -2 (not added together). */
export const WAIT_LONG_FRACTION = 0.5
export const WAIT_VERY_LONG_FRACTION = 0.8
export const WAIT_LONG_PENALTY = 1
export const WAIT_VERY_LONG_PENALTY = 2
/** Plan 2.5: price over 90% of budget -1; not the first choice -1. */
export const OVERPRICED_FRACTION = 0.9
export const OVERPRICED_PENALTY = 1
export const NOT_FIRST_CHOICE_PENALTY = 1
/** Plan 2.5: patience ran out -> 1; nothing affordable liked, or queue full -> 2. */
export const RATING_GAVE_UP = 1
export const RATING_NO_MATCH = 2
export const RATING_QUEUE_FULL = 2
/** Plan 2.5: reputation is the average of the last 50 ratings. */
export const RATINGS_KEPT = 50
/** Plan Step 12: up to 20 reviews are kept per day (the lowest-rated always, plus a sample). */
export const REVIEWS_PER_DAY = 20

/**
 * GAME_DESIGN 8 (restaurant goal 5, provisional): a dish counts toward goal 5 when it served at least this many
 * customers in one day. Goal 5 wants RESTAURANT_MENU_TARGET (content/goals.ts) such dishes in the same day.
 */
export const GOAL_DISH_SALES = 10

/** Plan 2.5 / GAME_DESIGN 6.1: at most this many dishes on the menu (stall 4, restaurant 6). */
/** Order of the tiers, for "this tier or higher" checks (a dish's `requiresTier`). */
export const TIER_RANK: Record<Tier, number> = { stall: 0, restaurant: 1 }

export const MENU_CAP: Record<Tier, number> = { stall: 4, restaurant: 6 }
/** GAME_DESIGN 6.1 (drinks pack): add-ons (drinks) have their own menu cap, separate from `MENU_CAP`. */
export const DRINK_MENU_CAP = 2
/** GAME_DESIGN 6.1 (garlic bread as a side, 2026-12-07): add-ons that are sides have their own cap, apart from the drinks. */
export const SIDE_MENU_CAP = 1
/** GAME_DESIGN 6.1 (Dessert pack, 2026-12-17): add-ons that are desserts have their own cap, apart from drinks and sides. */
export const DESSERT_MENU_CAP = 1
/** GAME_DESIGN 6.2 (drinks pack): percent of served customers who take an offered drink or side (when the budget allows). */
export const ADDON_PERCENT = 80
/** GAME_DESIGN 6.2 (user decision 2026-12-20): the same for a dessert. Everyone who can afford it takes it. */
export const DESSERT_PERCENT = 100
/** Plan 2.5: a price may be 50% to 300% of the dish's reference price, in 10-cent steps. */
export const PRICE_MIN_PERCENT = 50
export const PRICE_MAX_PERCENT = 300
export const PRICE_STEP = 10

/** Ticks per second at 1x (plan 2.5). Used to show waits in seconds. */
export const TICKS_PER_SECOND = 10

/** Plan 2.5: "Upgrade to restaurant" costs $250 once every stall goal is done. */
export const UPGRADE_COST = 25000

/** GAME_DESIGN 9 (provisional, 2026-11-24): taste weight multiplier for the day's trending dish (restaurant tier only). */
export const TREND_WEIGHT_FACTOR = 2
/** GAME_DESIGN 9: a trend needs at least this many unlocked dishes to choose from. */
export const TREND_MIN_CANDIDATES = 2

/** GAME_DESIGN 9 (provisional, 2026-11-24): a season lasts this many days; the four seasons then repeat. */
export const SEASON_DAYS = 7

/** GAME_DESIGN 9 (provisional, 2026-11-24): a restaurant day is a critic day when a hash of seed and day is 0 modulo this (and the day before was not): about 1 day in 6. */
export const CRITIC_DAY_MODULUS = 5
/** GAME_DESIGN 9: the critic arrives this many ticks after the dinner rush starts at most (hash picks 0 to span - 1). */
export const CRITIC_ARRIVAL_SPAN = 300
/** GAME_DESIGN 9: critic patience in ticks (normal customers 300 to 600): higher standards. */
export const CRITIC_PATIENCE = 240
/** GAME_DESIGN 9: critic budget as a percent of the dish's reference price (a price over 90 percent of it, so 108 percent of reference, costs a star). */
export const CRITIC_BUDGET_PERCENT = 120
/** GAME_DESIGN 6.3: a served critic's rating is stored this many times in the reputation window. */
export const CRITIC_RATING_WEIGHT = 10
/** GAME_DESIGN 6.3: a critic who leaves unserved rates this many stars, counted `CRITIC_LOST_WEIGHT` times. */
export const CRITIC_LOST_STARS = 1
export const CRITIC_LOST_WEIGHT = 3
/** GAME_DESIGN 8.1 (chain stage, provisional, 2026-11-24): at most this many branches. */
export const BRANCH_MAX = 3
/** GAME_DESIGN 8.1 (chain goal): the goal "Open N branches" asks for this many, whatever the prestige tier's limit (8.2). */
export const CHAIN_GOAL_BRANCHES = 3
/** GAME_DESIGN 8.1: opening fee in cents on top of the blueprint value, for branch 1 to 4 ($1,000, $2,000, $3,000, then $2,000 for the 4th, which needs prestige tier 2, 8.2). */
export const BRANCH_OPEN_FEES: readonly number[] = [100000, 200000, 300000, 200000]
/** GAME_DESIGN 8.1: a refit costs this many cents ($250) plus any increase in blueprint value. */
export const BRANCH_REFIT_FEE = 25000
/** GAME_DESIGN 8.1 (provisional, 2027-01-01): a retest (the test day again, same kitchen) costs this many cents ($50). */
export const BRANCH_RETEST_FEE = 5000
/** GAME_DESIGN 8.1 (user decision 2026-11-25): closing a branch refunds this percent of its blueprint value. */
export const BRANCH_CLOSE_REFUND_PERCENT = 50
/** GAME_DESIGN 8.1: a branch's nightly profit is the stored expectation x 90 to 110 percent. */
export const BRANCH_NOISE_PERCENT = 10

/** GAME_DESIGN 8.1: a branch manager's wage per night (cents). No hiring fee. */
export const MANAGER_WAGE = 2000
/** GAME_DESIGN 8.1: cents to apply a local menu (it reruns the test day). */
export const BRANCH_MENU_FEE = 5000
/** GAME_DESIGN 8.1: the price levels of a local menu, percent of the blueprint prices. */
export const BRANCH_MENU_PRICE_PERCENTS: readonly BranchPricePercent[] = [90, 100, 110]
/** Critic customer ids start here so they never equal a normal customer id (those are the arrival tick). */
export const CRITIC_ID_OFFSET = 1_000_000_000

/** GAME_DESIGN 8.2 (franchise, provisional, 2026-11-24): franchise points. Chain built is worth this many. */
export const FRANCHISE_CHAIN_POINTS = 10
/** GAME_DESIGN 8.2: 1 point per this many cents of (totals.profit + chainProfit) ($1,000), capped. */
export const FRANCHISE_EARNINGS_STEP = 100000
export const FRANCHISE_EARNINGS_CAP = 25
/** GAME_DESIGN 8.2: speed points = max(0, FRANCHISE_SPEED_DAYS - totals.days), capped. */
export const FRANCHISE_SPEED_DAYS = 40
export const FRANCHISE_SPEED_CAP = 10
/** GAME_DESIGN 8.2: points per full star of reputation above FRANCHISE_REP_BASE. */
export const FRANCHISE_REP_BASE = 3
export const FRANCHISE_REP_POINTS = 2
/** GAME_DESIGN 8.2: how many finished runs the meta history keeps. */
export const FRANCHISE_HISTORY_MAX = 100
/** GAME_DESIGN 8.2: how many stall kitchens the blueprint library holds. */
export const LIBRARY_SLOTS = 3
/** GAME_DESIGN 8.2 (house rules, provisional, 2026-12-01): at most this many rule perks are on in a run. */
export const RULE_SLOTS = 2
/** GAME_DESIGN 8.2, Cold room: extra shelf life of spoiling items (and extra pass drop age) per level, as a percent of the base. */
export const RULE_COLD_ROOM_PERCENT = 50
/** GAME_DESIGN 8.2, Fixed-price supplier: every ingredient costs this percent of its base cost, in all seasons. */
export const RULE_SUPPLIER_PERCENT = 90
/** GAME_DESIGN 8.2, Trendsetter: extra money on each sale of the day's trend dish, as a percent of its menu price. */
export const RULE_TREND_BONUS_PERCENT = 20
/** GAME_DESIGN 8.2, Press pass: critic patience in ticks (instead of CRITIC_PATIENCE). */
export const RULE_CRITIC_PATIENCE = 360
/** GAME_DESIGN 8.2, Press pass: when a served critic leaves at least `RULE_WRITEUP_MIN_STARS` stars, every sale the next day pays this percent extra (provisional, 2026-12-03; arrivals were tried first, but a kitchen at capacity cannot serve more customers). */
export const RULE_WRITEUP_PERCENT = 30
/** GAME_DESIGN 8.2, Press pass: stars a served critic must give for a write-up. */
export const RULE_WRITEUP_MIN_STARS = 4
/** GAME_DESIGN 8.2, Press pass: how many times a served critic's rating counts (instead of CRITIC_RATING_WEIGHT). */
export const RULE_CRITIC_WEIGHT = 15
/** GAME_DESIGN 8.2: run 1 keeps this seed; run N uses `${seed}-runN`. */
export const FRANCHISE_BASE_SEED = 'kitchen-line'

// Catering orders (GAME_DESIGN 6.5, provisional, 2026-12-06).
/** GAME_DESIGN 6.5: a restaurant day has a catering offer when a hash of seed and day is 0 modulo this (about 1 day in 3). */
export const CATERING_DAY_MODULUS = 3
/** GAME_DESIGN 6.5: the amount of an offer is a hash pick from CATERING_QTY_MIN to CATERING_QTY_MAX copies. */
export const CATERING_QTY_MIN = 6
export const CATERING_QTY_MAX = 12
/** GAME_DESIGN 6.5: the order is due at this day tick (1380, the start of the dinner rush, clock 17:00). */
export const CATERING_DUE_TICK = 1380
/** GAME_DESIGN 6.5: each delivered copy pays this percent of the dish's reference price (not the menu price). */
export const CATERING_PAY_PERCENT = 100
/** GAME_DESIGN 6.5: a completed order pays this percent of amount x reference price on top, once. */
export const CATERING_BONUS_PERCENT = 100
/** GAME_DESIGN 6.5 / 6.3: a missed order counts as this many stars, CATERING_MISSED_WEIGHT times in the reputation window. */
export const CATERING_MISSED_STARS = 1
export const CATERING_MISSED_WEIGHT = 3
/** GAME_DESIGN 6.5: a catering day with at least two candidate dishes offers a two-dish order when a hash of seed and day is 0 modulo this. */
export const CATERING_PAIR_MODULUS = 2
/** GAME_DESIGN 6.5: each line of a two-dish order is a hash pick from CATERING_PAIR_QTY_MIN to CATERING_PAIR_QTY_MAX copies. */
export const CATERING_PAIR_QTY_MIN = 4
export const CATERING_PAIR_QTY_MAX = 8

/** GAME_DESIGN 4 (While you are away, provisional): real hours of one away shift. */
export const AWAY_SHIFT_HOURS = 2
/** GAME_DESIGN 4: at most this many shifts are paid for one absence. */
export const AWAY_SHIFT_CAP = 4
/** GAME_DESIGN 4: one shift pays this percent of the last finished day's profit (flagship plus open branches). */
export const AWAY_PERCENT = 15

/** Finished days kept for the history chart (GAME_DESIGN section 10, day history). */
export const HISTORY_DAYS = 30

// Dining room and waiters (GAME_DESIGN 6.7, provisional, 2026-12-28).
/** GAME_DESIGN 6.7: at most this many waiters. */
export const WAITER_MAX = 3
/** GAME_DESIGN 6.7: cents a waiter costs each night. */
export const WAITER_WAGE = 1500
/** GAME_DESIGN 6.7: reachable tables one waiter serves. */
export const TABLES_PER_WAITER = 4
/** GAME_DESIGN 6.7: tip percent per served table, and per served cosy table (touching a plant). */
export const TIP_PER_TABLE = 1
export const TIP_PER_COSY_TABLE = 2
/** GAME_DESIGN 6.7: a customer tips only when they rate at least this many stars. */
export const TIP_MIN_STARS = 4
/** GAME_DESIGN 6.7: this many served tables add 1 waiting place, at most DINING_PLACES_MAX in total. */
export const TABLES_PER_PLACE = 2
export const DINING_PLACES_MAX = 6

// Regulars (GAME_DESIGN 6.8, provisional, 2027-01-02). Restaurant tier only.
/** GAME_DESIGN 6.8: regulars at most; never two for the same dish. */
export const REGULAR_MAX = 5
/** GAME_DESIGN 6.8: 5-star plates of one dish in one day that win its regular. */
export const REGULAR_JOIN_FIVE_STARS = 8
/** GAME_DESIGN 6.8: hearts of a new regular, and the most one can hold. */
export const REGULAR_START_HEARTS = 2
export const REGULAR_MAX_HEARTS = 5
/** GAME_DESIGN 6.8: a happy visit tips this many cents per heart held before the visit. */
export const REGULAR_TIP_PER_HEART = 100
/** GAME_DESIGN 6.8: stars for a happy visit. */
export const REGULAR_HAPPY_STARS = 4
/** GAME_DESIGN 6.8: a regular's patience in ticks (the lowest normal one), scaled like other customers'. */
export const REGULAR_PATIENCE = 300
/** GAME_DESIGN 6.8: a regular's budget as a percent of the reference price, before upgrades. */
export const REGULAR_BUDGET_PERCENT = 130
/** GAME_DESIGN 6.8: the arrival tick is ARRIVE_FROM plus a hash pick below ARRIVE_SPAN, so visits end before closing. */
export const REGULAR_ARRIVE_FROM = 240
export const REGULAR_ARRIVE_SPAN = 1500
/** GAME_DESIGN 6.8: a regular's customer id is this plus the regular id. */
export const REGULAR_ID_OFFSET = 2_000_000_000
/** GAME_DESIGN 6.8: regulars needed for a day to count toward the happy streak. */
export const REGULAR_STREAK_MIN = 3
