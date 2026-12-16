export const SEATS = ['north', 'east', 'south', 'west'] as const;
export type Seat = (typeof SEATS)[number];

export type Team = 'NS' | 'EW';

export const SUITS = ['spades', 'hearts', 'diamonds', 'clubs'] as const;
export type Suit = (typeof SUITS)[number];

export type TrumpSuit = Suit | 'no_trump';

export type Denomination =
  | 10_000
  | 20_000
  | 30_000
  | 40_000
  | 50_000
  | 60_000
  | 70_000
  | 80_000
  | 90_000
  | 100_000
  | 110_000
  | 120_000;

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

export interface BidBounds {
  readonly min: number;
  readonly max: number;
  readonly increment: number;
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

export interface PublicSeatInfo {
  readonly seat: Seat;
  readonly kind: 'empty' | 'bot' | 'human';
  readonly name: string | null;
  readonly connected: boolean;
  readonly isHost: boolean;
  readonly isYou: boolean;
}

export interface SanitizedGameState {
  readonly phase: GamePhase;
  readonly handNumber: number;
  readonly redealCount: number;
  readonly dealer: Seat;
  readonly currentTurn: Seat | null;
  readonly mySeat: Seat | null;
  readonly myHand: readonly Card[];
  readonly handCounts: Readonly<Record<Seat, number>>;
  readonly kittyCount: number;
  readonly buriedCount: number;
  readonly bidding: BiddingState;
  readonly validBidBounds: BidBounds | null;
  readonly contract: {
    readonly declarer: Seat;
    readonly declaringTeam: Team;
    readonly bidAmount: number;
    readonly trumpSuit: TrumpSuit | null;
  } | null;
  readonly currentTrick: ActiveTrick | null;
  readonly completedTricks: readonly CompletedTrick[];
  readonly legalCardIds: readonly string[];
  readonly capturedCardCounts: Readonly<Record<Team, number>>;
  readonly scores: Readonly<Record<Team, number>>;
  readonly lastHandSummary: HandScoreSummary | null;
  readonly handHistory: readonly HandScoreSummary[];
  readonly winner: Team | null;
}

export interface RoomView {
  readonly roomCode: string;
  readonly mode: 'solo' | 'multiplayer';
  readonly status: 'lobby' | 'in_game';
  readonly mySeat: Seat | null;
  readonly playerToken: string;
  readonly isHost: boolean;
  readonly seats: Readonly<Record<Seat, PublicSeatInfo>>;
  readonly game: SanitizedGameState | null;
}

export const CARD_POINT_MAP: Readonly<Record<Denomination, number>> = {
  10_000: 10_000,
  20_000: 20_000,
  30_000: 0,
  40_000: 40_000,
  50_000: 50_000,
  60_000: 0,
  70_000: 0,
  80_000: 0,
  90_000: 0,
  100_000: 100_000,
  110_000: 0,
  120_000: 0,
};

export const BULL_POINT_VALUE = 10_000;

export function getCardPointValue(card: Card): number {
  if (card.kind === 'bull') return BULL_POINT_VALUE;
  return CARD_POINT_MAP[card.denomination] ?? 0;
}

export function getTeam(seat: Seat): Team {
  return seat === 'north' || seat === 'south' ? 'NS' : 'EW';
}

export function getNextSeat(seat: Seat): Seat {
  const idx = SEATS.indexOf(seat);
  return SEATS[(idx + 1) % SEATS.length];
}

export function getPartner(seat: Seat): Seat {
  switch (seat) {
    case 'north':
      return 'south';
    case 'south':
      return 'north';
    case 'east':
      return 'west';
    case 'west':
      return 'east';
  }
}

export interface RotatedTableSeats {
  readonly bottom: Seat;
  readonly left: Seat;
  readonly top: Seat;
  readonly right: Seat;
}

/**
 * Rotates the 4 compass seats so the local player always sits at the bottom,
 * their partner sits across at the top, and turns flow clockwise:
 * bottom -> left -> top -> right -> bottom.
 */
export function getRotatedSeats(mySeat: Seat): RotatedTableSeats {
  const bottom = mySeat;
  const left = getNextSeat(bottom);
  const top = getNextSeat(left);
  const right = getNextSeat(top);
  return { bottom, left, top, right };
}

export function formatMoney(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  return `${sign}$${Math.abs(amount).toLocaleString('en-US')}`;
}

export function formatShortMoney(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  if (abs >= 1_000_000 && abs % 1_000_000 === 0) {
    return `${sign}$${abs / 1_000_000}M`;
  }
  if (abs >= 1_000 && abs % 1_000 === 0) {
    return `${sign}$${abs / 1_000}K`;
  }
  return `${sign}$${abs.toLocaleString('en-US')}`;
}

export const SUIT_META: Record<
  Suit,
  {
    label: string;
    symbol: string;
    textClass: string;
    borderClass: string;
    bgSoftClass: string;
    badgeBgClass: string;
  }
> = {
  spades: {
    label: 'Spades',
    symbol: '♠',
    textClass: 'text-zinc-900',
    borderClass: 'border-zinc-800/70',
    bgSoftClass: 'bg-zinc-900/10',
    badgeBgClass: 'bg-zinc-900 text-amber-100',
  },
  hearts: {
    label: 'Hearts',
    symbol: '♥',
    textClass: 'text-rose-700',
    borderClass: 'border-rose-700/70',
    bgSoftClass: 'bg-rose-700/10',
    badgeBgClass: 'bg-rose-700 text-white',
  },
  diamonds: {
    label: 'Diamonds',
    symbol: '♦',
    textClass: 'text-blue-700',
    borderClass: 'border-blue-700/70',
    bgSoftClass: 'bg-blue-700/10',
    badgeBgClass: 'bg-blue-700 text-white',
  },
  clubs: {
    label: 'Clubs',
    symbol: '♣',
    textClass: 'text-emerald-800',
    borderClass: 'border-emerald-800/70',
    bgSoftClass: 'bg-emerald-800/10',
    badgeBgClass: 'bg-emerald-800 text-white',
  },
};

export function formatSeatLabel(seat: Seat): string {
  return seat.charAt(0).toUpperCase() + seat.slice(1);
}

export function formatTrumpLabel(trump: TrumpSuit | null): string {
  if (!trump) return 'Choosing...';
  if (trump === 'no_trump') return 'No Trump';
  return `${SUIT_META[trump].symbol} ${SUIT_META[trump].label}`;
}
