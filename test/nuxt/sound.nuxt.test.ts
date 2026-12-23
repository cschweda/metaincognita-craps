import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import DefaultLayout from '../../app/layouts/default.vue'
import TablePage from '../../app/pages/table.vue'
import { isSoundOn, play, setOnFloor, setSoundOn } from '~/utils/casinoAudio'
import type { BetType } from '~/utils/betTypes'

// The real switches, with the sounds themselves and the crowd listened in on.
vi.mock('~/utils/casinoAudio', async original => ({
  ...await original<typeof import('~/utils/casinoAudio')>(),
  play: vi.fn(),
  setOnFloor: vi.fn()
}))
// The next throw, so each test knows what the dice will do.
const next = vi.hoisted(() => ({ dice: [1, 1] as [number, number] }))
vi.mock('~/engine/rng', async original => ({
  ...await original<typeof import('~/engine/rng')>(),
  rollDice: () => ({ die1: next.dice[0], die2: next.dice[1], total: next.dice[0] + next.dice[1], isHard: next.dice[0] === next.dice[1] })
}))

const cues = () => vi.mocked(play).mock.calls.map(c => c[0])
let page: VueWrapper | undefined

beforeEach(() => {
  localStorage.clear()
  setSoundOn('game', true)
  setSoundOn('floor', true)
  vi.clearAllMocks()
})
afterEach(() => {
  page?.unmount()
  page = undefined
  vi.useRealTimers()
})

describe('the two sound switches', () => {
  const state = (w: VueWrapper) => ['game', 'floor'].map(id => w.get(`[data-test="sound-${id}"]`).attributes('aria-checked'))

  it.each(['/', '/table', '/history'])('are in the top bar on %s, both on', async (route) => {
    page = await mountSuspended(DefaultLayout, { route })
    const bar = page.findAll('nav')[0]!
    expect(bar.findAll('[role="switch"]').map(s => s.attributes('aria-label'))).toEqual(['Game sound', 'Casino crowd'])
    expect(state(page)).toEqual(['true', 'true'])
  })

  it('switch separately', async () => {
    page = await mountSuspended(DefaultLayout, { route: '/' })
    await page.get('[data-test="sound-floor"]').trigger('click')
    expect(state(page)).toEqual(['true', 'false'])
    await page.get('[data-test="sound-game"]').trigger('click')
    expect(state(page)).toEqual(['false', 'false'])
    await page.get('[data-test="sound-floor"]').trigger('click')
    expect(state(page)).toEqual(['false', 'true'])
  })

  it.each([['/', true], ['/table', true], ['/history', false], ['/analysis', false]])('the crowd on %s: %s', async (route, here) => {
    page = await mountSuspended(DefaultLayout, { route })
    expect(setOnFloor).toHaveBeenLastCalledWith(here)
  })

  it('keeps the game quiet for a visitor who had switched the old sounds off, once', async () => {
    localStorage.setItem('craps-simulator-sound', 'off')
    page = await mountSuspended(DefaultLayout, { route: '/' })
    await flushPromises()
    expect(state(page)).toEqual(['false', 'true'])
    expect(localStorage.getItem('craps-simulator-sound')).toBeNull()

    setSoundOn('game', true)
    page.unmount()
    page = await mountSuspended(DefaultLayout, { route: '/' })
    expect(isSoundOn('game')).toBe(true)
  })

  it('leaves both on for everyone else', async () => {
    localStorage.setItem('craps-simulator-sound', 'on')
    page = await mountSuspended(DefaultLayout, { route: '/' })
    expect(state(page)).toEqual(['true', 'true'])
  })
})

describe('what the table plays', () => {
  const store = () => useCrapsStore()
  const button = (text: string) => page!.findAll('button').find(b => b.text() === text)!

  async function sitDown() {
    store().initializeGame({ heroName: 'Hero', bankroll: 100000, stakeLevel: 2, tableRules: {}, bots: [] })
    page = await mountSuspended(TablePage, { route: '/table' })
    vi.clearAllMocks()
    vi.useFakeTimers()
  }
  async function bet(type: BetType, amount: number) {
    useBetManager().placeBet(type, amount, 'hero')
    await nextTick()
  }
  /** Throw the dice and return what was heard while they flew, and after. */
  async function roll(...dice: [number, number]) {
    next.dice = dice
    vi.mocked(play).mockClear()
    await button('Shoot').trigger('click')
    const flying = cues()
    vi.mocked(play).mockClear()
    await vi.advanceTimersByTimeAsync(700)
    expect(cues()).toEqual([]) // the result waits for the dice to stop
    await vi.advanceTimersByTimeAsync(110)
    return { flying, landed: cues() }
  }

  it('a chip for a bet, chips when they come back', async () => {
    await sitDown()
    await bet('pass', 1000)
    expect(cues()).toEqual(['chip'])
    await button('Undo').trigger('click')
    expect(cues()).toEqual(['chip', 'chips'])
  })

  it('two dice, then a win on a seven', async () => {
    await sitDown()
    await bet('pass', 1000)
    expect(await roll(3, 4)).toEqual({ flying: ['dice'], landed: ['chips', 'win'] })
  })

  it('a loss on craps', async () => {
    await sitDown()
    await bet('pass', 1000)
    expect((await roll(1, 1)).landed).toEqual(['lose'])
  })

  it('a loss when one bet wins less than another loses', async () => {
    await sitDown()
    await bet('pass', 5000)
    await bet('field', 1000)
    expect((await roll(1, 2)).landed).toEqual(['lose'])
  })

  it('a push when the result is even', async () => {
    await sitDown()
    await bet('dontPass', 1000)
    expect((await roll(6, 6)).landed).toEqual(['push'])
  })

  it('the big fanfare for a long shot', async () => {
    await sitDown()
    await bet('dontPass', 1000)
    await bet('boxcars', 1000)
    expect((await roll(6, 6)).landed).toEqual(['chips', 'bigWin'])
  })

  it('the puck when a point is set, and a bell of its own for the seven-out', async () => {
    await sitDown()
    await bet('pass', 1000)
    expect((await roll(3, 3)).landed).toEqual(['drop'])
    expect((await roll(3, 4)).landed).toEqual(['alert'])
    await vi.advanceTimersByTimeAsync(600)
    expect(cues()).toEqual(['alert', 'lose'])
  })

  it('says nothing about the result once the visitor has left', async () => {
    await sitDown()
    await bet('pass', 1000)
    await roll(3, 3)
    await roll(3, 4)
    page!.unmount()
    page = undefined
    await vi.advanceTimersByTimeAsync(2000)
    expect(cues()).toEqual(['alert'])
  })

  it('no dice or results in rapid play', async () => {
    await sitDown()
    await bet('pass', 1000)
    await button('Normal').trigger('click')
    vi.mocked(play).mockClear()
    next.dice = [3, 4]
    await button('Shoot').trigger('click')
    await vi.advanceTimersByTimeAsync(2000)
    expect(store().rollNumber).toBe(1)
    expect(cues()).toEqual([])
  })
})
