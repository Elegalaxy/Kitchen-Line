// Branch sites for the chain stage (GAME_DESIGN 8.1). Provisional numbers: `demandPercent` scales the arrival
// chance of the branch's test day, `rent` is charged every night (cents). A branch gets one site, picked by a
// hash among the sites not used yet (sim/branches.ts `nextArea`). `tastePercent` / `budgetPercent` are the local
// tastes of the test day (unlisted = 100).

import type { BranchAreaDef } from '../sim/types.ts'

export const BRANCH_AREAS: BranchAreaDef[] = [
  { id: 'suburb', name: 'Quiet suburb', emoji: '🏡', demandPercent: 80, rent: 6000, tastePercent: { soup: 125, salad: 125, fries: 75 } },
  { id: 'college', name: 'College town', emoji: '🎓', demandPercent: 100, rent: 9000, tastePercent: { fries: 125, riceBowl: 125, salad: 75 }, budgetPercent: 90 },
  { id: 'riverside', name: 'Riverside', emoji: '🌊', demandPercent: 110, rent: 11000, tastePercent: { fishAndChips: 150, salad: 125, soup: 75 } },
  { id: 'oldTown', name: 'Old town', emoji: '🏛️', demandPercent: 120, rent: 14000, tastePercent: { soup: 150, sandwich: 125 }, budgetPercent: 110 },
  { id: 'station', name: 'Station square', emoji: '🚉', demandPercent: 140, rent: 19000, tastePercent: { sandwich: 150, fries: 125, soup: 75 } },
]
