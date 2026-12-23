import { initCasinoAudio, play, setOnFloor, setSoundOn } from '~/utils/casinoAudio'

/** The setting of the first, single sound switch ('on' or 'off'). */
const OLD_KEY = 'craps-simulator-sound'

/** A visitor who had switched the old table sounds off keeps the game sound off. */
function carryOverOldSetting() {
  try {
    const old = localStorage.getItem(OLD_KEY)
    localStorage.removeItem(OLD_KEY)
    if (old === 'off') setSoundOn('game', false)
  } catch { /* storage unavailable: nothing was saved */ }
}

/** For the layout: starts the audio, and puts the crowd on the setup page and at the table. */
export function useCasinoSound() {
  const route = useRoute()
  let undo = () => {}
  onMounted(() => {
    carryOverOldSetting()
    undo = initCasinoAudio()
  })
  watch(() => route.path, path => setOnFloor(path === '/' || path === '/table'), { immediate: true })
  onBeforeUnmount(() => {
    undo()
    setOnFloor(false)
  })
}

/** A roll that wins this many times what was on the table gets the big fanfare. */
const BIG_WIN = 5

/**
 * For the table page: every game sound. It listens to the store, so a sound
 * plays when the screen changes, however the change came about. `controls` are
 * the page's own buttons.
 */
export function useTableSound(controls: { rapidPlay: Ref<boolean>, autoRoll: Ref<boolean>, others: () => unknown[] }) {
  const store = useCrapsStore()
  let later: ReturnType<typeof setTimeout> | undefined
  onBeforeUnmount(() => clearTimeout(later))

  /** The hero's result, commission included; null if the roll decided nothing. */
  function heroNet(): number | null {
    if (!store.lastResolutions.some(r => r.owner === 'hero')) return null
    return store.rollHistory[0]?.net ?? 0
  }
  function playResult(net: number | null, staked: number) {
    if (net === null) return
    if (net > 0) {
      play('chips', 7)
      play(net >= staked * BIG_WIN ? 'bigWin' : 'win')
    } else {
      play(net < 0 ? 'lose' : 'push')
    }
  }

  watch(() => ({
    playing: store.phase !== 'SETUP',
    inAir: store.diceInAir,
    roll: store.rollNumber,
    point: store.point,
    staked: store.onTable('hero'),
    bets: store.heroBets.length,
    boughtIn: store.hero?.startingBankroll ?? 0,
    chip: store.selectedChipValue
  }), (now, was) => {
    if (!now.playing || !was.playing) return // a session being loaded or cleared
    const rapid = controls.rapidPlay.value

    if (now.roll !== was.roll) {
      // Rapid play has no dice to watch and rolls too fast to play along with.
      if (rapid) return
      const net = heroNet()
      if (store.stickmanCallType === 'sevenout') {
        // The stickman's bell first, then what the hand did for you.
        play('alert')
        later = setTimeout(() => playResult(net, was.staked), 600)
        return
      }
      if (was.point === null && now.point !== null) play('drop') // the puck goes down
      playResult(net, was.staked)
    } else if (now.inAir && !was.inAir) {
      if (!rapid) play('dice', 2)
    } else if (now.boughtIn !== was.boughtIn) {
      play('chips', 10)
    } else if (now.staked !== was.staked) {
      if (rapid && controls.autoRoll.value) return
      const oneBet = now.staked > was.staked && now.bets - was.bets <= 1
      if (oneBet) play('chip')
      else play('chips', Math.abs(now.bets - was.bets) + 2)
    } else if (now.chip !== was.chip) {
      play('chip')
    }
  })

  watch([controls.rapidPlay, controls.autoRoll, controls.others], () => play('button'))
}
