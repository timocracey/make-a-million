export const SEATS = ['north', 'east', 'south', 'west'] as const;
export type Seat = (typeof SEATS)[number];

export const TEAMS = ['NS', 'EW'] as const;
export type Team = (typeof TEAMS)[number];

export const SUITS = ['diamonds', 'spades', 'hearts', 'clubs'] as const;
export type Suit = (typeof SUITS)[number];

export type TrumpSuit = Suit | 'no_trump';
export type EffectiveSuit = Suit | 'bull';

export const DENOMINATIONS = [
  10_000,
  20_000,
  30_000,
  40_000,
  50_000,
  60_000,
  70_000,
  80_000,
  90_000,
  100_000,
  110_000,
  120_000,
] as const;
export type Denomination = (typeof DENOMINATIONS)[number];

export interface SuitedCard {
  readonly id: string;
  readonly kind: 'suited';
  readonly suit: Suit;
  readonly denomination: Denomination;
}

export interface BullCard {
  readonly id: string;
  readonly kind: 'bull';
  readonly bullIndex: 1 | 2;
}

export type Card = SuitedCard | BullCard;

export type GamePhase =
  | 'bidding'
  | 'kitty_and_trump'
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

export interface CompletedTrick extends ActiveTrick {
  readonly winner: Seat;
  readonly winnerTeam: Team;
  readonly cardPoints: number;
}

export interface TeamHandBreakdown {
  readonly capturedCardPoints: number;
  readonly buriedKittyPoints: number;
  readonly lastTrickBonus: number;
  readonly totalEarned: number;
  readonly scoreDelta: number;
  readonly cumulativeScoreAfter: number;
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
  readonly lastTrickWinner: Seat;
  readonly lastTrickWinnerTeam: Team;
  readonly buriedCards: readonly Card[];
  readonly breakdown: Record<Team, TeamHandBreakdown>;
}

export interface GameConfig {
  readonly suits: readonly Suit[];
  readonly denominations: readonly Denomination[];
  readonly bullCount: 2;
  readonly cardPointValues: Readonly<Record<Denomination, number>>;
  readonly bullPointValue: number;
  readonly lastTrickBonus: number;
  readonly handTotalPoints: number;
  readonly minBid: number;
  readonly maxBid: number;
  readonly bidIncrement: number;
  readonly winningScore: number;
  readonly handSize: number;
  readonly kittySize: number;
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
  readonly kitty: readonly Card[];
  readonly buriedCards: readonly Card[];
  readonly bidding: BiddingState;
  readonly contract: {
    readonly declarer: Seat;
    readonly declaringTeam: Team;
    readonly bidAmount: number;
    readonly trumpSuit: TrumpSuit | null;
  } | null;
  readonly currentTrick: ActiveTrick | null;
  readonly completedTricks: readonly CompletedTrick[];
  readonly capturedCards: Readonly<Record<Team, readonly Card[]>>;
  readonly scores: Readonly<Record<Team, number>>;
  readonly lastHandSummary: HandScoreSummary | null;
  readonly handHistory: readonly HandScoreSummary[];
  readonly winner: Team | null;
}

export interface BidBounds {
  readonly min: number;
  readonly max: number;
  readonly increment: number;
}

export type Rng = () => number;
