import { describe, it, expect, beforeEach } from 'vitest'
import { useCrapsStore } from '../../app/stores/craps'
import { useGameLoop } from '../../app/composables/useGameLoop'
import { useBetManager } from '../../app/composables/useBetManager'
import { useAdvisor } from '../../app/composables/useAdvisor'
import { ALL_BET_TYPES } from '../../app/utils/betTypes'
import type { TableRules } from '../../app/utils/betTypes'
import { createSeededRng, rollDice } from '../../app/engine/rng'

function freshGame(tableRules: Partial<TableRules> = {}) {
  const store = useCrapsStore()
  store.clearSession()
  store.initializeGame({ heroName: 'Tester', bankroll: 100000, stakeLevel: 2, tableRules, bots: [] })
  return { store, ...useBetManager(), ...useGameLoop(), ...useAdvisor() }
}

describe('one spot, one wager', () => {
  let g: ReturnType<typeof freshGame>
  beforeEach(() => {
    g = freshGame()
  })

  it('stacked chips are paid as one bet', () => {
    g.placeBet('pass', 1000, 'hero')
    g.executeRoll(2, 2)
    for (let i = 0; i < 3; i++) g.placeBet('place6', 1000, 'hero')
    expect(g.store.heroBets.filter(b => b.type === 'place6').map(b => b.amount)).toEqual([3000])
    const before = g.store.hero!.bankroll
    g.executeRoll(4, 2)
    expect(g.store.hero!.bankroll - before).toBe(3500) // three $10 bets would have paid $33
  })

  it('small chips may be added once the minimum is met', () => {
    expect(g.placeBet('place6', 100, 'hero')).toBeNull()
    g.placeBet('place6', 1000, 'hero')
    expect(g.placeBet('place6', 100, 'hero')!.amount).toBe(1100)
  })

  it('a new Come bet is not excused the minimum by one already on a number', () => {
    g.placeBet('pass', 1000, 'hero')
    g.executeRoll(2, 2)
    g.placeBet('come', 1000, 'hero')
    g.executeRoll(4, 2)
    expect(g.placeBet('come', 100, 'hero')).toBeNull()
    g.placeBet('come', 1000, 'hero')
    expect(g.store.heroBets.filter(b => b.type === 'come')).toHaveLength(2)
  })

  it('Pass can be raised before and after the point, but not started after it', () => {
    g.placeBet('pass', 1000, 'hero')
    expect(g.placeBet('pass', 1000, 'hero')!.amount).toBe(2000)
    g.executeRoll(2, 2)
    expect(g.placeBet('pass', 500, 'hero')!.amount).toBe(2500)
    g.executeRoll(3, 4)
    g.placeBet('dontPass', 1000, 'hero')
    expect(g.placeBet('dontPass', 1000, 'hero')!.amount).toBe(2000)
    g.executeRoll(2, 2)
    expect(g.placeBet('dontPass', 1000, 'hero')).toBeNull()
    expect(g.placeBet('pass', 1000, 'hero')).toBeNull()
  })

  it('the table maximum covers the whole stack', () => {
    g.store.hero!.bankroll = 1000000
    g.placeBet('field', 200000, 'hero')
    expect(g.placeBet('field', 1000, 'hero')).toBeNull()
  })

  it('Horn High bets on different numbers stay separate', () => {
    g.placeBet('hornHigh', 500, 'hero', 2)
    g.placeBet('hornHigh', 500, 'hero', 12)
    g.placeBet('hornHigh', 500, 'hero', 12)
    expect(g.store.heroBets.map(b => [b.pointNumber, b.amount])).toEqual([[2, 500], [12, 1000]])
    expect(g.placeBet('hornHigh', 500, 'hero', 7)).toBeNull()
  })
})

describe('undo', () => {
  it('takes chips back in reverse, restoring money, stats and the Don\'t Pass rule', () => {
    const g = freshGame({ buyVigTiming: 'on_bet' })
    g.placeBet('buy4', 2000, 'hero')
    g.placeBet('buy4', 2000, 'hero')
    g.placeBet('dontPass', 1000, 'hero')
    g.store.undoPlacement()
    expect(g.placeBet('dontPass', 1000, 'hero')).not.toBeNull() // a misclick is not a removal
    g.store.undoPlacement()
    g.store.undoPlacement()
    expect(g.store.heroBets.map(b => b.amount)).toEqual([2000])
    expect(g.store.undoPlacement()).toBe(true)
    expect(g.store.undoPlacement()).toBe(false)
    expect(g.store.hero!.bankroll).toBe(100000)
    expect(g.store.sessionStats.totalWagered).toBe(0)
    expect(g.store.sessionStats.totalProfitLoss).toBe(0)
    expect(g.store.sessionStats.expectedLoss).toBeCloseTo(0, 6)
  })

  it('stops at the last roll', () => {
    const g = freshGame()
    g.placeBet('pass', 1000, 'hero')
    g.executeRoll(2, 2)
    expect(g.store.undoPlacement()).toBe(false)
  })
})

describe('money and expected loss', () => {
  it('chips on the felt are not a loss; buying back in is not a win', () => {
    const { store, placeBet } = freshGame()
    placeBet('pass', 1000, 'hero')
    expect(store.netFor(store.hero!)).toBe(0)
    store.rebuy(50000)
    expect(store.netFor(store.hero!)).toBe(0)
    expect(store.hero!.bankroll).toBe(149000)
  })

  it('a Lay bet that wins on a seven-out stays up', () => {
    const { store, placeBet, executeRoll } = freshGame()
    placeBet('pass', 1000, 'hero')
    executeRoll(2, 2)
    placeBet('lay10', 2000, 'hero')
    executeRoll(3, 4)
    expect(store.heroBets.map(b => b.type)).toEqual(['lay10'])
  })

  it('random play: P&L always equals the change in what the player owns, and a reload changes nothing', { timeout: 30000 }, () => {
    const rng = createSeededRng(99)
    for (const buyVigTiming of ['on_bet', 'on_win'] as const) {
      const { store, placeBet, removeBet, toggleBetWorking, executeRoll } = freshGame({ buyVigTiming })
      store.rebuy(5000000)
      for (let i = 0; i < 400; i++) {
        for (let j = 0; j < 4; j++) {
          const type = ALL_BET_TYPES[Math.floor(rng() * ALL_BET_TYPES.length)]!
          placeBet(type, [100, 1000, 6000][Math.floor(rng() * 3)]!, 'hero', type === 'hopHard' ? 8 : type === 'hopEasy' ? 25 : undefined)
        }
        if (rng() < 0.3) store.undoPlacement()
        const some = store.heroBets[Math.floor(rng() * store.heroBets.length)]
        const whim = rng()
        if (some && whim < 0.2) removeBet(some.id)
        else if (some && whim < 0.4) toggleBetWorking(some.id)
        const { die1, die2 } = rollDice(rng)
        executeRoll(die1, die2)
        expect(store.netFor(store.hero!)).toBe(store.sessionStats.totalProfitLoss)
      }
      expect(store.sessionStats.expectedLoss).toBeGreaterThan(0)
      store.saveToLocalStorage()
      const before = JSON.stringify([store.activeBets, store.sessionStats, store.hero])
      expect(store.loadFromLocalStorage()).toBe(true)
      expect(JSON.parse(JSON.stringify([store.activeBets, store.sessionStats, store.hero]))).toEqual(JSON.parse(before))
    }
  })
})

describe('advisor', () => {
  const textOf = (g: ReturnType<typeof freshGame>) =>
    g.getRecommendations().map(r => [r.action, r.where, ...r.detail].join(' ')).join('\n')

  it('quotes what odds really pay', () => {
    for (const [a, b, text] of [[2, 2, '$30 in odds wins $60'], [2, 3, '$40 in odds wins $60'], [2, 4, '$50 in odds wins $60']] as const) {
      const g = freshGame()
      g.placeBet('pass', 1000, 'hero')
      g.executeRoll(a, b)
      expect(textOf(g)).toContain(text)
      expect(textOf(g)).toContain('about 0.37%')
    }
  })

  it('keeps a Don\'t Pass player on their own side', () => {
    const g = freshGame()
    g.placeBet('dontPass', 1000, 'hero')
    g.executeRoll(2, 2)
    expect(textOf(g)).not.toContain('Your goal: roll')
    expect(textOf(g)).toContain('up to $60') // lay 6x to win 3x
    g.placeBet('dontPassOdds', 6000, 'hero')
    expect(textOf(g)).toContain('Place a Don\'t Come bet')
    expect(textOf(g)).not.toContain('Place a Come bet')
    g.executeRoll(3, 1)
    expect(textOf(g)).toContain('The shooter made the point')
  })

  it('celebrates a made point and follows the table\'s Field rule', () => {
    const g = freshGame({ fieldTwelvePayout: 2 })
    expect(textOf(g)).toContain('2:1 on 12')
    expect(textOf(g)).toContain('5.56%')
    g.placeBet('pass', 1000, 'hero')
    g.executeRoll(2, 4)
    g.executeRoll(3, 3)
    expect(textOf(g)).toContain('You hit the point!')
  })
})
