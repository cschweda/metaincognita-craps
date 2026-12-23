<script setup lang="ts">
const store = useCrapsStore()

// Load session if needed (user navigated directly)
onMounted(() => {
  if (store.phase === 'SETUP') {
    store.loadFromLocalStorage()
  }
})

const hasSession = computed(() => store.phase !== 'SETUP')
const hero = computed(() => store.hero)
const sessionStats = computed(() => store.sessionStats)
const rollHistory = computed(() => store.rollHistory)

// Roll distribution
const rollDistribution = computed(() => {
  const counts: Record<number, number> = {}
  for (let i = 2; i <= 12; i++) counts[i] = 0
  for (const roll of rollHistory.value) {
    counts[roll.total]!++
  }
  return counts
})

// The distribution is counted from rollHistory, which keeps only the most
// recent rolls — so that, not the lifetime roll count, is the denominator.
// (Dividing by every roll ever witnessed shrank all the bars once a session
// outgrew the history window.)
const sampleSize = computed(() => rollHistory.value.length)
const totalRolls = computed(() => sampleSize.value || 1)
/** Bars are scaled so the tallest expected value (7, at 16.7%) sits at 60%. */
const barWidth = (fraction: number) => Math.min(100, fraction * 100 * 3.6) + '%'

// Expected probabilities (out of 36)
const expectedProbs: Record<number, number> = {
  2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1
}

// Net result after each roll that decided one of the hero's bets
const CHART = { w: 700, h: 160, pad: 8 }
const trend = computed(() => {
  const player = hero.value
  if (!player || player.bankrollHistory.length < 2) return null
  const data = player.bankrollHistory.map(v => v - player.startingBankroll)
  const lo = Math.min(0, ...data)
  const hi = Math.max(0, ...data)
  const span = hi - lo || 1
  const y = (v: number) => CHART.pad + (hi - v) / span * (CHART.h - 2 * CHART.pad)
  return {
    points: data.map((v, i) => `${(i / (data.length - 1) * CHART.w).toFixed(1)},${y(v).toFixed(1)}`).join(' '),
    zero: y(0), lo, hi, count: data.length
  }
})

// Bet type performance
const betTypeEntries = computed(() => {
  return Object.entries(sessionStats.value.betTypeStats)
    .filter(([, stats]) => stats.timesPlaced > 0)
    .sort(([, a], [, b]) => b.timesPlaced - a.timesPlaced)
})
</script>

<template>
  <div class="flex-1 bg-neutral-950 overflow-y-auto">
    <div class="max-w-[800px] mx-auto px-4 py-8 space-y-6">
      <div class="space-y-1">
        <h1 class="text-2xl font-bold text-neutral-200">
          Analysis
        </h1>
        <p class="text-sm text-neutral-400">
          Statistical breakdown of your session performance.
        </p>
      </div>

      <template v-if="hasSession">
        <!-- P&L Overview -->
        <div class="rounded-xl bg-neutral-900/80 border border-neutral-800 p-5 grid grid-cols-2 sm:grid-cols-5 gap-4">
          <div>
            <p class="text-[10px] uppercase tracking-widest text-neutral-400">
              Bankroll
            </p>
            <p class="text-xl font-mono text-neutral-200">
              {{ hero ? formatCents(hero.bankroll) : '--' }}
            </p>
          </div>
          <div>
            <p class="text-[10px] uppercase tracking-widest text-neutral-400">
              Net P&amp;L
            </p>
            <p
              class="text-xl font-mono"
              :class="sessionStats.totalProfitLoss >= 0 ? 'text-emerald-400' : 'text-red-400'"
            >
              {{ sessionStats.totalProfitLoss >= 0 ? '+' : '' }}{{ formatCents(sessionStats.totalProfitLoss) }}
            </p>
          </div>
          <div>
            <p class="text-[10px] uppercase tracking-widest text-neutral-400">
              Expected P&amp;L
            </p>
            <p
              class="text-xl font-mono text-neutral-200"
              title="What the house edge on your bets predicts. The difference from your net P&L is luck."
            >
              {{ formatCents(-Math.round(sessionStats.expectedLoss)) }}
            </p>
          </div>
          <div>
            <p class="text-[10px] uppercase tracking-widest text-neutral-400">
              Total Wagered
            </p>
            <p class="text-xl font-mono text-neutral-200">
              {{ formatCents(sessionStats.totalWagered) }}
            </p>
          </div>
          <div>
            <p class="text-[10px] uppercase tracking-widest text-neutral-400">
              Point Conv. Rate
            </p>
            <p class="text-xl font-mono text-amber-400">
              {{ sessionStats.pointsEstablished > 0
                ? Math.round((sessionStats.pointsMade / sessionStats.pointsEstablished) * 100) + '%'
                : '--' }}
            </p>
          </div>
        </div>

        <StatsLuckMeter />

        <!-- Result over time -->
        <div
          v-if="trend"
          class="rounded-xl bg-neutral-900/80 border border-neutral-800 overflow-hidden"
        >
          <div class="px-5 py-3 border-b border-neutral-800">
            <h2 class="text-sm font-semibold text-neutral-300">
              Net Result Over Time
            </h2>
          </div>
          <div class="px-5 py-4">
            <svg
              :viewBox="`0 0 ${CHART.w} ${CHART.h}`"
              class="w-full h-40"
              preserveAspectRatio="none"
              role="img"
              :aria-label="`Net result over time, between ${formatCents(trend.lo)} and ${formatCents(trend.hi)}`"
            >
              <line
                x1="0"
                :x2="CHART.w"
                :y1="trend.zero"
                :y2="trend.zero"
                stroke="#737373"
                stroke-dasharray="4 4"
                vector-effect="non-scaling-stroke"
              />
              <polyline
                :points="trend.points"
                fill="none"
                stroke="#fbbf24"
                stroke-width="2"
                vector-effect="non-scaling-stroke"
              />
            </svg>
            <p class="text-[11px] text-neutral-400 pt-2">
              High {{ formatCents(trend.hi) }}, low {{ formatCents(trend.lo) }}. Dashed line = break even. One step per roll that settled a bet (last {{ trend.count }}).
            </p>
          </div>
        </div>

        <!-- Roll Distribution -->
        <div class="rounded-xl bg-neutral-900/80 border border-neutral-800 overflow-hidden">
          <div class="px-5 py-3 border-b border-neutral-800">
            <h2 class="text-sm font-semibold text-neutral-300">
              Roll Distribution
            </h2>
          </div>
          <div class="px-5 py-4 space-y-2">
            <div
              v-for="n in [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]"
              :key="n"
              class="flex items-center gap-3 text-xs"
            >
              <span class="w-6 text-right font-mono text-neutral-400">{{ n }}</span>
              <div class="flex-1 h-4 bg-neutral-800 rounded overflow-hidden relative">
                <div
                  class="h-full rounded transition-all duration-300"
                  :class="n === 7 ? 'bg-red-500/70' : 'bg-emerald-500/50'"
                  :style="{ width: barWidth(rollDistribution[n]! / totalRolls) }"
                />
                <!-- Expected line -->
                <div
                  class="absolute top-0 h-full w-px bg-amber-400/50"
                  :style="{ left: barWidth(expectedProbs[n]! / 36) }"
                  :title="'Expected: ' + ((expectedProbs[n]! / 36) * 100).toFixed(1) + '%'"
                />
              </div>
              <span class="w-8 text-right font-mono text-neutral-400">{{ rollDistribution[n] }}</span>
              <span class="w-12 text-right font-mono text-neutral-400">
                {{ ((rollDistribution[n]! / totalRolls) * 100).toFixed(1) }}%
              </span>
            </div>
            <p class="text-[10px] text-neutral-400 pt-1">
              Gold line = expected probability. Bar = actual frequency over the last {{ sampleSize }} roll{{ sampleSize === 1 ? '' : 's' }}.
            </p>
          </div>
        </div>

        <!-- Bet Type Performance -->
        <div class="rounded-xl bg-neutral-900/80 border border-neutral-800 overflow-hidden">
          <div class="px-5 py-3 border-b border-neutral-800">
            <h2 class="text-sm font-semibold text-neutral-300">
              Bet Performance
            </h2>
          </div>
          <div
            v-if="betTypeEntries.length === 0"
            class="px-5 py-8 text-center text-neutral-400 text-sm"
          >
            No bets placed yet.
          </div>
          <div
            v-else
            class="divide-y divide-neutral-800/50"
          >
            <div class="grid grid-cols-6 gap-2 px-5 py-2 text-[10px] uppercase tracking-widest text-neutral-400">
              <span class="col-span-2">Bet Type</span>
              <span class="text-right">Placed</span>
              <span class="text-right">W / L</span>
              <span class="text-right">Wagered</span>
              <span class="text-right">Net P&amp;L</span>
            </div>
            <div
              v-for="[betType, stats] in betTypeEntries"
              :key="betType"
              class="grid grid-cols-6 gap-2 px-5 py-2 text-sm hover:bg-neutral-800/30"
            >
              <span class="col-span-2 font-mono text-neutral-300 text-xs">{{ betTypeLabel(betType) }}</span>
              <span class="text-right font-mono text-neutral-400">{{ stats.timesPlaced }}</span>
              <span class="text-right font-mono text-neutral-400">{{ stats.won }} / {{ stats.lost }}</span>
              <span class="text-right font-mono text-neutral-400">{{ formatCents(stats.totalWagered) }}</span>
              <span
                class="text-right font-mono"
                :class="stats.netProfitLoss >= 0 ? 'text-emerald-400' : 'text-red-400'"
              >
                {{ stats.netProfitLoss >= 0 ? '+' : '' }}{{ formatCents(stats.netProfitLoss) }}
              </span>
            </div>
          </div>
        </div>
      </template>

      <div
        v-else
        class="rounded-xl bg-neutral-900/80 border border-neutral-800 px-5 py-12 text-center"
      >
        <p class="text-neutral-400 text-sm">
          No active session. Start a game to see analysis here.
        </p>
      </div>
    </div>
  </div>
</template>
