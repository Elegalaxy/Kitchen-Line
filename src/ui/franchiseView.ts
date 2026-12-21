// View helper for the Franchise modal and the "Chain built" preview (GAME_DESIGN 8.2): the points
// breakdown, the perk cards with their next cost and effect, the balance after the picks, and what is
// kept, and the blueprint library (which slot takes this run's kitchen, which saved kitchen starts the next
// run), and the house rules (the same cards for the rule perks, which of them are on in the next run and
// the slots used). `picks` is the list of perk ids chosen in the modal (one id per level, in order); nothing is
// bought or saved until the player confirms (session.franchiseOut). Pure and unit-tested.

import { BRANCH_OPEN_FEES } from '../sim/constants.ts'
import { activeRulesOf, buyPerk, canFranchise, franchisePoints, kitFits, latestSlot, libraryOf, perkCost, recordFranchise, starterKitSummary } from '../sim/franchise.ts'
import { branchMaxOf, choosePlayTier, playTierOf, prestigeOf, rankUp, ruleSlotsOf, tierDef } from '../sim/prestige.ts'
import { isRulePerk } from '../sim/rules.ts'
import type { Blueprint, Defs, GameState, LibraryEntry, MetaState, PerkDef } from '../sim/types.ts'
import { formatMoney } from './format.ts'
import { ruleText } from './ruleView.ts'

export type PointsRow = { id: string; label: string; text: string }

export type PerkCardView = {
  id: string
  name: string
  emoji: string
  level: number
  maxLevel: number
  /** "Level 1 / 3", or "Maxed (3 / 3)". */
  levelText: string
  /** Levels picked in this modal and not yet confirmed. */
  pending: number
  /** Cost of the next level, or null at the top level. */
  nextCost: number | null
  costText: string
  /** What the next level does ("+$250 start cash"), or null at the top level. */
  nextEffect: string | null
  /** Effect of the levels owned so far, "None yet" at level 0. */
  currentEffect: string
  /** Starter kitchen perk only: "12 buildings, value $155.00", or "None saved yet"; null on other perks. */
  kitText: string | null
  canBuy: boolean
  /** Why Buy is disabled (null when it is enabled). */
  reason: string | null
}

export type RuleCardView = PerkCardView & {
  /** Switched on for the next run. */
  on: boolean
  canToggle: boolean
  /** Why the "Use in run" toggle is disabled (null when it is enabled). */
  toggleReason: string | null
}

/** The player's choices in the modal (library and house rules); undefined means "the default". */
export type KitChoices = {
  /** Slot that takes this run's kitchen; null = don't save. Default: the first empty slot, else don't save. */
  saveSlot?: number | null
  /** Slot that starts the next run; null = none. Default: the most recently saved. */
  useSlot?: number | null
  /** Rule perks on in the next run. Default: the stored choice, else the first owned ones in defs order. */
  activeRules?: string[]
  /** Rank up to the next prestige tier at this franchise out (ignored while it is not possible). Default: no. */
  rankUp?: boolean
  /** The tier the next run is played at, 0 to the tier reached after the rank-up. Default: the stored choice, else the tier reached. */
  playTier?: number
}

/** One library slot as the modal shows it. */
export type SlotView = {
  slot: number
  name: string
  text: string
  empty: boolean
  /** The saved kitchen cannot be built in this version (it would start the run empty), else null. */
  warning: string | null
}

export const STALE_KIT_WARNING = "Doesn't fit this version, so it can't start a run"


/** The Prestige section of the Franchise modal (GAME_DESIGN 8.2, Prestige tiers), for one meta. */
export type PrestigeView = {
  /** "Tier 0" or "Tier 1 · Bronze". */
  currentText: string
  /** The tier a rank-up buys ("Tier 2 · Silver"), or "Top tier reached". */
  nextText: string
  /** "60 points", or "–" at the top tier. */
  costText: string
  /** What the next tier unlocks, one line each ("4th branch (opening fee $2,000)"); empty at the top tier. */
  unlocks: string[]
  /** "Branch rent +50%" or "–". */
  challengeText: string
  /** "Franchise points +50%" or "–". */
  bonusText: string
  /** "▼ -20%" when the next tier changes regular customers' patience (Gold), else null. The label "Customer patience" is in the row. */
  patienceText: string | null
  /** Name of the next tier, or null at the top. */
  nextName: string | null
  canRank: boolean
  /** Why Rank up is disabled (null when it is enabled). */
  reason: string | null
}

/** "▼ -20%" for a patience change below 0, "▲ +10%" above it, null for none (sign and arrow, never colour only). */
export function patienceText(delta: number): string | null {
  return delta === 0 ? null : `${delta < 0 ? '▼' : '▲'} ${delta < 0 ? '-' : '+'}${Math.abs(delta)}%`
}

const ordinal = (n: number): string => (n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`)

/** The read-only top bar badge of a run at prestige tier 1 or more ("★ Bronze"), with its tooltip; null at tier 0. */
export function prestigeBadge(state: GameState, defs: Defs, reachedTier = 0): { text: string; tooltip: string; note: string | null } | null {
  const tier = tierDef(defs, prestigeOf(state))
  // Playing below the tier reached (GAME_DESIGN 8.2, Play tier): a muted note names the tier reached.
  const reached = reachedTier > prestigeOf(state) ? tierDef(defs, reachedTier) : undefined
  const note = reached === undefined ? null : `(${reached.name} reached)`
  if (tier === undefined) return note === null ? null : { text: 'Tier 0', tooltip: `Played at tier 0 (${reached?.name} reached). Base game: no rent, points or patience change`, note }
  const tooltip = [
    `Prestige ${tier.name} (tier ${tier.tier})`,
    `Branch rent +${tier.rentPercent - 100}%`,
    `Franchise points +${tier.pointsPercent - 100}%`,
    ...((tier.patienceDelta ?? 0) === 0 ? [] : [`Customer patience ${tier.patienceDelta}%`]),
    `${tier.ruleSlots} house-rule slots`,
    `Up to ${tier.branchMax} branches`,
  ]
    .concat(note === null ? [] : [`${reached?.name} reached`])
    .join('. ')
  return { text: `★ ${tier.name}`, tooltip, note }
}

/** The Prestige section for `meta` (the meta after this run is booked and the picks bought). Pure. */
export function prestigeView(meta: MetaState, defs: Defs): PrestigeView {
  const current = prestigeOf(meta)
  const cur = tierDef(defs, current)
  const next = tierDef(defs, current + 1)
  const currentText = cur === undefined ? `Tier ${current}` : `Tier ${cur.tier} · ${cur.name}`
  if (next === undefined) {
    return { currentText, nextText: 'Top tier reached', costText: '–', unlocks: [], challengeText: '–', bonusText: '–', patienceText: null, nextName: null, canRank: false, reason: 'Top tier reached' }
  }
  const slots = ruleSlotsOf(meta, defs)
  const unlocks: string[] = []
  if (next.ruleSlots > slots) unlocks.push(`${ordinal(next.ruleSlots)} house-rule slot`)
  if (next.branchMax > branchMaxOf(meta, defs)) {
    const fee = BRANCH_OPEN_FEES[next.branchMax - 1]
    unlocks.push(`${ordinal(next.branchMax)} branch${fee === undefined ? '' : ` (opening fee ${formatMoney(fee)})`}`)
  }
  const out = rankUp(meta, defs)
  const reason = out.ok
    ? null
    : meta.points < next.cost
      ? `Needs ${next.cost - meta.points} more points`
      : out.reason.charAt(0).toUpperCase() + out.reason.slice(1)
  return {
    currentText,
    nextText: `Tier ${next.tier} · ${next.name}`,
    costText: `${next.cost} points`,
    unlocks,
    challengeText: `Branch rent +${next.rentPercent - 100}%`,
    bonusText: `Franchise points +${next.pointsPercent - 100}%`,
    patienceText: patienceText(next.patienceDelta ?? 0),
    nextName: next.name,
    canRank: out.ok,
    reason,
  }
}

/** One option of the "Play next run at" radio group (GAME_DESIGN 8.2, Play tier): the effects of that tier at a glance. */
export type PlayTierOption = {
  tier: number
  /** "Tier 0 · no prestige", "Tier 2 · Silver". */
  name: string
  /** "100%", "125%". */
  rent: string
  /** Franchise points earned: "+0%", "+25%". */
  points: string
  /** House-rule slots, "2". */
  slots: string
  /** Branch limit, "3". */
  branches: string
  /** "▼ -20%" at Gold, else null. */
  patience: string | null
  /** The tier reached (marked "reached" in the list). */
  reached: boolean
  selected: boolean
}

export type FranchiseView = {
  /** The number of the run that starts next. */
  nextRun: number
  rows: PointsRow[]
  earned: number
  /** Points held before this franchise, the points after it, the points spent on picks, and what is left. */
  balanceBefore: number
  available: number
  spent: number
  /** Points the chosen rank-up costs (0 when none). */
  prestigeSpent: number
  left: number
  /** The Prestige section, for the meta after the picks (before a pending rank-up). */
  prestige: PrestigeView
  /** The rank-up is chosen in this modal (and possible). */
  rankChosen: boolean
  /** The tier the next run is played at (0 to the tier reached after a chosen rank-up). */
  playTier: number
  /** One option per tier from 0 to the tier reached; only shown (by the modal) when more than the tier 0 option exists. */
  playTiers: PlayTierOption[]
  cards: PerkCardView[]
  /** The house rules (rule perks), with their toggle for the next run. */
  ruleCards: RuleCardView[]
  /** "1 / 2" (the slots of the tier the next run is played at). */
  slotsText: string
  /** The rules on for the next run, or undefined while none is owned (nothing to choose or store). */
  rulesSelected: string[] | undefined
  /** Dish names in the recipe book after this franchise. */
  bookNames: string[]
  /** "Recipe book: 3 dishes" */
  bookText: string
  /** One line per kept thing, for the confirm summary and the end-screen preview. */
  kept: string[]
  /** Compact "What resets" lines, from the franchise-out rules already shown in this modal. */
  resetItems: string[]
  /** Compact "What carries over" lines, from `kept` and the prestige already shown in this modal. */
  carryItems: string[]
  /** This run's kitchen ("21 buildings, value $607.00"), or null when the run never upgraded (no save choice). */
  runKitText: string | null
  /** The slots this run's kitchen could go into (what is there now), and the selected one (null = don't save). */
  saveSlots: SlotView[]
  saveSelected: number | null
  /** The saved kitchens after this franchise (the choices for the next run), and the selected one (null = none). */
  useSlots: SlotView[]
  useSelected: number | null
  /** The Starter kitchen perk is owned after the picks, so the player chooses which kitchen starts the next run. */
  kitOwned: boolean
  /** What is being decided, repeated in the confirm dialog. */
  confirmRows: { label: string; value: string }[]
  /** Why franchising is not possible now, or null. */
  blocked: string | null
  startLabel: string
}

const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`

/** Text for one level of a perk, built from its effect numbers. */
export function effectText(perk: PerkDef, level: number, defs: Defs): string {
  if (isRulePerk(perk)) return ruleText(perk, level)
  const e = perk.effect
  const parts: string[] = []
  if (e.startMoney !== undefined) parts.push(`+${formatMoney(e.startMoney * level)} start cash`)
  if (e.goodRatings !== undefined) parts.push(`${e.goodRatings * level} of the 10 starting ratings are 4 stars`)
  if (e.startExpansion !== undefined) {
    const step = defs.expansions?.[e.startExpansion * level - 1]
    parts.push(step === undefined ? `${plural(e.startExpansion * level, 'free expansion')}` : `Start with a ${step.width} × ${step.height} kitchen`)
  }
  if (e.starterKit === true) parts.push('Your saved stall kitchen, built free on day 1')
  return parts.join(', ')
}

/** "Run 2, fries + salad, 21 buildings, value $607.00" (dishes from the menu, else the unlocked ones). */
export function kitLabel(entry: LibraryEntry, defs: Defs): string {
  const ids = entry.kit.menu.length > 0 ? entry.kit.menu.map((m) => m.dish) : entry.kit.unlocked
  const names = ids.map((id) => (defs.dishes[id]?.name ?? id).toLowerCase())
  const s = starterKitSummary(entry.kit)
  return `Run ${entry.run}, ${names.length === 0 ? 'no dishes' : names.join(' + ')}, ${plural(s.buildings, 'building')}, value ${formatMoney(s.value)}`
}

function kitText(kit: Blueprint): string {
  const s = starterKitSummary(kit)
  return `${plural(s.buildings, 'building')}, value ${formatMoney(s.value)}`
}

function slotViews(library: (LibraryEntry | null)[], defs: Defs): SlotView[] {
  return library.map((e, slot) => ({
    slot,
    name: `Slot ${slot + 1}`,
    text: e === null ? 'Empty' : kitLabel(e, defs),
    empty: e === null,
    warning: e === null || kitFits(defs, e.kit) ? null : STALE_KIT_WARNING,
  }))
}

function projected(
  meta: MetaState,
  state: GameState,
  defs: Defs,
  picks: string[],
  saveSlot: number | null,
  rank = false,
): { meta: MetaState; applied: string[] } {
  const booked = recordFranchise(meta, state, defs, { saveSlot })
  let cur: MetaState = booked.ok ? booked.meta : { ...meta, points: meta.points + franchisePoints(state, defs).total }
  // A chosen rank-up is bought first, like the session does, so the picks only get what is left.
  if (rank) {
    const up = rankUp(cur, defs)
    if (up.ok) cur = up.meta
  }
  const applied: string[] = []
  for (const id of picks) {
    const out = buyPerk(cur, defs, id)
    if (!out.ok) continue
    cur = out.meta
    applied.push(id)
  }
  return { meta: cur, applied }
}

export function franchiseView(state: GameState, meta: MetaState, defs: Defs, picks: string[], choices: KitChoices = {}): FranchiseView {
  const fp = franchisePoints(state, defs)
  const before = libraryOf(meta)
  const firstEmpty = before.findIndex((e) => e === null)
  const wanted = choices.saveSlot === undefined ? (firstEmpty < 0 ? null : firstEmpty) : choices.saveSlot
  const saveSelected = state.stallKit === undefined || wanted === null || wanted < 0 || wanted >= before.length ? null : wanted
  const rows: PointsRow[] = fp.parts.map((p) => ({ id: p.id, label: p.label, text: `+${p.points}` }))
  const booked = projected(meta, state, defs, [], saveSelected)
  const unranked = projected(meta, state, defs, picks, saveSelected)
  const prestige = prestigeView(unranked.meta, defs)
  const rankChosen = choices.rankUp === true && prestige.canRank
  const after = rankChosen ? projected(meta, state, defs, picks, saveSelected, true) : unranked
  const prestigeSpent = unranked.meta.points - after.meta.points
  const library = libraryOf(after.meta)
  const usable = library.map((e) => (e !== null && kitFits(defs, e.kit) ? e : null))
  const useWanted = choices.useSlot === undefined ? latestSlot(usable) : choices.useSlot
  const useSelected = useWanted === null || usable[useWanted] == null ? null : useWanted
  const spent = booked.meta.points - after.meta.points - prestigeSpent
  const perks = defs.perks ?? []
  const allCards: PerkCardView[] = perks.map((perk) => {
    const base = meta.perks[perk.id] ?? 0
    const pending = after.applied.filter((id) => id === perk.id).length
    const level = Math.min(base + pending, perk.costs.length)
    const nextCost = perkCost(after.meta, defs, perk.id)
    const maxed = nextCost === null
    const short = !maxed && after.meta.points < nextCost
    const needsKit = perk.effect.starterKit === true
    const saved = library.filter((e) => e !== null).length
    const noKit = needsKit && saved === 0
    const noFit = needsKit && saved > 0 && usable.every((e) => e === null)
    return {
      id: perk.id,
      name: perk.name,
      emoji: perk.emoji,
      level,
      maxLevel: perk.costs.length,
      levelText: maxed ? `Maxed (${level} / ${perk.costs.length})` : `Level ${level} / ${perk.costs.length}`,
      pending,
      nextCost,
      costText: maxed ? '–' : `${nextCost} points`,
      nextEffect: maxed ? null : effectText(perk, level + 1, defs),
      currentEffect: level === 0 ? 'None yet' : effectText(perk, level, defs),
      // `saved` counts the kitchen waiting to be saved, so say so while the slot lists still show it as empty.
      kitText: !needsKit ? null : saved === 0 ? 'None saved yet' : `${saved} of ${library.length} slots used${saveSelected === null ? '' : ' after saving'}`,
      canBuy: !maxed && !short && !noKit && !noFit,
      reason: maxed
        ? 'Top level reached'
        : noKit
          ? 'Upgrade to a restaurant in a run first'
          : noFit
            ? 'No saved kitchen fits this version'
          : short
            ? `Needs ${nextCost - after.meta.points} more points`
            : null,
    }
  })
  const bookNames = after.meta.recipeBook.map((id) => defs.dishes[id]?.name ?? id)
  const bookText = `Recipe book: ${plural(bookNames.length, 'dish', 'dishes')}`
  const ruleIds = new Set(perks.filter(isRulePerk).map((p) => p.id))
  const cards = allCards.filter((c) => !ruleIds.has(c.id))
  // The choice is checked against what is owned after the picks, so a rule bought now can be switched on at once.
  const wantedRules = choices.activeRules ?? after.meta.activeRules
  // The tier the next run is played at: the choice (clamped to the tier reached after a rank-up), else the stored one.
  const reached = prestigeOf(after.meta)
  const chosenTier = choices.playTier === undefined ? playTierOf(after.meta) : Math.max(0, Math.min(Math.floor(choices.playTier), reached))
  const playedOut = choosePlayTier(after.meta, chosenTier)
  const playedMeta = playedOut.ok ? playedOut.meta : after.meta
  const playTier = playTierOf(playedMeta)
  const playTiers: PlayTierOption[] = Array.from({ length: reached + 1 }, (_, t) => {
    const def = tierDef(defs, t)
    return {
      tier: t,
      name: def === undefined ? 'Tier 0 · no prestige' : `Tier ${t} · ${def.name}`,
      rent: `${def?.rentPercent ?? 100}%`,
      points: `+${(def?.pointsPercent ?? 100) - 100}%`,
      slots: String(ruleSlotsOf({ prestige: t }, defs)),
      branches: String(branchMaxOf({ prestige: t }, defs)),
      patience: patienceText(def?.patienceDelta ?? 0),
      reached: t === reached,
      selected: t === playTier,
    }
  })
  const active = activeRulesOf({ ...playedMeta, activeRules: wantedRules }, defs)
  const ownsRule = allCards.some((c) => ruleIds.has(c.id) && c.level > 0)
  const slots = ruleSlotsOf({ prestige: playTier }, defs)
  // Playing below the tier reached: the slots the tier reached would give name the tier they start at.
  const moreSlots = playTier < reached && ruleSlotsOf(after.meta, defs) > slots ? (defs.prestige ?? []).find((t) => t.tier > playTier && t.ruleSlots > slots) : undefined
  const ruleCards: RuleCardView[] = allCards
    .filter((c) => ruleIds.has(c.id))
    .map((c) => {
      const on = active.includes(c.id)
      const toggleReason =
        c.level === 0
          ? 'Buy it first'
          : !on && active.length >= slots
            ? moreSlots !== undefined
              ? `${moreSlots.ruleSlots} slots from ${moreSlots.name}`
              : `${slots === 2 ? 'Both' : 'All'} slots in use: turn one off`
            : null
      return { ...c, on, canToggle: toggleReason === null, toggleReason }
    })
  const ruleNames = ruleCards.filter((c) => c.on).map((c) => c.name)
  const perkLines = allCards.filter((c) => c.level > 0).map((c) => `${c.name} level ${c.level}`)
  const nextRun = meta.runsCompleted + 2
  const dup = meta.history.some((h) => h.seed === state.seed)
  const kitOwned = cards.some((c) => c.id === 'starterKit' && c.level > 0)
  const chosen = allCards.filter((c) => c.pending > 0).map((c) => `${c.name} level ${c.level}`)
  return {
    nextRun,
    rows,
    earned: fp.total,
    balanceBefore: meta.points,
    available: booked.meta.points,
    spent,
    prestigeSpent,
    left: after.meta.points,
    prestige,
    rankChosen,
    playTier,
    playTiers,
    cards,
    ruleCards,
    slotsText: `${active.length} / ${slots}`,
    rulesSelected: ownsRule ? active : undefined,
    bookNames,
    bookText,
    kept: [bookText, perkLines.length === 0 ? 'Perks: none yet' : `Perks: ${perkLines.join(', ')}`, `Points left: ${after.meta.points}`],
    // Same facts as the confirm text and the Kept section; no extra rules or numbers.
    resetItems: ['Kitchen, money, goals and days of this run', `New stall on day 1 of run ${nextRun}`],
    carryItems: [
      bookText,
      perkLines.length === 0 ? 'Perks: none yet' : `Perks: ${perkLines.join(', ')}`,
      `Points left: ${after.meta.points}`,
      ...(prestigeOf(after.meta) > 0
        ? [`Prestige: ${rankChosen ? prestige.nextText : prestige.currentText}`]
        : []),
    ],
    runKitText: state.stallKit === undefined ? null : kitText(state.stallKit),
    saveSlots: slotViews(before, defs),
    saveSelected,
    useSlots: slotViews(library, defs),
    useSelected,
    kitOwned,
    confirmRows: [
      { label: 'Points left', value: String(after.meta.points) },
      { label: 'Perks bought now', value: chosen.length === 0 ? 'None' : chosen.join(', ') },
      {
        label: 'This kitchen saved to',
        value: saveSelected === null ? 'Not saved' : `Slot ${saveSelected + 1}${before[saveSelected] === null ? '' : ' (replaces its kitchen)'}`,
      },
      { label: 'Next run starts with', value: kitOwned && useSelected !== null ? `Kitchen in slot ${useSelected + 1}` : 'No saved kitchen' },
      ...(reached > 0 ? [{ label: 'Next run played at', value: playTiers[playTier].name }] : []),
      ...(rankChosen ? [{ label: 'Prestige', value: `Rank up to ${prestige.nextText} (${prestige.costText})` }] : []),
      ...(ownsRule ? [{ label: 'House rules on', value: ruleNames.length === 0 ? 'None' : ruleNames.join(', ') }] : []),
    ],
    blocked: dup ? 'This run is already franchised' : canFranchise(state) ? null : 'Build the chain first',
    startLabel: `Sell chain and start run ${nextRun}`,
  }
}
