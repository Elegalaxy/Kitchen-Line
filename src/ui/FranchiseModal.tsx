// Franchise modal (GAME_DESIGN 8.2): the only place perks are bought. Shows the points earned this run
// in four parts, the balance after the picks, the perk cards (level, next cost, next effect, Buy
// disabled with its reason), the house rules (the same cards plus a "Use in run N" toggle and the slots
// used), what is kept, the blueprint library (which slot saves this run's kitchen, and
// once the Starter kitchen perk is owned which saved kitchen starts the next run), and one primary button
// that opens the confirm dialog. Picks are local until the player confirms; "Back" (or Esc) leaves without
// changing anything. Focus starts on the heading (like the day summary); a sticky footer keeps the
// points left, the play tier and the actions visible while the rest of the dialog scrolls.

import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import type { Defs, GameState, MetaState } from '../sim/types.ts'
import { debugLog } from './debug.ts'
import FranchiseConfirm from './FranchiseConfirm.tsx'
import PrestigeConfirm from './PrestigeConfirm.tsx'
import { franchiseView } from './franchiseView.ts'
import type { KitChoices, PerkCardView, SlotView } from './franchiseView.ts'
import { handleModalKeys } from './modalKeys.ts'

function Row({ k, v, strong }: { k: string; v: ReactNode; strong?: boolean }) {
  return (
    <div className={`sum-row${strong ? ' total' : ''}`}>
      <dt>{k}</dt>
      <dd className="num">{v}</dd>
    </div>
  )
}

/** A radio list: one option per slot plus a last "none" option (value null). */
function SlotChoice({
  name,
  legend,
  note,
  slots,
  selected,
  noneLabel,
  onSelect,
  selectable,
}: {
  name: string
  legend: string
  note?: string
  slots: SlotView[]
  selected: number | null
  noneLabel: string
  onSelect: (slot: number | null) => void
  selectable: (s: SlotView) => boolean
}) {
  return (
    <fieldset className="kit-choice">
      <legend className="franchise-h">{legend}</legend>
      {note !== undefined && <p className="franchise-book">{note}</p>}
      {slots.map((s) => (
        <label key={s.slot} className={`kit-option${selectable(s) ? '' : ' kit-option-off'}`}>
          <input type="radio" name={name} checked={selected === s.slot} disabled={!selectable(s)} onChange={() => onSelect(s.slot)} />
          <span className="kit-slot">{s.name}</span>
          <span className={`kit-text${s.empty ? ' kit-empty' : ''}`}>
            {s.text}
            {s.warning !== null && (
              <span className="kit-warning">
                <span aria-hidden="true">⚠ </span>
                {s.warning}
              </span>
            )}
          </span>
        </label>
      ))}
      <label className="kit-option">
        <input type="radio" name={name} checked={selected === null} onChange={() => onSelect(null)} />
        <span className="kit-text">{noneLabel}</span>
      </label>
    </fieldset>
  )
}

/** One perk or house rule: level, effects, cost, Buy (disabled with its reason); `children` adds the rule toggle. */
function PerkCard({
  card: c,
  onBuy,
  onUndo,
  children,
}: {
  card: PerkCardView
  onBuy: () => void
  onUndo: () => void
  children?: ReactNode
}) {
  const reasonId = `perk-reason-${c.id}`
  return (
    <li className="perk-card">
      <div className="perk-head">
        <span className="dish-name">
          <span aria-hidden="true">{c.emoji}</span> {c.name}
        </span>
        <span className={`branch-badge${c.nextCost === null ? ' ok' : ''}`}>
          {c.nextCost === null && <span aria-hidden="true">✓ </span>}
          {c.levelText}
        </span>
      </div>
      <dl className="kv">
        <div className="kv-row">
          <dt>Now</dt>
          <dd>{c.currentEffect}</dd>
        </div>
        <div className="kv-row">
          <dt>Next level</dt>
          <dd>{c.nextEffect ?? '–'}</dd>
        </div>
        {c.kitText !== null && (
          <div className="kv-row">
            <dt>Saved kitchen</dt>
            <dd>{c.kitText}</dd>
          </div>
        )}
        <div className="kv-row">
          <dt>Cost</dt>
          <dd className="num">{c.costText}</dd>
        </div>
      </dl>
      <div className="perk-actions">
        <button type="button" className="btn goal-btn perk-buy" disabled={!c.canBuy} aria-describedby={reasonId} onClick={onBuy}>
          Buy
        </button>
        {c.pending > 0 && (
          <button type="button" className="btn-quiet" onClick={onUndo}>
            Undo
          </button>
        )}
      </div>
      <p id={reasonId} className="pal-reason">
        {c.reason === null ? '' : `⚠ ${c.reason}`}
      </p>
      {children}
    </li>
  )
}

export default function FranchiseModal({
  state,
  meta,
  defs,
  onClose,
  onFranchise,
}: {
  state: GameState
  meta: MetaState
  defs: Defs
  onClose: () => void
  onFranchise: (picks: string[], kit: KitChoices) => { ok: true } | { ok: false; reason: string }
}) {
  const [picks, setPicks] = useState<string[]>([])
  // undefined = the default (first empty slot to save into, the newest saved kitchen to start with)
  const [saveSlot, setSaveSlot] = useState<number | null | undefined>(undefined)
  const [useSlot, setUseSlot] = useState<number | null | undefined>(undefined)
  const [activeRules, setActiveRules] = useState<string[] | undefined>(undefined)
  const [rankUp, setRankUp] = useState(false)
  // undefined = the stored choice, else the tier reached (a rank-up resets it: the new tier is the default)
  const [playTier, setPlayTier] = useState<number | undefined>(undefined)
  const [rankConfirming, setRankConfirming] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const startRef = useRef<HTMLButtonElement>(null)
  const rankRef = useRef<HTMLButtonElement>(null)
  const returnFocusRef = useRef<HTMLElement | null>(null)
  useEffect(() => {
    // Open at the top: the heading and the reset / carry-over summary come first.
    if (dialogRef.current !== null) dialogRef.current.scrollTop = 0
    headingRef.current?.focus({ preventScroll: true })
    debugLog('[ui]', 'franchise dialog open')
  }, [])
  useEffect(() => {
    if (confirming || rankConfirming) return
    const el = returnFocusRef.current
    if (el === null) return
    returnFocusRef.current = null
    if (el.isConnected) el.focus({ preventScroll: true })
    else headingRef.current?.focus({ preventScroll: true })
  }, [confirming, rankConfirming])
  const view = franchiseView(state, meta, defs, picks, { saveSlot, useSlot, activeRules, rankUp, playTier })
  const nestedOpen = confirming || rankConfirming
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    handleModalKeys(e, dialogRef.current)
    // Nested confirm owns Escape while it is open; the run resets only after the explicit confirm.
    if (e.key === 'Escape' && !nestedOpen) onClose()
  }
  const confirm = (): void => {
    debugLog('[ui]', 'franchise final confirm', { run: view.nextRun, left: view.left, playTier: view.playTier })
    const out = onFranchise(picks, { saveSlot: view.saveSelected, useSlot: view.useSelected, activeRules: view.rulesSelected, rankUp: view.rankChosen, playTier: view.playTier })
    if (!out.ok) setError(out.reason)
  }
  const openSell = (): void => {
    returnFocusRef.current = startRef.current
    debugLog('[ui]', 'franchise confirm opened')
    setConfirming(true)
  }
  const cancelSell = (): void => {
    debugLog('[ui]', 'franchise confirm cancelled')
    setConfirming(false)
    setError(null)
  }
  const openRank = (): void => {
    returnFocusRef.current = rankRef.current
    debugLog('[ui]', 'prestige confirm opened')
    setRankConfirming(true)
  }
  const cancelRank = (): void => {
    debugLog('[ui]', 'prestige confirm cancelled')
    setRankConfirming(false)
  }
  const playTierName = view.playTiers[view.playTier]?.name ?? `Tier ${view.playTier}`
  const undoPick = (id: string): void => {
    const at = picks.lastIndexOf(id)
    if (at >= 0) setPicks(picks.filter((_, i) => i !== at))
  }
  const buy = (id: string): void => setPicks([...picks, id])
  const toggleRule = (id: string): void => {
    const on = view.rulesSelected ?? []
    setActiveRules(on.includes(id) ? on.filter((x) => x !== id) : [...on, id])
  }
  return (
    <>
      <div className="modal-backdrop">
        <div
          ref={dialogRef}
          className="modal franchise-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="franchise-title"
          onKeyDown={onKeyDown}
          onKeyUp={(e) => e.stopPropagation()}
        >
          <h2 id="franchise-title" ref={headingRef} className="sum-title" tabIndex={-1}>
            <span aria-hidden="true">🏬</span> Franchise out
          </h2>
          <p className="end-lead">Sell the chain and start run {view.nextRun} with a new stall. Spend your points on perks first.</p>

          <div className="franchise-carry">
            <section aria-labelledby="franchise-reset">
              <h3 id="franchise-reset" className="franchise-h">
                What resets
              </h3>
              <ul className="franchise-kept">
                {view.resetItems.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </section>
            <section aria-labelledby="franchise-carry">
              <h3 id="franchise-carry" className="franchise-h">
                What carries over
              </h3>
              <ul className="franchise-kept">
                {view.carryItems.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </section>
          </div>

          <div className="franchise-top">
            <section aria-label="Points earned this run">
              <h3 className="franchise-h">Points earned</h3>
              <dl className="sum-kv">
                {view.rows.map((r) => (
                  <Row key={r.id} k={r.label} v={r.text} />
                ))}
                <Row k="Earned this run" v={`+${view.earned}`} strong />
                <Row k="Held before" v={view.balanceBefore} />
                <Row k="Spent on perks" v={`−${view.spent}`} />
                {view.prestigeSpent > 0 && <Row k="Spent on prestige" v={`−${view.prestigeSpent}`} />}
                <Row k="Points left" v={<span className="franchise-left">{view.left}</span>} strong />
              </dl>
            </section>
            <section aria-label="Kept for the next run">
              <h3 className="franchise-h">Kept</h3>
              <ul className="franchise-kept">
                <li>
                  <span aria-hidden="true">📖</span> {view.bookText}
                </li>
                <li>
                  <span aria-hidden="true">✓</span> {view.kept[1]}
                </li>
              </ul>
              <p className="franchise-book">{view.bookNames.join(', ')}</p>
            </section>
          </div>

          <section aria-label="Perks">
            <h3 className="franchise-h">Perks</h3>
            <ul className="perk-grid">
              {view.cards.map((c) => (
                <PerkCard key={c.id} card={c} onBuy={() => buy(c.id)} onUndo={() => undoPick(c.id)} />
              ))}
            </ul>
          </section>

          {(view.prestige.nextName !== null || view.prestige.currentText !== 'Tier 0') && (
            <section aria-label="Prestige" className="prestige-section">
              <h3 className="franchise-h">Prestige</h3>
              <dl className="kv">
                <div className="kv-row">
                  <dt>Tier</dt>
                  <dd className="num">{view.prestige.currentText}</dd>
                </div>
                <div className="kv-row">
                  <dt>Next</dt>
                  <dd className="num">{view.prestige.nextText}</dd>
                </div>
                <div className="kv-row">
                  <dt>Cost (FP)</dt>
                  <dd className="num">{view.prestige.costText}</dd>
                </div>
                <div className="kv-row">
                  <dt>Unlocks</dt>
                  <dd>{view.prestige.unlocks.length === 0 ? '–' : view.prestige.unlocks.join(', ')}</dd>
                </div>
                <div className="kv-row">
                  <dt>Challenge</dt>
                  <dd className="num">{view.prestige.challengeText}</dd>
                </div>
                {view.prestige.patienceText !== null && (
                  <div className="kv-row">
                    <dt>Customer patience</dt>
                    <dd className="num stat-bad">{view.prestige.patienceText}</dd>
                  </div>
                )}
                <div className="kv-row">
                  <dt>Bonus</dt>
                  <dd className="num">{view.prestige.bonusText}</dd>
                </div>
              </dl>
              <div className="perk-actions">
                {view.rankChosen ? (
                  <>
                    <span className="branch-badge ok">
                      <span aria-hidden="true">✓ </span>
                      Rank up chosen
                    </span>
                    <button type="button" className="btn-quiet" onClick={() => {
                        setRankUp(false)
                        setPlayTier(undefined)
                      }}>
                      Undo
                    </button>
                  </>
                ) : (
                  <button
                    ref={rankRef}
                    type="button"
                    className="btn goal-btn perk-buy"
                    disabled={!view.prestige.canRank}
                    aria-describedby="prestige-reason"
                    onClick={openRank}
                  >
                    Rank up{view.prestige.nextName === null ? '' : ` to ${view.prestige.nextName}`}
                  </button>
                )}
              </div>
              <p id="prestige-reason" className="pal-reason">
                {view.rankChosen || view.prestige.reason === null ? '' : `⚠ ${view.prestige.reason}`}
              </p>
            </section>
          )}

          {view.playTiers.length > 1 && (
            <section aria-label="Play next run at" className="play-tier-section">
              <fieldset className="kit-choice">
                <legend className="franchise-h">Play next run at</legend>
                <p className="franchise-book">The tier you reached stays. Every effect follows the tier you play: rent, points, rule slots, branch limit and customers.</p>
                {view.playTiers.map((o) => (
                  <label key={o.tier} className="kit-option tier-option">
                    <input
                      type="radio"
                      name="play-tier"
                      checked={o.selected}
                      aria-checked={o.selected}
                      onChange={() => {
                        debugLog('[ui]', 'franchise play tier', o.tier)
                        setPlayTier(o.tier)
                      }}
                    />
                    <span className="tier-name">
                      {o.name}
                      {o.reached && <span className="branch-badge"> reached</span>}
                    </span>
                    <dl className="tier-stats">
                      <div>
                        <dt>Rent</dt>
                        <dd className="num">{o.rent}</dd>
                      </div>
                      <div>
                        <dt>Points</dt>
                        <dd className="num">{o.points}</dd>
                      </div>
                      <div>
                        <dt>Rule slots</dt>
                        <dd className="num">{o.slots}</dd>
                      </div>
                      <div>
                        <dt>Branches</dt>
                        <dd className="num">{o.branches}</dd>
                      </div>
                      {o.patience !== null && (
                        <div>
                          <dt>Patience</dt>
                          <dd className="num stat-bad">{o.patience}</dd>
                        </div>
                      )}
                    </dl>
                  </label>
                ))}
              </fieldset>
            </section>
          )}

          {view.ruleCards.length > 0 && (
            <section aria-label="House rules">
              <h3 className="franchise-h">House rules</h3>
              <p className="franchise-book">Bought once, kept for good. The rules you switch on apply for the whole of run {view.nextRun}.</p>
              <dl className="sum-kv rule-slots">
                <Row k="Rule slots" v={view.slotsText} strong />
              </dl>
              <ul className="perk-grid">
                {view.ruleCards.map((c) => {
                  const toggleId = `rule-reason-${c.id}`
                  return (
                    <PerkCard key={c.id} card={c} onBuy={() => buy(c.id)} onUndo={() => undoPick(c.id)}>
                      <button
                        type="button"
                        className="btn goal-btn rule-toggle"
                        aria-pressed={c.on}
                        aria-label={`Use ${c.name} in run ${view.nextRun}`}
                        aria-describedby={toggleId}
                        disabled={!c.canToggle}
                        onClick={() => toggleRule(c.id)}
                      >
                        <span aria-hidden="true">{c.on ? '☑' : '☐'}</span> Use in run {view.nextRun}
                      </button>
                      <p id={toggleId} className="pal-reason rule-reason">
                        {c.toggleReason === null ? '' : `⚠ ${c.toggleReason}`}
                      </p>
                    </PerkCard>
                  )
                })}
              </ul>
            </section>
          )}

          {view.runKitText !== null && (
            <section aria-label="Blueprint library">
              <h3 className="franchise-h">Blueprint library</h3>
              <SlotChoice
                name="save-slot"
                legend="Save this run's kitchen"
                note={`This run's stall kitchen: ${view.runKitText}. Saving into a full slot replaces it.`}
                slots={view.saveSlots}
                selected={view.saveSelected}
                noneLabel="Don't save"
                onSelect={setSaveSlot}
                selectable={() => true}
              />
            </section>
          )}
          {view.kitOwned && view.useSlots.some((x) => !x.empty) && (
            <section aria-label="Next run's kitchen">
              <SlotChoice
                name="use-slot"
                legend="Start run with"
                note="The Starter kitchen builds this saved kitchen free on day 1."
                slots={view.useSlots}
                selected={view.useSelected}
                noneLabel="None (start empty)"
                onSelect={setUseSlot}
                selectable={(x) => !x.empty && x.warning === null}
              />
            </section>
          )}

          {view.blocked !== null && (
            <p className="goal-reason">
              <span aria-hidden="true">⚠</span> {view.blocked}
            </p>
          )}
          <div className="franchise-footer">
            <div className="franchise-footer-meta">
              <span>
                Points left <span className="franchise-left num">{view.left}</span>
              </span>
              <span className="franchise-footer-tier">{playTierName}</span>
            </div>
            <div className="confirm-actions">
              <button type="button" className="btn-quiet" onClick={onClose}>
                Back
              </button>
              <button ref={startRef} type="button" className="btn-primary" disabled={view.blocked !== null} onClick={openSell}>
                {view.startLabel}
              </button>
            </div>
          </div>
        </div>
      </div>
      {rankConfirming && (
        <PrestigeConfirm
          tierText={view.prestige.nextText}
          costText={view.prestige.costText}
          unlocks={view.prestige.unlocks}
          challengeText={view.prestige.challengeText}
          bonusText={view.prestige.bonusText}
          patienceText={view.prestige.patienceText}
          onCancel={cancelRank}
          onConfirm={() => {
            setRankUp(true)
            setPlayTier(undefined)
            returnFocusRef.current = headingRef.current
            setRankConfirming(false)
          }}
        />
      )}
      {confirming && (
        <FranchiseConfirm
          run={view.nextRun}
          rows={view.confirmRows}
          error={error}
          onCancel={cancelSell}
          onConfirm={confirm}
        />
      )}
    </>
  )
}
