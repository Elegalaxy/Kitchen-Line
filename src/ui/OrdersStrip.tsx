// Orders strip (plan Step 11), above the grid: one fixed-size chip per waiting-order slot.
// Capacity is shown as empty slots, so the strip never changes size while customers come
// and go. A chip shows the dish glyph, a patience bar and the seconds left. The bar is
// green from 50%, yellow from 25 to 50% and red below 25%, and under 25% the chip also
// shows an alarm icon (colour is never the only cue). The chips shrink so every slot fits one row;
// narrow screens keep ten to a row, and the critic tag keeps only its star. Phones show no slots outside service,
// so the grid sits higher while building; during service they drop the note line from view, which
// keeps the shift at opening small and the height fixed all day. An accepted catering order shows as a chip on the title row
// (icon plus text when done or missed, never colour alone), so it adds no height. A regular's chip carries a heart and the name (phones keep the heart). Read-only: nothing here is clickable.

import type { CSSProperties } from 'react'
import type { Customer, Defs, GameState } from '../sim/types.ts'
import { waitingCap } from '../sim/upgrades.ts'
import { formatMoney } from './format.ts'
import { cateringChip } from './cateringView.ts'
import { criticBadge } from './criticView.ts'
import { orderColumns, ordersNote, patienceLeft, patienceLevel } from './orders.ts'
import { regularBadge } from './regularsView.ts'

const TICKS_PER_SECOND = 10

function secondsLeft(c: Pick<Customer, 'arriveTick' | 'patience'>, tick: number): number {
  return Math.max(0, Math.ceil((c.arriveTick + c.patience - tick) / TICKS_PER_SECOND))
}

function Chip({ c, tick, defs, regulars }: { c: Customer; tick: number; defs: Defs; regulars: GameState['regulars'] }) {
  const dish = defs.dishes[c.dish]
  const name = dish?.name ?? c.dish
  const frac = patienceLeft(c, tick)
  const level = patienceLevel(frac)
  const secs = secondsLeft(c, tick)
  const badge = criticBadge(c)
  const regular = regularBadge(c, regulars)
  const who = badge !== null ? 'Food critic: ' : regular !== null ? `Regular ${regular}: ` : ''
  const label = `${who}${name} order, ${formatMoney(c.price)}, ${secs} seconds of patience left`
  return (
    <li className={`order-chip order-${level}${badge === null ? '' : ' order-critic'}${regular === null ? '' : ' order-regular'}`} aria-label={label} title={label}>
      {badge !== null && (
        <span className="order-critic-badge" aria-hidden="true">
          ★<span className="order-critic-word"> {badge}</span>
        </span>
      )}
      {regular !== null && (
        <span className="order-regular-badge" aria-hidden="true">
          ♥<span className="order-critic-word"> {regular}</span>
        </span>
      )}
      <span className="order-glyph" aria-hidden="true">
        {dish?.emoji ?? '?'}
      </span>
      <span className="order-bar" aria-hidden="true">
        <span className="order-bar-fill" style={{ width: `${Math.round(frac * 100)}%` }} />
      </span>
      <span className="order-time num" aria-hidden="true">
        {level === 'bad' && <span className="order-time-alarm">⏰</span>}
        {secs}s
      </span>
    </li>
  )
}

export default function OrdersStrip({ state, defs }: { state: GameState; defs: Defs }) {
  const cap = waitingCap(state, defs)
  const chip = cateringChip(state, defs)
  const slots = Array.from({ length: cap }, (_, i) => state.waiting[i] ?? null)
  return (
    <section className={`orders${state.phase === 'service' ? '' : ' orders-closed'}`} aria-label="Waiting orders">
      <h2 className="panel-title orders-title">
        <span>
          Orders <span className="num">{state.waiting.length} / {cap}</span>
        </span>
        {chip !== null && (
          <span className={`catering-chip catering-${chip.tone} num`} title={chip.title}>
            {chip.icon !== '' && <span aria-hidden="true">{chip.icon} </span>}
            {chip.text}
          </span>
        )}
      </h2>
      <p className="orders-empty">{ordersNote(state)}</p>
      <ul className="orders-list" style={{ '--order-cols': orderColumns(cap), '--order-cap': Math.max(cap, 1) } as CSSProperties}>
        {slots.map((c, i) =>
          c === null ? (
            <li key={`empty-${i}`} className="order-chip order-empty" aria-label="Empty slot" />
          ) : (
            <Chip key={c.id} c={c} tick={state.tick} defs={defs} regulars={state.regulars} />
          ),
        )}
      </ul>
    </section>
  )
}
