import { describe, it, expect } from 'vitest'
import { nextTick } from 'vue'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { useCrapsStore } from '../../app/stores/craps'
import { useGameLoop } from '../../app/composables/useGameLoop'
import { useBetManager } from '../../app/composables/useBetManager'
import { useAdvisor } from '../../app/composables/useAdvisor'
import { createSeededRng, rollDice } from '../../app/engine/rng'
import { TUTORIAL_STEPS } from '../../app/utils/tutorial'
import StickmanCall from '../../app/components/table/StickmanCall.vue'

function freshGame(bankroll = 100000) {
  const store = useCrapsStore()
  store.clearSession()
  store.initializeGame({ heroName: 'Tester', bankroll, stakeLevel: 2, tableRules: {}, bots: [] })
  return { store, ...useBetManager(), ...useGameLoop(), ...useAdvisor() }
}

describe('taking down a Don\'t bet after its point', () => {
  it('is charged the advantage given up, and stays in the wagering stats', () => {
    const { store, placeBet, removeBet, executeRoll } = freshGame()
    const bet = placeBet('dontPass', 1000, 'hero')!
    executeRoll(2, 2)
    removeBet(bet.id)
    // 3/220 of the bet, plus the 3-in-9 edge a Don't bettor holds against a 4
    expect(store.sessionStats.expectedLoss).toBeCloseTo(1000 * 3 / 220 + 1000 / 3, 6)
    expect(store.sessionStats.totalWagered).toBe(1000)
    expect(store.hero!.bankroll).toBe(100000)
  })

  it('also applies to Don\'t Come, on its own point', () => {
    const { store, placeBet, removeBet, executeRoll } = freshGame()
    placeBet('pass', 1000, 'hero')
    executeRoll(2, 2)
    const before = store.sessionStats.expectedLoss
    const bet = placeBet('dontCome', 1000, 'hero')!
    executeRoll(4, 2)
    removeBet(bet.id)
    expect(store.sessionStats.expectedLoss - before).toBeCloseTo(1000 * 3 / 220 + 1000 / 11, 6)
  })

  it('costs nothing before the dice have rolled', () => {
    const { store, placeBet, removeBet } = freshGame()
    removeBet(placeBet('dontPass', 1000, 'hero')!.id)
    expect(store.sessionStats.expectedLoss).toBeCloseTo(0, 6)
    expect(store.sessionStats.totalWagered).toBe(0)
  })

  it('expected loss matches the real cost of always doing it (5/36 of the bet)', () => {
    const { store, placeBet, removeBet } = freshGame(1_000_000_000)
    const { executeRoll } = useGameLoop()
    const rng = createSeededRng(7)
    let bets = 0
    for (let i = 0; i < 6000; i++) {
      const live = store.heroBets.find(b => b.type === 'dontPass')
      if (store.phase === 'COME_OUT') {
        if (!live && placeBet('dontPass', 1000, 'hero')) bets++
      } else if (live) removeBet(live.id)
      const { die1, die2 } = rollDice(rng)
      executeRoll(die1, die2)
    }
    expect(store.sessionStats.expectedLoss / (bets * 1000)).toBeCloseTo(5 / 36, 2)
  }, 30000)
})

describe('advisor', () => {
  it('names the amount its button will really bet', () => {
    const { store, getRecommendations, advisorBetAmount } = freshGame()
    for (const [chip, amount, text] of [[10000, 10000, '$100'], [100, 1000, '$10'], [1000, 1000, '$10']] as const) {
      store.setSelectedChip(chip)
      expect(advisorBetAmount()).toBe(amount)
      expect(getRecommendations().find(r => r.betType === 'pass')!.where).toContain(`bet ${text}.`)
    }
  })

  it('never offers more than the bankroll covers', () => {
    const { store, advisorBetAmount } = freshGame(3000)
    store.setSelectedChip(10000)
    expect(advisorBetAmount()).toBe(3000)
  })

  it('refers to the roll button by the name on it', () => {
    const { placeBet, getRecommendations } = freshGame()
    placeBet('pass', 1000, 'hero')
    const where = getRecommendations().map(r => r.where ?? '').join(' ')
    expect(where).toContain('"Shoot"')
    expect(where).not.toContain('Roll Dice')
  })
})

it('the stickman call is shown again when two rolls in a row get the same call', async () => {
  const { store, executeRoll } = freshGame()
  const wrapper = await mountSuspended(StickmanCall)
  executeRoll(3, 4)
  await nextTick()
  const first = wrapper.find('.stickman-call').element
  executeRoll(5, 2)
  await nextTick()
  expect(store.stickmanCall).toBe('Seven! Winner! Front line winner!')
  // A new element, so its fade animation starts over
  expect(wrapper.find('.stickman-call').element).not.toBe(first)
})

it('the tutorial does not call Hardways one-roll bets', () => {
  const step = TUTORIAL_STEPS.find(s => s.id === 'field-win')!
  expect(step.body.join(' ')).toContain('Hardways stay up until they win or lose')
})
