// Items: raw ingredients, processed ingredients and dishes (plan 2.5, 2.6).
// Provisional numbers: ingredient costs in cents (GAME_DESIGN 7, plan 2.5) and spoil
// times in ticks (GAME_DESIGN 5.2: only fresh produce and finished dishes spoil).

import type { ItemDef } from '../sim/types.ts'

const FRESH_SPOIL_TICKS = 600
// Step 18 balance (GAME_DESIGN 5.2): was 300. A dish no customer wants sits on the pass shelf and
// the line re-makes it as soon as it spoils; at 300 that shelf cycling alone cost a salad or
// sandwich line more than the dish earned. At 600 every dish line is profitable.
const DISH_SPOIL_TICKS = 600
// Dessert pack (GAME_DESIGN 5.2), provisional: desserts melt in half a dish's shelf life (and under the 450-tick pass drop),
// so the line has to run close to demand.
const MELT_SPOIL_TICKS = 300
// Sushi line (GAME_DESIGN 5.2), provisional: sushi goes off in half a dish's shelf life, so make only what you can sell.
const SUSHI_SPOIL_TICKS = 300

const list: ItemDef[] = [
  { id: 'potato', name: 'Potato', emoji: '🥔', kind: 'raw', cost: 30 },
  { id: 'tomato', name: 'Tomato', emoji: '🍅', kind: 'raw', cost: 40, spoilTicks: FRESH_SPOIL_TICKS },
  { id: 'lettuce', name: 'Lettuce', emoji: '🥬', kind: 'raw', cost: 40, spoilTicks: FRESH_SPOIL_TICKS },
  { id: 'bun', name: 'Bun', emoji: '🍞', kind: 'raw', cost: 50 },
  { id: 'patty', name: 'Patty (raw)', emoji: '🥩', kind: 'raw', cost: 120 },
  { id: 'rice', name: 'Rice', emoji: '🌾', kind: 'raw', cost: 30 },
  { id: 'bread', name: 'Bread', emoji: '🥖', kind: 'raw', cost: 40 },
  // Dish pack (GAME_DESIGN 5.2, 5.4): fish is fresh and spoils like produce; cheese does not spoil.
  { id: 'fish', name: 'Fish', emoji: '🐟', kind: 'raw', cost: 150, spoilTicks: FRESH_SPOIL_TICKS },
  { id: 'cheese', name: 'Cheese', emoji: '🧀', kind: 'raw', cost: 60 },
  // Seasons (GAME_DESIGN 5.2): pumpkin does not spoil; its pantry price moves with the season (7).
  { id: 'pumpkin', name: 'Pumpkin', emoji: '🎃', kind: 'raw', cost: 40 },
  // Drinks pack (GAME_DESIGN 5.2): lemon and fruit are fresh produce.
  { id: 'lemon', name: 'Lemon', emoji: '🍋', kind: 'raw', cost: 40, spoilTicks: FRESH_SPOIL_TICKS },
  { id: 'fruit', name: 'Fruit', emoji: '🍓', kind: 'raw', cost: 60, spoilTicks: FRESH_SPOIL_TICKS },
  // Oven pack (GAME_DESIGN 5.2): dough is a raw item that does not spoil.
  { id: 'dough', name: 'Dough', emoji: '🫓', kind: 'raw', cost: 30 },
  // Dessert pack (GAME_DESIGN 5.2): milk is fresh and spoils like produce.
  { id: 'milk', name: 'Milk', emoji: '🥛', kind: 'raw', cost: 40, spoilTicks: FRESH_SPOIL_TICKS },
  // Sushi line (GAME_DESIGN 5.2): cucumber is fresh and spoils like produce.
  { id: 'cucumber', name: 'Cucumber', emoji: '🥒', kind: 'raw', cost: 40, spoilTicks: FRESH_SPOIL_TICKS },

  { id: 'potatoStrips', name: 'Potato strips', emoji: '🥔', kind: 'processed' },
  {
    id: 'slicedTomato',
    name: 'Sliced tomato',
    emoji: '🍅',
    kind: 'processed',
    spoilTicks: FRESH_SPOIL_TICKS,
  },
  {
    id: 'choppedLettuce',
    name: 'Chopped lettuce',
    emoji: '🥬',
    kind: 'processed',
    spoilTicks: FRESH_SPOIL_TICKS,
  },
  { id: 'cookedPatty', name: 'Cooked patty', emoji: '🥩', kind: 'processed' },
  { id: 'cookedRice', name: 'Cooked rice', emoji: '🍚', kind: 'processed' },
  { id: 'friedFish', name: 'Fried fish', emoji: '🐟', kind: 'processed' },
  { id: 'choppedFruit', name: 'Chopped fruit', emoji: '🍓', kind: 'processed', spoilTicks: FRESH_SPOIL_TICKS },
  { id: 'rolledDough', name: 'Rolled dough', emoji: '🫓', kind: 'processed' },
  { id: 'crust', name: 'Crust', emoji: '🥧', kind: 'processed' },
  { id: 'pasta', name: 'Fresh pasta', emoji: '🍜', kind: 'processed' },
  { id: 'slicedCucumber', name: 'Sliced cucumber', emoji: '🥒', kind: 'processed', spoilTicks: FRESH_SPOIL_TICKS },
  { id: 'slicedFish', name: 'Sliced fish', emoji: '🐟', kind: 'processed', spoilTicks: FRESH_SPOIL_TICKS },

  { id: 'fries', name: 'Fries', emoji: '🍟', kind: 'dish', spoilTicks: DISH_SPOIL_TICKS },
  { id: 'salad', name: 'Salad', emoji: '🥗', kind: 'dish', spoilTicks: DISH_SPOIL_TICKS },
  { id: 'soup', name: 'Soup', emoji: '🍲', kind: 'dish', spoilTicks: DISH_SPOIL_TICKS },
  { id: 'sandwich', name: 'Sandwich', emoji: '🥪', kind: 'dish', spoilTicks: DISH_SPOIL_TICKS },
  { id: 'burger', name: 'Burger', emoji: '🍔', kind: 'dish', spoilTicks: DISH_SPOIL_TICKS },
  { id: 'riceBowl', name: 'Rice bowl', emoji: '🍛', kind: 'dish', spoilTicks: DISH_SPOIL_TICKS },
  { id: 'fishAndChips', name: 'Fish and chips', emoji: '🐠', kind: 'dish', spoilTicks: DISH_SPOIL_TICKS },
  { id: 'cheeseburger', name: 'Cheeseburger', emoji: '🧀', kind: 'dish', spoilTicks: DISH_SPOIL_TICKS },
  // Seasonal dishes (GAME_DESIGN 5.4).
  { id: 'springRoll', name: 'Spring roll', emoji: '🥟', kind: 'dish', spoilTicks: DISH_SPOIL_TICKS },
  { id: 'fishTaco', name: 'Fish taco', emoji: '🌮', kind: 'dish', spoilTicks: DISH_SPOIL_TICKS },
  { id: 'pumpkinSoup', name: 'Pumpkin soup', emoji: '🥣', kind: 'dish', spoilTicks: DISH_SPOIL_TICKS },
  { id: 'beefStew', name: 'Beef stew', emoji: '🥘', kind: 'dish', spoilTicks: DISH_SPOIL_TICKS },
  // Drinks (GAME_DESIGN 5.4): add-ons sold on top of a dish.
  { id: 'lemonade', name: 'Lemonade', emoji: '🥤', kind: 'dish', spoilTicks: DISH_SPOIL_TICKS },
  { id: 'smoothie', name: 'Smoothie', emoji: '🧃', kind: 'dish', spoilTicks: DISH_SPOIL_TICKS },
  // Oven pack (GAME_DESIGN 5.4): baked dishes.
  { id: 'pizza', name: 'Pizza', emoji: '🍕', kind: 'dish', spoilTicks: DISH_SPOIL_TICKS },
  { id: 'garlicBread', name: 'Garlic bread', emoji: '🥖', kind: 'dish', spoilTicks: DISH_SPOIL_TICKS },
  // Dessert pack (GAME_DESIGN 5.4): desserts melt.
  { id: 'iceCream', name: 'Ice cream', emoji: '🍨', kind: 'dish', spoilTicks: MELT_SPOIL_TICKS },
  { id: 'sundae', name: 'Sundae', emoji: '🍧', kind: 'dish', spoilTicks: MELT_SPOIL_TICKS },
  // Pasta line (GAME_DESIGN 5.4).
  { id: 'spaghetti', name: 'Spaghetti', emoji: '🍝', kind: 'dish', spoilTicks: DISH_SPOIL_TICKS },
  { id: 'macAndCheese', name: 'Mac and cheese', emoji: '🫕', kind: 'dish', spoilTicks: DISH_SPOIL_TICKS },
  // Sushi line (GAME_DESIGN 5.4).
  { id: 'fishSushi', name: 'Fish sushi', emoji: '🍣', kind: 'dish', spoilTicks: SUSHI_SPOIL_TICKS },
  { id: 'cucumberRoll', name: 'Cucumber roll', emoji: '🍙', kind: 'dish', spoilTicks: SUSHI_SPOIL_TICKS },
]

export const ITEMS: Record<string, ItemDef> = Object.fromEntries(list.map((i) => [i.id, i]))
