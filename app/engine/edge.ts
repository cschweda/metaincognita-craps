import type { ActiveBet, BetType, TableRules } from '../utils/betTypes'
import { isOddsBet } from '../utils/betTypes'
import { getUpfrontVig } from './payouts'
import { resolveSingleBet } from './resolution'

/** Dice combinations (of 36) for each point number; a 7 has 6. */
const WAYS: Record<number, number> = { 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3 }

/** Flat line-bet edges, exact: 7/495 and 3/220 (a barred 12 counts as a decision). */
export const PASS_EDGE = 7 / 495
export const DONT_PASS_EDGE = 3 / 220

/**
 * What the house expects to keep, in cents, from one decision of this bet.
 *
 * Worked out by running all 36 dice combinations through the real resolver,
 * so it includes whatever payout rounding costs at this exact amount — $5 on
 * Place 6 really does cost 9.09%, not the textbook 1.52%.
 */
export function expectedLoss(
  type: BetType, amount: number, rules: TableRules, target: number | null = null
): number {
  if (amount <= 0 || isOddsBet(type)) return 0
  if (type === 'pass' || type === 'come') return amount * PASS_EDGE
  if (type === 'dontPass' || type === 'dontCome') return amount * DONT_PASS_EDGE

  const bet: ActiveBet = {
    id: 'edge', type, owner: 'edge', amount, oddsAmount: 0, pointNumber: target,
    isContract: false, isWorking: true, status: 'active', placedOnRoll: 0, resolvedOnRoll: null
  }
  let net = 0
  let decisions = 0
  for (let die1 = 1; die1 <= 6; die1++) {
    for (let die2 = 1; die2 <= 6; die2++) {
      const roll = { die1, die2, total: die1 + die2, isHard: die1 === die2 }
      const res = resolveSingleBet(bet, roll, 'POINT_PHASE', rules, null)
      if (!res) continue
      net += res.netGain
      decisions++
    }
  }
  return (decisions ? -net / decisions : 0) + getUpfrontVig(type, amount, rules)
}

/**
 * Expected cost of taking a wager from `from` to `from + added`. Money added
 * to a Pass Line bet after the point skips the come-out, where the bet has
 * its advantage, so it is priced from the point alone.
 */
export function expectedLossOfRaise(
  type: BetType, from: number, added: number, rules: TableRules,
  target: number | null, tablePoint: number | null
): number {
  if (type === 'pass' && tablePoint !== null) {
    const ways = WAYS[tablePoint]!
    return added * (6 - ways) / (6 + ways)
  }
  return expectedLoss(type, from + added, rules, target) - expectedLoss(type, from, rules, target)
}

/**
 * The advantage a Don't bettor walks away from by taking the bet down once its
 * point is set. The bet has survived the come-out, where all the risk is; from
 * here a 7 is likelier than the point, so removing it is a gift to the house.
 * Zero for every other bet, and for a Don't bet that has no point yet.
 */
export function edgeGivenUp(type: BetType, amount: number, point: number | null): number {
  if ((type !== 'dontPass' && type !== 'dontCome') || point === null) return 0
  const ways = WAYS[point]!
  return amount * (6 - ways) / (6 + ways)
}

/** Textbook edge of a bet: no rounding losses, as a fraction of all money put up. */
export function houseEdge(type: BetType, rules: TableRules, target: number | null = null): number {
  const amount = 6000000 // divides evenly by every payout ratio and unit count
  return expectedLoss(type, amount, rules, target) / (amount + getUpfrontVig(type, amount, rules))
}

/** House edge on Pass plus full odds, as a fraction of the average total wagered. */
export function passWithOddsEdge(multiples: Record<number, number>): number {
  const averageOdds = Object.entries(WAYS)
    .reduce((sum, [point, ways]) => sum + (ways / 36) * (multiples[Number(point)] ?? 0), 0)
  return PASS_EDGE / (1 + averageOdds)
}
