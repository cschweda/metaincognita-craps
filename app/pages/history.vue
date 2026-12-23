<script setup lang="ts">
import type { DiceRoll } from '~/utils/betTypes'
import { crapsConfig } from '~~/craps.config'

const store = useCrapsStore()

// Load session if needed (user navigated directly)
onMounted(() => {
  if (store.phase === 'SETUP') {
    store.loadFromLocalStorage()
  }
})

const hasSession = computed(() => store.phase !== 'SETUP')
const rollHistory = computed(() => store.rollHistory)
const sessionStats = computed(() => store.sessionStats)
/** What the roll meant for the round. Blank for rolls saved before the point was logged. */
function rollNote({ total, point }: DiceRoll): string {
  if (point === undefined) return ''
  if (point !== null) return total === point ? 'Point made' : total === 7 ? 'Seven-out' : `Point ${point}`
  if (total === 7 || total === 11) return 'Come-out, natural'
  return [2, 3, 12].includes(total) ? 'Come-out, craps' : 'Come-out, point set'
}
const historySize = crapsConfig.stats.rollHistorySize
</script>

<template>
  <div class="flex-1 bg-neutral-950 overflow-y-auto">
    <div class="max-w-[800px] mx-auto px-4 py-8 space-y-6">
      <div class="space-y-1">
        <h1 class="text-2xl font-bold text-neutral-200">
          Roll History
        </h1>
        <p class="text-sm text-neutral-400">
          Roll-by-roll record of your session (most recent {{ historySize }} rolls).
        </p>
      </div>

      <template v-if="hasSession">
        <!-- Session summary -->
        <div class="rounded-xl bg-neutral-900/80 border border-neutral-800 p-5 grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div>
            <p class="text-[10px] uppercase tracking-widest text-neutral-400">
              Total Rolls
            </p>
            <p class="text-xl font-mono text-neutral-200">
              {{ sessionStats.rollsWitnessed }}
            </p>
          </div>
          <div>
            <p class="text-[10px] uppercase tracking-widest text-neutral-400">
              Points Made
            </p>
            <p class="text-xl font-mono text-emerald-400">
              {{ sessionStats.pointsMade }}
            </p>
          </div>
          <div>
            <p class="text-[10px] uppercase tracking-widest text-neutral-400">
              Points Missed
            </p>
            <p class="text-xl font-mono text-red-400">
              {{ sessionStats.pointsMissed }}
            </p>
          </div>
          <div>
            <p class="text-[10px] uppercase tracking-widest text-neutral-400">
              Longest Shooter
            </p>
            <p class="text-xl font-mono text-amber-400">
              {{ sessionStats.longestShooterRolls }}
            </p>
          </div>
        </div>

        <!-- Roll log -->
        <div class="rounded-xl bg-neutral-900/80 border border-neutral-800 overflow-hidden">
          <div class="px-5 py-3 border-b border-neutral-800">
            <h2 class="text-sm font-semibold text-neutral-300">
              Roll Log
            </h2>
          </div>
          <div
            v-if="rollHistory.length === 0"
            class="px-5 py-8 text-center text-neutral-400 text-sm"
          >
            No rolls yet. Start playing to see your history here.
          </div>
          <div
            v-else
            class="divide-y divide-neutral-800/50 max-h-[500px] overflow-y-auto"
          >
            <div
              v-for="(roll, i) in rollHistory"
              :key="store.rollNumber - i"
              class="flex items-center justify-between px-5 py-2 text-sm hover:bg-neutral-800/30"
            >
              <div class="flex items-center gap-3">
                <span class="text-neutral-400 font-mono text-xs w-8 text-right">#{{ sessionStats.rollsWitnessed - i }}</span>
                <span class="font-mono text-neutral-300">
                  {{ roll.die1 }} + {{ roll.die2 }}
                </span>
                <span class="text-xs text-neutral-400">{{ rollNote(roll) }}</span>
              </div>
              <div class="flex items-center gap-2">
                <span
                  v-if="roll.net !== undefined"
                  class="font-mono text-xs"
                  :class="roll.net > 0 ? 'text-emerald-400' : roll.net < 0 ? 'text-red-400' : 'text-neutral-400'"
                >{{ formatSignedCents(roll.net) }}</span>
                <span
                  class="font-mono font-bold w-6 text-right"
                  :class="{
                    'text-red-400': roll.total === 7,
                    'text-amber-400': [2, 3, 12].includes(roll.total),
                    'text-emerald-400': [11].includes(roll.total),
                    'text-neutral-300': ![2, 3, 7, 11, 12].includes(roll.total)
                  }"
                >
                  {{ roll.total }}
                </span>
                <span
                  v-if="roll.isHard"
                  class="text-[10px] text-amber-500 font-mono"
                >HARD</span>
              </div>
            </div>
          </div>
        </div>
      </template>

      <div
        v-else
        class="rounded-xl bg-neutral-900/80 border border-neutral-800 px-5 py-12 text-center"
      >
        <p class="text-neutral-400 text-sm">
          No active session. Start a game to track your history.
        </p>
      </div>
    </div>
  </div>
</template>
