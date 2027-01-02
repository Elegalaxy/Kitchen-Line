// Journey simulation output (harness only): runs the scripted player (player.ts) over many
// seeds and formats one table row per seed, the median/min/max over seeds, the playtime
// at 1x and 4x, and a per-day table for one example seed. Pure: no console, clock or process.
// A day is DAY_TICKS ticks of service (2400 ticks = 240 s at 1x, 60 s at 4x); build time
// between days is not simulated, so the playtime is a lower bound.

import { DAY_TICKS, TICKS_PER_SECOND } from '../sim/constants.ts'
import type { Defs } from '../sim/types.ts'
import { formatMoney } from './run.ts'
import { runJourney } from './player.ts'
import type { JourneyResult, PlayerOptions } from './player.ts'

export type JourneyOptions = PlayerOptions & { seeds: number; seedPrefix?: string }

export function journeySeedName(prefix: string, i: number): string {
  return `${prefix}-${i}`
}

export function runJourneySet(defs: Defs, opts: JourneyOptions): JourneyResult[] {
  const prefix = opts.seedPrefix ?? 'journey'
  const results: JourneyResult[] = []
  for (let i = 1; i <= opts.seeds; i += 1) results.push(runJourney(defs, journeySeedName(prefix, i), opts))
  return results
}

/** The goal columns, in the order they are shown. */
const GOAL_COLUMNS: { id: string; head: string }[] = [
  { id: 'first-dish', head: 'dish1' },
  { id: 'serve-100', head: 'srv100' },
  { id: 'rating-4', head: 'rate4' },
  { id: 'profit-300', head: 'prof300' },
  { id: 'menu-5', head: 'menu5' },
  { id: 'great-day', head: 'goal6' },
  { id: 'restaurant-profit', head: 'goal7' },
]

export type Stat = { median: number; min: number; max: number; n: number }

/** Median (lower middle for an even count), min and max of the non-null values; null when there are none. */
export function stat(values: (number | null)[]): Stat | null {
  const v = values.filter((x): x is number => x !== null).sort((a, b) => a - b)
  if (v.length === 0) return null
  return { median: v[Math.floor((v.length - 1) / 2)], min: v[0], max: v[v.length - 1], n: v.length }
}

const pad = (s: string, n: number): string => s.padStart(n)
const cell = (v: number | null, n = 8): string => pad(v === null ? '-' : String(v), n)
const statCell = (s: Stat | null, pick: 'median' | 'min' | 'max'): string => cell(s === null ? null : s[pick])

function valuesOf(r: JourneyResult, chain: boolean): (number | null)[] {
  const base = [...GOAL_COLUMNS.map((c) => r.goalDay[c.id] ?? null), r.upgradeDay, r.wonDay]
  return chain ? [...base, ...r.branchDay, r.chainDay] : base
}

const median = (v: number[]): number => [...v].sort((a, b) => a - b)[Math.floor((v.length - 1) / 2)]

/**
 * Restaurant-tier day measures used to judge a rule change (catering plan): mean reputation at the end of the day and mean
 * items spoiled in service (not counting what is left at close) per day. Null without restaurant days.
 */
export function restaurantMetrics(results: JourneyResult[]): { days: number; meanRep: number; wasteInService: number } | null {
  const days = results.flatMap((r) => r.days).filter((d) => d.tier === 'restaurant')
  if (days.length === 0) return null
  const meanRep = days.reduce((sum, d) => sum + d.rep, 0) / days.length
  const wasteInService = days.reduce((sum, d) => sum + d.wasteSpoiled - d.wasteOvernight, 0) / days.length
  return { days: days.length, meanRep, wasteInService }
}

/** Per-seed table, the aggregate rows and the playtime lines. */
export function formatJourneyTable(results: JourneyResult[]): string[] {
  const chain = results.some((r) => r.chain)
  const heads = [...GOAL_COLUMNS.map((c) => c.head), 'upgrade', 'END', ...(chain ? ['br1', 'br2', 'br3', 'CHAIN'] : [])]
  const lines: string[] = []
  lines.push(`${'seed'.padEnd(12)}${heads.map((h) => pad(h, 8)).join('')}${pad('money', 12)}${pad('issues', 8)}`)
  for (const r of results) {
    lines.push(
      `${r.seed.padEnd(12)}${valuesOf(r, chain).map((v) => cell(v)).join('')}${pad(formatMoney(r.finalMoney), 12)}${pad(String(r.failures.length), 8)}`,
    )
  }
  const cols = heads.map((_, i) => stat(results.map((r) => valuesOf(r, chain)[i])))
  for (const pick of ['median', 'min', 'max'] as const) {
    lines.push(`${pick.padEnd(12)}${cols.map((s) => statCell(s, pick)).join('')}`)
  }
  const upgradeCol = results.map((r) => r.upgradeDay)
  const after = (label: string, pick: (r: JourneyResult) => number | null): void => {
    const st = stat(results.map((r, i) => (pick(r) === null || upgradeCol[i] === null ? null : (pick(r) as number) - (upgradeCol[i] as number))))
    if (st !== null) lines.push(`${label}: median ${st.median}, min ${st.min}, max ${st.max} (${st.n} seeds)`)
  }
  after('days from the upgrade to goal 5 (5 dishes)', (r) => r.goalDay['menu-5'] ?? null)
  after('days from the upgrade to goal 6 ($300 day)', (r) => r.goalDay['great-day'] ?? null)
  after('days from the upgrade to goal 7 (restaurant profit)', (r) => r.goalDay['restaurant-profit'] ?? null)
  after('days from the upgrade to the end screen', (r) => r.wonDay)
  const proDay = stat(results.map((r) => r.proFryerDay))
  if (proDay !== null) {
    lines.push(`pro fryer bought on day: median ${proDay.median}, min ${proDay.min}, max ${proDay.max} (${proDay.n} of ${results.length} seeds)`)
  }
  const spent = stat(results.map((r) => (r.upgradeDay === null ? null : Math.round(r.restaurantSpent / 100))))
  if (spent !== null) {
    lines.push(`cash spent at the restaurant tier (grids, lines, passes, upgrades): median $${spent.median}, min $${spent.min}, max $${spent.max} (${spent.n} seeds)`)
  }
  const allDays = results.flatMap((r) => r.days)
  // Away pay (GAME_DESIGN 4): only printed with `--away`, so other runs print what they always did.
  const aways = allDays.filter((d) => d.away > 0)
  if (aways.length > 0) {
    lines.push(`away pay: ${aways.length} absences, ${formatMoney(aways.reduce((sum, d) => sum + d.away, 0))} in total`)
  }
  const lossDays = allDays.filter((d) => d.profit < 0).length
  lines.push(`days with a loss: ${lossDays} of ${allDays.length}`)
  // Customers lost per restaurant day (patience / no match / queue full); the same three counts the day summary reports.
  const restaurantDays = allDays.filter((d) => d.tier === 'restaurant')
  if (restaurantDays.length > 0) {
    const perDay = (pick: (d: (typeof allDays)[number]) => number): string => (restaurantDays.reduce((sum, d) => sum + pick(d), 0) / restaurantDays.length).toFixed(1)
    lines.push(`customers lost a restaurant day: ${perDay((d) => d.lostPatience)} patience, ${perDay((d) => d.lostNoMatch)} no match, ${perDay((d) => d.lostFull)} queue full (${restaurantDays.length} days)`)
    lines.push(`rent a restaurant day (mean): ${formatMoney(Math.round(restaurantDays.reduce((sum, d) => sum + d.rent, 0) / restaurantDays.length))}`)
  }
  // Dining room (GAME_DESIGN 6.7): only printed when waiters worked, so runs without it print what they always did.
  const dining = restaurantDays.filter((d) => d.wages > 0)
  if (dining.length > 0) {
    const mean = (cents: number): string => formatMoney(Math.round(cents / dining.length))
    const tips = dining.reduce((sum, d) => sum + d.tips, 0)
    const wages = dining.reduce((sum, d) => sum + d.wages, 0)
    const sales = dining.reduce((sum, d) => sum + d.sales, 0)
    lines.push(
      `dining room: ${dining.length} of ${restaurantDays.length} restaurant days had waiters; a day with waiters (mean): tips ${mean(tips)}, wages ${mean(wages)}, ` +
        `net ${mean(tips - wages)}; tips ${sales === 0 ? '-' : ((tips * 100) / sales).toFixed(1)}% of flagship sales`,
    )
  }
  // Regulars (GAME_DESIGN 6.8): only printed when there was one, so stall-only runs print what they always did.
  const regularDays = restaurantDays.flatMap((d) => (d.regulars === null ? [] : [d.regulars]))
  if (regularDays.length > 0) {
    const total = (key: 'served' | 'lost' | 'home' | 'joined' | 'left' | 'tips'): number => regularDays.reduce((sum, x) => sum + x[key], 0)
    const sales = restaurantDays.reduce((sum, d) => sum + d.sales, 0)
    const goal = (id: string): string => {
      const st = stat(results.map((r) => (r.upgradeDay === null || (r.goalDay[id] ?? null) === null ? null : (r.goalDay[id] as number) - r.upgradeDay)))
      return st === null ? `${id} in 0 of ${results.length} seeds` : `${id} in ${st.n} of ${results.length} seeds, ${st.median} days after the upgrade (max ${st.max})`
    }
    lines.push(
      `regulars: tips ${formatMoney(Math.round(total('tips') / restaurantDays.length))} a restaurant day (${sales === 0 ? '-' : ((total('tips') * 100) / sales).toFixed(1)}% of sales); ` +
        `visits ${total('served')} served, ${total('lost')} lost, ${total('home')} stayed home; ${total('joined')} joined, ${total('left')} left; ` +
        `mean reputation ${(restaurantDays.reduce((sum, d) => sum + d.rep, 0) / restaurantDays.length).toFixed(2)}; ` +
        ['regulars-3', 'regulars-streak', 'regulars-hearts'].map(goal).join('; '),
    )
  }
  const pumpkinDays = allDays.flatMap((d) => (d.pumpkinServed === null ? [] : [d.pumpkinServed]))
  if (pumpkinDays.length > 0) {
    const seeds = results.filter((r) => r.days.some((d) => d.pumpkinServed !== null)).length
    lines.push(`pumpkin soup on the menu: ${pumpkinDays.length} days in ${seeds} of ${results.length} seeds, sold a day median ${median(pumpkinDays)}, min ${Math.min(...pumpkinDays)}, max ${Math.max(...pumpkinDays)}`)
  }
  // Pizza (oven plan): only printed when pizza was on the menu, so runs without it print what they always did.
  const pizzaDays = allDays.flatMap((d) => (d.pizza === null ? [] : [d.pizza]))
  if (pizzaDays.length > 0) {
    const seeds = results.filter((r) => r.days.some((d) => d.pizza !== null)).length
    const restaurant = allDays.filter((d) => d.tier === 'restaurant')
    const revenue = pizzaDays.reduce((sum, p) => sum + p.sales, 0)
    const sales = restaurant.reduce((sum, d) => sum + d.sales, 0)
    const sold = pizzaDays.map((p) => p.served)
    lines.push(
      `pizza on the menu: ${pizzaDays.length} days in ${seeds} of ${results.length} seeds, pizzas a day median ${median(sold)}, min ${Math.min(...sold)}, max ${Math.max(...sold)}; ` +
        `${formatMoney(revenue)} of ${formatMoney(sales)} restaurant sales (${sales === 0 ? '-' : ((revenue * 100) / sales).toFixed(1)}%)`,
    )
  }
  // Pasta (pasta plan): only printed when pasta was on the menu.
  const pastaDays = allDays.flatMap((d) => (d.pasta === null ? [] : [d.pasta]))
  if (pastaDays.length > 0) {
    const seeds = results.filter((r) => r.days.some((d) => d.pasta !== null)).length
    const restaurant = allDays.filter((d) => d.tier === 'restaurant')
    const revenue = pastaDays.reduce((sum, p) => sum + p.sales, 0)
    const sales = restaurant.reduce((sum, d) => sum + d.sales, 0)
    const sold = (key: 'spaghetti' | 'macAndCheese'): string => {
      const v = pastaDays.map((p) => p[key]).filter((n) => n > 0)
      return v.length === 0 ? 'never sold' : `${v.length} days, a day median ${median(v)}, max ${Math.max(...v)}`
    }
    lines.push(
      `pasta on the menu: ${pastaDays.length} days in ${seeds} of ${results.length} seeds; spaghetti ${sold('spaghetti')}; mac and cheese ${sold('macAndCheese')}; ` +
        `${formatMoney(revenue)} of ${formatMoney(sales)} restaurant sales (${sales === 0 ? '-' : ((revenue * 100) / sales).toFixed(1)}%)`,
    )
  }
  // Sushi (sushi plan): only printed when sushi was on the menu.
  const sushiDays = allDays.flatMap((d) => (d.sushi === null ? [] : [d.sushi]))
  if (sushiDays.length > 0) {
    const seeds = results.filter((r) => r.days.some((d) => d.sushi !== null)).length
    const restaurant = allDays.filter((d) => d.tier === 'restaurant')
    const revenue = sushiDays.reduce((sum, x) => sum + x.sales, 0)
    const sales = restaurant.reduce((sum, d) => sum + d.sales, 0)
    const sold = (key: 'fishSushi' | 'cucumberRoll'): string => {
      const v = sushiDays.map((x) => x[key]).filter((n) => n > 0)
      return v.length === 0 ? 'never sold' : `${v.length} days, a day median ${median(v)}, max ${Math.max(...v)}`
    }
    const perDay = (key: 'spoiled' | 'spoiledOnPass' | 'leftAtClose' | 'ingredients'): string => (sushiDays.reduce((sum, x) => sum + x[key], 0) / sushiDays.length).toFixed(1)
    lines.push(
      `sushi on the menu: ${sushiDays.length} days in ${seeds} of ${results.length} seeds; fish sushi ${sold('fishSushi')}; cucumber roll ${sold('cucumberRoll')}; ` +
        `${formatMoney(revenue)} of ${formatMoney(sales)} restaurant sales (${sales === 0 ? '-' : ((revenue * 100) / sales).toFixed(1)}%)`,
    )
    lines.push(
      `sushi spoiled a day: ${perDay('spoiled')} dishes in service (${perDay('spoiledOnPass')} on the pass shelf), ${perDay('leftAtClose')} left at close, ` +
        `${perDay('ingredients')} fish and cucumber pieces`,
    )
  }
  // Dessert (dessert plan): only printed when a dessert was on the menu, so runs without it print what they always did.
  const dessertDays = allDays.flatMap((d) => (d.dessert === null ? [] : [d.dessert]))
  if (dessertDays.length > 0) {
    const seeds = results.filter((r) => r.days.some((d) => d.dessert !== null)).length
    const restaurant = allDays.filter((d) => d.tier === 'restaurant')
    const revenue = dessertDays.reduce((sum, x) => sum + x.revenue, 0)
    const sales = restaurant.reduce((sum, d) => sum + d.sales, 0)
    const sold = dessertDays.map((x) => x.sold)
    const melted = dessertDays.reduce((sum, x) => sum + x.melted, 0)
    const closed = dessertDays.reduce((sum, x) => sum + x.leftAtClose, 0)
    lines.push(
      `desserts on the menu: ${dessertDays.length} days in ${seeds} of ${results.length} seeds, sold a day median ${median(sold)}, min ${Math.min(...sold)}, max ${Math.max(...sold)}; ` +
        `${formatMoney(revenue)} of ${formatMoney(sales)} restaurant sales (${sales === 0 ? '-' : ((revenue * 100) / sales).toFixed(1)}%); ` +
        `melted in service ${(melted / dessertDays.length).toFixed(1)} a day, binned at close ${(closed / dessertDays.length).toFixed(1)} a day`,
    )
  }
  const drinkDays = allDays.filter((d) => d.tier === 'restaurant' && d.addOnsSold > 0)
  if (drinkDays.length > 0) {
    const seeds = results.filter((r) => r.days.some((d) => d.addOnsSold > 0)).length
    const restaurant = allDays.filter((d) => d.tier === 'restaurant')
    const revenue = drinkDays.reduce((sum, d) => sum + d.addOnRevenue, 0)
    const sales = restaurant.reduce((sum, d) => sum + d.sales, 0)
    const sold = drinkDays.map((d) => d.addOnsSold)
    lines.push(
      `add-ons sold (drinks, sides, desserts): ${drinkDays.length} days in ${seeds} of ${results.length} seeds, a day median ${median(sold)}, min ${Math.min(...sold)}, max ${Math.max(...sold)}; ` +
        `${formatMoney(revenue)} of ${formatMoney(sales)} restaurant sales (${((revenue * 100) / sales).toFixed(1)}%)`,
    )
  }
  // Catering (GAME_DESIGN 6.5): only printed when the player accepted offers, so runs without catering print what they always did.
  const offered = allDays.filter((d) => d.cateringOffered)
  const declined = allDays.filter((d) => d.cateringDeclined).length
  if (offered.length > 0 || declined > 0) {
    const orders = allDays.flatMap((d) => (d.catering === null ? [] : [d.catering]))
    const done = orders.filter((o) => o.done).length
    const restaurant = allDays.filter((d) => d.tier === 'restaurant')
    const money = orders.reduce((sum, o) => sum + o.revenue, 0)
    const sales = restaurant.reduce((sum, d) => sum + d.sales, 0)
    const copies = orders.reduce((sum, o) => sum + o.delivered + (o.second?.delivered ?? 0), 0)
    const asked = orders.reduce((sum, o) => sum + o.qty + (o.second?.qty ?? 0), 0)
    const pairs = orders.filter((o) => o.second !== undefined)
    const pairDone = pairs.filter((o) => o.done).length
    const seeds = results.filter((r) => r.days.some((d) => d.cateringOffered)).length
    lines.push(
      `catering: ${offered.length} offers accepted${declined === 0 ? '' : ` (${declined} declined)`} on ${restaurant.length} restaurant days in ${seeds} of ${results.length} seeds; done ${done}, missed ${orders.length - done} (completion ${orders.length === 0 ? '-' : Math.round((done * 100) / orders.length)}%); ` +
        `two-dish orders ${pairs.length} (done ${pairDone}, completion ${pairs.length === 0 ? '-' : Math.round((pairDone * 100) / pairs.length)}%); ` +
        `copies delivered ${copies} of ${asked}; catering money ${formatMoney(money)} of ${formatMoney(sales)} restaurant sales (${sales === 0 ? '-' : ((money * 100) / sales).toFixed(1)}%)`,
    )
    const m = restaurantMetrics(results)
    if (m !== null) lines.push(`restaurant days: mean reputation ${m.meanRep.toFixed(2)}, spoiled in service a day (mean) ${m.wasteInService.toFixed(1)}`)
  }
  const trendSales = allDays.flatMap((d) => (d.trend === 'riceBowl' || d.trend === 'sandwich' ? [d.trendServed] : []))
  if (trendSales.length > 0) lines.push(`rice bowl and sandwich trend days: ${trendSales.length}, trend dish sold median ${median(trendSales)}`)
  const criticDays = allDays.filter((d) => d.critic !== null)
  const criticLost = criticDays.filter((d) => d.critic?.served === false).length
  const seedsHit = results.filter((r) => r.days.some((d) => d.critic !== null && d.rep < 3)).length
  const seedsWithCritic = results.filter((r) => r.days.some((d) => d.critic !== null)).length
  const swing = criticDays.map((d) => d.rep - d.repAtStart).sort((a, b) => a - b)
  lines.push(
    `critic days: ${criticDays.length} in ${seedsWithCritic} of ${results.length} seeds (served ${criticDays.length - criticLost}, lost ${criticLost}); ` +
      `seeds with reputation below 3 at the end of a critic day: ${seedsHit}` +
      (swing.length === 0 ? '' : `; reputation change on a critic day: median ${swing[Math.floor((swing.length - 1) / 2)].toFixed(2)}, min ${swing[0].toFixed(2)}, max ${swing[swing.length - 1].toFixed(2)}`),
  )
  const reached = cols[GOAL_COLUMNS.length + 1]
  const dnf = results.filter((r) => r.wonDay === null).length
  lines.push(`reached the end screen: ${results.length - dnf}/${results.length} seeds`)
  if (reached !== null) {
    const secPerDay = DAY_TICKS / TICKS_PER_SECOND
    const mins = (days: number, speed: number): string => ((days * secPerDay) / speed / 60).toFixed(0)
    lines.push(
      `service time to the end screen (median ${reached.median} days, max ${reached.max}): ` +
        `1x ${mins(reached.median, 1)} min (max ${mins(reached.max, 1)}), 4x ${mins(reached.median, 4)} min (max ${mins(reached.max, 4)}); build time between days not included`,
    )
  }
  if (chain) lines.push(...formatChainLines(results))
  return lines
}

/** The chain stage lines: day, service time, branch nets and spending. */
function formatChainLines(results: JourneyResult[]): string[] {
  const lines: string[] = []
  const secPerDay = DAY_TICKS / TICKS_PER_SECOND
  const mins = (days: number, speed: number): string => ((days * secPerDay) / speed / 60).toFixed(0)
  const done = results.filter((r) => r.chainDay !== null)
  lines.push(`reached the chain end screen: ${done.length}/${results.length} seeds`)
  const chainSt = stat(results.map((r) => r.chainDay))
  if (chainSt !== null) {
    lines.push(
      `service time to the chain end screen (median ${chainSt.median} days, max ${chainSt.max}): ` +
        `1x ${mins(chainSt.median, 1)} min (max ${mins(chainSt.max, 1)}), 4x ${mins(chainSt.median, 4)} min (max ${mins(chainSt.max, 4)}); build time between days not included`,
    )
  }
  const gap = stat(results.map((r) => (r.chainDay === null || r.wonDay === null ? null : r.chainDay - r.wonDay)))
  if (gap !== null) lines.push(`days from the restaurant end screen to CHAIN: median ${gap.median}, min ${gap.min}, max ${gap.max} (${gap.n} seeds)`)
  const nets = results.flatMap((r) => r.days.flatMap((d) => d.branchNets))
  if (nets.length > 0) {
    lines.push(`branch net per night: median ${formatMoney(median(nets))}, min ${formatMoney(Math.min(...nets))}, max ${formatMoney(Math.max(...nets))} (${nets.length} branch nights)`)
  }
  const spent = stat(results.map((r) => (r.branchDay[0] === null ? null : Math.round(r.branchSpent / 100))))
  if (spent !== null) lines.push(`cash spent on branches (open and refit): median $${spent.median}, min $${spent.min}, max $${spent.max} (${spent.n} seeds)`)
  const chainDays = results.flatMap((r) => (r.chain ? r.days.filter((d) => r.wonDay !== null && d.day > r.wonDay) : []))
  lines.push(`flagship days with a loss after the restaurant end screen: ${chainDays.filter((d) => d.profit < 0).length} of ${chainDays.length}`)
  const negative = results.filter((r) => r.failures.some((f) => f.includes('money is negative'))).length
  lines.push(`seeds where money went negative: ${negative}`)
  return lines
}

/** One line per day for one seed: the pace, as the player would see it. */
export function formatJourneyDays(r: JourneyResult): string[] {
  const lines = [`example ${r.seed}: per day`]
  for (const d of r.days) {
    lines.push(
      `  day ${String(d.day).padStart(2)} ${d.tier.padEnd(10)} money=${pad(formatMoney(d.moneyStart), 9)} menu=${d.menuSize} ` +
        `cust=${pad(String(d.customers), 3)} served=${pad(String(d.servedPct), 3)}% profit=${pad(formatMoney(d.profit), 8)} ` +
        `stars=${d.rep.toFixed(2)} lost=${d.lostPatience}/${d.lostNoMatch}/${d.lostFull} fries=${d.friesMade}/${d.friesServed} ${d.season === null ? '' : `season=${d.season} `}${d.trend === null ? '' : `trend=${d.trend}:${d.trendServed} `}${d.addOnsSold === 0 ? '' : `drinks=${d.addOnsSold}/${formatMoney(d.addOnRevenue)} `}${d.wages === 0 && d.tips === 0 ? '' : `tips=${formatMoney(d.tips)} wages=${formatMoney(d.wages)} net=${formatMoney(d.tips - d.wages)} `}${d.catering === null ? '' : `catering=${d.catering.delivered}/${d.catering.qty}${d.catering.second === undefined ? '' : `+${d.catering.second.delivered}/${d.catering.second.qty}`}:${d.catering.done ? 'done' : 'missed'}/${formatMoney(d.catering.revenue)} `}${d.critic === null ? '' : `critic=${d.critic.stars}*${d.critic.served ? 'served' : 'lost'} `}${d.branchNets.length === 0 ? '' : `branches=${d.branchNets.map((n) => formatMoney(n)).join('/')} `}${d.bought.join(',')}`,
    )
  }
  return lines
}

/** Distinct failure messages over all seeds (day numbers stripped), most common first, to spot patterns. */
export function formatFailures(results: JourneyResult[]): string[] {
  const counts = new Map<string, number>()
  for (const r of results) {
    for (const f of r.failures) {
      const key = f.replace(/^day \d+: /, '')
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([f, n]) => `  ${n}x ${f}`)
}

/**
 * Fryer load per tier: mean fries finished a day (one fryer makes at most DAY_TICKS / 60 = 40), mean
 * fries customers who gave up a day, and the share of days with 2 or more of them. Days from the day a
 * second fryer is built are left out, so the numbers describe the single fryer. A last line covers the days
 * from the second fryer on (restaurant tier), which should have almost no fries customers giving up.
 */
export function formatFryerLoad(results: JourneyResult[]): string[] {
  const lines: string[] = []
  for (const tier of ['stall', 'restaurant'] as const) {
    let days = 0
    let made = 0
    let gaveUp = 0
    let bad = 0
    for (const r of results) {
      const second = r.days.findIndex((d) => d.bought.includes('fries2'))
      for (const [i, d] of r.days.entries()) {
        if (d.tier !== tier || (second >= 0 && i >= second)) continue
        days += 1
        made += d.friesMade
        gaveUp += d.friesPatience
        if (d.friesPatience >= 2) bad += 1
      }
    }
    if (days === 0) continue
    lines.push(
      `single fryer, ${tier} tier (${days} days): ${(made / days).toFixed(1)} fries made a day (cap 40), ` +
        `${(gaveUp / days).toFixed(2)} fries customers gave up a day, ${Math.round((bad * 100) / days)}% of days with 2 or more`,
    )
  }
  let after = 0
  let afterGaveUp = 0
  let afterBad = 0
  for (const r of results) {
    const second = r.days.findIndex((d) => d.bought.includes('fries2'))
    if (second < 0) continue
    for (const d of r.days.slice(second)) {
      after += 1
      afterGaveUp += d.friesPatience
      if (d.friesPatience >= 2) afterBad += 1
    }
  }
  if (after > 0) {
    lines.push(
      `second fryer, from the day it is built (${after} days): ${(afterGaveUp / after).toFixed(2)} fries customers gave up a day, ` +
        `${Math.round((afterBad * 100) / after)}% of days with 2 or more`,
    )
  }
  return lines
}
