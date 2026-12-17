export const SEATS = ['north', 'east', 'south', 'west'] as const;
export type Seat = (typeof SEATS)[number];

export const TEAMS = ['NS', 'EW'] as const;
export type Team = (typeof TEAMS)[number];

export const SUITS = ['red', 'yellow', 'black', 'green'] as const;
export type Suit = (typeof SUITS)[number];

export type TrumpSuit = Suit | 'no_trump';
export type EffectiveSuit = Suit | 'tiger_trump';

export const RANK_IDS = [
  '40k',
  '30k',
  '15k',
  '11',
  '10k',
  '9',
  '8',
  '7',
  '5k',
  '4',
  '3',
  '2',
  '1',
] as const;
export type RankId = (typeof RANK_IDS)[number];

export interface RankSpec {
  readonly id: RankId;
  readonly label: string;
  readonly shortLabel: string;
  /** Trick-taking strength from 13 (highest: $40,000) down to 1 (lowest: 1). */
  readonly rankOrder: number;
  /** Dollar value toward trick scoring ($40k, $30k, $15k, $10k, $5k, or $0). */
  readonly moneyValue: number;
}

export type SpecialCardKind = 'tiger' | 'bull' | 'bear';

export interface SuitedCard {
  readonly id: string;
  readonly kind: 'suited';
  readonly suit: Suit;
  readonly rank: RankId;
  readonly rankOrder: number;
  readonly moneyValue: number;
}

export interface SpecialCard {
  readonly id: SpecialCardKind;
  readonly kind: 'special';
  readonly special: SpecialCardKind;
  readonly moneyValue: 0;
}

export type Card = SuitedCard | SpecialCard;

export type GamePhase =
  | 'bidding'
  | 'nest_and_trump'
  | 'playing'
  | 'hand_over'
  | 'game_over';

export interface BidEntry {
  readonly seat: Seat;
  readonly type: 'bid' | 'pass';
  readonly amount?: number;
}

export interface BiddingState {
  readonly highestBid: number | null;
  readonly highestBidder: Seat | null;
  readonly passedSeats: readonly Seat[];
  readonly history: readonly BidEntry[];
}

export interface PlayedCard {
  readonly seat: Seat;
  readonly card: Card;
}

export interface ActiveTrick {
  readonly trickNumber: number;
  readonly leader: Seat;
  readonly plays: readonly PlayedCard[];
}

export interface TrickResolution {
  readonly winnerSeat: Seat;
  readonly winnerTeam: Team;
  readonly trickValue: number;
  readonly rawMoneyPoints: number;
  readonly hadBull: boolean;
  readonly hadBear: boolean;
  readonly multiplier: 0 | 1 | 2;
}

export interface CompletedTrick extends ActiveTrick {
  readonly winner: Seat;
  readonly winnerTeam: Team;
  /** Sum of Money cards in the trick before Bull/Bear modifiers. */
  readonly rawMoneyPoints: number;
  readonly hadBull: boolean;
  readonly hadBear: boolean;
  /** 0 if Bear present, 2 if Bull present without Bear, else 1. */
  readonly multiplier: 0 | 1 | 2;
  /** Final dollar value awarded to winnerTeam after Bull/Bear modifiers. */
  readonly cardPoints: number;
}

export interface TeamHandBreakdown {
  readonly capturedTrickPoints: number;
  readonly buriedNestPoints: number;
  readonly totalEarned: number;
  readonly scoreDelta: number;
  readonly cumulativeScoreAfter: number;
}

export interface RoundRecord {
  readonly roundNumber: number;
  readonly declarerTeam: Team;
  readonly declarerSeat: Seat;
  readonly trumpSuit: TrumpSuit;
  readonly bidAmount: number;
  readonly nsCaptured: number;
  readonly ewCaptured: number;
  readonly contractMade: boolean;
  readonly nsRoundDelta: number;
  readonly ewRoundDelta: number;
  readonly nsCumulative: number;
  readonly ewCumulative: number;
}

export interface HandScoreSummary {
  readonly handNumber: number;
  readonly dealer: Seat;
  readonly highestBidder: Seat;
  readonly declaringTeam: Team;
  readonly defendingTeam: Team;
  readonly bidAmount: number;
  readonly trumpSuit: TrumpSuit;
  readonly madeBid: boolean;
  readonly buriedCards: readonly Card[];
  readonly breakdown: Record<Team, TeamHandBreakdown>;
}

export interface GameConfig {
  readonly suits: readonly Suit[];
  readonly ranks: readonly RankSpec[];
  readonly specialCards: readonly SpecialCardKind[];
  readonly minBid: number;
  readonly maxBid: number;
  readonly minBidRaise: number;
  readonly bidMultiple: number;
  readonly winningScore: number;
  readonly handSize: number;
  readonly nestSize: number;
  readonly tricksPerHand: number;
}

export interface GameState {
  readonly config: GameConfig;
  readonly phase: GamePhase;
  readonly handNumber: number;
  readonly redealCount: number;
  readonly dealer: Seat;
  readonly currentTurn: Seat | null;
  readonly hands: Readonly<Record<Seat, readonly Card[]>>;
  readonly nest: readonly Card[];
  readonly widowCardIds: readonly string[];
  readonly buriedCards: readonly Card[];
  readonly bidding: BiddingState;
  readonly contract: {
    readonly declarer: Seat;
    readonly declaringTeam: Team;
    readonly bidAmount: number;
    readonly trumpSuit: TrumpSuit | null;
  } | null;
  readonly currentTrick: ActiveTrick | null;
  readonly trickResolution: TrickResolution | null;
  readonly lastCompletedTrick: CompletedTrick | null;
  readonly completedTricks: readonly CompletedTrick[];
  readonly capturedCards: Readonly<Record<Team, readonly Card[]>>;
  readonly scores: Readonly<Record<Team, number>>;
  readonly lastHandSummary: HandScoreSummary | null;
  readonly handHistory: readonly HandScoreSummary[];
  readonly roundHistory: readonly RoundRecord[];
  readonly winner: Team | null;
}

export interface BidBounds {
  readonly min: number;
  readonly max: number;
  readonly minRaise: number;
  readonly multiple: number;
}

export type Rng = () => number;
