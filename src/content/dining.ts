// The dining room (GAME_DESIGN 6.7, provisional): its size, door and pieces for sale. Costs in cents;
// a removed piece is refunded in full. The waiter and tip numbers are rules (sim/constants.ts).

import type { DiningDef } from '../sim/types.ts'

export const DINING: DiningDef = {
  width: 6,
  height: 4,
  door: { x: 0, y: 1 },
  pieces: {
    table: { name: 'Table', emoji: '🍴', cost: 6000 },
    plant: { name: 'Plant', emoji: '🪴', cost: 2500 },
  },
}
