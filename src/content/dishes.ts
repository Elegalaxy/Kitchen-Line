// Dishes. Reference prices and recipe unlock costs are in cents and provisional
// (GAME_DESIGN 6.1 and 5.4, plan 2.5). Popularity is the taste draw weight.
// Fries, soup and pumpkin soup are made by stations; the others by an assembler from `inputs`.
// Fries and salad start unlocked.

import type { DishDef } from '../sim/types.ts'
import { ITEMS } from './items.ts'
import { STATION_RECIPES } from './recipes.ts'

const list: DishDef[] = [
  { id: 'fries', name: 'Fries', emoji: '🍟', refPrice: 300, popularity: 3, startsUnlocked: true, unlockCost: 0 },
  {
    id: 'salad',
    name: 'Salad',
    emoji: '🥗',
    refPrice: 450,
    popularity: 2,
    startsUnlocked: true,
    unlockCost: 0,
    inputs: ['choppedLettuce', 'slicedTomato'],
  },
  { id: 'soup', name: 'Soup', emoji: '🍲', refPrice: 400, popularity: 1, startsUnlocked: false, unlockCost: 4000 },
  {
    id: 'sandwich',
    name: 'Sandwich',
    emoji: '🥪',
    refPrice: 600,
    popularity: 2,
    startsUnlocked: false,
    unlockCost: 6000,
    inputs: ['bread', 'slicedTomato', 'choppedLettuce'],
  },
  {
    id: 'burger',
    name: 'Burger',
    emoji: '🍔',
    refPrice: 800,
    popularity: 3,
    startsUnlocked: false,
    unlockCost: 8000,
    inputs: ['bun', 'cookedPatty', 'slicedTomato'],
  },
  {
    id: 'riceBowl',
    name: 'Rice bowl',
    emoji: '🍛',
    refPrice: 700,
    popularity: 2,
    startsUnlocked: false,
    unlockCost: 10000,
    inputs: ['cookedRice', 'cookedPatty'],
  },
  // Dish pack (GAME_DESIGN 5.4, 6.1): restaurant tier only. Ingredient cost: fish and chips 180 (fish 150 + potato 30),
  // cheeseburger 230 (bun 50 + patty 120 + cheese 60).
  {
    id: 'fishAndChips',
    name: 'Fish and chips',
    emoji: '🐠',
    refPrice: 900,
    popularity: 2,
    startsUnlocked: false,
    unlockCost: 12000,
    inputs: ['friedFish', 'fries'],
    requiresTier: 'restaurant',
  },
  {
    id: 'cheeseburger',
    name: 'Cheeseburger',
    emoji: '🧀',
    refPrice: 1000,
    popularity: 3,
    startsUnlocked: false,
    unlockCost: 15000,
    inputs: ['bun', 'cookedPatty', 'cheese'],
    requiresTier: 'restaurant',
  },
  // Seasonal dishes (GAME_DESIGN 5.4, 9): restaurant tier, wanted only in their season. Ingredient cost: spring roll 70
  // (rice 30 + lettuce 40), fish taco 230 (fish 150 + lettuce 40 + tomato 40), pumpkin soup 40, beef stew 150 (patty 120 + potato 30).
  {
    id: 'springRoll',
    name: 'Spring roll',
    emoji: '🥟',
    refPrice: 650,
    popularity: 3,
    startsUnlocked: false,
    unlockCost: 8000,
    inputs: ['cookedRice', 'choppedLettuce'],
    requiresTier: 'restaurant',
    season: 'spring',
  },
  {
    id: 'fishTaco',
    name: 'Fish taco',
    emoji: '🌮',
    refPrice: 1000,
    popularity: 3,
    startsUnlocked: false,
    unlockCost: 12000,
    inputs: ['friedFish', 'choppedLettuce', 'slicedTomato'],
    requiresTier: 'restaurant',
    season: 'summer',
  },
  {
    id: 'pumpkinSoup',
    name: 'Pumpkin soup',
    emoji: '🥣',
    refPrice: 600,
    popularity: 3,
    startsUnlocked: false,
    unlockCost: 8000,
    requiresTier: 'restaurant',
    season: 'autumn',
  },
  {
    id: 'beefStew',
    name: 'Beef stew',
    emoji: '🥘',
    refPrice: 850,
    popularity: 3,
    startsUnlocked: false,
    unlockCost: 10000,
    inputs: ['cookedPatty', 'potatoStrips'],
    requiresTier: 'restaurant',
    season: 'winter',
  },
  // Drinks pack (GAME_DESIGN 5.4, 6.2): restaurant tier add-ons, sold on top of a dish. Ingredient cost: lemonade 40 (lemon),
  // smoothie 60 (fruit). Popularity is unused (never in the taste pool). Prices are low on purpose: a customer's budget is 100 to 160% of their first dish, so a drink above
  // about half the dish price is rarely affordable (measured in the drinks plan, Step 5).
  {
    id: 'lemonade',
    name: 'Lemonade',
    emoji: '🥤',
    refPrice: 150,
    popularity: 1,
    startsUnlocked: false,
    unlockCost: 6000,
    requiresTier: 'restaurant',
    addOn: true,
  },
  {
    id: 'smoothie',
    name: 'Smoothie',
    emoji: '🧃',
    refPrice: 250,
    popularity: 1,
    startsUnlocked: false,
    unlockCost: 9000,
    requiresTier: 'restaurant',
    addOn: true,
  },
  // Oven pack (GAME_DESIGN 5.4, 6.1): restaurant tier. Garlic bread is a side: an add-on with its own menu cap (6.1, 6.2). Pizza is "bake first, top second": an assembler tops oven crust.
  // Ingredient cost: pizza 130 (dough 30 + tomato 40 + cheese 60), garlic bread 30 (dough). Garlic bread is a station dish
  // of the oven (no `inputs`), like pumpkin soup.
  {
    id: 'pizza',
    name: 'Pizza',
    emoji: '🍕',
    refPrice: 1400,
    popularity: 3,
    startsUnlocked: false,
    unlockCost: 15000,
    inputs: ['crust', 'slicedTomato', 'cheese'],
    requiresTier: 'restaurant',
  },
  {
    id: 'garlicBread',
    name: 'Garlic bread',
    emoji: '🥖',
    refPrice: 150,
    popularity: 2,
    startsUnlocked: false,
    unlockCost: 8000,
    requiresTier: 'restaurant',
    addOn: true,
    side: true,
  },
  // Dessert pack (GAME_DESIGN 5.4, 6.1): restaurant tier add-ons of the third group, "Dessert" (own menu cap of 1). They melt (items.ts).
  // Ingredient cost: ice cream 40 (milk), sundae 100 (milk 40 + fruit 60). Ice cream is a station dish of the freezer (no `inputs`); the sundae
  // is assembled from ice cream and chopped fruit (the fruit of the drinks pack). Popularity is unused (never in the taste pool).
  {
    id: 'iceCream',
    name: 'Ice cream',
    emoji: '🍨',
    refPrice: 200,
    popularity: 1,
    startsUnlocked: false,
    unlockCost: 6000,
    requiresTier: 'restaurant',
    addOn: true,
    dessert: true,
  },
  {
    id: 'sundae',
    name: 'Sundae',
    emoji: '🍧',
    refPrice: 350,
    popularity: 1,
    startsUnlocked: false,
    unlockCost: 9000,
    inputs: ['iceCream', 'choppedFruit'],
    requiresTier: 'restaurant',
    addOn: true,
    dessert: true,
  },
  // Pasta line (GAME_DESIGN 5.4, 6.1): restaurant tier normal dishes on boiled fresh pasta. No season.
  // Ingredient cost: spaghetti 70 (dough 30 + tomato 40), mac and cheese 90 (dough 30 + cheese 60).
  {
    id: 'spaghetti',
    name: 'Spaghetti',
    emoji: '🍝',
    refPrice: 900,
    popularity: 2,
    startsUnlocked: false,
    unlockCost: 12000,
    inputs: ['pasta', 'slicedTomato'],
    requiresTier: 'restaurant',
  },
  {
    id: 'macAndCheese',
    name: 'Mac and cheese',
    emoji: '🫕',
    refPrice: 1100,
    popularity: 2,
    startsUnlocked: false,
    unlockCost: 15000,
    inputs: ['pasta', 'cheese'],
    requiresTier: 'restaurant',
  },
  // Sushi line (GAME_DESIGN 5.4, 6.1): restaurant tier normal dishes on cooked rice. No season. They go off fast (items.ts).
  // Ingredient cost: fish sushi 180 (rice 30 + fish 150), cucumber roll 70 (rice 30 + cucumber 40).
  {
    id: 'fishSushi',
    name: 'Fish sushi',
    emoji: '🍣',
    refPrice: 1200,
    popularity: 2,
    startsUnlocked: false,
    unlockCost: 15000,
    inputs: ['cookedRice', 'slicedFish'],
    requiresTier: 'restaurant',
  },
  {
    id: 'cucumberRoll',
    name: 'Cucumber roll',
    emoji: '🍙',
    refPrice: 650,
    popularity: 2,
    startsUnlocked: false,
    unlockCost: 10000,
    inputs: ['cookedRice', 'slicedCucumber'],
    requiresTier: 'restaurant',
  },
]

export const DISHES: Record<string, DishDef> = Object.fromEntries(list.map((d) => [d.id, d]))

/**
 * Cost in cents of the raw ingredients behind one dish, followed through the recipe chain:
 * a raw item costs its pantry price, a processed item or dish made by a station costs what
 * its station input costs, and an assembler dish is the sum of its inputs (plan 2.5).
 * Display helper for the menu panel; the sim never imports it. Unknown ids cost 0.
 * `priceOf` overrides a raw item's pantry price (for example the season's price); it falls back to the base cost.
 */
export function ingredientCostOf(dish: string, priceOf?: (item: string) => number | undefined): number {
  const walk = (id: string, depth: number): number => {
    if (depth > 8) return 0
    const item = ITEMS[id]
    if (item?.cost !== undefined) return priceOf?.(id) ?? item.cost
    const station = STATION_RECIPES.find((r) => r.output === id)
    if (station !== undefined) return walk(station.input, depth + 1)
    const inputs = DISHES[id]?.inputs
    return inputs === undefined ? 0 : inputs.reduce((sum, input) => sum + walk(input, depth + 1), 0)
  }
  return walk(dish, 0)
}
