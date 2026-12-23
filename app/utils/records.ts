import type { SessionStats } from './betTypes'
import type { ChallengeId } from './challenges'
import { CHALLENGES } from './challenges'

/** Personal bests, kept across sessions. Money is in cents. */
export interface Records {
  longestHand: number
  biggestWin: number
  bestSession: number
  challengesWon: ChallengeId[]
}

const KEY = 'craps-simulator-records'
const count = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : 0

/** Stored values are untrusted: anything unexpected counts as "no record yet". */
export function loadRecords(): Records {
  let raw: Record<string, unknown> = {}
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    if (typeof parsed === 'object' && parsed !== null) raw = parsed as Record<string, unknown>
  } catch { /* unreadable or unavailable */ }
  const won = Array.isArray(raw.challengesWon) ? raw.challengesWon : []
  return {
    longestHand: count(raw.longestHand),
    biggestWin: count(raw.biggestWin),
    bestSession: count(raw.bestSession),
    challengesWon: CHALLENGES.map(c => c.id).filter(id => won.includes(id))
  }
}

/** Fold a session into the records. Safe to call repeatedly for one session. */
export function updateRecords(stats: SessionStats, wonChallenge: ChallengeId | null = null): Records {
  const old = loadRecords()
  const records: Records = {
    longestHand: Math.max(old.longestHand, stats.longestShooterRolls),
    biggestWin: Math.max(old.biggestWin, stats.biggestWin),
    bestSession: Math.max(old.bestSession, stats.totalProfitLoss),
    challengesWon: wonChallenge && !old.challengesWon.includes(wonChallenge)
      ? [...old.challengesWon, wonChallenge]
      : old.challengesWon
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(records))
  } catch { /* storage unavailable */ }
  return records
}
