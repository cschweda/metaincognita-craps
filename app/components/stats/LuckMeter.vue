<script setup lang="ts">
import { luckReport } from '~/engine/luck'

const store = useCrapsStore()
const report = computed(() => luckReport(store.sessionStats, store.heroBets, store.tableRules, store.point))

/** Position on the bar, which spans three standard deviations either way. */
const position = computed(() => {
  const z = report.value?.z ?? 0
  return Math.min(100, Math.max(0, (z + 3) / 6 * 100))
})
const share = computed(() => Math.min(99, Math.max(1, Math.round((report.value?.percentile ?? 0.5) * 100))))
const verdict = computed(() => {
  const z = report.value?.z ?? 0
  if (z >= 2) return 'Exceptionally lucky'
  if (z >= 1) return 'Lucky'
  if (z > -1) return 'About average'
  if (z > -2) return 'Unlucky'
  return 'Exceptionally unlucky'
})
</script>

<template>
  <section
    v-if="report"
    class="rounded-lg bg-neutral-800/60 p-3 text-xs"
    aria-label="Luck meter"
  >
    <div class="flex items-baseline justify-between gap-2">
      <h3 class="text-neutral-300 font-medium">
        Luck
      </h3>
      <span class="font-semibold text-amber-300">{{ verdict }}</span>
    </div>
    <div
      class="relative mt-2 h-2 rounded bg-neutral-700"
      aria-hidden="true"
    >
      <!-- Where 95% of players would be -->
      <div class="absolute inset-y-0 left-[17.3%] right-[17.3%] rounded bg-emerald-600/60" />
      <div class="absolute inset-y-0 left-1/2 w-px bg-neutral-200/70" />
      <div
        class="absolute -top-1 h-4 w-1.5 -translate-x-1/2 rounded bg-amber-400 transition-all duration-300"
        :style="{ left: `${position}%` }"
      />
    </div>
    <p class="mt-2 text-neutral-300 leading-relaxed">
      Your result beats about {{ share }}% of players making exactly the same bets. Most (95%) would finish
      between {{ formatSignedCents(Math.round(report.low / 100) * 100) }} and {{ formatSignedCents(Math.round(report.high / 100) * 100) }}.
    </p>
  </section>
  <p
    v-else-if="store.sessionStats.variance"
    class="rounded-lg bg-neutral-800/60 p-3 text-xs text-neutral-300 leading-relaxed"
  >
    <strong class="text-neutral-200">Luck:</strong> too early to say. The meter appears once enough bets
    have been decided. Longshots and big jumps in bet size take longer to even out.
  </p>
</template>
