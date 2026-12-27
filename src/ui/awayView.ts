// View helpers of the welcome-back dialog (GAME_DESIGN 4, "While you are away"). Pure.

/** "45 min", "3 h 20 min", "2 d 5 h". */
export function formatAway(ms: number): string {
  const minutes = Math.floor(Math.max(0, ms) / 60000)
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} h ${minutes % 60} min`
  return `${Math.floor(hours / 24)} d ${hours % 24} h`
}
