import type { ActiveBet, GamePhase, SessionStats, TableRules } from '../utils/betTypes'
import { isOddsBet } from '../utils/betTypes'
import { DONT_PASS_EDGE, edgeGivenUp, expectedLoss, PASS_EDGE } from './edge'
import { getUpfrontVig } from './payouts'
import { resolveSingleBet } from './resolution'

const WAYS: Record<number, number> = { 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3 }

/** What a line or come bet is worth, in cents of future profit, once it has a point. */
function valueOnPoint(type: ActiveBet['type'], amount: number, point: number): number {
  if (type === 'dontPass' || type === 'dontCome') return edgeGivenUp(type, amount, point)
  const ways = WAYS[point]!
  return amount * (ways - 6) / (ways + 6)
}

/** Expected future profit (usually negative) of a bet as it stands right now. */
export function betEquity(bet: ActiveBet, rules: TableRules, tablePoint: number | null): number {
  const { type, amount } = bet
  if (isOddsBet(type)) return 0
  if (type === 'pass' || type === 'dontPass' || type === 'come' || type === 'dontCome') {
    const point = type === 'pass' || type === 'dontPass' ? tablePoint : bet.pointNumber
    if (point !== null) return valueOnPoint(type, amount, point)
    return -amount * (type === 'pass' || type === 'come' ? PASS_EDGE : DONT_PASS_EDGE)
  }
  // A vig paid up front has already been booked as a loss.
  return -expectedLoss(type, amount, rules, bet.pointNumber) + getUpfrontVig(type, amount, rules)
}

/**
 * Second and fourth central moments, in cents, of what the next roll does to
 * the player's result. All 36 combinations are run through the real resolver
 * with every bet at once, so bets that win and lose together are not treated
 * as independent.
 */
export function nextRollMoments(
  bets: ActiveBet[], phase: GamePhase, rules: TableRules, point: number | null
): { variance: number, fourth: number } {
  const held = bets.map(bet => ({ bet, equity: betEquity(bet, rules, point) }))
  const changes: number[] = []
  for (let die1 = 1; die1 <= 6; die1++) {
    for (let die2 = 1; die2 <= 6; die2++) {
      const roll = { die1, die2, total: die1 + die2, isHard: die1 === die2 }
      let change = 0
      for (const { bet, equity } of held) {
        const res = resolveSingleBet(bet, roll, phase, rules, point)
        if (!res) continue
        change += (res.outcome === 'point_established' ? valueOnPoint(bet.type, bet.amount, roll.total) : res.netGain) - equity
      }
      changes.push(change)
    }
  }
  const mean = changes.reduce((sum, c) => sum + c, 0) / 36
  const moment = (power: number) => changes.reduce((sum, c) => sum + (c - mean) ** power, 0) / 36
  return { variance: moment(2), fourth: moment(4) }
}

/**
 * How far a session may be from a bell curve and still get a percentile. It is
 * the sum of fourth moments over the squared variance: 1/n for n equal coin
 * flips, and larger when a few rolls (a longshot, a doubled-up bet) dominate.
 * Below this the percentile is good to a few points; one Any 7 scores 4.2.
 */
const MAX_LUMPINESS = 0.1

/** Standard normal CDF (Abramowitz & Stegun 26.2.17). */
function normalCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z))
  const tail = Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI)
    * t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))))
  return z >= 0 ? 1 - tail : tail
}

export interface LuckReport {
  /** Cents won or lost beyond what the house edge predicts. */
  luck: number
  /** One standard deviation of the result, in cents. */
  sd: number
  z: number
  /** Share of players making these same bets who would be doing worse, 0–1. */
  percentile: number
  /** The range 95% of those players would fall in, as profit/loss in cents. */
  low: number
  high: number
}

/** How lucky the session has been, or null while too little has been bet to say. */
export function luckReport(
  stats: SessionStats, openBets: ActiveBet[], rules: TableRules, point: number | null
): LuckReport | null {
  if (!stats.variance || stats.fourthMoment / stats.variance ** 2 > MAX_LUMPINESS) return null
  const sd = Math.sqrt(stats.variance)
  const open = openBets.reduce((sum, bet) => sum + betEquity(bet, rules, point), 0)
  const luck = stats.totalProfitLoss + stats.expectedLoss + open
  const z = luck / sd
  return {
    luck, sd, z,
    percentile: normalCdf(z),
    low: -stats.expectedLoss - 1.96 * sd,
    high: -stats.expectedLoss + 1.96 * sd
  }
}
