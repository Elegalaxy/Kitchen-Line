import { useEffect, useState } from 'react'
import { canFranchise } from '../sim/franchise.ts'
import { prestigeOf } from '../sim/prestige.ts'
import type { Defs } from '../sim/types.ts'
import { handleHotkey, report, togglePantriesAction } from './actions.ts'
import type { Ctx } from './actions.ts'
import GridCanvas from './canvas/GridCanvas.tsx'
import DaySummary from './DaySummary.tsx'
import { debugLog } from './debug.ts'
import EndScreen from './EndScreen.tsx'
import FranchiseModal from './FranchiseModal.tsx'
import GoalTracker from './GoalTracker.tsx'
import { DIR_NAME } from './format.ts'
import { interpretKey } from './hotkeys.ts'
import { hasVariant, variantName } from './palette.ts'
import { startLoop } from './loop.ts'
import { attachSound } from './sound/controller.ts'
import OrdersStrip from './OrdersStrip.tsx'
import SidePanel from './SidePanel.tsx'
import { getBrowserStorage } from './persistence.ts'
import MetaNotice from './MetaNotice.tsx'
import SaveNotice from './SaveNotice.tsx'
import ServiceWarning from './ServiceWarning.tsx'
import { serviceIssues } from './serviceReadiness.ts'
import type { ServiceIssue } from './serviceReadiness.ts'
import { getGameSession } from './session.ts'
import { clearTutorialDone, clearTutorialHelp, guideHiddenForRun, newGameRearmsGuide, readTutorialDone } from './tutorialLatch.ts'
import { useSnapshot } from './store.ts'
import Toast from './Toast.tsx'
import TileInfo from './TileInfo.tsx'
import TopBar from './TopBar.tsx'
import TutorialCard from './TutorialCard.tsx'
import type { KitChoices } from './franchiseView.ts'
import { createUiStore, useUi } from './uiState.ts'
import type { UiState } from './uiState.ts'

function isTextField(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)
}

function isGrid(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && target.classList.contains('grid-canvas')
}

/** One line under the grid saying what the current tool does and which keys apply. */
function hintFor(defs: Defs, ui: UiState): string {
  if (ui.tool === 'remove') return 'Sell mode: click a building to sell it (100% refund). Esc to cancel.'
  if (ui.tool === 'pause') return 'Pause mode: click each pantry to pause or resume it. Esc to cancel.'
  if (ui.tool === null) {
    return 'Select mode: click a building to inspect it, or pick a building from the build palette. Keyboard: focus the grid, arrow keys move, Enter acts.'
  }
  const name = ui.fast && hasVariant(defs, ui.tool) ? variantName(defs, ui.tool) : defs.buildings[ui.tool].name
  const how = ui.tool === 'belt' ? 'drag to draw a line' : 'click to place'
  return `${name}, facing ${DIR_NAME[ui.dir]}: ${how}. R rotates, Esc cancels.`
}

export default function App() {
  const session = getGameSession()
  const store = session.store
  const [notice, setNotice] = useState(session.notice)
  const [uiStore] = useState(() => {
    const ui = createUiStore()
    if (guideHiddenForRun(session.meta.runsCompleted) || readTutorialDone(getBrowserStorage())) ui.set({ guideDone: true })
    return ui
  })
  const [franchiseOpen, setFranchiseOpen] = useState(false)
  const [metaNotice, setMetaNotice] = useState(session.metaNotice)
  const newGame = (): void => {
    session.newGame()
    const rearm = newGameRearmsGuide(session.meta.runsCompleted)
    if (rearm) {
      clearTutorialDone(getBrowserStorage())
      clearTutorialHelp(getBrowserStorage())
    }
    uiStore.set({ hintsHidden: false, selectedId: null, tool: null, fast: false, guideDone: !rearm, tab: 'build' })
    setNotice(null)
  }
  const franchiseOut = (picks: string[], kit: KitChoices): { ok: true } | { ok: false; reason: string } => {
    const out = session.franchiseOut(picks, kit)
    if (out.ok) {
      uiStore.set({ hintsHidden: false, selectedId: null, tool: null, fast: false, guideDone: true, tab: 'build' })
      setNotice(null)
      setFranchiseOpen(false)
    }
    return out
  }
  const snap = useSnapshot(store)
  const ui = useUi(uiStore)
  const ctx: Ctx = { store, ui: uiStore }
  const [serviceWarning, setServiceWarning] = useState<ServiceIssue[]>([])
  const openService = (): void => {
    setServiceWarning([])
    report(ctx, store.dispatch({ type: 'openService' }))
  }
  const requestOpenService = (): void => {
    const state = store.getState()
    if (state.phase !== 'build') return
    const issues = serviceIssues(state, store.defs)
    debugLog('[ui]', 'pre-service route check', issues.map(({ dish }) => dish))
    if (issues.length === 0) openService()
    else setServiceWarning(issues)
  }

  useEffect(() => {
    debugLog('[ui]', 'app mounted')
    const stop = startLoop(store)
    const stopSound = attachSound(store)
    const actions: Ctx = { store, ui: uiStore }
    // Keep Space's native activation on focused controls. The grid and page
    // background have no activation of their own, so Space can pause there.
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.defaultPrevented || isTextField(e.target)) return
      if (e.code === 'Space') {
        if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
        if (e.target !== document.body && e.target !== document.documentElement && !isGrid(e.target)) return
        e.preventDefault()
        if (!e.repeat) store.togglePause()
        return
      }
      const action = interpretKey(e)
      if (action === null) return
      if (e.repeat && action.type !== 'move') return
      if (handleHotkey(actions, action, isGrid(e.target))) e.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      stop()
      stopSound()
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [store, uiStore])

  return (
    <main className="app">
      <TopBar ctx={ctx} store={store} snap={snap} run={session.meta.runsCompleted + 1} reachedTier={prestigeOf(session.meta)}
        onNewGame={newGame} onOpenService={requestOpenService} />
      {serviceWarning.length > 0 && (
        <ServiceWarning issues={serviceWarning} onCancel={() => setServiceWarning([])} onOpen={openService} />
      )}
      {metaNotice !== null && <MetaNotice reason={metaNotice} onDismiss={() => setMetaNotice(null)} />}
      {snap.state.phase === 'summary' && (
        <DaySummary state={snap.state} defs={store.defs} onDismiss={() => store.dispatch({ type: 'dismissSummary' })}
          onTogglePantries={() => togglePantriesAction(ctx)}
        />
      )}
      {snap.state.phase === 'won' && !franchiseOpen && (
        <EndScreen
          state={snap.state}
          defs={store.defs}
          meta={session.meta}
          onKeepPlaying={() => store.dispatch({ type: 'dismissSummary' })}
          onFranchise={() => setFranchiseOpen(true)}
        />
      )}
      {franchiseOpen && canFranchise(snap.state) && (
        <FranchiseModal
          state={snap.state}
          meta={session.meta}
          defs={store.defs}
          onClose={() => setFranchiseOpen(false)}
          onFranchise={franchiseOut}
        />
      )}
      <div className="workspace">
        <div className="stage">
          <GoalTracker snap={snap} defs={store.defs} />
          <OrdersStrip state={snap.state} defs={store.defs} />
          <div className="play">
            <TutorialCard ctx={ctx} snap={snap} ui={ui} onOpenService={requestOpenService} />
            <div className="play-main">
              <GridCanvas store={store} ui={uiStore} />
              <TileInfo state={snap.state} defs={store.defs} ui={ui} />
              <p className="hint">
                {hintFor(store.defs, ui)}
                {ui.tool === 'belt' && <span className="touch-hint"> Touch: drag with two fingers to pan.</span>}
              </p>
            </div>
          </div>
        </div>
        <SidePanel ctx={ctx} snap={snap} ui={ui} onFranchise={() => setFranchiseOpen(true)} />
      </div>
      {notice !== null && <SaveNotice reason={notice} onStartNew={newGame} />}
      <Toast toast={ui.toast} />
    </main>
  )
}
