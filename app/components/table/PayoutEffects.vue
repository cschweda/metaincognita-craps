<script setup lang="ts">
/** A chip that leaves the spot its bet was on: down to the player, or up to the dealer. */
export interface PayoutEffect {
  id: number
  x: number
  y: number
  text: string
  type: 'win' | 'lose' | 'push'
  /** Milliseconds before it starts, so several bets settle one after another. */
  delay: number
}

defineProps<{ effects: PayoutEffect[] }>()

const FILL = { win: '#15803d', lose: '#7f1d1d', push: '#475569' }
</script>

<template>
  <g pointer-events="none">
    <g
      v-for="e in effects"
      :key="e.id"
      class="effect"
      :class="e.type"
      :style="{ 'animationDelay': `${e.delay}ms`, '--dx': `${(600 - e.x) * 0.25}px`, '--dy': `${e.type === 'lose' ? -e.y - 10 : 560 - e.y}px` }"
    >
      <rect
        :x="e.x - 34"
        :y="e.y - 15"
        width="68"
        height="30"
        rx="15"
        :fill="FILL[e.type]"
        stroke="#fff"
        stroke-width="2"
      />
      <text
        :x="e.x"
        :y="e.y + 1"
      >
        {{ e.text }}
      </text>
    </g>
  </g>
</template>

<style scoped>
.effect {
  opacity: 0;
  animation: settle 1.5s ease-in both;
}

.effect text {
  fill: #fff;
  font: bold 17px Arial, sans-serif;
  text-anchor: middle;
  dominant-baseline: central;
}

@keyframes settle {
  0% { opacity: 0; transform: scale(1); }
  10%, 50% { opacity: 1; transform: translate(0, 0); }
  100% { opacity: 0; transform: translate(var(--dx), var(--dy)); }
}

@media (prefers-reduced-motion: reduce) {
  .effect {
    animation-name: settle-still;
  }
}

@keyframes settle-still {
  0%, 100% { opacity: 0; }
  10%, 80% { opacity: 1; }
}
</style>
