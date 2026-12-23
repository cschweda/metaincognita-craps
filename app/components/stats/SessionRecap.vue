<script setup lang="ts">
import { luckReport } from '~/engine/luck'
import { loadRecords } from '~/utils/records'

const store = useCrapsStore()
const stats = computed(() => store.sessionStats)
const luck = computed(() => luckReport(stats.value, store.heroBets, store.tableRules, store.point))

// Shown as the player leaves, so bring the personal bests up to date first.
store.saveRecords()
const records = loadRecords()

const rows = computed(() => [
  { label: 'Result', value: formatSignedCents(stats.value.totalProfitLoss) },
  { label: 'House edge predicted', value: formatCents(-Math.round(stats.value.expectedLoss / 100) * 100) },
  ...(luck.value ? [{ label: 'Luckier than', value: `${Math.min(99, Math.max(1, Math.round(luck.value.percentile * 100)))}% of players making exactly these bets` }] : []),
  { label: 'Rolls', value: String(stats.value.rollsWitnessed) },
  { label: 'Longest hand', value: `${stats.value.longestShooterRolls} rolls`, best: `Best ${records.longestHand}` },
  { label: 'Biggest win on one roll', value: formatCents(stats.value.biggestWin), best: `Best ${formatCents(records.biggestWin)}` }
])
</script>

<template>
  <div v-if="stats.rollsWitnessed > 0">
    <h3 class="text-sm font-semibold text-neutral-200">
      Your session
    </h3>
    <dl class="mt-2 space-y-1 text-sm">
      <div
        v-for="row in rows"
        :key="row.label"
        class="flex justify-between gap-3"
      >
        <dt class="text-neutral-400">
          {{ row.label }}
        </dt>
        <dd class="text-neutral-100 text-right">
          {{ row.value }}
          <span
            v-if="row.best"
            class="text-amber-300 text-xs"
          >({{ row.best }})</span>
        </dd>
      </div>
    </dl>
  </div>
</template>
