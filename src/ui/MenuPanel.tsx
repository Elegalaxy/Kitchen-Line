// Menu tab (plan Step 14): one table row per dish. Columns: on-menu toggle, glyph and name,
// price input, reference price, ingredient cost, margin (arrow, sign and word) and served
// today. Locked dishes are bought on the Upgrades tab and are not listed here. A row shows the
// toggle, name, price, margin and served; the name is a button that opens the rest: reference
// price, ingredient cost, the allowed price range and the recipe (pantry ingredients and
// stations). Closed values stay in the table for screen readers. A dish that is off the menu
// shows no margin or served. The panel is read-only outside the build phase. Rows are laid out
// as small cards (the side panel is narrow) with the table roles kept for assistive tech. Add-ons are listed under the dishes in their own groups, "Drinks (n/2)"
// and "Sides (n/1)", each with its own cap message; their served column shows a dash (add-ons are counted together in the day summary). Above the table the restaurant tier shows
// the season's price and demand effects and the trend with its advice as plain text.
//
// Price input: type dollars, Enter or leaving the field commits, Escape reverts. Invalid
// text shows an inline error and is NOT dispatched. The line under the input shows the error, or
// the allowed range while the row is open.

import { useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { ingredientCostOf } from '../content/dishes.ts'
import { TREND_WEIGHT_FACTOR } from '../sim/constants.ts'
import { ruleEffects } from '../sim/rules.ts'
import { itemCost } from '../sim/season.ts'
import { report } from './actions.ts'
import type { Ctx } from './actions.ts'
import { formatMoney, reasonText } from './format.ts'
import { debugLog } from './debug.ts'
import { checkPriceText, menuView } from './menuView.ts'
import type { MenuRow } from './menuView.ts'
import { cateringCard, nextCateringText } from './cateringView.ts'
import { centsToInput } from './money.ts'
import { CostArrow, SeasonTagView } from './seasonParts.tsx'
import { costTitle, seasonEffects, seasonView } from './seasonView.ts'
import { recipeSteps } from './recipeView.ts'
import RegularsSection from './RegularsSection.tsx'
import type { RecipeStep } from './recipeView.ts'
import type { Snapshot } from './store.ts'
import { trendView } from './trendView.ts'

function PriceInput({ ctx, row, disabled, showRange }: { ctx: Ctx; row: MenuRow; disabled: boolean; showRange: boolean }) {
  const [draft, setDraft] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const committed = row.price === null ? '' : centsToInput(row.price)
  const hintId = `price-hint-${row.id}`

  const commit = (): void => {
    if (draft === null || row.price === null) return
    const checked = checkPriceText(draft, row.refPrice)
    if (!checked.ok) {
      setError(checked.error)
      return
    }
    if (checked.cents !== row.price) {
      const result = ctx.store.dispatch({ type: 'setPrice', dish: row.id, cents: checked.cents })
      if (!result.ok) {
        setError(reasonText(result.reason))
        report(ctx, result)
        return
      }
    }
    setDraft(null)
    setError(null)
  }
  const revert = (): void => {
    setDraft(null)
    setError(null)
  }
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'Enter') {
      e.preventDefault()
      commit()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      revert()
    }
  }
  return (
    <div className="price-cell">
      <label className="price-field">
        <span className="sr-only">Price of {row.name}</span>
        <span className="price-prefix" aria-hidden="true">
          $
        </span>
        <input
          type="text"
          inputMode="decimal"
          autoComplete="off"
          spellCheck={false}
          className="price-input num"
          value={draft ?? committed}
          placeholder="—"
          disabled={disabled}
          aria-invalid={error !== null}
          aria-describedby={hintId}
          onChange={(e) => {
            setDraft(e.target.value)
            setError(null)
          }}
          onKeyDown={onKeyDown}
          onBlur={commit}
        />
      </label>
      <p id={hintId} className={`price-hint num${error !== null ? ' price-error' : showRange ? '' : ' sr-only'}`} role={error === null ? undefined : 'alert'}>
        {error !== null
          ? `⚠ ${error}`
          : row.onMenu
            ? `${formatMoney(row.bounds.min)} – ${formatMoney(row.bounds.max)}`
            : ''}
      </p>
    </div>
  )
}

function RecipeList({ name, steps }: { name: string; steps: RecipeStep[] }) {
  return (
    <ol className="recipe-list" aria-label={`Recipe for ${name}`}>
      {steps.map((step, i) => (
        <li key={`${step.id}-${i}`} className="recipe-step" style={{ paddingLeft: step.depth * 12 }}>
          <span className="recipe-item">
            <span aria-hidden="true">{step.emoji}</span> {step.name}
          </span>
          <span className="recipe-made">{step.made}</span>
        </li>
      ))}
    </ol>
  )
}

function Row({
  ctx,
  row,
  readOnly,
  recipeOpen,
  onToggleRecipe,
  trending,
}: {
  ctx: Ctx
  row: MenuRow
  trending: boolean
  readOnly: boolean
  recipeOpen: boolean
  onToggleRecipe: (id: string) => void
}) {
  const { store } = ctx
  const state = store.getState()
  const toggle = (on: boolean): void => {
    const dishes = state.menu.map((m) => m.dish).filter((d) => d !== row.id)
    if (on) dishes.push(row.id)
    report(ctx, store.dispatch({ type: 'setMenu', dishes }))
  }
  const toggleDisabled = readOnly || row.toggleReason !== null
  const rules = ruleEffects(state, store.defs)
  const reason = row.toggleReason ?? row.seasonWarning
  // Ref. and cost show only in an open row; margin and served also while the dish is on the menu.
  const more = recipeOpen ? '' : ' sr-only'
  const live = recipeOpen || row.onMenu ? '' : ' sr-only'
  return (
    <tr className="menu-row" role="row" data-dish={row.id}>
      <td className="cell-toggle" role="cell">
        <label className="toggle-hit">
          <input
            type="checkbox"
            className="toggle"
            checked={row.onMenu}
            disabled={toggleDisabled}
            onChange={(e) => toggle(e.target.checked)}
          />
          <span className="sr-only">{row.name} on the menu</span>
        </label>
      </td>
      <td className="cell-dish" role="cell">
        <button
          type="button"
          className="btn-quiet dish-more"
          aria-expanded={recipeOpen}
          onClick={() => onToggleRecipe(row.id)}
        >
          <span className="dish-name">
            <span aria-hidden="true">{row.emoji}</span> {row.name}
            <SeasonTagView tag={row.season} />
            {trending && (
              <span className="trend-tag" title={`In demand today: ${TREND_WEIGHT_FACTOR}x taste weight${rules.trendBonusPercent > 0 ? `, sells for ${rules.trendBonusPercent}% extra` : ''}`}>
                <span aria-hidden="true">🔥</span> Trend
              </span>
            )}
            {row.favourite !== null && (
              <span className="trend-tag regular-tag">
                <span aria-hidden="true">♥ {row.favourite}</span>
                <span className="sr-only">favourite of {row.favourite}</span>
              </span>
            )}
          </span>
          <span className="dish-caret" aria-hidden="true">
            {recipeOpen ? '▾' : '▸'}
          </span>
          <span className="sr-only">, details and recipe</span>
        </button>
        {reason !== null && <span className="pal-reason">⚠ {reason}</span>}
      </td>
      <td className="cell-price" role="cell">
        <PriceInput
          key={`${readOnly}-${row.onMenu}`}
          ctx={ctx}
          row={row}
          disabled={readOnly || !row.onMenu}
          showRange={recipeOpen}
        />
      </td>
      <td className={`cell-stat cell-ref num${more}`} role="cell" data-label="Ref.">
        {formatMoney(row.refPrice)}
      </td>
      <td className={`cell-stat cell-cost num${more}`} role="cell" data-label="Cost" title={costTitle(row.cost, row.baseCost, rules.fixedPantryPercent !== null)}>
        <span className="cost-value">
          {formatMoney(row.cost)}
          <CostArrow cost={row.cost} base={row.baseCost} />
        </span>
      </td>
      <td className={`cell-stat cell-margin num${live}`} role="cell" data-label="Margin">
        {row.margin === null ? (
          <span className="faint" aria-label="Not on the menu">
            —
          </span>
        ) : (
          <span className={`margin margin-${row.margin.kind}`}>
            <span aria-hidden="true">{row.margin.arrow}</span> {row.margin.text}
            <span className="sr-only"> {row.margin.word}</span>
          </span>
        )}
      </td>
      <td className={`cell-stat cell-served num${live}`} role="cell" data-label="Served">
        {row.served ?? (
          <span className="faint" aria-label="Not counted per add-on">
            —
          </span>
        )}
      </td>
      {recipeOpen && (
        <td id={`recipe-${row.id}`} className="cell-recipe" role="cell">
          <RecipeList name={row.name} steps={recipeSteps(store.defs, row.id)} />
        </td>
      )}
    </tr>
  )
}

/**
 * Catering order card (GAME_DESIGN 6.5), build phase, when the next day has an offer. Key-value rows for the numbers, one
 * toggle button (aria-pressed) to accept or cancel. The status line has a reserved height, so accepting shifts nothing.
 */
function CateringSection({ ctx, snap }: { ctx: Ctx; snap: Snapshot }) {
  const card = cateringCard(snap.state, ctx.store.defs)
  if (card === null) {
    // No offer for the next day: a read-only line says when the next one comes (a pure hash of seed and day; nothing is stored).
    const next = nextCateringText(snap.state, ctx.store.defs)
    return next === null ? null : <p className="catering-next num">{next}</p>
  }
  const toggle = (): void => {
    debugLog('[ui]', 'catering', card.accepted ? 'cancel' : 'accept')
    report(ctx, ctx.store.dispatch({ type: 'setCatering', accept: !card.accepted }))
  }
  return (
    <div className={`catering-card${card.accepted ? ' catering-accepted' : ''}`} role="group" aria-label="Catering order">
      <h3 className="catering-title">
        <span aria-hidden="true">🍽️</span> Catering order
      </h3>
      <dl className="kv">
        {card.second === undefined ? (
          <>
            <div className="kv-row">
              <dt>Dish</dt>
              <dd>
                <span aria-hidden="true">{card.emoji}</span> {card.name}
              </dd>
            </div>
            <div className="kv-row">
              <dt>Amount</dt>
              <dd className="num">{card.qty}</dd>
            </div>
          </>
        ) : (
          <>
            <div className="kv-row">
              <dt>Dish 1</dt>
              <dd className="num">
                <span aria-hidden="true">{card.emoji}</span> {card.name} × {card.qty}, {formatMoney(card.pay)} each
              </dd>
            </div>
            <div className="kv-row">
              <dt>Dish 2</dt>
              <dd className="num">
                <span aria-hidden="true">{card.second.emoji}</span> {card.second.name} × {card.second.qty}, {formatMoney(card.second.pay)} each
              </dd>
            </div>
          </>
        )}
        <div className="kv-row">
          <dt>Due by</dt>
          <dd className="num">{card.dueText}</dd>
        </div>
        {card.second === undefined && (
          <div className="kv-row">
            <dt>Pays per dish</dt>
            <dd className="num">{formatMoney(card.pay)}</dd>
          </div>
        )}
        <div className="kv-row">
          <dt>{card.second === undefined ? 'Bonus if complete' : 'Bonus if both full'}</dt>
          <dd className="num">{formatMoney(card.bonus)}</dd>
        </div>
        <div className="kv-row">
          <dt>If missed</dt>
          <dd className="num">{card.missedText}</dd>
        </div>
      </dl>
      <div className="catering-actions">
        <button type="button" className={`${card.accepted ? 'btn-quiet' : 'btn-primary'} catering-btn`} aria-pressed={card.accepted} onClick={toggle}>
          {card.accepted ? 'Cancel order' : 'Accept order'}
        </button>
        <p className="catering-status num" role="status">
          {card.accepted ? `✔ Accepted: ${formatMoney(card.total)} if complete` : `Worth ${formatMoney(card.total)} if complete`}
        </p>
      </div>
      <p className="catering-note">
        {card.second === undefined ? 'Spare dishes on the pass fill it after the walk-ins are served.' : 'Spare dishes on the pass fill both lines after the walk-ins are served; a short line misses the order.'}
      </p>
    </div>
  )
}

/** One add-on group under the dishes (drinks or sides): its own count and cap, same table as the dishes. Nothing when empty. */
function AddOnGroup({
  ctx,
  title,
  item,
  note,
  rows,
  cap,
  readOnly,
  openRecipe,
  onToggleRecipe,
}: {
  ctx: Ctx
  title: string
  item: string
  note: string
  rows: MenuRow[]
  cap: { count: number; cap: number }
  readOnly: boolean
  openRecipe: string | null
  onToggleRecipe: (id: string) => void
}) {
  if (rows.length === 0) return null
  return (
    <>
      <h3 className="menu-group-title">
        <span>{title}</span>
        <span className="num menu-count" aria-live="polite">
          {cap.count} / {cap.cap} on menu{cap.count >= cap.cap ? ' ⚠ full' : ''}
        </span>
      </h3>
      <p className="menu-note">{note}</p>
      <table className="menu-table" role="table" aria-label={title}>
        <thead className="sr-only" role="rowgroup">
          <tr role="row">
            <th role="columnheader">On menu</th>
            <th role="columnheader">{item}</th>
            <th role="columnheader">Price</th>
            <th role="columnheader">Reference price</th>
            <th role="columnheader">Ingredient cost</th>
            <th role="columnheader">Margin</th>
            <th role="columnheader">Served today</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((row) => (
            <Row
              key={row.id}
              ctx={ctx}
              row={row}
              readOnly={readOnly}
              recipeOpen={openRecipe === row.id}
              onToggleRecipe={onToggleRecipe}
              trending={false}
            />
          ))}
        </tbody>
      </table>
    </>
  )
}

export default function MenuPanel({ ctx, snap }: { ctx: Ctx; snap: Snapshot }) {
  const { defs } = ctx.store
  const view = menuView(
    snap.state,
    defs,
    (d) => ingredientCostOf(d, (i) => itemCost(snap.state, defs, i)),
    ingredientCostOf,
  )
  const rows = view.rows.filter((row) => !row.locked && !row.addOn)
  const drinkRows = view.rows.filter((row) => !row.locked && row.addOn && !row.side && !row.dessert)
  const sideRows = view.rows.filter((row) => !row.locked && row.side)
  const dessertRows = view.rows.filter((row) => !row.locked && row.dessert)
  const [openRecipe, setOpenRecipe] = useState<string | null>(null)
  const tableRef = useRef<HTMLTableElement>(null)

  const toggleRecipe = (id: string): void => {
    const next = openRecipe === id ? null : id
    debugLog('[ui]', 'menu recipe', id, next === null ? 'closed' : 'open')
    setOpenRecipe(next)
  }

  const trend = trendView(snap.state, ctx.store.defs)
  const season = seasonView(snap.state, ctx.store.defs)
  const full = view.count >= view.cap
  const lockedLeft = view.rows.some((row) => row.locked)
  return (
    <section className="panel" aria-label="Menu and prices">
      <h2 className="panel-title menu-title">
        <span>Menu</span>
        <span className="num menu-count" aria-live="polite">
          {view.count} / {view.cap} on menu{full ? ' ⚠ full' : ''}
        </span>
      </h2>
      <p className={`menu-note${view.readOnly ? ' menu-note-locked' : ''}`} role="status">
        {view.note === null ? 'Edit the menu and prices, then open for service.' : `🔒 ${view.note}.`}
        {lockedLeft ? ' Locked dishes are on the Upgrades tab.' : ''}
      </p>
      <CateringSection ctx={ctx} snap={snap} />
      <RegularsSection state={snap.state} defs={defs} />
      {season !== null && (
        <div className="season-banner">
          <p className="season-title num">
            <span aria-hidden="true">{season.emoji}</span> {season.name}, {season.progress.toLowerCase()}
          </p>
          <dl className="kv">
            {seasonEffects(season).map((r) => (
              <div key={r.label} className="kv-row">
                <dt>{r.label}</dt>
                <dd className="num">{r.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      {trend !== null && (
        <div className="trend-banner" role="status">
          <p className="trend-text">
            <span aria-hidden="true">🔥</span> {trend.text}
          </p>
          <p className="trend-hint">{trend.hint ?? 'On your menu.'}</p>
        </div>
      )}
      <table className="menu-table" role="table" aria-label="Dishes" ref={tableRef}>
        <thead className="sr-only" role="rowgroup">
          <tr role="row">
            <th role="columnheader">On menu</th>
            <th role="columnheader">Dish</th>
            <th role="columnheader">Price</th>
            <th role="columnheader">Reference price</th>
            <th role="columnheader">Ingredient cost</th>
            <th role="columnheader">Margin</th>
            <th role="columnheader">Served today</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((row) => (
            <Row
              key={row.id}
              ctx={ctx}
              row={row}
              readOnly={view.readOnly}
              recipeOpen={openRecipe === row.id}
              onToggleRecipe={toggleRecipe}
              trending={trend?.dish === row.id}
            />
          ))}
        </tbody>
      </table>
      <AddOnGroup
        ctx={ctx}
        title="Drinks"
        item="Drink"
        note="A drink sells on top of a dish when it waits on any pass. It is not ordered on its own."
        rows={drinkRows}
        cap={view.drinks}
        readOnly={view.readOnly}
        openRecipe={openRecipe}
        onToggleRecipe={toggleRecipe}
      />
      <AddOnGroup
        ctx={ctx}
        title="Sides"
        item="Side"
        note="A side sells on top of a dish when it waits on any pass. A customer takes one drink and one side at most."
        rows={sideRows}
        cap={view.sides}
        readOnly={view.readOnly}
        openRecipe={openRecipe}
        onToggleRecipe={toggleRecipe}
      />
      <AddOnGroup
        ctx={ctx}
        title="Desserts"
        item="Dessert"
        note="A dessert sells on top of a dish when it waits on any pass, after the drink and the side. It melts in half the time of a dish, so make it close to demand."
        rows={dessertRows}
        cap={view.desserts}
        readOnly={view.readOnly}
        openRecipe={openRecipe}
        onToggleRecipe={toggleRecipe}
      />
      {view.count === 0 && (
        <p className="empty empty-warn" role="status">
          ⚠ No dishes on the menu: customers will leave.
        </p>
      )}
    </section>
  )
}
