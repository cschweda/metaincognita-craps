import { describe, it, expect } from 'vitest'
import { expectedLoss, expectedLossOfRaise, houseEdge, passWithOddsEdge } from '../../app/engine/edge'
import { fitBetAmount } from '../../app/engine/betting'
import { resolveSingleBet } from '../../app/engine/resolution'
import type { ActiveBet, BetType, TableRules } from '../../app/utils/betTypes'
import { HOP_COMBOS, formatBetTarget } from '../../app/utils/betTypes'
import { crapsConfig } from '../../craps.config'

const rules: TableRules = {
  minBet: 1000, maxBet: 200000, oddsMultiple: '3-4-5x', fieldTwelvePayout: 3,
  buyVigTiming: 'on_win', hardwaysOnComeOut: false, payoutRounding: 'dollar'
}

describe('house edge, computed from the resolver', () => {
  it('matches every edge the config documents', () => {
    const { houseEdges: e } = crapsConfig
    const documented: Array<[BetType, number]> = [
      ['place4', e.place4], ['place5', e.place5], ['place6', e.place6], ['place8', e.place8],
      ['buy4', e.buy4VigOnWin], ['field', e.field2x3x], ['hard4', e.hard4], ['hard6', e.hard6],
      ['any7', e.any7], ['anyCraps', e.anyCraps], ['aces', e.aces], ['yo', e.yo], ['big6', e.big6],
      ['pass', e.passLine], ['dontPass', e.dontPass]
    ]
    for (const [type, edge] of documented) expect(houseEdge(type, rules), type).toBeCloseTo(edge, 4)
    expect(houseEdge('field', { ...rules, fieldTwelvePayout: 2 })).toBeCloseTo(e.field2x2x, 4)
    expect(houseEdge('buy4', { ...rules, buyVigTiming: 'on_bet' })).toBeCloseTo(e.buy4VigOnBet, 4)
    expect(houseEdge('lay6', rules)).toBeCloseTo(0.02273, 4)
  })

  it('includes what rounding costs at the actual amount', () => {
    expect(expectedLoss('place6', 500, rules) / 500).toBeCloseTo(0.0909, 4)
    expect(expectedLoss('place6', 1000, rules) / 1000).toBeCloseTo(0.0455, 4)
    expect(expectedLoss('place6', 1200, rules) / 1200).toBeCloseTo(0.0152, 4)
  })

  it('odds cost nothing; a Pass raise after the point is priced from the point', () => {
    expect(expectedLoss('passOdds', 3000, rules, 4)).toBe(0)
    expect(expectedLossOfRaise('pass', 1000, 3000, rules, null, 4)).toBeCloseTo(1000) // 2/3 lose, 1/3 win
    expect(expectedLossOfRaise('pass', 1000, 1000, rules, null, null)).toBeCloseTo(14.14, 1)
  })

  it('Pass plus full odds', () => {
    const m = crapsConfig.oddsMultiples
    expect(passWithOddsEdge(m['3-4-5x']!)).toBeCloseTo(0.00374, 5)
    expect(passWithOddsEdge(m['1x']!)).toBeCloseTo(0.00848, 5)
    expect(passWithOddsEdge(m['10x']!)).toBeCloseTo(0.00184, 5)
  })
})

describe('fitting a chip to a Place bet', () => {
  it('rounds the whole wager up to an amount that pays in full', () => {
    expect(fitBetAmount('place6', 1000)).toBe(1200)
    expect(fitBetAmount('place6', 1000, 1200)).toBe(1200) // 12 + 10 -> 24
    expect(fitBetAmount('place8', 1000, 1000)).toBe(1400) // an uneven bet is evened out
    expect(fitBetAmount('place9', 100, 1000)).toBe(500)
    expect(fitBetAmount('buy4', 100, 1000)).toBe(100)
  })

  it('rounds down at the table maximum, and gives up when nothing fits', () => {
    expect(fitBetAmount('place6', 50000, 0, 50000)).toBe(49800)
    expect(fitBetAmount('place6', 1000, 49800, 50000)).toBe(1000)
  })
})

describe('hop bets on an exact combination', () => {
  const bet = (pointNumber: number) => ({ id: 'bet-1', type: 'hopEasy', owner: 'hero', amount: 100, pointNumber, isWorking: true, status: 'active' }) as ActiveBet
  it('each of the 15 combinations wins on exactly two of 36 rolls', () => {
    expect(HOP_COMBOS).toHaveLength(15)
    for (const combo of HOP_COMBOS) {
      let wins = 0
      for (let die1 = 1; die1 <= 6; die1++) {
        for (let die2 = 1; die2 <= 6; die2++) {
          const res = resolveSingleBet(bet(combo), { die1, die2, total: die1 + die2, isHard: die1 === die2 }, 'POINT_PHASE', rules, 6)!
          if (res.outcome === 'win') wins++
        }
      }
      expect(wins, String(combo)).toBe(2)
    }
    expect(houseEdge('hopEasy', rules, 25)).toBeCloseTo(0.1111, 4)
  })

  it('reads as dice, and leaves other targets alone', () => {
    expect(formatBetTarget('hopEasy', 25)).toBe('2-5')
    expect(formatBetTarget('hopEasy', 11)).toBe('11')
    expect(formatBetTarget('hopHard', 8)).toBe('8')
  })
})
