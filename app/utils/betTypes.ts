export type BetType
  = | 'pass' | 'dontPass'
    | 'passOdds' | 'dontPassOdds'
    | 'come' | 'dontCome'
    | 'comeOdds' | 'dontComeOdds'
    | 'place4' | 'place5' | 'place6' | 'place8' | 'place9' | 'place10'
    | 'buy4' | 'buy5' | 'buy6' | 'buy8' | 'buy9' | 'buy10'
    | 'lay4' | 'lay5' | 'lay6' | 'lay8' | 'lay9' | 'lay10'
    | 'field'
    | 'hard4' | 'hard6' | 'hard8' | 'hard10'
    | 'any7' | 'anyCraps' | 'aces' | 'boxcars' | 'aceDeuce' | 'yo'
    | 'crapsEleven' | 'horn' | 'hornHigh'
    | 'big6' | 'big8'
    | 'hopEasy' | 'hopHard'

export const ALL_BET_TYPES: BetType[] = [
  'pass', 'dontPass', 'passOdds', 'dontPassOdds',
  'come', 'dontCome', 'comeOdds', 'dontComeOdds',
  'place4', 'place5', 'place6', 'place8', 'place9', 'place10',
  'buy4', 'buy5', 'buy6', 'buy8', 'buy9', 'buy10',
  'lay4', 'lay5', 'lay6', 'lay8', 'lay9', 'lay10',
  'field',
  'hard4', 'hard6', 'hard8', 'hard10',
  'any7', 'anyCraps', 'aces', 'boxcars', 'aceDeuce', 'yo',
  'crapsEleven', 'horn', 'hornHigh',
  'big6', 'big8',
  'hopEasy', 'hopHard'
]

export type GamePhase = 'SETUP' | 'COME_OUT' | 'POINT_PHASE' | 'RESOLVING' | 'BETWEEN_ROLLS' | 'SEVEN_OUT' | 'SHOOTER_CHANGE'

export interface DiceRoll {
  die1: number
  die2: number
  total: number
  isHard: boolean
  /** Point the roll was thrown at: null on a come-out, absent if saved before this was logged. */
  point?: number | null
  /** What the roll won or lost the hero, when it settled any of their bets. */
  net?: number
}

export interface ActiveBet {
  id: string
  type: BetType
  owner: string
  amount: number
  oddsAmount: number
  pointNumber: number | null
  isContract: boolean
  isWorking: boolean
  status: 'pending' | 'active' | 'resolved'
  placedOnRoll: number
  resolvedOnRoll: number | null
  /** Cents the house expects to keep from this decision (hero's bets only). */
  expectedLoss?: number
}

export interface BetResolution {
  betId: string
  betType: BetType
  owner: string
  outcome: 'win' | 'lose' | 'push' | 'point_established'
  payout: number
  netGain: number
  description: string
}

export interface TableRules {
  minBet: number
  maxBet: number
  oddsMultiple: string
  fieldTwelvePayout: 2 | 3
  buyVigTiming: 'on_bet' | 'on_win'
  hardwaysOnComeOut: boolean
  payoutRounding: 'dollar' | 'quarter' | 'exact'
}

export interface PlayerState {
  id: string
  name: string
  bankroll: number
  startingBankroll: number
  isHero: boolean
  isBusted: boolean
  strategy: string | null
  /** Consecutive line-bet losses; only the Martingale bot reads it. */
  lossStreak: number
  bankrollHistory: number[]
}

export interface BetTypeStats {
  timesPlaced: number
  won: number
  lost: number
  pushed: number
  totalWagered: number
  netProfitLoss: number
}

export interface SessionStats {
  rollsWitnessed: number
  pointsEstablished: number
  pointsMade: number
  pointsMissed: number
  totalWagered: number
  totalProfitLoss: number
  /** What the house edge says this action should have cost, in cents. */
  expectedLoss: number
  /**
   * Variance of the result in cents squared. Null when luck cannot be judged:
   * the tutorial's arranged dice, or a session begun before this was tracked.
   */
  variance: number | null
  /** Sum of the fourth central moments of each roll, in cents to the fourth. */
  fourthMoment: number
  /** Most won on a single roll, in cents. */
  biggestWin: number
  longestShooterRolls: number
  betTypeStats: Record<string, BetTypeStats>
  bankrollHistory: number[]
}

// Maps BetType to SVG zone ID
export const BET_TYPE_TO_ZONE: Record<BetType, string> = {
  pass: 'pass-line',
  dontPass: 'dont-pass',
  passOdds: 'pass-odds',
  dontPassOdds: 'dont-pass-odds',
  come: 'come',
  dontCome: 'dont-come',
  comeOdds: 'come-odds',
  dontComeOdds: 'dont-come-odds',
  place4: 'place-4',
  place5: 'place-5',
  place6: 'place-six',
  place8: 'place-8',
  place9: 'place-nine',
  place10: 'place-10',
  buy4: 'buy-4',
  buy5: 'buy-5',
  buy6: 'buy-6',
  buy8: 'buy-8',
  buy9: 'buy-9',
  buy10: 'buy-10',
  lay4: 'lay-4',
  lay5: 'lay-5',
  lay6: 'lay-6',
  lay8: 'lay-8',
  lay9: 'lay-9',
  lay10: 'lay-10',
  field: 'field',
  hard4: 'hard-4',
  hard6: 'hard-6',
  hard8: 'hard-8',
  hard10: 'hard-10',
  any7: 'any-seven',
  anyCraps: 'any-craps',
  aces: 'aces',
  boxcars: 'boxcars',
  aceDeuce: 'ace-deuce',
  yo: 'yo-eleven',
  crapsEleven: 'craps-eleven',
  horn: 'horn',
  hornHigh: 'horn-high',
  big6: 'big-6',
  big8: 'big-8',
  hopEasy: 'hop-easy',
  hopHard: 'hop-hard'
}

// Bet categories for UI and resolution
export const ONE_ROLL_BETS: BetType[] = [
  'field', 'any7', 'anyCraps', 'aces', 'boxcars', 'aceDeuce', 'yo',
  'crapsEleven', 'horn', 'hornHigh', 'hopEasy', 'hopHard'
]

export const CONTRACT_BETS: BetType[] = ['pass', 'come']

export const POINT_NUMBERS = [4, 5, 6, 8, 9, 10] as const

export function betTypeToNumber(type: BetType): number | null {
  const match = type.match(/\d+/)
  return match ? parseInt(match[0]) : null
}

/**
 * Hop bets carry their target on `pointNumber`. A total that can only be made
 * one way (3, 4, 10, 11, or any pair) is stored as that total; a specific
 * combination such as 2-5 is stored as its two digits, low die first (25).
 */
export const HOP_COMBOS: number[] = [1, 2, 3, 4, 5].flatMap(lo =>
  [2, 3, 4, 5, 6].filter(hi => hi > lo).map(hi => lo * 10 + hi)
)

export function isHopCombo(target: number): boolean {
  return HOP_COMBOS.includes(target)
}

/** "2-5" for a combination, plain number for everything else. */
export function formatBetTarget(type: BetType, target: number): string {
  return type === 'hopEasy' && isHopCombo(target)
    ? `${Math.floor(target / 10)}-${target % 10}`
    : String(target)
}

export function isPlaceBet(type: BetType): boolean {
  return type.startsWith('place')
}

export function isBuyBet(type: BetType): boolean {
  return type.startsWith('buy')
}

export function isLayBet(type: BetType): boolean {
  return type.startsWith('lay')
}

export function isHardwayBet(type: BetType): boolean {
  return type.startsWith('hard')
}

export function isOddsBet(type: BetType): boolean {
  return type.endsWith('Odds')
}

let nextBetId = 1
export function generateBetId(): string {
  return `bet-${nextBetId++}`
}

export function resetBetIdCounter(): void {
  nextBetId = 1
}

/** After restoring persisted bets, advance the counter past every restored id. */
export function syncBetIdCounter(existingIds: string[]): void {
  let max = 0
  for (const id of existingIds) {
    const m = id.match(/^bet-(\d+)$/)
    if (m) max = Math.max(max, parseInt(m[1]!))
  }
  nextBetId = Math.max(nextBetId, max + 1)
}

/** Name shown to the player. */
export function betTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    pass: 'Pass Line', dontPass: 'Don\'t Pass', come: 'Come', dontCome: 'Don\'t Come',
    passOdds: 'Pass Odds', dontPassOdds: 'DP Odds', comeOdds: 'Come Odds', dontComeOdds: 'DC Odds',
    place4: 'Place 4', place5: 'Place 5', place6: 'Place 6', place8: 'Place 8', place9: 'Place 9', place10: 'Place 10',
    buy4: 'Buy 4', buy5: 'Buy 5', buy6: 'Buy 6', buy8: 'Buy 8', buy9: 'Buy 9', buy10: 'Buy 10',
    lay4: 'Lay 4', lay5: 'Lay 5', lay6: 'Lay 6', lay8: 'Lay 8', lay9: 'Lay 9', lay10: 'Lay 10',
    field: 'Field', hard4: 'Hard 4', hard6: 'Hard 6', hard8: 'Hard 8', hard10: 'Hard 10',
    any7: 'Any 7', anyCraps: 'Any Craps', aces: 'Aces', boxcars: 'Boxcars',
    aceDeuce: 'Ace-Deuce', yo: 'Yo', crapsEleven: 'C&E', horn: 'Horn', hornHigh: 'Horn High',
    hopEasy: 'Hop Easy', hopHard: 'Hop Hard', big6: 'Big 6', big8: 'Big 8'
  }
  return labels[type] ?? type
}
