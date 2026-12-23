type Cue = 'chip' | 'dice' | 'win' | 'lose' | 'sevenOut'

const KEY = 'craps-simulator-sound'
let ctx: AudioContext | null = null

/** Small synthesised table sounds: nothing to download. Off until switched on. */
export function useSound() {
  const enabled = useState('sound', () => {
    try {
      return localStorage.getItem(KEY) === 'on'
    } catch {
      return false
    }
  })

  function tone(freq: number, at: number, length: number, gain = 0.12, type: OscillatorType = 'sine') {
    const osc = ctx!.createOscillator()
    const vol = ctx!.createGain()
    const start = ctx!.currentTime + at
    osc.type = type
    osc.frequency.value = freq
    vol.gain.setValueAtTime(gain, start)
    vol.gain.exponentialRampToValueAtTime(0.001, start + length)
    osc.connect(vol).connect(ctx!.destination)
    osc.start(start)
    osc.stop(start + length)
  }

  /** A short knock: clay on clay, or a die on the wall. */
  function knock(at: number, freq: number, gain: number) {
    const frames = Math.floor(ctx!.sampleRate * 0.04)
    const buffer = ctx!.createBuffer(1, frames, ctx!.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames) ** 3
    const src = ctx!.createBufferSource()
    const band = ctx!.createBiquadFilter()
    const vol = ctx!.createGain()
    src.buffer = buffer
    band.type = 'bandpass'
    band.frequency.value = freq
    vol.gain.value = gain
    src.connect(band).connect(vol).connect(ctx!.destination)
    src.start(ctx!.currentTime + at)
  }

  const CUES: Record<Cue, () => void> = {
    chip: () => {
      knock(0, 3200, 0.5)
      knock(0.05, 4200, 0.3)
    },
    dice: () => [0, 0.09, 0.2, 0.34, 0.5, 0.62].forEach((at, i) => knock(at, 1400 + (i % 3) * 500, 0.7 - i * 0.08)),
    win: () => [523, 659, 784].forEach((f, i) => tone(f, i * 0.09, 0.35)),
    lose: () => tone(196, 0, 0.3, 0.1, 'triangle'),
    sevenOut: () => [311, 247, 165].forEach((f, i) => tone(f, i * 0.2, 0.5, 0.12, 'triangle'))
  }

  function play(cue: Cue) {
    if (!enabled.value || typeof AudioContext === 'undefined') return
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    CUES[cue]()
  }

  function toggleSound() {
    enabled.value = !enabled.value
    try {
      localStorage.setItem(KEY, enabled.value ? 'on' : 'off')
    } catch { /* storage unavailable */ }
    play('chip')
  }

  return { soundOn: enabled, toggleSound, play }
}
