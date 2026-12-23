import type { ActiveBet, BetType } from './betTypes'
import { betTypeToNumber, isBuyBet, isLayBet, isPlaceBet } from './betTypes'

/** Where each bet's chips sit on the felt, in the table SVG's coordinates. */
export interface Spot {
  /** Bets sharing a key are stacked into one chip. */
  key: string
  x: number
  y: number
  r: number
  fill: string
  /** Small caption under the chip, where there is room for one. */
  tag?: string
}

const RED = '#CC0000' // flat bets
const GREEN = '#1a7a1a' // odds
const DARK = '#333333' // don't side
const BLUE = '#1d4ed8' // buy
const PURPLE = '#6d28d9' // lay

/** Left edge of each number box (boxes are 100 wide, y 30–110). */
const BOX_X: Record<number, number> = { 4: 105, 5: 205, 6: 305, 8: 405, 9: 505, 10: 605 }
/** Centre-prop cells sit in a 4-column grid, 105 apart. */
const col = (i: number) => 790 + i * 105

const FIXED: Partial<Record<BetType, Omit<Spot, 'key'>>> = {
  pass: { x: 370, y: 460, r: 18, fill: RED },
  passOdds: { x: 370, y: 395, r: 16, fill: GREEN, tag: 'ODDS' },
  dontPass: { x: 300, y: 338, r: 14, fill: DARK },
  dontPassOdds: { x: 250, y: 338, r: 14, fill: GREEN },
  field: { x: 405, y: 282, r: 16, fill: RED },
  // Centre and corner cells: chip toward the right edge, clear of the label
  big6: { x: 91, y: 50, r: 10, fill: RED },
  big8: { x: 91, y: 90, r: 10, fill: RED },
  hard4: { x: col(0) + 36, y: 98, r: 11, fill: RED },
  hard6: { x: col(1) + 36, y: 98, r: 11, fill: RED },
  hard8: { x: col(2) + 36, y: 98, r: 11, fill: RED },
  hard10: { x: col(3) + 36, y: 98, r: 11, fill: RED },
  any7: { x: 1135, y: 157, r: 13, fill: RED },
  anyCraps: { x: 1135, y: 217, r: 13, fill: RED },
  // One-roll numbers: chip in the cell's lower-right corner, clear of the label
  aces: { x: col(0) + 32, y: 306, r: 11, fill: RED },
  aceDeuce: { x: col(1) + 32, y: 306, r: 11, fill: RED },
  yo: { x: col(2) + 32, y: 306, r: 11, fill: RED },
  boxcars: { x: col(3) + 32, y: 306, r: 11, fill: RED },
  crapsEleven: { x: 925, y: 355, r: 11, fill: RED },
  horn: { x: 1032, y: 355, r: 11, fill: RED },
  hornHigh: { x: 1137, y: 355, r: 11, fill: RED },
  hopEasy: { x: 925, y: 410, r: 11, fill: RED },
  hopHard: { x: 1137, y: 410, r: 11, fill: RED }
}

export function spotFor(bet: ActiveBet): Spot | null {
  const { type } = bet

  // Number-box bets. The puck owns the middle of the box, so wagers sit along
  // the bottom edge and travelling come bets along the top.
  if (isPlaceBet(type) || isBuyBet(type) || isLayBet(type)) {
    const x0 = BOX_X[betTypeToNumber(type) ?? 0]
    if (x0 === undefined) return null
    if (isBuyBet(type)) return { key: type, x: x0 + 20, y: 98, r: 10, fill: BLUE }
    if (isLayBet(type)) return { key: type, x: x0 + 80, y: 98, r: 10, fill: PURPLE }
    return { key: type, x: x0 + 50, y: 99, r: 10, fill: RED }
  }

  if (type === 'come' || type === 'dontCome' || type === 'comeOdds' || type === 'dontComeOdds') {
    const x0 = bet.pointNumber === null ? undefined : BOX_X[bet.pointNumber]
    // Still waiting for its point: the chip is in the Come / Don't Come bar.
    if (x0 === undefined) {
      if (type === 'come') return { key: 'come', x: 405, y: 200, r: 18, fill: RED }
      if (type === 'dontCome') return { key: 'dontCome', x: 300, y: 133, r: 14, fill: DARK }
      return null
    }
    // Point established: the bet has moved to its number, odds beside it.
    const key = `${type}-${bet.pointNumber}`
    if (type === 'come') return { key, x: x0 + 13, y: 41, r: 9, fill: RED }
    if (type === 'comeOdds') return { key, x: x0 + 32, y: 41, r: 9, fill: GREEN }
    if (type === 'dontCome') return { key, x: x0 + 87, y: 41, r: 9, fill: DARK }
    return { key, x: x0 + 68, y: 41, r: 9, fill: GREEN }
  }

  const fixed = FIXED[type]
  return fixed ? { key: type, ...fixed } : null
}

/** One colour per bot seat, shared by the felt and the Players tab. */
const SEAT_COLORS = ['#38bdf8', '#f472b6', '#a3e635', '#fb923c', '#c084fc', '#2dd4bf', '#fde047']
/** 'bot-0' is seat 0. */
const seatOf = (owner: string) => Number(owner.slice(4)) || 0
export const seatColor = (owner: string) => SEAT_COLORS[seatOf(owner) % SEAT_COLORS.length]!

/**
 * Where a bot's marker for this bet goes: beside the player's own chip, in a
 * place of its own for every seat, so nobody's bet hides anybody else's.
 */
export function botSpot(bet: ActiveBet): { x: number, y: number } | null {
  const spot = spotFor(bet)
  if (!spot) return null
  const seat = seatOf(bet.owner)
  const box = spot.x >= 105 && spot.x <= 705 && spot.y <= 110
  if (box) {
    // Number box: right side down the left edge, wrong side down the right
    const left = Math.floor((spot.x - 105) / 100) * 100 + 105
    const wrongSide = isLayBet(bet.type) || bet.type === 'dontCome' || bet.type === 'dontComeOdds'
    return { x: left + (wrongSide ? 93 : 7), y: 48 + seat * 10 }
  }
  // Centre bets: along the bottom left of the cell
  if (spot.x > 730) return { x: spot.x - 72 + seat * 10, y: spot.y + 8 }
  // Wide bars: in a row to the right of the player's chip
  return { x: spot.x + spot.r + 11 + seat * 16, y: spot.y }
}
