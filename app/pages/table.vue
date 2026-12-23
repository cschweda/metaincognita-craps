<script setup lang="ts">
import type { BetType } from '~/utils/betTypes'
import { BET_TYPE_TO_ZONE, formatBetTarget, HOP_COMBOS } from '~/utils/betTypes'
import { crapsConfig } from '~~/craps.config'
import { rollDice } from '~/engine/rng'
import { edgeGivenUp } from '~/engine/edge'
import { canCoverLineBet, canRemoveBet, findStack, fitBetAmount, isCenterBet, isOddsType, listOddsRoom } from '~/engine/betting'
import { TUTORIAL_STEPS } from '~/utils/tutorial'
import { findChallenge } from '~/utils/challenges'
import type { Spot } from '~/utils/feltSpots'
import { spotFor } from '~/utils/feltSpots'
import type { PayoutEffect } from '~/components/table/PayoutEffects.vue'

const store = useCrapsStore()
const router = useRouter()
const { placeBet, validateBet, removeBet } = useBetManager()
const { executeRoll } = useGameLoop()
const { advisorBetAmount } = useAdvisor()
const { betBeforeRoll, reactToRoll } = useBots()
const toast = useToast()
const { soundOn, toggleSound, play } = useSound()

// ── Zone mapping ──
const ZONE_TO_BET_TYPE: Record<string, BetType> = {} as Record<string, BetType>
for (const [betType, zoneId] of Object.entries(BET_TYPE_TO_ZONE)) {
  ZONE_TO_BET_TYPE[zoneId] = betType as BetType
}

// ── Init: load session or redirect ──
onMounted(() => {
  if (store.phase === 'SETUP') {
    const loaded = store.loadFromLocalStorage()
    if (!loaded) {
      router.replace('/')
      return
    }
  }
})

// ── Guided tutorial ──
// While it runs, exactly one control is live at a time: the spot or button
// the current step asks for. Everything else waits.
const tutorialStep = computed(() =>
  store.tutorialStep === null ? null : TUTORIAL_STEPS[store.tutorialStep] ?? null
)
const tutorialTask = computed(() => tutorialStep.value?.task ?? null)
const tutorialZone = computed(() => tutorialTask.value?.kind === 'bet' ? tutorialTask.value.zone : null)
const tutorialFocus = computed(() => {
  const task = tutorialTask.value
  if (!task) return null
  return task.kind === 'roll' || task.kind === 'odds' ? task.kind : 'none'
})
const tutorialResults = computed(() => store.lastResolutions.filter(r => r.owner === 'hero'))

function advanceTutorial() {
  if (store.tutorialStep === null) return
  const next = store.tutorialStep + 1
  store.tutorialStep = next < TUTORIAL_STEPS.length ? next : null
}
function exitTutorial() {
  store.tutorialStep = null
}

// A bet step is done the moment the bet it asked for is on the table.
watch(() => store.heroBets.map(b => b.type), (types) => {
  const task = tutorialTask.value
  if (task?.kind === 'bet' && types.includes(task.betType)) advanceTutorial()
  if (task?.kind === 'odds' && types.includes('passOdds')) advanceTutorial()
})

// ── Dice state ──
const diceRolling = ref(false)
const pendingDie1 = ref<number | null>(null)
const pendingDie2 = ref<number | null>(null)
const displayDie1 = computed(() => pendingDie1.value ?? store.currentRoll?.die1 ?? null)
const displayDie2 = computed(() => pendingDie2.value ?? store.currentRoll?.die2 ?? null)

// ── Rapid play mode (skip animations) ──
const rapidPlay = ref(false)
const rollDelay = computed(() => rapidPlay.value ? 50 : 800)

// ── Auto-roll ──
const autoRoll = ref(false)
const autoRollSpeed = ref(2000) // ms between rolls
const autoRollCountdown = ref(0)
let autoRollInterval: ReturnType<typeof setInterval> | null = null

function startAutoRollTimer() {
  stopAutoRollTimer()
  if (!autoRoll.value || diceRolling.value || dialogOpen.value) return
  if (heroIsOut.value) {
    autoRoll.value = false
    return
  }
  if (autoRebet.value && !studyMode.value) placeBets(betPlan.value)
  if (!canRoll.value) return // resumes by itself: see the canRoll watcher
  startAutoRollCountdown()
}

/** (Re)start the countdown without touching the bets. */
function startAutoRollCountdown() {
  stopAutoRollTimer()
  if (!autoRoll.value || !canRoll.value || dialogOpen.value) return
  autoRollCountdown.value = autoRollSpeed.value
  autoRollInterval = setInterval(() => {
    autoRollCountdown.value -= 100
    if (autoRollCountdown.value <= 0) {
      stopAutoRollTimer()
      handleRoll()
    }
  }, 100)
}

function stopAutoRollTimer() {
  if (autoRollInterval) {
    clearInterval(autoRollInterval)
    autoRollInterval = null
  }
  autoRollCountdown.value = 0
}

// Put back whatever the last roll resolved before rolling again. Without it
// auto-roll can only run until the hero's first line bet is decided.
const autoRebet = ref(true)
watch(autoRebet, (on) => {
  if (on && autoRoll.value) startAutoRollTimer()
})

watch(autoRoll, (on) => {
  if (!on) return stopAutoRollTimer()
  // Keep going with what is on the table; with an empty table, the last bets.
  betPlan.value = store.heroBets.length > 0 ? [] : [...lastBetConfig.value]
  startAutoRollTimer()
})

// All one-shot timers are tracked so leaving the table cancels them
const pendingTimers = new Set<ReturnType<typeof setTimeout>>()
function trackedTimeout(fn: () => void, ms: number) {
  const id = setTimeout(() => {
    pendingTimers.delete(id)
    fn()
  }, ms)
  pendingTimers.add(id)
}

// ── Take-down mode ──
const takeDownMode = ref(false)
/** Don't bet the player has been warned about; a second click removes it. */
const confirmTakeDown = ref<string | null>(null)
watch(takeDownMode, () => {
  confirmTakeDown.value = null
})

// ── Study mode (pauses game, shows zone explanations on hover) ──
const studyMode = ref(false)
watch(studyMode, (on) => {
  if (on) stopAutoRollTimer()
  else if (autoRoll.value) startAutoRollTimer()
})

// ── Same Bet tracking ──
// Hop and Horn High bets carry their target number on pointNumber; without it
// a hop bet cannot be re-placed at all and a Horn High silently reverts to 11.
interface PlannedBet { type: BetType, amount: number, target: number | null }
const lastBetConfig = ref<PlannedBet[]>([])
/**
 * What auto-roll keeps in action. Unlike lastBetConfig it remembers bets that
 * cannot go up right now (odds during a come-out), until they are taken down.
 */
const betPlan = ref<PlannedBet[]>([])
const TARGETED_BETS: BetType[] = ['hopEasy', 'hopHard', 'hornHigh']
const sameSpot = (a: PlannedBet, b: PlannedBet) => a.type === b.type && a.target === b.target

function saveCurrentBets() {
  const current = store.heroBets.map(b => ({
    type: b.type,
    amount: b.amount,
    target: TARGETED_BETS.includes(b.type) ? b.pointNumber : null
  }))
  // Sitting a roll out does not forget the last bets.
  if (current.length > 0) lastBetConfig.value = current
  betPlan.value = [...betPlan.value.filter(p => !current.some(c => sameSpot(p, c))), ...current]
}

function forgetBet(type: BetType, target: number | null) {
  const spot = { type, amount: 0, target: TARGETED_BETS.includes(type) ? target : null }
  lastBetConfig.value = lastBetConfig.value.filter(p => !sameSpot(p, spot))
  betPlan.value = betPlan.value.filter(p => !sameSpot(p, spot))
}

/** Bring each spot back up to its planned amount, skipping what does not fit. */
function placeBets(plan: PlannedBet[]) {
  for (const { type, amount, target } of plan) {
    if (isOddsType(type)) {
      for (const room of listOddsRoom(type, 'hero', store.activeBets, store.point, store.tableRules.oddsMultiple)) {
        const missing = Math.min(amount - room.existing, room.remaining, store.hero?.bankroll ?? 0)
        const whole = Math.floor(missing / 100) * 100
        if (whole > 0) placeBet(type, whole, 'hero', room.point)
      }
      continue
    }
    // One Come bet at a time, and never top up a line bet after the point.
    const live = store.heroBets.some(b => b.type === type)
    if ((type === 'come' || type === 'dontCome') && live) continue
    if ((type === 'pass' || type === 'dontPass') && store.phase !== 'COME_OUT') continue
    const existing = store.heroBets
      .filter(b => b.type === type && (target === null || b.pointNumber === target))
      .reduce((sum, b) => sum + b.amount, 0)
    const missing = amount - existing
    if (missing > 0 && whyNot(type, missing, target) === null) placeBet(type, missing, 'hero', target)
  }
}

function placeSameBet() {
  placeBets(lastBetConfig.value)
}

/** The table's reason for refusing a bet, or null if it would be accepted. */
function whyNot(type: BetType, amount: number, target?: number | null): string | null {
  const check = validateBet(type, amount, 'hero', {
    phase: store.phase, point: store.point, activeBets: store.activeBets,
    tableRules: store.tableRules, rollNumber: store.rollNumber,
    dontBetRemovedThisCycle: store.dontBetRemovedThisCycle
  }, target)
  return check.valid ? null : check.reason || 'Not available right now'
}

/** What the selected chip comes to on this spot, given what is already there. */
function chipFor(type: BetType, target: number | null = null): number {
  const number = /^(?:place|buy|lay|hard)(\d+)$/.exec(type)?.[1]
  const existing = findStack(type, 'hero', number ? Number(number) : target, store.activeBets)?.amount ?? 0
  return fitBetAmount(type, store.selectedChipValue, existing, store.tableRules.maxBet)
}

/** Place a hero bet, saying why if the table refuses it. */
function bet(type: BetType, amount: number, target?: number | null): boolean {
  const placed = placeBet(type, amount, 'hero', target)
  if (!placed) {
    toast.add({
      title: 'Bet not placed',
      description: store.diceInAir
        ? 'The dice are out — wait for the roll to land.'
        : whyNot(type, amount, target) ?? 'Not available right now',
      color: 'warning'
    })
  }
  if (placed) play('chip')
  // Give the player a full countdown to finish betting.
  if (autoRoll.value) startAutoRollCountdown()
  return placed !== null
}

function quickBet(type: 'pass' | 'come' | 'place6' | 'place8') {
  if (studyMode.value || tutorialStep.value) return
  bet(type, chipFor(type))
}

function undoLast() {
  store.undoPlacement()
}
function undoAll() {
  while (store.undoPlacement()) { /* newest first, so odds come off before their flat bet */ }
}

// ── Number boxes: Place, Buy or Lay ──
// A click on a number box makes whichever of the three the player has
// selected. (Buy and Lay have no painted area of their own on the layout.)
const numberBetMode = ref<'place' | 'buy' | 'lay'>('place')

function betTypeForZone(zoneId: string): BetType | undefined {
  const placeType = ZONE_TO_BET_TYPE[zoneId]
  if (placeType?.startsWith('place') && numberBetMode.value !== 'place') {
    return placeType.replace('place', numberBetMode.value) as BetType
  }
  return placeType
}

/** The hero's bet a take-down click on this zone refers to. */
function heroBetOnZone(zoneId: string) {
  const mine = store.activeBets.filter(b => b.owner === 'hero' && b.status !== 'resolved')
  const placeType = ZONE_TO_BET_TYPE[zoneId]
  if (!placeType?.startsWith('place')) {
    return mine.find(b => BET_TYPE_TO_ZONE[b.type] === zoneId)
  }
  // On a number box: the selected kind first, then anything else riding there.
  const kinds = [numberBetMode.value, 'place', 'buy', 'lay']
  for (const kind of kinds) {
    const bet = mine.find(b => b.type === placeType.replace('place', kind))
    if (bet) return bet
  }
  return undefined
}

// ── Disabled zones ──
const EMPTY_SET = new Set<string>()

/** Why each unavailable zone is unavailable (shown by Study mode). */
const disabledReasons = computed(() => {
  const reasons = new Map<string, string>()
  // The tutorial gates clicks itself (see handleZoneClick) so the table is
  // not greyed out while the player is meant to be watching it.
  if (tutorialStep.value) return reasons
  for (const zoneId of Object.keys(ZONE_TO_BET_TYPE)) {
    const betType = betTypeForZone(zoneId)!
    const reason = whyNot(betType, chipFor(betType))
    if (reason) reasons.set(zoneId, reason)
  }
  return reasons
})

const disabledZones = computed(() => new Set(disabledReasons.value.keys()))

// ── Number picker for Hop and Horn High bets ──
type PickedBet = 'hopEasy' | 'hopHard' | 'hornHigh'
const PICKER: Record<PickedBet, { title: string, description: string, targets: number[] }> = {
  hopHard: { title: 'Hop Hard — pick the pair total', description: 'Wins only if the next roll is that exact pair. Pays 30 to 1.', targets: [4, 6, 8, 10] },
  hopEasy: { title: 'Hop Easy — pick the two dice', description: 'Wins only if the next roll is that exact combination. Pays 15 to 1.', targets: HOP_COMBOS },
  hornHigh: { title: 'Horn High — pick the high number', description: 'One unit on each of 2, 3, 11 and 12, plus an extra unit on your pick.', targets: [2, 3, 11, 12] }
}
const hopPicker = ref<{ open: boolean, type: PickedBet }>({ open: false, type: 'hopHard' })
function placePickedBet(target: number) {
  const { type } = hopPicker.value
  hopPicker.value.open = false
  bet(type, chipFor(type, target), target)
}

// ── Zone click: place or remove ──
function handleZoneClick(zoneId: string) {
  if (studyMode.value) return
  if (tutorialStep.value && zoneId !== tutorialZone.value) return
  if (store.diceInAir) {
    toast.add({ title: 'No more bets', description: 'The dice are out — wait for the roll to land.', color: 'warning' })
    return
  }
  if (takeDownMode.value) {
    // Remove the hero's bet on this zone
    const bet = heroBetOnZone(zoneId)
    if (bet) {
      const removal = canRemoveBet(bet, store.point)
      if (!removal.allowed) {
        toast.add({ title: 'Cannot take down', description: removal.reason, color: 'warning' })
        return
      }
      // Taking down a Don't bet after its point hands the house your advantage.
      const givenUp = edgeGivenUp(bet.type, bet.amount, bet.type === 'dontPass' ? store.point : bet.pointNumber)
      if (givenUp > 0 && confirmTakeDown.value !== bet.id) {
        confirmTakeDown.value = bet.id
        toast.add({
          title: 'The odds are on your side now',
          description: `A 7 is likelier than the point, so taking this down gives up about ${formatCents(Math.round(givenUp))}. Click it again to take it down anyway.`,
          color: 'warning'
        })
        return
      }
      if (removeBet(bet.id)) forgetBet(bet.type, bet.pointNumber)
    }
    return
  }
  const betType = betTypeForZone(zoneId)
  if (!betType) return
  if (betType === 'hopEasy' || betType === 'hopHard' || betType === 'hornHigh') {
    hopPicker.value = { open: true, type: betType }
    if (autoRoll.value) stopAutoRollTimer()
    return
  }
  // Tutorial bets are always the table minimum, so its numbers hold whatever
  // chip happens to be selected.
  bet(betType, tutorialStep.value ? store.tableRules.minBet : chipFor(betType))
}

// ── Roll logic ──
const heroHasLineBet = computed(() =>
  store.activeBets.some(b => b.owner === 'hero' && b.status !== 'resolved' && (b.type === 'pass' || b.type === 'dontPass'))
)

// MBS 3.7 obliges the SHOOTER to have a line bet before a come-out roll.
// It does not apply once a point is on, nor when someone else is shooting.
// (Requiring a line bet in every phase soft-locked the table: take down a
// Don't Pass after the point and you could neither roll nor — since line
// bets only go up on the come-out — ever place another one.)
// A shooter who cannot cover a line bet, even by taking other bets down, but
// still has chips working (a Come bet cannot be taken down) is let off: the crew throws the dice until those
// bets are decided (MBS 3.12).
const needsLineBet = computed(() =>
  store.phase === 'COME_OUT' && store.shooterSeat === 0 && !heroHasLineBet.value
  && (store.heroBets.length === 0 || canCoverLineBet(store.hero?.bankroll ?? 0, store.heroBets, store.point, store.tableRules.minBet))
)

const canRoll = computed(() =>
  !diceRolling.value && !studyMode.value && ['COME_OUT', 'POINT_PHASE'].includes(store.phase) && !needsLineBet.value
  && (!tutorialTask.value || tutorialTask.value.kind === 'roll')
)

// Out of action: nothing on the felt and not enough in the rack to bet.
const heroIsOut = computed(() => {
  const hero = store.hero
  if (!hero || store.phase === 'SETUP') return false
  const hasBets = store.activeBets.some(b => b.owner === 'hero' && b.status !== 'resolved')
  return !hasBets && hero.bankroll < store.tableRules.minBet
})

// Anything that makes a roll possible again (a line bet, Study mode off)
// restarts a waiting auto-roll.
watch(canRoll, (can) => {
  if (can && autoRoll.value && !autoRollInterval) startAutoRollCountdown()
})

const showNewGameConfirm = ref(false)
/** A dialog is waiting for an answer: hold the dice. */
const dialogOpen = computed(() => hopPicker.value.open || showNewGameConfirm.value)
watch(dialogOpen, (open) => {
  if (!autoRoll.value) return
  if (open) stopAutoRollTimer()
  else startAutoRollCountdown()
})

const autoWaiting = computed(() => autoRoll.value && needsLineBet.value && !diceRolling.value)

/** Under 3.15 the shooter may give up the dice; here, between points. */
const canPassDice = computed(() =>
  heroIsShooting.value && store.phase === 'COME_OUT' && !store.diceInAir && store.bots.some(b => !b.isBusted)
)
function passDice() {
  if (canPassDice.value) store.advanceShooter()
}

const rebuyAmount = computed(() =>
  crapsConfig.stakes.find(s => s.minBet === store.tableRules.minBet)?.defaultBankroll ?? store.tableRules.minBet * 50
)

const rollBlockedReason = computed(() => {
  if (diceRolling.value) return 'Rolling...'
  if (studyMode.value) return 'Study Mode is on — turn it off to roll'
  if (tutorialTask.value && tutorialTask.value.kind !== 'roll') return 'Follow the tutorial step above first'
  if (!['COME_OUT', 'POINT_PHASE'].includes(store.phase)) return 'Waiting for next phase'
  if (needsLineBet.value) {
    return heroIsOut.value
      ? 'You are out of chips — start a new game'
      : (store.hero?.bankroll ?? 0) < store.tableRules.minBet
          ? 'Take down a bet to cover a Pass Line or Don\'t Pass bet first (MBS Rule 3.7)'
          : 'Place a Pass Line or Don\'t Pass bet first (MBS Rule 3.7)'
  }
  return ''
})

// ── Payout effects: chips leave the spot their bet was on ──
const payoutEffects = ref<PayoutEffect[]>([])
let effectId = 0

/** `spots` is where each bet sat before the roll; resolved bets are gone by now. */
function showPayoutEffects(spots: Map<string, Spot>) {
  payoutEffects.value = store.lastResolutions
    .filter(r => r.owner === 'hero' && spots.has(r.betId))
    .map((r, i) => {
      const { x, y } = spots.get(r.betId)!
      const type = r.outcome === 'win' ? 'win' as const : r.outcome === 'lose' ? 'lose' as const : 'push' as const
      return { id: ++effectId, x, y, type, delay: i * 120, text: type === 'push' ? 'Push' : formatSignedCents(r.netGain) }
    })
  const last = effectId
  trackedTimeout(() => {
    if (effectId === last) payoutEffects.value = []
  }, 1600 + payoutEffects.value.length * 120)
}

// ── The end of a hand ──
interface HandSummary { shooter: string, rolls: number, points: number, net: number }
// Shallow, so the timer below can tell this summary from a later one
const sevenOut = shallowRef<HandSummary | null>(null)

/** Read from the roll log, so a hand that spans a page reload still adds up. */
function summarizeHand(shooter: string, rolls: number): HandSummary {
  const hand = store.rollHistory.slice(0, rolls)
  return {
    shooter,
    rolls,
    points: hand.filter(r => r.total === r.point).length,
    net: hand.reduce((sum, r) => sum + (r.net ?? 0), 0)
  }
}

const isHotHand = computed(() => store.shooterRollCount >= crapsConfig.stats.hotShooterThreshold)

// ── Challenge ──
const challenge = computed(() => findChallenge(store.challengeId))
const challengeProgress = computed(() => {
  const view = store.challengeView
  return challenge.value && view ? challenge.value.progress(view) : ''
})

// ── Phone layout: one half of the table at a time ──
const isPhone = ref(false)
let phoneQuery: MediaQueryList | null = null
const syncPhone = () => {
  isPhone.value = phoneQuery?.matches ?? false
}
onMounted(() => {
  phoneQuery = window.matchMedia('(max-width: 767px)')
  phoneQuery.addEventListener('change', syncPhone)
  syncPhone()
})
onUnmounted(() => phoneQuery?.removeEventListener('change', syncPhone))
const phoneView = ref<'main' | 'center'>('main')
const tableView = computed(() => !isPhone.value ? 'full' : tutorialStep.value ? 'main' : phoneView.value)
const centerTotal = computed(() => store.heroBets.filter(b => isCenterBet(b.type)).reduce((sum, b) => sum + b.amount, 0))
const otherBets = computed(() => store.activeBets.filter(b => b.owner !== 'hero'))

function handleRoll() {
  if (!canRoll.value) return
  stopAutoRollTimer()

  sevenOut.value = null
  if (!rapidPlay.value) play('dice')

  // Save bet config before roll (for Same Bet)
  saveCurrentBets()

  // The other players get their bets down before the dice go out
  betBeforeRoll()

  // The tutorial's dice are pre-arranged; everything after the throw is real.
  const scripted = tutorialTask.value?.kind === 'roll' ? tutorialTask.value.dice : null
  const { die1: d1, die2: d2 } = scripted ? { die1: scripted[0], die2: scripted[1] } : rollDice()
  pendingDie1.value = d1
  pendingDie2.value = d2
  diceRolling.value = true
  store.diceInAir = true // no more bets: the outcome is fixed from here

  trackedTimeout(() => {
    try {
      const spots = new Map(store.heroBets.map(b => [b.id, spotFor(b)] as const).filter((e): e is [string, Spot] => e[1] !== null))
      const shooter = currentShooterName.value
      const rolls = store.shooterRollCount + 1
      const { resolutions, stickmanCall } = executeRoll(d1, d2)
      const handOver = stickmanCall.type === 'sevenout'
      // The roll is paid: betting reopens, and bots that press or regress
      // after a win adjust their bets now.
      store.diceInAir = false
      reactToRoll(resolutions)
      // ...and set up for the next roll straight away, so their chips are
      // already down while the hero is deciding.
      betBeforeRoll()
      if (!rapidPlay.value) {
        showPayoutEffects(spots)
        const net = resolutions.filter(r => r.owner === 'hero').reduce((sum, r) => sum + r.netGain, 0)
        if (handOver) play('sevenOut')
        else if (net !== 0) play(net > 0 ? 'win' : 'lose')
        if (handOver && !scripted) {
          const summary = summarizeHand(shooter, rolls)
          sevenOut.value = summary
          trackedTimeout(() => {
            if (sevenOut.value === summary) sevenOut.value = null
          }, crapsConfig.animation.sevenOutPause)
        }
      }
      if (scripted) advanceTutorial()
    } finally {
      pendingDie1.value = null
      pendingDie2.value = null
      diceRolling.value = false
      store.diceInAir = false
    }
    // Queue next auto-roll if enabled
    if (autoRoll.value) {
      trackedTimeout(() => startAutoRollTimer(), rapidPlay.value ? 100 : sevenOut.value ? crapsConfig.animation.sevenOutPause : 500)
    }
  }, rollDelay.value)
}

/**
 * A mouse click must not leave focus on a button: Space would then press that
 * button again (raising a bet) instead of rolling. Keyboard focus is untouched.
 */
function keepFocusOffButtons(e: MouseEvent) {
  const target = e.target as Element
  if (!target.closest('button') || target.closest('input, select, textarea')) return
  e.preventDefault()
  // Still commit whatever was being typed, e.g. a custom chip amount.
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
}

// ── Keyboard: spacebar to roll ──
function onKeydown(e: KeyboardEvent) {
  if (e.target !== document.body && e.target !== document.documentElement) return
  if (e.code === 'Space' && canRoll.value && !diceRolling.value) {
    e.preventDefault()
    handleRoll()
  }
}
onMounted(() => window.addEventListener('keydown', onKeydown))

// ── Flush throttled session state on tab close/hide and unmount ──
function flushSession() {
  store.saveRecords()
  store.saveToLocalStorage()
}
onMounted(() => window.addEventListener('pagehide', flushSession))

// All cleanup on unmount: stop timers, drop listeners, flush session state
onUnmounted(() => {
  stopAutoRollTimer()
  pendingTimers.forEach(t => clearTimeout(t))
  pendingTimers.clear()
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('pagehide', flushSession)
  // A roll cancelled mid-animation never resolved; reopen betting.
  store.diceInAir = false
  flushSession()
})

// ── Shooter info ──
const currentShooterName = computed(() => {
  const shooter = store.players[store.shooterSeat]
  return shooter?.name ?? 'Unknown'
})
const heroIsShooting = computed(() => store.shooterSeat === 0)

// ── New game ──
function requestNewGame() {
  showNewGameConfirm.value = true
}
function confirmNewGame() {
  store.clearSession()
  router.push('/')
}

// ── Sidebar ──
const showSidebar = ref(typeof window !== 'undefined' ? window.innerWidth >= 1024 : true)
const hero = computed(() => store.hero)
// The tutorial is the only voice on screen while it runs.
const sidebarOpen = computed(() => showSidebar.value && !tutorialStep.value)

// ── Advisor "DO THIS" handler ──
function handleAdvisorBet(betType: BetType) {
  if (studyMode.value || tutorialStep.value) return

  // For odds bets, place max odds
  if (betType === 'passOdds' || betType === 'dontPassOdds') {
    const lineType = betType === 'passOdds' ? 'pass' : 'dontPass'
    const lineBet = store.activeBets.find(
      b => b.owner === 'hero' && b.type === lineType && b.status !== 'resolved'
    )
    if (!lineBet || !store.point) return
    // The most the table allows, or the bankroll covers
    const room = listOddsRoom(betType, 'hero', store.activeBets, store.point, store.tableRules.oddsMultiple)[0]
    const amount = Math.floor(Math.min(room?.remaining ?? 0, store.hero?.bankroll ?? 0) / 100) * 100
    bet(betType, Math.max(amount, 100))
    return
  }

  // Flat bets go down at the amount the advice names
  bet(betType, advisorBetAmount())
}
</script>

<template>
  <div
    class="table-page flex-1 bg-neutral-950 flex flex-col min-h-0"
    @mousedown="keepFocusOffButtons"
  >
    <!-- Top bar -->
    <header class="relative z-40 flex flex-wrap items-center justify-between gap-y-1 px-4 max-md:px-3 py-2 bg-neutral-900/80 border-b border-neutral-800">
      <div class="flex flex-wrap items-center gap-x-3">
        <span class="text-amber-400 font-bold text-sm">{{ hero?.name ?? 'Player' }}</span>
        <span class="text-neutral-300 font-mono text-sm">
          {{ hero ? formatCents(hero.bankroll) : '--' }}
        </span>
        <span
          v-if="hero"
          class="text-xs font-mono"
          :class="store.netFor(hero) >= 0 ? 'text-emerald-400' : 'text-red-400'"
          title="Won or lost so far. Chips on the table still count as yours."
        >
          ({{ store.netFor(hero) >= 0 ? '+' : '' }}{{ formatCents(store.netFor(hero)) }})
        </span>
        <span
          v-if="hero && store.onTable(hero.id) > 0"
          class="text-xs text-neutral-400"
        >
          {{ formatCents(store.onTable(hero.id)) }} on the table
        </span>
        <span
          v-if="!heroIsShooting"
          class="text-xs text-neutral-400 ml-2"
        >
          Shooter: {{ currentShooterName }}
        </span>
        <span
          v-if="isHotHand"
          class="text-xs font-semibold text-orange-300"
        >
          Hot hand: {{ store.shooterRollCount }} rolls
        </span>
      </div>
      <div class="flex flex-wrap items-center gap-2 max-md:gap-1.5">
        <span class="text-neutral-400 text-xs">Roll #{{ store.rollNumber }}</span>

        <template v-if="!tutorialStep">
          <!-- Rapid play toggle -->
          <button
            class="text-[10px] px-2 py-0.5 rounded border transition-colors"
            :class="rapidPlay
              ? 'border-amber-500 text-amber-400 bg-amber-500/10'
              : 'border-neutral-700 text-neutral-400 hover:text-neutral-300'"
            title="Rapid Play: skip dice animation for faster rolls"
            @click="rapidPlay = !rapidPlay"
          >
            {{ rapidPlay ? 'RAPID ⚡' : 'Normal' }}
          </button>

          <!-- Auto-roll toggle -->
          <button
            class="text-[10px] px-2 py-0.5 rounded border transition-colors"
            :class="autoRoll
              ? 'border-emerald-500 text-emerald-400 bg-emerald-500/10'
              : 'border-neutral-700 text-neutral-400 hover:text-neutral-300'"
            :title="autoRoll ? 'Auto-roll ON — click to stop' : 'Auto-roll: automatically roll dice on a timer'"
            @click="autoRoll = !autoRoll"
          >
            {{ autoWaiting ? 'AUTO · needs a line bet' : autoRoll ? 'AUTO ●' : 'Auto' }}
          </button>

          <button
            v-if="autoRoll"
            class="text-[10px] px-2 py-0.5 rounded border transition-colors"
            :class="autoRebet
              ? 'border-emerald-500 text-emerald-400 bg-emerald-500/10'
              : 'border-neutral-700 text-neutral-400 hover:text-neutral-300'"
            :aria-pressed="autoRebet"
            title="Re-bet: put your bets back up after each roll. Take a bet down to drop it."
            @click="autoRebet = !autoRebet"
          >
            Re-bet {{ autoRebet ? 'on' : 'off' }}
          </button>

          <!-- Auto-roll speed selector -->
          <select
            v-if="autoRoll"
            v-model.number="autoRollSpeed"
            class="text-[10px] bg-neutral-800 text-neutral-400 border border-neutral-700 rounded px-1 py-0.5"
            title="Time between auto-rolls"
          >
            <option :value="200">
              Fast
            </option>
            <option :value="1000">
              1s
            </option>
            <option :value="2000">
              2s
            </option>
            <option :value="3000">
              3s
            </option>
            <option :value="5000">
              5s
            </option>
          </select>

          <button
            class="text-[10px] px-2 py-0.5 rounded border transition-colors"
            :class="soundOn
              ? 'border-emerald-500 text-emerald-400 bg-emerald-500/10'
              : 'border-neutral-700 text-neutral-400 hover:text-neutral-300'"
            :aria-pressed="soundOn"
            title="Table sounds"
            @click="toggleSound"
          >
            {{ soundOn ? 'Sound on' : 'Sound off' }}
          </button>

          <!-- Study mode toggle -->
          <button
            class="text-[10px] px-2 py-0.5 rounded border transition-colors"
            :class="studyMode
              ? 'border-blue-500 text-blue-400 bg-blue-500/10'
              : 'border-neutral-700 text-neutral-400 hover:text-neutral-300'"
            :title="studyMode ? 'Study Mode ON — hover zones for explanations. Click to exit.' : 'Study Mode: pause game and explore every bet on the table'"
            @click="studyMode = !studyMode"
          >
            {{ studyMode ? 'STUDY' : 'Study' }}
          </button>

          <UButton
            size="xs"
            variant="ghost"
            color="neutral"
            :icon="showSidebar ? 'i-lucide-panel-right-close' : 'i-lucide-panel-right-open'"
            title="Toggle stats/advisor panel"
            @click="showSidebar = !showSidebar"
          />
        </template>
        <UButton
          size="xs"
          variant="outline"
          color="error"
          label="New Game"
          aria-label="New Game"
          :ui="{ label: 'max-md:hidden' }"
          icon="i-lucide-log-out"
          @click="requestNewGame"
        />
      </div>
    </header>

    <!-- Main content: table + sidebar -->
    <div class="relative flex-1 flex overflow-hidden min-h-0">
      <!-- Left: table area -->
      <div class="flex-1 flex flex-col min-w-0 min-h-0">
        <!-- Guided tutorial -->
        <TableTutorialCard
          v-if="tutorialStep"
          :step="tutorialStep"
          :index="store.tutorialStep!"
          :total="TUTORIAL_STEPS.length"
          :rules="store.tableRules"
          :results="tutorialResults"
          @next="advanceTutorial"
          @exit="exitTutorial"
        />

        <!-- Stickman call -->
        <div class="h-10 flex items-center justify-center shrink-0 max-md:absolute max-md:inset-x-0 max-md:top-0 max-md:z-20 max-md:pointer-events-none">
          <TableStickmanCall />
        </div>

        <!-- Challenge progress and verdict -->
        <div
          v-if="challenge"
          role="status"
          class="mx-auto mb-1 rounded-lg border px-4 py-1.5 text-sm shrink-0"
          :class="store.challengeResult === 'won'
            ? 'border-emerald-500 bg-emerald-500/15 text-emerald-200'
            : store.challengeResult === 'lost' ? 'border-red-500/60 bg-red-500/10 text-red-200' : 'border-amber-500/40 text-amber-200'"
        >
          <strong>{{ challenge.title }}</strong>
          {{ store.challengeResult === 'won'
            ? `complete! ${challenge.lesson}`
            : store.challengeResult === 'lost' ? `failed. ${challenge.goal} Start a new game to try again.` : challengeProgress }}
        </div>

        <!-- Phone: which half of the table is showing -->
        <div
          v-if="isPhone && !tutorialStep"
          class="mx-auto my-1 flex rounded-lg border border-neutral-700 overflow-hidden shrink-0"
          role="group"
          aria-label="Part of the table to show"
        >
          <button
            v-for="v in (['main', 'center'] as const)"
            :key="v"
            type="button"
            class="px-4 py-2 text-sm font-medium"
            :class="phoneView === v ? 'bg-amber-500/20 text-amber-300' : 'text-neutral-300'"
            :aria-pressed="phoneView === v"
            @click="phoneView = v"
          >
            {{ v === 'main' ? 'Main bets' : centerTotal > 0 ? `Center bets (${formatCents(centerTotal)})` : 'Center bets' }}
          </button>
        </div>

        <!-- Out of chips: every bet is below the table minimum from here -->
        <div
          v-if="heroIsOut"
          role="status"
          class="mx-auto mb-1 flex flex-wrap items-center justify-center gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-sm text-amber-200 shrink-0"
        >
          <span>You're out of chips — your bankroll is below the {{ formatCents(store.tableRules.minBet) }} table minimum.</span>
          <UButton
            size="xs"
            color="warning"
            variant="solid"
            :label="`Buy back in for ${formatCents(rebuyAmount)}`"
            @click="store.rebuy(rebuyAmount)"
          />
          <UButton
            size="xs"
            color="warning"
            variant="outline"
            label="New Game"
            @click="requestNewGame"
          />
        </div>

        <!-- Craps table + payout floaters -->
        <div class="table-area flex-1 flex items-center justify-center px-2 max-md:px-1 relative min-h-0">
          <div
            class="table-wrapper relative"
            :class="tableView"
          >
            <TableCrapsTable
              :active-bets="store.heroBets"
              :other-bets="otherBets"
              :effects="payoutEffects"
              :view="tableView"
              :disabled-zones="takeDownMode ? EMPTY_SET : disabledZones"
              :disabled-reasons="disabledReasons"
              :highlight-zone="tutorialZone"
              :puck-state="store.puckState"
              :puck-point="store.point"
              :study-mode="studyMode"
              :game-phase="store.phase"
              :field-twelve-payout="store.tableRules.fieldTwelvePayout"
              :number-bet-mode="numberBetMode"
              @zone-click="handleZoneClick"
            />
            <!-- Seven-out: the hand is over. Rolling again clears it. -->
            <Transition name="hand">
              <div
                v-if="sevenOut"
                class="absolute inset-0 grid place-items-center pointer-events-none bg-red-950/50 rounded-2xl"
                role="status"
              >
                <div class="rounded-2xl border-2 border-red-500 bg-neutral-950/90 px-8 py-4 text-center shadow-2xl">
                  <p class="text-2xl sm:text-3xl font-black tracking-wide text-red-400">
                    Seven out
                  </p>
                  <p class="mt-1 text-sm text-neutral-200">
                    {{ sevenOut.shooter }} rolled {{ sevenOut.rolls }} {{ sevenOut.rolls === 1 ? 'time' : 'times' }} and made {{ sevenOut.points }} {{ sevenOut.points === 1 ? 'point' : 'points' }}.
                  </p>
                  <p class="mt-1 text-sm text-neutral-200">
                    Your result on this hand:
                    <strong :class="sevenOut.net >= 0 ? 'text-emerald-400' : 'text-red-400'">{{ formatSignedCents(sevenOut.net) }}</strong>
                  </p>
                </div>
              </div>
            </Transition>
          </div>
        </div>

        <!-- Auto-roll countdown bar -->
        <div
          v-if="autoRoll && autoRollCountdown > 0"
          class="h-1 bg-neutral-800 shrink-0"
        >
          <div
            class="h-full bg-emerald-500 transition-all duration-100"
            :style="{ width: ((autoRollCountdown / autoRollSpeed) * 100) + '%' }"
          />
        </div>

        <!-- Dice display -->
        <div class="flex items-center justify-center shrink-0">
          <TableDicePair
            :die1="displayDie1"
            :die2="displayDie2"
            :rolling="diceRolling && !rapidPlay"
          />
        </div>

        <!-- Control bar -->
        <div class="border-t border-neutral-800 bg-neutral-900/60 shrink-0">
          <TableControlBar
            :can-roll="canRoll"
            :roll-blocked-reason="rollBlockedReason"
            :take-down-mode="takeDownMode"
            :has-same-bet="lastBetConfig.length > 0"
            :hero-is-shooting="heroIsShooting"
            :number-bet-mode="numberBetMode"
            :tutorial-focus="tutorialFocus"
            :can-pass-dice="canPassDice"
            @update:number-bet-mode="numberBetMode = $event"
            @roll="handleRoll"
            @toggle-take-down="takeDownMode = !takeDownMode"
            @same-bet="placeSameBet"
            @quick-bet="quickBet"
            @undo="undoLast"
            @clear="undoAll"
            @pass-dice="passDice"
          />
        </div>

        <!-- Chip tray -->
        <!-- (the tutorial always bets the minimum, and its card needs the room) -->
        <div
          v-if="!tutorialStep"
          class="border-t border-neutral-800 bg-neutral-900/80 shrink-0"
        >
          <TableChipTray />
        </div>
      </div>

      <!-- Right: stats/advisor sidebar -->
      <aside
        class="border-l border-neutral-800 shrink-0 transition-all duration-200 overflow-hidden min-h-0
               absolute inset-y-0 right-0 z-30 w-80 max-w-[85vw] bg-neutral-950
               lg:static lg:z-auto lg:bg-transparent lg:w-80"
        :inert="!sidebarOpen"
        :class="sidebarOpen ? 'translate-x-0 lg:max-w-80' : 'translate-x-full lg:translate-x-0 lg:max-w-0 lg:border-l-0'"
      >
        <StatsAdvisorPanel @advisor-bet="handleAdvisorBet" />
      </aside>
    </div>

    <!-- New Game confirmation modal -->
    <UModal
      v-model:open="showNewGameConfirm"
      title="Leave Table?"
      description="Your current session will be lost. Are you sure you want to start a new game?"
      :ui="{ footer: 'justify-end' }"
    >
      <template #body>
        <StatsSessionRecap class="mb-4" />
        <p class="text-neutral-400 text-sm">
          This will end your current session and return to the setup screen.
        </p>
      </template>
      <template #footer>
        <UButton
          variant="outline"
          color="neutral"
          label="Cancel"
          @click="showNewGameConfirm = false"
        />
        <UButton
          color="error"
          label="Leave Table"
          @click="confirmNewGame"
        />
      </template>
    </UModal>

    <!-- Hop bet target picker -->
    <UModal
      v-model:open="hopPicker.open"
      :title="PICKER[hopPicker.type].title"
      :description="PICKER[hopPicker.type].description"
    >
      <template #body>
        <div class="flex flex-wrap gap-2">
          <UButton
            v-for="t in PICKER[hopPicker.type].targets"
            :key="t"
            :label="formatBetTarget(hopPicker.type, t)"
            color="primary"
            variant="soft"
            size="lg"
            @click="placePickedBet(t)"
          />
        </div>
      </template>
    </UModal>
  </div>
</template>

<style scoped>
.hand-enter-active,
.hand-leave-active {
  transition: opacity 0.25s;
}
.hand-enter-from,
.hand-leave-to {
  opacity: 0;
}

/* Table area: the SVG must fit entirely within this box, whichever of the
   box's two dimensions is the tighter one. (Sizing from the width alone let
   the table spill over the dice and controls on a wide, short window — most
   visibly with the sidebar closed.) */
.table-area {
  container-type: size;
  overflow: hidden;
}

.table-wrapper {
  /* Aspect ratio matches the SVG viewBox (1240:640 with padding) */
  aspect-ratio: 1240 / 640;
  width: min(100cqw, 100cqh * 1240 / 640, 1100px);
}

.table-wrapper.main {
  aspect-ratio: 700 / 596;
  width: min(100cqw, 100cqh * 700 / 596);
}

.table-wrapper.center {
  aspect-ratio: 456 / 500;
  width: min(100cqw, 100cqh * 456 / 500);
}

.table-page :deep(.craps-table) {
  display: block;
  width: 100%;
  height: 100%;
}
</style>
