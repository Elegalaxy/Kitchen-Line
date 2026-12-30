// Station recipes (chopper, fryer, stove). Ticks per item are provisional
// (plan 2.5: chopper 20, fryer 60, stove 60). Step 18 balance (GAME_DESIGN 5.3): fryer was 40; at
// 60 one fryer is busy for the whole rush from about 4 stars and is the visible bottleneck at the
// restaurant tier (about 38 of the 40 fries it can make in a day, orders waiting 10 to 17 s). Assembler recipes are the dishes'
// `inputs` in dishes.ts (plan 2.6).

import type { StationRecipe } from '../sim/types.ts'

const CHOP_TICKS = 20
const FRY_TICKS = 60
const COOK_TICKS = 60
// Drinks pack (GAME_DESIGN 5.4), provisional.
const BLEND_TICKS = 40
// Oven pack (GAME_DESIGN 5.3, 5.4), provisional: one bake takes 6 s (round 1; 8 s before), so one oven makes about 40 pizzas a day.
const BAKE_TICKS = 60
// Dessert pack (GAME_DESIGN 5.3, 5.4), provisional: one freeze takes 6 s.
const FREEZE_TICKS = 60
// Pasta line (GAME_DESIGN 5.3, 5.4), provisional: one boil takes 6 s.
const BOIL_TICKS = 60

export const STATION_RECIPES: StationRecipe[] = [
  { station: 'chopper', input: 'potato', output: 'potatoStrips', ticks: CHOP_TICKS },
  { station: 'chopper', input: 'tomato', output: 'slicedTomato', ticks: CHOP_TICKS },
  { station: 'chopper', input: 'lettuce', output: 'choppedLettuce', ticks: CHOP_TICKS },
  { station: 'fryer', input: 'potatoStrips', output: 'fries', ticks: FRY_TICKS },
  // Dish pack (GAME_DESIGN 5.4): fish shares the fryer with fries, same time.
  { station: 'fryer', input: 'fish', output: 'friedFish', ticks: FRY_TICKS },
  { station: 'stove', input: 'patty', output: 'cookedPatty', ticks: COOK_TICKS },
  { station: 'stove', input: 'rice', output: 'cookedRice', ticks: COOK_TICKS },
  { station: 'stove', input: 'slicedTomato', output: 'soup', ticks: COOK_TICKS },
  // Seasons (GAME_DESIGN 5.4): pumpkin soup is a station dish like soup.
  { station: 'stove', input: 'pumpkin', output: 'pumpkinSoup', ticks: COOK_TICKS },
  // Drinks pack (GAME_DESIGN 5.4): lemonade from a lemon, smoothie from chopped fruit; both are station dishes.
  { station: 'chopper', input: 'fruit', output: 'choppedFruit', ticks: CHOP_TICKS },
  { station: 'blender', input: 'lemon', output: 'lemonade', ticks: BLEND_TICKS },
  { station: 'blender', input: 'choppedFruit', output: 'smoothie', ticks: BLEND_TICKS },
  // Oven pack (GAME_DESIGN 5.4): dough is rolled on a chopper, the oven bakes rolled dough into crust (pizza base) or dough straight into garlic bread.
  { station: 'chopper', input: 'dough', output: 'rolledDough', ticks: CHOP_TICKS },
  { station: 'oven', input: 'rolledDough', output: 'crust', ticks: BAKE_TICKS },
  { station: 'oven', input: 'dough', output: 'garlicBread', ticks: BAKE_TICKS },
  // Dessert pack (GAME_DESIGN 5.4): milk freezes into ice cream; the sundae is an assembler dish (ice cream + chopped fruit).
  { station: 'freezer', input: 'milk', output: 'iceCream', ticks: FREEZE_TICKS },
  // Pasta line (GAME_DESIGN 5.4): rolled dough boils into fresh pasta; spaghetti and mac and cheese are assembler dishes.
  { station: 'boiler', input: 'rolledDough', output: 'pasta', ticks: BOIL_TICKS },
  // Sushi line (GAME_DESIGN 5.4): the chopper slices cucumber and fish (fish still fries too); fish sushi and cucumber roll are assembler dishes.
  { station: 'chopper', input: 'cucumber', output: 'slicedCucumber', ticks: CHOP_TICKS },
  { station: 'chopper', input: 'fish', output: 'slicedFish', ticks: CHOP_TICKS },
]
