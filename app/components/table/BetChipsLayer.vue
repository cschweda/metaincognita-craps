<script setup lang="ts">
import type { ActiveBet } from '~/utils/betTypes'
import type { Spot } from '~/utils/feltSpots'
import { botSpot, seatColor, spotFor } from '~/utils/feltSpots'
import { canToggleWorking } from '~/engine/betting'

/**
 * Draws one chip per spot the player has money on. Every bet type has a spot:
 * a bet that is on the table but invisible on the felt reads as "my click did
 * nothing".
 */
const props = defineProps<{
  bets: ActiveBet[]
  /** The other players' bets, drawn as small coloured markers. */
  otherBets?: ActiveBet[]
  /** Phone layout: draw chips larger so the amounts can be read. */
  large?: boolean
}>()

/** One marker per player per spot, however many bets they stack there. */
const markers = computed(() => {
  const seen = new Map<string, { key: string, x: number, y: number, color: string, wide: boolean }>()
  for (const bet of props.otherBets ?? []) {
    const at = botSpot(bet)
    if (!at || bet.status === 'resolved') continue
    const key = `${bet.owner}-${at.x}-${at.y}`
    seen.set(key, { key, ...at, color: seatColor(bet.owner), wide: at.x < 730 && at.y > 115 })
  }
  return [...seen.values()]
})

interface Chip extends Spot {
  amount: number
  /** Every bet in the stack is called OFF. */
  off: boolean
}

const chips = computed<Chip[]>(() => {
  const stacks = new Map<string, Chip>()
  for (const bet of props.bets) {
    if (bet.status === 'resolved') continue
    const spot = spotFor(bet)
    if (!spot) continue
    const off = canToggleWorking(bet.type) && !bet.isWorking
    const stack = stacks.get(spot.key)
    if (stack) {
      stack.amount += bet.amount
      stack.off &&= off
    } else {
      stacks.set(spot.key, { ...spot, amount: bet.amount, off })
    }
  }
  return [...stacks.values()]
})

function textClass(r: number): string {
  if (r >= 16) return 'chip-text'
  if (r >= 13) return 'chip-text-sm'
  return 'chip-text-xs'
}
</script>

<template>
  <!-- eslint-disable vue/multiline-html-element-content-newline -- SVG fragment root (no <svg> ancestor in this file), whitespace inside <text> is significant -->
  <g
    id="bet-chips"
    pointer-events="none"
  >
    <circle
      v-for="m in markers"
      :key="m.key"
      class="marker"
      :cx="m.x"
      :cy="m.y"
      :r="m.wide ? 7 : 4.8"
      :fill="m.color"
      stroke="#04140c"
      stroke-width="1"
    />
    <g
      v-for="chip in chips"
      :key="chip.key"
      :data-chip="chip.key"
      class="chip"
      :transform="large ? `translate(${chip.x} ${chip.y}) scale(1.5) translate(${-chip.x} ${-chip.y})` : undefined"
    >
      <g :opacity="chip.off ? 0.5 : 1">
        <circle
          :cx="chip.x"
          :cy="chip.y"
          :r="chip.r"
          :fill="chip.fill"
          stroke="#fff"
          :stroke-width="chip.r >= 13 ? 2 : 1.5"
        />
        <text
          :x="chip.x"
          :y="chip.y"
          :class="textClass(chip.r)"
        >{{ formatChipAmount(chip.amount) }}</text>
        <text
          v-if="chip.tag"
          :x="chip.x"
          :y="chip.y + chip.r + 5"
          class="label-odds-chip"
        >{{ chip.tag }}</text>
      </g>
      <text
        v-if="chip.off"
        :x="chip.x"
        :y="chip.y - chip.r - 4"
        class="label-off"
      >OFF</text>
    </g>
  </g>
</template>

<style scoped>
/* Chips drop onto the felt when they are put down */
@media (prefers-reduced-motion: no-preference) {
  .chip > g,
  .marker {
    animation: chip-drop 0.18s ease-out;
  }
}

@keyframes chip-drop {
  from { opacity: 0; transform: translateY(-14px); }
}

/* ===== Chip text ===== */
.chip-text,
.chip-text-sm,
.chip-text-xs {
  fill: #fff;
  font-family: 'Arial', sans-serif;
  font-weight: bold;
  text-anchor: middle;
  dominant-baseline: central;
}

.chip-text {
  font-size: 11px;
}

.chip-text-sm {
  font-size: 9px;
}

.chip-text-xs {
  font-size: 8px;
}

/* Odds chip label */
.label-odds-chip {
  fill: rgba(255, 255, 255, 0.6);
  font-family: 'Arial', sans-serif;
  font-size: 7px;
  font-weight: bold;
  text-anchor: middle;
  dominant-baseline: central;
}

/* A bet that is called off */
.label-off {
  fill: #fbbf24;
  font-family: 'Arial', sans-serif;
  font-size: 7px;
  font-weight: bold;
  text-anchor: middle;
  dominant-baseline: central;
  paint-order: stroke;
  stroke: rgba(0, 0, 0, 0.75);
  stroke-width: 2px;
}
</style>
