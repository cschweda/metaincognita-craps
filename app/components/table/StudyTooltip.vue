<script setup lang="ts">
import { zoneDescriptions } from '~/utils/zoneDescriptions'
import type { BetType } from '~/utils/betTypes'
import { BET_TYPE_TO_ZONE } from '~/utils/betTypes'
import { houseEdge } from '~/engine/edge'

const store = useCrapsStore()

const props = defineProps<{
  zoneId: string
  x: number
  y: number
  hasBetAmount: number
  disabled: boolean
  /** The game's own reason the bet is unavailable, when it has one. */
  reason?: string
  gamePhase: string
  /** What a click on a number box would place. */
  numberBetMode?: 'place' | 'buy' | 'lay'
}>()

const TRUE_ODDS: Record<string, string> = { 4: '2:1', 5: '3:2', 6: '6:5', 8: '6:5', 9: '3:2', 10: '2:1' }

/** Description of the zone under the current table rules and Place/Buy/Lay choice. */
const info = computed(() => {
  const base = zoneDescriptions[props.zoneId]
  const rules = store.tableRules
  if (props.zoneId === 'field') {
    return {
      ...base!,
      desc: `One-roll bet. Wins on 2, 3, 4, 9, 10, 11, 12. Loses on 5, 6, 7, 8. Pays even money, 2:1 on 2 and ${rules.fieldTwelvePayout}:1 on 12.`,
      edge: formatPercent(houseEdge('field', rules))
    }
  }
  const mode = props.numberBetMode ?? 'place'
  const number = /^place(\d+)$/.exec(Object.entries(BET_TYPE_TO_ZONE).find(([, zone]) => zone === props.zoneId)?.[0] ?? '')?.[1]
  if (!number || mode === 'place') return base
  const edge = formatPercent(houseEdge(`${mode}${number}` as BetType, rules))
  if (mode === 'buy') {
    const when = rules.buyVigTiming === 'on_bet' ? 'up front' : 'only when you win'
    return { name: `Buy ${number}`, desc: `Bet that ${number} rolls before 7, paid at true odds (${TRUE_ODDS[number]}). The house takes 5% of the bet, ${when}.`, edge }
  }
  const inverse = TRUE_ODDS[number]!.split(':').reverse().join(':')
  return { name: `Lay ${number}`, desc: `Bet that a 7 rolls before ${number}, paid at true odds (${inverse}). The house takes 5% of what you win.`, edge }
})

/** Context-aware study explanation for this zone */
const explanation = computed((): { title: string, body: string, status: string, edge: string } | null => {
  if (!info.value) return null

  const hasBet = props.hasBetAmount > 0
  const phase = props.gamePhase

  let status = ''
  if (hasBet) {
    status = `You have ${formatChipAmount(props.hasBetAmount)} on this bet.`
  } else if (props.disabled) {
    if (phase === 'COME_OUT' && ['come', 'dont-come', 'come-odds', 'dont-come-odds'].includes(props.zoneId)) {
      status = 'Only available during the point phase.'
    } else if (phase === 'POINT_PHASE' && props.zoneId === 'dont-pass') {
      status = 'Only available on the come-out roll.'
    } else if (props.reason) {
      status = `Not available right now: ${props.reason}.`
    } else {
      status = 'Not available right now.'
    }
  } else {
    status = 'Available — leave Study mode to bet.'
  }

  return {
    title: info.value.name,
    body: info.value.desc,
    status,
    edge: info.value.edge
  }
})
</script>

<template>
  <div
    v-if="explanation"
    class="study-tooltip"
    :style="{
      left: Math.min(x + 16, 800) + 'px',
      top: (y - 10) + 'px'
    }"
  >
    <div class="study-tooltip-title">
      {{ explanation.title }}
    </div>
    <div class="study-tooltip-edge">
      House edge: {{ explanation.edge }}
    </div>
    <div class="study-tooltip-body">
      {{ explanation.body }}
    </div>
    <div class="study-tooltip-status">
      {{ explanation.status }}
    </div>
  </div>
</template>

<style scoped>
.study-tooltip {
  position: absolute;
  z-index: 100;
  max-width: 320px;
  background: rgba(10, 15, 25, 0.95);
  border: 1px solid #2a4a4a;
  border-radius: 8px;
  padding: 12px 14px;
  pointer-events: none;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.6);
}

.study-tooltip-title {
  color: #f0d060;
  font-family: 'Courier New', Courier, monospace;
  font-size: 14px;
  font-weight: bold;
  letter-spacing: 1px;
  margin-bottom: 4px;
}

.study-tooltip-edge {
  color: #4aeeff;
  font-family: 'Courier New', Courier, monospace;
  font-size: 11px;
  margin-bottom: 8px;
}

.study-tooltip-body {
  color: #c0c8d0;
  font-family: 'Arial', sans-serif;
  font-size: 12px;
  line-height: 1.5;
  margin-bottom: 8px;
}

.study-tooltip-status {
  color: #4aee8a;
  font-family: 'Courier New', Courier, monospace;
  font-size: 11px;
  padding-top: 6px;
  border-top: 1px solid #1e3333;
}
</style>
