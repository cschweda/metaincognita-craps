import { describe, it, expect, beforeEach } from 'vitest'
import { useCrapsStore } from '../../app/stores/craps'
import { useGameLoop } from '../../app/composables/useGameLoop'
import { useBetManager } from '../../app/composables/useBetManager'
import { useAdvisor } from '../../app/composables/useAdvisor'
import { betEquity, luckReport, nextRollMoments } from '../../app/engine/luck'
import { canCoverLineBet } from '../../app/engine/betting'
import { createSeededRng, rollDice } from '../../app/engine/rng'
import { ALL_BET_TYPES } from '../../app/utils/betTypes'
import type { TableRules } from '../../app/utils/betTypes'
import type { ChallengeId } from '../../app/utils/challenges'
import { loadRecords } from '../../app/utils/records'

function game(o: { bankroll?: number, tableRules?: Partial<TableRules>, challengeId?: ChallengeId, tutorial?: boolean } = {}) {
  const store = useCrapsStore()
  store.clearSession()
  store.initializeGame({ heroName: 'T', bankroll: 100000, stakeLevel: 2, tableRules: {}, bots: [], ...o })
  return { store, ...useBetManager(), ...useGameLoop(), ...useAdvisor() }
}
type Store = ReturnType<typeof useCrapsStore>
const luckOf = (s: Store) => s.sessionStats.totalProfitLoss + s.sessionStats.expectedLoss
  + s.heroBets.reduce((sum, b) => sum + betEquity(b, s.tableRules, s.point), 0)
const report = (s: Store) => luckReport(s.sessionStats, s.heroBets, s.tableRules, s.point)

beforeEach(() => localStorage.clear())

describe('luck is a fair game', () => {
  it('from any table state: averages zero over the 36 rolls, with exactly the predicted variance', () => {
    const rng = createSeededRng(99)
    for (const buyVigTiming of ['on_win', 'on_bet'] as const) {
      const { store, placeBet, toggleBetWorking, executeRoll } = game({ bankroll: 1e9, tableRules: { buyVigTiming } })
      const restore = (json: string) => store.$patch((s) => {
        Object.assign(s, JSON.parse(json), { dontBetRemovedThisCycle: new Set() })
      })
      for (let i = 0; i < 25; i++) {
        for (let j = 0; j < 3; j++) {
          const type = ALL_BET_TYPES[Math.floor(rng() * ALL_BET_TYPES.length)]!
          placeBet(type, [100, 700, 1000, 6000][Math.floor(rng() * 4)]!, 'hero', type === 'hopHard' ? 8 : type === 'hopEasy' ? 25 : undefined)
        }
        placeBet('pass', 1000, 'hero')
        const some = store.heroBets[Math.floor(rng() * store.heroBets.length)]
        if (some && rng() < 0.3) toggleBetWorking(some.id)

        const state = JSON.stringify({ ...store.$state, dontBetRemovedThisCycle: [] })
        const before = luckOf(store)
        const predicted = nextRollMoments(store.heroBets, store.phase, store.tableRules, store.point)
        const changes: number[] = []
        for (let a = 1; a <= 6; a++) {
          for (let b = 1; b <= 6; b++) {
            restore(state)
            executeRoll(a, b)
            changes.push(luckOf(store) - before)
          }
        }
        restore(state)
        const mean = changes.reduce((x, y) => x + y, 0) / 36
        const variance = changes.reduce((x, y) => x + (y - mean) ** 2, 0) / 36
        expect(Math.abs(mean)).toBeLessThan(0.5) // half a cent: lay odds round down to the cent
        expect(predicted.variance / Math.max(1, variance)).toBeCloseTo(variance > 0 ? 1 : 0, 6)
        const { die1, die2 } = rollDice(rng)
        executeRoll(die1, die2)
      }
    }
  }, 30000)

  it('says nothing until there are enough bets for a percentile to be true', () => {
    // One lost Any 7: every loser is tied for last, so "beats 33% of players" was false.
    const { store, placeBet, executeRoll } = game()
    placeBet('any7', 1000, 'hero')
    executeRoll(1, 2)
    expect(report(store)).toBeNull()
    // Longshots need far more rolls than even-money bets do.
    const rollsNeeded = (type: 'field' | 'boxcars') => {
      const g = game({ bankroll: 1e8 })
      for (let i = 1; i <= 600; i++) {
        g.placeBet(type, 1000, 'hero')
        g.executeRoll(3, 5)
        if (report(g.store)) return i
      }
      return Infinity
    }
    expect(rollsNeeded('field')).toBeLessThan(40)
    expect(rollsNeeded('boxcars')).toBeGreaterThan(200)
  })
})

describe('advisor', () => {
  const allText = (g: ReturnType<typeof game>) =>
    g.getRecommendations().flatMap(r => [r.where ?? '', ...r.detail]).join('\n')

  it('prices a seven-out by what every bet really does on a 7', () => {
    const g = game({ bankroll: 30000 })
    g.placeBet('pass', 1000, 'hero')
    g.executeRoll(2, 2)
    g.placeBet('passOdds', 3000, 'hero')
    // $10 + $30 already up, $10 more on Come
    expect(allText(g)).toContain('a seven-out would cost you $50, 17%')
    // A big enough lay wins more on the 7 than the rest loses
    g.placeBet('lay10', 12000, 'hero')
    expect(allText(g)).not.toContain('seven-out would cost')
  })

  it('offers only the odds the bankroll covers', () => {
    const g = game({ bankroll: 2500 })
    g.placeBet('pass', 1000, 'hero')
    g.executeRoll(2, 2)
    const text = allText(g)
    expect(text).toContain('to place $15.')
    expect(text).toContain('$15 in odds wins $30')
    expect(text).not.toContain('$30 in odds')
  })
})

describe('challenges', () => {
  it('do not allow betting both sides, though ordinary games do', () => {
    const c = game({ challengeId: 'survive' })
    expect(c.placeBet('pass', 1000, 'hero')).not.toBeNull()
    expect(c.placeBet('dontPass', 1000, 'hero')).toBeNull()
    expect(c.placeBet('pass', 1000, 'hero')).not.toBeNull() // raising the same side is fine
    expect(c.getRecommendations().flatMap(r => r.detail).join(' ')).not.toContain('Don\'t Pass — ')
    c.executeRoll(2, 2)
    expect(c.placeBet('dontCome', 1000, 'hero')).not.toBeNull()
    expect(c.placeBet('come', 1000, 'hero')).toBeNull()
    c.executeRoll(3, 3) // the Don't Come bet moves to the 6
    expect(c.placeBet('come', 1000, 'hero')).not.toBeNull()

    const free = game()
    expect(free.placeBet('pass', 1000, 'hero')).not.toBeNull()
    expect(free.placeBet('dontPass', 1000, 'hero')).not.toBeNull()
  })

  it('buying back in ends the challenge', () => {
    const { store, placeBet, executeRoll } = game({ challengeId: 'survive' })
    placeBet('pass', 1000, 'hero')
    executeRoll(2, 2)
    store.rebuy(50000)
    expect(store.challengeResult).toBe('lost')
  })

  it('is lost at once when returned odds are too small to bet again', () => {
    const { store, placeBet, executeRoll } = game({ challengeId: 'survive' })
    placeBet('pass', 1000, 'hero')
    executeRoll(2, 2)
    placeBet('come', 1000, 'hero')
    executeRoll(2, 3)
    placeBet('comeOdds', 500, 'hero', 5)
    executeRoll(2, 2) // point made: come odds are off for the come-out
    store.hero!.bankroll = 0
    executeRoll(3, 4) // the 7 takes the Come bet and hands back $5 of odds
    expect(store.hero!.bankroll).toBe(500)
    expect(store.challengeResult).toBe('lost')
  })
})

describe('findings of the independent review', () => {
  it('chips on an OFF Place bet do not excuse a shooter from the line', () => {
    const { store, placeBet, executeRoll, toggleBetWorking } = game({ bankroll: 11500 })
    placeBet('pass', 1000, 'hero')
    executeRoll(2, 2)
    const place = placeBet('place6', 9600, 'hero')!
    toggleBetWorking(place.id)
    expect(store.hero!.bankroll).toBeLessThan(1000)
    expect(canCoverLineBet(900, [place], null, 1000)).toBe(true)
    // A Come bet with a point cannot be cashed in
    expect(canCoverLineBet(900, [{ ...place, type: 'come', pointNumber: 5 }], null, 1000)).toBe(false)
  })

  it('challenges count settled wagers only, so OFF odds add nothing', () => {
    const { store, placeBet, executeRoll, toggleBetWorking } = game({ challengeId: 'sharp' })
    placeBet('pass', 1000, 'hero')
    executeRoll(3, 3)
    toggleBetWorking(placeBet('passOdds', 5000, 'hero')!.id)
    executeRoll(1, 1)
    expect(store.challengeView!.wagered).toBe(0)
    expect(store.challengeView!.cost).toBeCloseTo(0, 6)
    executeRoll(3, 4)
    expect(store.challengeView!.wagered).toBe(1000)
    expect(store.challengeView!.cost).toBeCloseTo(1000 * 7 / 495, 6)
  })

  it('advises whole-dollar bets', () => {
    const { store, advisorBetAmount } = game({ bankroll: 4640 })
    store.setSelectedChip(10000)
    expect(advisorBetAmount()).toBe(4600)
  })

  it('prefers Buy 4 to Place 4 even with the vig up front', () => {
    const g = game({ tableRules: { buyVigTiming: 'on_bet' } })
    g.placeBet('pass', 1000, 'hero')
    g.executeRoll(3, 3)
    const text = g.getRecommendations().flatMap(r => r.detail).join(' ')
    expect(text).toContain('Buy 4 — 4.76% edge')
    expect(text).not.toContain('Place 4 — ')
  })
})

describe('records', () => {
  it('ignore the tutorial\'s arranged dice, even after leaving it', () => {
    const { store, placeBet, executeRoll } = game({ tutorial: true })
    expect(store.tutorialStep).toBe(0)
    for (let i = 0; i < 12; i++) {
      placeBet('pass', 1000, 'hero')
      executeRoll(4, 3)
    }
    store.tutorialStep = null
    store.saveRecords()
    expect(loadRecords().longestHand).toBe(0)
    expect(report(store)).toBeNull()
  })

  it('furthest ahead is the peak, whenever the records are saved', () => {
    const { store, placeBet, executeRoll } = game()
    for (let i = 0; i < 14; i++) {
      placeBet('pass', 1000, 'hero')
      executeRoll(i < 5 ? 4 : 1, i < 5 ? 3 : 1)
    }
    store.saveRecords()
    expect(store.sessionStats.totalProfitLoss).toBe(-4000)
    expect(loadRecords().furthestAhead).toBe(5000)
  })
})

it('the roll log adds up to the session result, commissions included', () => {
  const rng = createSeededRng(3)
  for (const buyVigTiming of ['on_win', 'on_bet'] as const) {
    const { store, placeBet, removeBet, executeRoll } = game({ bankroll: 1e8, tableRules: { buyVigTiming } })
    for (let i = 0; i < 150; i++) {
      placeBet('pass', 1000, 'hero')
      placeBet((['buy4', 'buy10', 'lay5', 'place6'] as const)[i % 4]!, 6000, 'hero')
      if (i % 11 === 0) removeBet(store.heroBets.at(-1)!.id)
      const { die1, die2 } = rollDice(rng)
      executeRoll(die1, die2)
      if (i === 70) {
        store.saveToLocalStorage()
        store.loadFromLocalStorage()
      }
    }
    expect(store.rollHistory.reduce((sum, r) => sum + (r.net ?? 0), 0)).toBe(store.sessionStats.totalProfitLoss)
  }
})
