// All content defs, handed to the sim as `DEFS`.

import type { Defs } from '../sim/types.ts'
import { BRANCH_AREAS } from './branchAreas.ts'
import { BUILDINGS } from './buildings.ts'
import { DINING } from './dining.ts'
import { DISHES } from './dishes.ts'
import { EXPANSIONS } from './expansions.ts'
import { GOALS } from './goals.ts'
import { ITEMS } from './items.ts'
import { PERKS } from './perks.ts'
import { PRESTIGE_TIERS } from './prestige.ts'
import { FLAGSHIP_RENT } from './rent.ts'
import { REVIEW_TEMPLATES } from './reviewText.ts'
import { SEASONS } from './seasons.ts'
import { STATION_RECIPES } from './recipes.ts'
import { REGULAR_NAMES } from './regularNames.ts'
import { UPGRADES } from './upgrades.ts'

export const DEFS: Defs = {
  items: ITEMS,
  buildings: BUILDINGS,
  stationRecipes: STATION_RECIPES,
  dishes: DISHES,
  reviewTemplates: REVIEW_TEMPLATES,
  goals: GOALS,
  expansions: EXPANSIONS,
  upgrades: UPGRADES,
  branchAreas: BRANCH_AREAS,
  seasons: SEASONS,
  perks: PERKS,
  prestige: PRESTIGE_TIERS,
  flagshipRent: FLAGSHIP_RENT,
  dining: DINING,
  regularNames: REGULAR_NAMES,
}
