import { describe, it, expect, beforeEach } from 'vitest'
import { useCrapsStore } from '../../app/stores/craps'
import { useGameLoop } from '../../app/composables/useGameLoop'
import { useBetManager } from '../../app/composables/useBetManager'
import { betEquity, luckReport, nextRollMoments } from '../../app/engine/luck'
import { createSeededRng, rollDice } from '../../app/engine/rng'
import { findChallenge } from '../../app/utils/challenges'
import type { ChallengeId } from '../../app/utils/challenges'
import { loadRecords } from '../../app/utils/records'

function game(bankroll = 100000, challengeId?: ChallengeId) {
  const store = useCrapsStore()
  store.clearSession()
  store.initializeGame({ heroName: 'T', bankroll, stakeLevel: 2, tableRules: {}, bots: [], challengeId })
  return { store, ...useBetManager(), ...useGameLoop() }
}
beforeEach(() => localStorage.clear())

describe('luck', () => {
  const luckOf = (s: ReturnType<typeof useCrapsStore>) => s.sessionStats.totalProfitLoss + s.sessionStats.expectedLoss
    + s.heroBets.reduce((sum, b) => sum + betEquity(b, s.tableRules, s.point), 0)
  const report = (store: ReturnType<typeof useCrapsStore>) =>
    luckReport(store.sessionStats, store.heroBets, store.tableRules, store.point)

  it('gives the textbook variance of a one-roll bet', () => {
    const { store, placeBet } = game()
    placeBet('any7', 1000, 'hero')
    // 4:1 with probability 1/6: variance is 25 * (1/6)(5/6) units squared
    expect(nextRollMoments(store.heroBets, 'COME_OUT', store.tableRules, null).variance).toBeCloseTo(1000 ** 2 * 25 * 5 / 36, 3)
  })

  it('counts bets that lose together as one swing', () => {
    const { store, placeBet, executeRoll } = game()
    placeBet('pass', 1000, 'hero')
    executeRoll(2, 2)
    placeBet('place6', 1200, 'hero')
    placeBet('place8', 1200, 'hero')
    const all = nextRollMoments(store.heroBets, 'POINT_PHASE', store.tableRules, 4).variance
    const apart = store.heroBets.reduce((s, b) => s + nextRollMoments([b], 'POINT_PHASE', store.tableRules, 4).variance, 0)
    expect(all).toBeGreaterThan(apart)
  })

  it('neither placing nor taking down a bet changes your luck', () => {
    const { store, placeBet, removeBet, executeRoll } = game()
    const dp = placeBet('dontPass', 1000, 'hero')!
    executeRoll(2, 2)
    const before = luckOf(store)
    placeBet('place6', 1200, 'hero')
    expect(luckOf(store)).toBeCloseTo(before, 6)
    removeBet(dp.id)
    expect(luckOf(store)).toBeCloseTo(before, 6)
  })

  it('is calibrated: across many sessions z has mean 0 and spread 1', () => {
    const rng = createSeededRng(5)
    const zs: number[] = []
    for (let s = 0; s < 250; s++) {
      const { store, placeBet, executeRoll } = game(100_000_000)
      for (let i = 0; i < 60; i++) {
        if (store.phase === 'COME_OUT') {
          if (!store.heroBets.some(b => b.type === 'pass')) placeBet('pass', 1000, 'hero')
        } else {
          if (!store.heroBets.some(b => b.type === 'passOdds')) placeBet('passOdds', 3000, 'hero')
          if (!store.heroBets.some(b => b.type === 'place6')) placeBet('place6', 1200, 'hero')
          placeBet('field', 1000, 'hero')
        }
        const { die1, die2 } = rollDice(rng)
        executeRoll(die1, die2)
      }
      zs.push(luckOf(store) / Math.sqrt(store.sessionStats.variance!))
    }
    const mean = zs.reduce((a, b) => a + b, 0) / zs.length
    const spread = Math.sqrt(zs.reduce((a, b) => a + (b - mean) ** 2, 0) / zs.length)
    expect(Math.abs(mean)).toBeLessThan(0.2) // three standard errors
    expect(spread).toBeGreaterThan(0.86)
    expect(spread).toBeLessThan(1.14)
  }, 30000)

  it('is hidden for a saved session that never tracked it', () => {
    const { store, placeBet, executeRoll } = game()
    placeBet('field', 1000, 'hero')
    executeRoll(1, 2)
    store.saveToLocalStorage()
    const key = 'craps-simulator-session'
    const saved = JSON.parse(localStorage.getItem(key)!)
    delete saved.sessionStats.variance
    localStorage.setItem(key, JSON.stringify(saved))
    expect(store.loadFromLocalStorage()).toBe(true)
    expect(report(store)).toBeNull()
    executeRoll(1, 2)
    expect(report(store)).toBeNull()
  })
})

describe('roll log', () => {
  it('does not guess at rolls saved before the point was logged', () => {
    const { store, executeRoll } = game()
    executeRoll(2, 2)
    store.saveToLocalStorage()
    const key = 'craps-simulator-session'
    const saved = JSON.parse(localStorage.getItem(key)!)
    delete saved.rollHistory[0].point
    localStorage.setItem(key, JSON.stringify(saved))
    store.loadFromLocalStorage()
    expect('point' in store.rollHistory[0]!).toBe(false)
  })

  it('remembers the point and what each roll did for you, through a reload', () => {
    const { store, placeBet, executeRoll } = game()
    placeBet('pass', 1000, 'hero')
    executeRoll(2, 2)
    executeRoll(5, 6)
    executeRoll(1, 3)
    store.saveToLocalStorage()
    store.loadFromLocalStorage()
    expect(store.rollHistory.map(r => [r.total, r.point, r.net])).toEqual([[4, 4, 1000], [11, 4, undefined], [4, null, undefined]])
    expect(store.sessionStats.biggestWin).toBe(1000)
  })
})

describe('challenges and records', () => {
  it('a bust loses, the verdict sticks, and it survives a reload', () => {
    const { store, placeBet, executeRoll } = game(1000, 'survive')
    placeBet('pass', 1000, 'hero')
    executeRoll(1, 1)
    expect(store.challengeResult).toBe('lost')
    store.rebuy(50000)
    placeBet('pass', 1000, 'hero')
    executeRoll(3, 4)
    expect(store.challengeResult).toBe('lost')
    store.saveToLocalStorage()
    store.loadFromLocalStorage()
    expect([store.challengeId, store.challengeResult]).toEqual(['survive', 'lost'])
    expect(loadRecords().challengesWon).toEqual([])
  })

  it('doubling the bankroll wins and is recorded', () => {
    const { store, placeBet, executeRoll } = game(1000, 'double')
    placeBet('pass', 1000, 'hero')
    executeRoll(3, 4)
    expect(store.challengeResult).toBe('won')
    expect(loadRecords()).toEqual({ longestHand: 1, biggestWin: 1000, furthestAhead: 1000, challengesWon: ['double'] })
  })

  it('sharp player depends on the price paid, not the result', () => {
    const { store } = game()
    const view = (expectedLoss: number) => ({ worth: 0, startingBankroll: 50000, busted: false, stats: { ...store.sessionStats, totalWagered: 200000, expectedLoss } })
    const sharp = findChallenge('sharp')!
    expect(sharp.judge(view(1500))).toBe('won')
    expect(sharp.judge(view(2800))).toBe('lost')
  })

  it('ignores damaged records', () => {
    localStorage.setItem('craps-simulator-records', '{"longestHand":"x","biggestWin":-4,"challengesWon":["nope","double"]}')
    expect(loadRecords()).toEqual({ longestHand: 0, biggestWin: 0, furthestAhead: 0, challengesWon: ['double'] })
  })
})
