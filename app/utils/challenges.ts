import { formatCents, formatPercent } from './format'

export type ChallengeId = 'survive' | 'double' | 'sharp'
export type ChallengeResult = 'won' | 'lost'

export interface ChallengeView {
  /** Bankroll plus chips on the felt, in cents. */
  worth: number
  startingBankroll: number
  /** Not enough left to bet, and nothing riding. */
  busted: boolean
  rolls: number
  /** Settled wagers, and what the house expected to keep of them. */
  wagered: number
  cost: number
}

export interface Challenge {
  id: ChallengeId
  title: string
  goal: string
  lesson: string
  stakeLevel: number
  bankroll: number
  progress: (v: ChallengeView) => string
  /** Null while undecided. */
  judge: (v: ChallengeView) => ChallengeResult | null
}

const SURVIVE_ROLLS = 200
const DOUBLE_ROLLS = 200
const SHARP_WAGER = 200000
const SHARP_COST = 0.01
const edge = (v: ChallengeView) => v.wagered > 0 ? v.cost / v.wagered : 0

export const CHALLENGES: Challenge[] = [
  {
    id: 'survive',
    title: 'Survive',
    goal: 'Last 200 rolls on $100 at a $10 table. Under $10 with nothing riding, you are out.',
    lesson: 'Bet size against bankroll decides how long you play.',
    stakeLevel: 2,
    bankroll: 10000,
    progress: v => `Roll ${Math.min(v.rolls, SURVIVE_ROLLS)} of ${SURVIVE_ROLLS}`,
    judge: v => v.busted ? 'lost' : v.rolls >= SURVIVE_ROLLS ? 'won' : null
  },
  {
    id: 'double',
    title: 'Double up',
    goal: 'Turn $300 into $600 within 200 rolls.',
    lesson: 'Big swings need big bets, and they cut both ways.',
    stakeLevel: 2,
    bankroll: 30000,
    progress: v => `${formatCents(v.worth)} of ${formatCents(v.startingBankroll * 2)}, roll ${v.rolls} of ${DOUBLE_ROLLS}`,
    judge: v => v.worth >= v.startingBankroll * 2
      ? 'won'
      : v.busted || v.rolls >= DOUBLE_ROLLS ? 'lost' : null
  },
  {
    id: 'sharp',
    title: 'Sharp player',
    goal: 'Bet $2,000 in total while giving the house under 1%.',
    lesson: 'Odds cost nothing, so they pull your average edge down.',
    stakeLevel: 2,
    bankroll: 50000,
    progress: v => `${formatCents(v.wagered)} of ${formatCents(SHARP_WAGER)} bet, house edge ${formatPercent(edge(v))}`,
    judge: v => v.wagered >= SHARP_WAGER
      ? edge(v) < SHARP_COST ? 'won' : 'lost'
      : v.busted ? 'lost' : null
  }
]

export function findChallenge(id: string | null | undefined): Challenge | null {
  return CHALLENGES.find(c => c.id === id) ?? null
}
