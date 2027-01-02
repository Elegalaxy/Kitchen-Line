// End-of-day summary modal (plan Step 15), shown when the phase is `summary`. KPI cards,
// one takeaway, a key-value block, a per-dish table, up to 3 reviews (lowest first)
// and one primary button. Esc does not dismiss; focus starts on the heading so the day's
// takeaway is read first, then Tab / Shift+Tab stay trapped in the dialog.
// The dish table lists dishes with any activity; the all-zero ones are folded behind a button.
// There are always 3 review slots and the delta lines are always reserved. On narrow screens the
// primary button sits in a footer that stays at the bottom of the dialog while it scrolls.

import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { TIER_RANK } from '../sim/constants.ts'
import { reputationOf } from '../sim/customers.ts'
import { cateringSummaryRow } from './cateringView.ts'
import { summarizeDay } from '../sim/summary.ts'
import type { Defs, GameState, Tier } from '../sim/types.ts'
import {
  addOnsView,
  boilerHint,
  countDelta,
  dayTakeaway,
  idleDishesLabel,
  MAX_REVIEWS,
  moneyDelta,
  pickReviews,
  pointsDelta,
  secondsDelta,
  splitDishRows,
  starsDelta,
  starsText,
} from './daySummaryView.ts'
import { findSpoilJunction, junctionText } from './sideLoad.ts'
import { readBoilerEntry, writeBoilerEntry } from './boilerMemory.ts'
import { getBrowserStorage } from './persistence.ts'
import type { StationEntry } from './stationStats.ts'
import type { DeltaView } from './daySummaryView.ts'
import Money from './Money.tsx'
import { branchSummary, signedMoney } from './branchesView.ts'
import { debugLog } from './debug.ts'
import { clipText } from './format.ts'
import { handleModalKeys } from './modalKeys.ts'
import { pantryPauseView } from './pantryPause.ts'
import { tutorialView } from './tutorial.ts'
import { criticSummary, writeUpSummary } from './criticView.ts'
import { regularSummaryRows, regularTips } from './regularsView.ts'
import { forecastRows, seasonForecast } from './seasonView.ts'
import { trendSummary } from './trendView.ts'

function Delta({ d }: { d: DeltaView | null }) {
  if (d === null) return <span className="sum-delta flat">&nbsp;</span>
  return (
    <span className={`sum-delta ${d.tone}`}>
      <span aria-hidden="true">{d.arrow}</span> {d.text}
    </span>
  )
}

function Card(props: { label: string; value: ReactNode; sub?: string; delta: DeltaView | null; tone?: string }) {
  return (
    <div className="sum-card">
      <dt>{props.label}</dt>
      <dd className={`num sum-value ${props.tone ?? ''}`}>{props.value}</dd>
      <dd className="num sum-sub">{props.sub ?? ' '}</dd>
      <dd className="sum-deltarow num">
        <Delta d={props.delta} />
      </dd>
    </div>
  )
}

function Row({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div className="sum-row">
      <dt>{k}</dt>
      <dd className="num">{v}</dd>
    </div>
  )
}

/** Review text longer than this is cut with an ellipsis (the full text is in the title and read by screen readers). */
const REVIEW_MAX_CHARS = 90

export default function DaySummary({
  state,
  defs,
  onDismiss,
  onTogglePantries,
  stationStats = () => null,
}: {
  state: GameState
  defs: Defs
  onDismiss: () => void
  onTogglePantries: () => void
  stationStats?: (id: number) => StationEntry | null
}) {
  const { lastDay: last, menu, tier, unlocked } = state
  const rep = reputationOf(state)
  const sum = useMemo(
    () => (last === null ? null : summarizeDay(last, state.prevDay, { now: rep, atDayStart: state.repAtDayStart })),
    [last, state.prevDay, rep, state.repAtDayStart],
  )
  const { buildings } = state
  const junction = useMemo(
    () => (last === null ? null : findSpoilJunction({ buildings }, defs, last)),
    [last, buildings, defs],
  )
  const takeaway = useMemo(
    () => (last === null || sum === null ? null : dayTakeaway(last, sum.bottleneckHint, { menu, tier, unlocked }, defs, junction)),
    [last, sum, menu, tier, unlocked, defs, junction],
  )
  const dialogRef = useRef<HTMLDivElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const [showIdle, setShowIdle] = useState(false)

  useEffect(() => {
    // Open at the top: the heading and takeaway come first, the button is at the end.
    if (dialogRef.current !== null) dialogRef.current.scrollTop = 0
    headingRef.current?.focus({ preventScroll: true })
    debugLog('[ui]', 'day summary focus heading')
  }, [])

  useEffect(() => {
    if (last === null || takeaway === null) return
    debugLog('[ui]', 'day summary takeaway', {
      day: last.day, menu, served: last.served, customers: last.customers,
      patience: last.lostPatience, noMatch: last.lostNoMatch, queueFull: last.lostFull,
      spoiled: last.wasteSpoiled - last.wasteOvernight, leftAtClose: last.wasteOvernight,
      byDish: last.byDish, takeaway,
    })
  }, [last, menu, takeaway])

  // The boiler's counts are not saved with the game, so keep them for a reload of this screen.
  const boilerId = Object.values(state.buildings).find((b) => b.kind === 'boiler')?.id
  const live = boilerId === undefined ? null : stationStats(boilerId)
  useEffect(() => {
    if (boilerId !== undefined && live !== null) writeBoilerEntry(getBrowserStorage(), { seed: state.seed, tick: state.tick, id: boilerId }, live)
  })

  if (last === null || sum === null || takeaway === null) return null

  const pantries = pantryPauseView(state)
  const trend = trendSummary(state, defs)
  const forecast = seasonForecast(state, defs)
  const coming = forecast === null ? null : forecastRows(forecast)
  const critic = criticSummary(state)
  const writeUp = writeUpSummary(state, defs)
  const chain = branchSummary(state, defs)
  const guide = tutorialView(state)
  const teachSalad = guide.steps[guide.current]?.id === 'summary' && !menu.some((entry) => entry.dish === 'salad') &&
    !(takeaway.kind === 'menu-gap' && takeaway.dish === 'salad')
  const reviews = pickReviews(last.reviews)
  const boiler = boilerHint(last, state.buildings, defs, (id) => stationStats(id) ?? readBoilerEntry(getBrowserStorage(), { seed: state.seed, tick: state.tick, id }))
  const d = sum.deltas
  const dishName = (id: string): string => defs.dishes[id]?.name ?? id
  const stats = new Map(sum.dishes.map((r) => [r.dish, r]))
  // Dishes of a higher tier (dish pack) get no row until the restaurant tier.
  const inTier = (d: { requiresTier?: Tier }): boolean => d.requiresTier === undefined || TIER_RANK[d.requiresTier] <= TIER_RANK[state.tier]
  const dishIds = [...Object.values(defs.dishes).filter((d) => inTier(d) && d.addOn !== true).map((d) => d.id), ...sum.dishes.map((r) => r.dish).filter((id) => defs.dishes[id] === undefined)]
  const { active, idle } = splitDishRows(dishIds, stats)
  const addOns = addOnsView(last, state.menu, defs)
  const catering = cateringSummaryRow(last, defs)
  const regulars = regularSummaryRows(last, defs)
  const tipped = regularTips(last)

  return (
    <div className="modal-backdrop">
      <div
        ref={dialogRef}
        className="modal summary-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sum-title"
        onKeyDown={(e) => handleModalKeys(e, dialogRef.current)}
      >
        <h2 id="sum-title" ref={headingRef} className="sum-title" tabIndex={-1}>
          Day {sum.day} summary
        </h2>

        <dl className="sum-cards">
          <Card
            label="Profit"
            value={<Money cents={sum.profit} />}
            tone={sum.profit < 0 ? 'bad' : 'money'}
            delta={moneyDelta(d === null ? null : d.profit)}
          />
          <Card
            label="Served / Customers"
            value={`${sum.served} / ${sum.customers}`}
            sub={sum.servedPct === null ? 'No customers today' : `${sum.servedPct}% served`}
            delta={countDelta(d === null ? null : d.served)}
          />
          <Card
            label="Reputation"
            value={`${sum.reputation.toFixed(1)}★`}
            sub="change over the day"
            delta={starsDelta(sum.reputationDelta)}
          />
          <Card
            label="Average wait"
            value={sum.avgWaitSec === null ? '–' : `${sum.avgWaitSec.toFixed(1)} s`}
            delta={secondsDelta(d === null ? null : d.avgWaitSec)}
          />
        </dl>
        <p className={`sum-hint${takeaway.kind === 'none' || takeaway.kind === 'no-customers' ? ' none' : ''}`}>
          <strong>Takeaway:</strong> {takeaway.text}
        </p>
        {junction !== null && takeaway.kind !== 'waste' && (
          <p className="sum-trend">
            <span aria-hidden="true">⚠️</span> {junctionText(defs, junction)}
          </p>
        )}
        {boiler !== null && (
          <p className="sum-trend num">
            <span aria-hidden="true">🫖</span> {boiler}
          </p>
        )}
        <p className="sum-note num">
          {d === null ? (
            'First day: nothing to compare with yet.'
          ) : (
            <>
              Versus day {sum.day - 1}. Served rate: <Delta d={pointsDelta(d.servedPct)} />
              {d.servedPct === null && '–'}
            </>
          )}
        </p>

        {trend !== null && (
          <p className="sum-trend num">
            <span aria-hidden="true">🔥</span> Trend: {trend.name} ({trend.served} served, {trend.lost} lost)
            {trend.onMenu ? '' : ' - not on the menu'}
          </p>
        )}

        {coming !== null && (
          <div className="sum-season">
            <p className="sum-trend num">{coming.title}</p>
            <dl className="kv">
              {coming.rows.map((r) => (
                <div key={r.label} className="kv-row">
                  <dt>{r.label}</dt>
                  <dd className="num">{r.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        {critic !== null && (
          <p className="sum-trend sum-critic num">
            <span aria-hidden="true">★</span> {critic.text}
          </p>
        )}

        {writeUp !== null && (
          <p className="sum-trend sum-critic num">
            <span aria-hidden="true">★</span> {writeUp}
          </p>
        )}

        <div className="sum-grid">
          <section aria-labelledby="sum-money">
            <h3 id="sum-money" className="panel-title">
              Money, losses and waste
            </h3>
            <dl className="sum-kv">
              <Row k="Sales" v={<Money cents={sum.sales} />} />
              {last.tips !== undefined && <Row k="Tips (in sales)" v={<Money cents={last.tips} />} />}
              {tipped > 0 && <Row k="Regulars' tips (in sales)" v={<Money cents={tipped} />} />}
              <Row k="Ingredient cost" v={<Money cents={sum.ingredientCost} />} />
              {last.rent !== undefined && <Row k="Rent" v={<Money cents={last.rent} />} />}
              {last.wages !== undefined && <Row k="Wages" v={<Money cents={last.wages} />} />}
              {addOns !== null && (
                <Row
                  k="Add-ons sold"
                  v={
                    <>
                      {addOns.count} (<Money cents={addOns.cents} />)
                    </>
                  }
                />
              )}
              {catering !== null && (
                <Row
                  k="Catering"
                  v={
                    <>
                      {catering.text}, <Money cents={catering.cents} />
                    </>
                  }
                />
              )}
              <Row k="Lost: ran out of patience" v={last.lostPatience} />
              <Row k="Lost: no match" v={last.lostNoMatch} />
              <Row k="Lost: queue full" v={last.lostFull} />
              <Row k="Waste: spoiled" v={last.wasteSpoiled - last.wasteOvernight} />
              <Row k="Waste: left at close" v={last.wasteOvernight} />
              <Row k="Waste: binned" v={last.wasteBinned} />
              <Row k="Waste: destroyed" v={last.wasteDestroyed} />
            </dl>
          </section>

          <section aria-labelledby="sum-dishes">
            <h3 id="sum-dishes" className="panel-title">
              By dish
            </h3>
            {active.length === 0 && <p className="empty sum-nodishes">No dish was served or lost today.</p>}
            {(active.length > 0 || showIdle) && (
              <table id="sum-dishtable" className="sum-table">
                <thead>
                  <tr>
                    <th scope="col">Dish</th>
                    <th scope="col" className="num">
                      Served
                    </th>
                    <th scope="col" className="num">
                      Lost
                    </th>
                    <th scope="col" className="num">
                      Sales
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {(showIdle ? [...active, ...idle] : active).map((id) => {
                    const r = stats.get(id)
                    return (
                      <tr key={id} className={idle.includes(id) ? 'idle' : ''}>
                        <th scope="row" title={dishName(id)}>
                          <span className="sum-dishname">{dishName(id)}</span>
                          {sum.worstDish === id && (
                            <span title="Most customers lost on this dish">
                              <span aria-hidden="true"> ⚠</span>
                              <span className="sr-only"> most lost</span>
                            </span>
                          )}
                        </th>
                        <td className="num">{r?.served ?? 0}</td>
                        <td className="num">{r?.lost ?? 0}</td>
                        <td className="num"><Money cents={r?.sales ?? 0} /></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
            {idle.length > 0 && (
              <button
                type="button"
                className="btn-quiet sum-idle-toggle"
                aria-expanded={showIdle}
                onClick={() => setShowIdle((o) => !o)}
              >
                <span aria-hidden="true">{showIdle ? '▾' : '▸'}</span> {idleDishesLabel(idle.length, showIdle)}
              </button>
            )}
          </section>
        </div>

        {regulars.length > 0 && (
          <section aria-labelledby="sum-regulars">
            <h3 id="sum-regulars" className="panel-title">
              Regulars
            </h3>
            <dl className="sum-kv sum-regulars">
              {regulars.map((r) => (
                <Row key={r.key} k={r.label} v={r.text} />
              ))}
            </dl>
          </section>
        )}

        {chain !== null && (
          <section aria-labelledby="sum-branches">
            <h3 id="sum-branches" className="panel-title">
              {chain.rows.some((r) => r.wage !== undefined) ? 'Branches (net after rent and wages)' : 'Branches (net after rent)'}
            </h3>
            <dl className="sum-kv">
              {chain.rows.map((r) => (
                <Row
                  key={r.id}
                  k={`${r.emoji} ${r.name}`.trim()}
                  v={
                    <>
                      {signedMoney(r.net)}{' '}
                      <span className="sum-rent">
                        (rent <Money cents={r.rent} />
                        {r.wage !== undefined && (
                          <>
                            , wage <Money cents={r.wage} />
                          </>
                        )}
                        )
                      </span>
                    </>
                  }
                />
              ))}
              <div className="sum-row total">
                <dt>Chain total (with flagship)</dt>
                <dd className="num">{signedMoney(chain.chainTotal)}</dd>
              </div>
            </dl>
          </section>
        )}

        <section aria-labelledby="sum-reviews">
          <h3 id="sum-reviews" className="panel-title">
            Reviews (lowest first)
          </h3>
          <ul className="sum-reviews">
            {Array.from({ length: MAX_REVIEWS }, (_, i) => {
              const r = reviews[i]
              if (r === undefined) {
                return (
                  <li key={i} className="sum-review empty">
                    {i === 0 ? 'No reviews today.' : ' '}
                  </li>
                )
              }
              return (
                <li key={i} className="sum-review">
                  <span className="sum-stars num" aria-label={`${r.stars} of 5 stars`}>
                    <span aria-hidden="true">
                      {starsText(r.stars)} {r.stars}
                    </span>
                  </span>
                  <span className="sum-reviewtext" title={r.text}>
                    <span aria-hidden="true">{clipText(r.text, REVIEW_MAX_CHARS)}</span>
                    <span className="sr-only">{r.text}</span>
                  </span>
                </li>
              )
            })}
          </ul>
        </section>

        {teachSalad && <p className="sum-note">Tutorial: Add Salad in the Menu tab when you return to the kitchen.</p>}

        <div className="sum-pantries">
          <button
            type="button"
            className="btn pause-all-btn"
            aria-pressed={pantries.total > 0 && pantries.paused === pantries.total}
            disabled={pantries.disabledReason !== null}
            onClick={onTogglePantries}
          >
            <span className="btn-main">
              <span aria-hidden="true">{pantries.next === 'resume' ? '▶' : '⏸'}</span> {pantries.label}
            </span>
            <span className="btn-sub">{pantries.disabledReason ?? pantries.summary}</span>
          </button>
          <span className="sum-pantries-note">Paused pantries buy nothing. Resume them before the next day starts.</span>
        </div>

        <div className="sum-footer">
          <button type="button" className="btn-primary sum-button" onClick={onDismiss}>
            Back to kitchen
          </button>
        </div>
      </div>
    </div>
  )
}
