// Branches tab (GAME_DESIGN 8.1, chain stage): KPI row, the next site with its cost and one primary
// "Open branch" button, and one card per branch with secondary "Refit" and "Retest" buttons and a "Close" button that
// asks first (CloseBranchConfirm). The test day that opens, refits or retests a branch takes about half a second, so the
// panel first shows a busy state, yields one frame so it paints, and only then dispatches the command. Reasons
// are shown under the buttons; closing is only blocked for reasons that also block refitting (not between days,
// chain locked), so the Close button points at the same reason line.
// Each card also shows the site's local tastes, the manager (Hire / Dismiss) and a collapsed local menu form
// (dish checkboxes and a price level), usable with a manager (GAME_DESIGN 8.1).

import { useRef, useState } from 'react'
import { report } from './actions.ts'
import type { Ctx } from './actions.ts'
import { branchCards, branchKpis, localMenuReason, localPriceText, nextSiteView, pausedPantryNote, signedMoney } from './branchesView.ts'
import type { BranchCardView, TasteView } from './branchesView.ts'
import { BRANCH_MENU_PRICE_PERCENTS } from '../sim/constants.ts'
import { canFranchise } from '../sim/franchise.ts'
import CloseBranchConfirm from './CloseBranchConfirm.tsx'
import { debugLog } from './debug.ts'
import type { Snapshot } from './store.ts'
import type { BranchPricePercent, Defs, DishId, GameState } from '../sim/types.ts'

type Pending = 'open' | { id: number; what: 'refit' | 'retest' | 'manager' | 'menu' } | null

function Tastes({ tastes }: { tastes: TasteView[] }) {
  return (
    <ul className="branch-tastes" aria-label="Local tastes">
      {tastes.map((t) => (
        <li key={t.id} className={`branch-taste ${t.percent > 100 ? 'branch-good' : 'branch-bad'}`} title={`${t.name}: ${t.percent}% taste`}>
          <span aria-hidden="true">{t.arrow}</span>
          <span className="sr-only">{t.percent > 100 ? 'More wanted: ' : 'Less wanted: '}</span> {t.name}
        </li>
      ))}
    </ul>
  )
}

type MenuFormProps = {
  card: BranchCardView
  state: GameState
  defs: Defs
  busy: boolean
  applying: boolean
  onApply: (off: DishId[], percent: BranchPricePercent) => void
}

/** The local menu choices; the caller keys it by the applied menu, so it restarts from what the branch runs. */
function LocalMenuForm({ card, state, defs, busy, applying, onApply }: MenuFormProps) {
  const [off, setOff] = useState<DishId[]>(card.off)
  const [percent, setPercent] = useState<BranchPricePercent>(card.pricePercent)
  const reason = localMenuReason(state, defs, card.id, off, percent)
  const reasonId = `menu-reason-${card.id}`
  const toggle = (dish: DishId): void => setOff(off.includes(dish) ? off.filter((d) => d !== dish) : [...off, dish])
  return (
    <>
      <fieldset className="dining-tools" disabled={busy || !card.managed}>
        <legend className="sr-only">Dishes on the local menu</legend>
        {card.menu.map((item) => (
          <label key={item.dish} className="dining-tool">
            <input type="checkbox" checked={!off.includes(item.dish)} onChange={() => toggle(item.dish)} />
            <span>
              <span aria-hidden="true">{item.emoji}</span> {item.name} <span className="num muted">{localPriceText(item, percent, defs)}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <fieldset className="dining-tools" disabled={busy || !card.managed}>
        <legend className="sr-only">Price level</legend>
        {BRANCH_MENU_PRICE_PERCENTS.map((p) => (
          <label key={p} className="dining-tool">
            <input type="radio" name={`price-${card.id}`} checked={percent === p} onChange={() => setPercent(p)} />
            <span className="num">Prices {p}%</span>
          </label>
        ))}
      </fieldset>
      <button type="button" className="btn branch-btn" disabled={busy || reason !== null} aria-describedby={reasonId} onClick={() => onApply(off, percent)}>
        <span className="btn-main">
          {applying ? (
            'Running a test day…'
          ) : (
            <>
              Apply · <span className="num">{card.menuFeeText}</span>
            </>
          )}
        </span>
      </button>
      <p id={reasonId} className="pal-reason">
        {reason === null ? '' : `⚠ ${reason}`}
      </p>
    </>
  )
}

type CardProps = {
  card: BranchCardView
  state: GameState
  defs: Defs
  busy: boolean
  pending: Pending
  onManager: () => void
  onMenu: (off: DishId[], percent: BranchPricePercent) => void
  onRefit: () => void
  onRetest: () => void
  onClose: (button: HTMLButtonElement) => void
}

function BranchCard({ card, state, defs, busy, pending, onManager, onMenu, onRefit, onRetest, onClose }: CardProps) {
  const doing = pending !== null && pending !== 'open' && pending.id === card.id ? pending.what : null
  const disabled = busy || card.refitReason !== null
  const reasonId = `refit-reason-${card.id}`
  const retestReasonId = `retest-reason-${card.id}`
  return (
    <li className="branch-card">
      <div className="branch-head">
        <span className="dish-name">
          <span aria-hidden="true">{card.emoji}</span> {card.name}
        </span>
        <span className={`branch-badge ${card.upToDate ? 'ok' : 'stale'}`}>
          <span aria-hidden="true">{card.upToDate ? '✓' : '⚠'}</span> {card.badge}
        </span>
      </div>
      <dl className="kv">
        <div className="kv-row">
          <dt>Expected per night</dt>
          <dd className="num">{card.expectedText}</dd>
        </div>
        <div className="kv-row">
          <dt>Last tested</dt>
          <dd className="num">{card.lastTestedText}</dd>
        </div>
        <div className="kv-row">
          <dt>Last night</dt>
          <dd className={`num branch-${card.lastNightTone}`}>{card.lastNightText}</dd>
        </div>
        <div className="kv-row">
          <dt>Demand · rent</dt>
          <dd className="num">
            {card.demandText} · {card.rentText}
          </dd>
        </div>
        <div className="kv-row">
          <dt>Local spending</dt>
          <dd className="num">{card.budgetText}</dd>
        </div>
        <div className="kv-row">
          <dt>Manager</dt>
          <dd className="num">
            {card.managed ? 'Hired' : 'None'} · {card.wageText}
          </dd>
        </div>
      </dl>
      {card.seasonHint !== null && <p className="franchise-book rent-hint">{card.seasonHint}</p>}
      <Tastes tastes={card.tastes} />
      {card.rentHint !== null && <p className="franchise-book rent-hint">{card.rentHint}</p>}
      <button
        type="button"
        className="btn branch-btn"
        disabled={busy || card.closeReason !== null}
        aria-describedby={card.closeReason === null ? undefined : reasonId}
        onClick={onManager}
      >
        <span className="btn-main">
          {doing === 'manager' ? 'Running a test day…' : card.managed ? (card.off.length > 0 || card.pricePercent !== 100 ? 'Dismiss manager · standard menu' : 'Dismiss manager') : 'Hire manager'}
        </span>
      </button>
      <details className="branch-menu">
        <summary>Local menu{card.managed ? '' : ' (needs a manager)'}</summary>
        <LocalMenuForm
          key={`${card.pricePercent}|${card.off.join(',')}|${card.menu.map((m) => m.dish).join(',')}`}
          card={card}
          state={state}
          defs={defs}
          busy={busy}
          applying={doing === 'menu'}
          onApply={onMenu}
        />
      </details>
      <button type="button" className="btn branch-btn" disabled={disabled} aria-describedby={reasonId} onClick={onRefit}>
        <span className="btn-main">
          {doing === 'refit' ? (
            'Running a test day…'
          ) : (
            <>
              Refit <span className="num">{card.refitCostText}</span>
            </>
          )}
        </span>
      </button>
      <p id={reasonId} className="pal-reason">
        {card.refitReason === null ? '' : `⚠ ${card.refitReason}`}
      </p>
      <button type="button" className="btn branch-btn" disabled={busy || card.retestReason !== null} aria-describedby={retestReasonId} onClick={onRetest}>
        <span className="btn-main">
          {doing === 'retest' ? (
            'Running a test day…'
          ) : (
            <>
              Retest <span className="num">{card.retestFeeText}</span>
            </>
          )}
        </span>
      </button>
      <p id={retestReasonId} className="pal-reason">
        {card.retestReason === null ? '' : `⚠ ${card.retestReason}`}
      </p>
      <button
        type="button"
        className="btn-danger branch-close"
        disabled={busy || card.closeReason !== null}
        aria-describedby={card.closeReason === null ? undefined : reasonId}
        aria-haspopup="dialog"
        onClick={(e) => onClose(e.currentTarget)}
      >
        Close · refunds <span className="num">{card.closeRefundText}</span>
      </button>
    </li>
  )
}

export default function BranchesPanel({ ctx, snap, onFranchise }: { ctx: Ctx; snap: Snapshot; onFranchise: () => void }) {
  const { store } = ctx
  const state = snap.state
  const [pending, setPending] = useState<Pending>(null)
  const busy = pending !== null
  const kpis = branchKpis(state, store.defs)
  const site = nextSiteView(state, store.defs)
  const cards = branchCards(state, store.defs)
  const pausedNote = pausedPantryNote(state)
  const [closingId, setClosingId] = useState<number | null>(null)
  const closing = cards.find((c) => c.id === closingId)
  const closeButtonRef = useRef<HTMLButtonElement | null>(null)
  const listHeadingRef = useRef<HTMLHeadingElement>(null)

  // Paint the busy label first, then run the test day (it blocks the main thread for a moment).
  const run = (what: Pending, fn: () => void): void => {
    setPending(what)
    setTimeout(() => {
      try {
        fn()
      } finally {
        setPending(null)
      }
    }, 0)
  }
  const open = (): void => {
    debugLog('[ui]', 'open branch')
    run('open', () => {
      if (report(ctx, store.dispatch({ type: 'openBranch' }))) ctx.ui.showToast(`${site?.name ?? 'Branch'} opened`, 'info')
    })
  }
  const refit = (card: BranchCardView): void => {
    debugLog('[ui]', 'refit branch', card.id)
    run({ id: card.id, what: 'refit' }, () => {
      if (report(ctx, store.dispatch({ type: 'refitBranch', id: card.id }))) ctx.ui.showToast(`${card.name} refitted`, 'info')
    })
  }

  /** A command that may rerun the branch's test day: the toast shows the expected net before and after. */
  const retest = (card: BranchCardView, what: 'retest' | 'manager' | 'menu', cmd: Parameters<typeof store.dispatch>[0], done: string): void => {
    debugLog('[ui]', what, card.id)
    run({ id: card.id, what }, () => {
      const testedOn = (): number | undefined => store.getState().branches?.find((b) => b.id === card.id)?.blueprintDay
      const was = testedOn()
      if (!report(ctx, store.dispatch(cmd))) return
      const after = branchCards(store.getState(), store.defs).find((c) => c.id === card.id)?.expectedNet ?? card.expectedNet
      // A retest on a later day has other customers, so the two figures are not a like-for-like comparison.
      const change =
        testedOn() === was
          ? `${signedMoney(card.expectedNet)} → ${signedMoney(after)} / night`
          : `${signedMoney(after)} / night. Before: ${signedMoney(card.expectedNet)}, tested on day ${was}`
      ctx.ui.showToast(`${card.name} ${done}: ${change}`, 'info')
    })
  }
  const retestNow = (card: BranchCardView): void => retest(card, 'retest', { type: 'retestBranch', id: card.id }, 'retested')
  const toggleManager = (card: BranchCardView): void =>
    retest(card, 'manager', { type: 'setManager', id: card.id, hired: !card.managed }, card.managed ? 'manager dismissed' : 'manager hired')
  const applyMenu = (card: BranchCardView, off: DishId[], pricePercent: BranchPricePercent): void =>
    retest(card, 'menu', { type: 'setBranchMenu', id: card.id, off, pricePercent }, 'menu applied')

  const askClose = (card: BranchCardView, button: HTMLButtonElement): void => {
    closeButtonRef.current = button
    setClosingId(card.id)
  }
  const cancelClose = (): void => {
    setClosingId(null)
    closeButtonRef.current?.focus()
  }
  const confirmClose = (card: BranchCardView): void => {
    debugLog('[ui]', 'close branch', card.id)
    setClosingId(null)
    if (report(ctx, store.dispatch({ type: 'closeBranch', id: card.id }))) {
      ctx.ui.showToast(`${card.name} closed: +${card.closeRefundText}`, 'info')
      listHeadingRef.current?.focus() // the card and its button are gone
    } else closeButtonRef.current?.focus()
  }

  return (
    <>
      <section className="panel" aria-label="Chain">
        <h2 className="panel-title">Chain</h2>
        <dl className="branch-kpis">
          <div className="branch-kpi">
            <dt>Branches</dt>
            <dd className="num branch-kpi-value">{kpis.countText}</dd>
          </div>
          <div className="branch-kpi">
            <dt>Last night</dt>
            <dd className={`num branch-kpi-value branch-${kpis.lastNightTone}`}>{kpis.lastNightText}</dd>
            <dd className="num branch-kpi-sub">
              {kpis.lastNightDelta === null ? (
                ' '
              ) : (
                <span className={`sum-delta ${kpis.lastNightDelta.tone}`}>
                  <span aria-hidden="true">{kpis.lastNightDelta.arrow}</span> {kpis.lastNightDelta.text}
                </span>
              )}
            </dd>
          </div>
          <div className="branch-kpi">
            <dt>Chain profit</dt>
            <dd className="num branch-kpi-value money">{kpis.chainProfitText}</dd>
          </div>
        </dl>
        {pausedNote !== null && <p className="franchise-book">{pausedNote}</p>}
      </section>

      <section className="panel" aria-label="Next site">
        <h2 className="panel-title">Next site</h2>
        {site === null ? (
          <p className="empty">Every site is open.</p>
        ) : (
          <div className="goal-action">
            <p className="branch-site">
              <span aria-hidden="true">{site.emoji}</span> {site.name}
            </p>
            <dl className="kv">
              <div className="kv-row">
                <dt>Demand</dt>
                <dd className="num">{site.demandText}</dd>
              </div>
              <div className="kv-row">
                <dt>Rent</dt>
                <dd className="num">{site.rentText}</dd>
              </div>
              <div className="kv-row">
                <dt>Local spending</dt>
                <dd className="num">{site.budgetText}</dd>
              </div>
              <div className="kv-row">
                <dt>Kitchen copy</dt>
                <dd className="num">{site.valueText}</dd>
              </div>
              <div className="kv-row">
                <dt>Opening fee</dt>
                <dd className="num">{site.feeText}</dd>
              </div>
            </dl>
            {site.rentHint !== null && <p className="franchise-book rent-hint">{site.rentHint}</p>}
            <Tastes tastes={site.tastes} />
            <button
              type="button"
              className="btn-primary goal-btn"
              disabled={busy || site.reason !== null}
              aria-describedby="open-reason"
              onClick={open}
            >
              {pending === 'open' ? (
                'Running a test day…'
              ) : (
                <>
                  Open branch · <span className="num">{site.totalText}</span>
                </>
              )}
            </button>
            <p id="open-reason" className={`goal-reason${site.reason === null ? ' ready' : ''}`}>
              {site.reason === null ? 'The kitchen is copied and tested for one day first.' : `⚠ ${site.reason}`}
            </p>
          </div>
        )}
      </section>

      <section className="panel" aria-label="Your branches">
        <h2 ref={listHeadingRef} className="panel-title" tabIndex={-1}>
          Your branches
        </h2>
        {cards.length === 0 ? (
          <p className="empty">No branches open. Open one above.</p>
        ) : (
          <ul className="upgrade-list">
            {cards.map((c) => (
              <BranchCard
                key={c.id}
                card={c}
                state={state}
                defs={store.defs}
                onManager={() => toggleManager(c)}
                onMenu={(off, percent) => applyMenu(c, off, percent)}
                busy={busy}
                pending={pending}
                onRefit={() => refit(c)}
                onRetest={() => retestNow(c)}
                onClose={(button) => askClose(c, button)}
              />
            ))}
          </ul>
        )}
      </section>

      {canFranchise(state) && (
        <section className="panel" aria-label="Franchise">
          <h2 className="panel-title">Franchise</h2>
          <p className="empty">The chain is built. Sell it and start a new stall with permanent perks.</p>
          <button type="button" className="btn-primary goal-btn" onClick={onFranchise}>
            Franchise out…
          </button>
        </section>
      )}

      {closing !== undefined && (
        <CloseBranchConfirm
          name={closing.name}
          refundText={closing.closeRefundText}
          onCancel={cancelClose}
          onConfirm={() => confirmClose(closing)}
        />
      )}
    </>
  )
}
