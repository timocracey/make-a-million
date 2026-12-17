export const SEATS = ['north', 'east', 'south', 'west'] as const;
export type Seat = (typeof SEATS)[number];

export type Team = 'NS' | 'EW';

export const SUITS = ['red', 'yellow', 'black', 'green'] as const;
export type Suit = (typeof SUITS)[number];

export type TrumpSuit = Suit;

export type RankId =
  | '40k'
  | '30k'
  | '15k'
  | '11'
  | '10k'
  | '9'
  | '8'
  | '7'
  | '5k'
  | '4'
  | '3'
  | '2'
  | '1';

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

export interface BidBounds {
  readonly min: number;
  readonly max: number;
  readonly minRaise: number;
  readonly multiple: number;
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
  readonly rawMoneyPoints: number;
  readonly hadBull: boolean;
  readonly hadBear: boolean;
  readonly multiplier: 0 | 1 | 2;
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
  readonly nestCount: number;
  readonly widowCardIds: readonly string[];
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
  readonly trickResolution: TrickResolution | null;
  readonly lastCompletedTrick: CompletedTrick | null;
  readonly completedTricks: readonly CompletedTrick[];
  readonly legalCardIds: readonly string[];
  readonly capturedCardCounts: Readonly<Record<Team, number>>;
  readonly scores: Readonly<Record<Team, number>>;
  readonly lastHandSummary: HandScoreSummary | null;
  readonly handHistory: readonly HandScoreSummary[];
  readonly roundHistory: readonly RoundRecord[];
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

export const RANK_SHORT_LABEL: Record<RankId, string> = {
  '40k': '$40K',
  '30k': '$30K',
  '15k': '$15K',
  '11': '11',
  '10k': '$10K',
  '9': '9',
  '8': '8',
  '7': '7',
  '5k': '$5K',
  '4': '4',
  '3': '3',
  '2': '2',
  '1': '1',
};

export function getCardMoneyValue(card: Card): number {
  return card.moneyValue;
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
    swatchClass: string;
    textClass: string;
    inkHex: string;
    borderClass: string;
    bgSoftClass: string;
    pillClass: string;
  }
> = {
  red: {
    label: 'Red',
    swatchClass: 'bg-[#d9232e]',
    textClass: 'text-[#d9232e]',
    inkHex: '#d9232e',
    borderClass: 'border-[#d9232e]/80',
    bgSoftClass: 'bg-red-600/12',
    pillClass: 'bg-[#d9232e] text-white border-red-400',
  },
  yellow: {
    label: 'Yellow',
    swatchClass: 'bg-[#e5a800]',
    textClass: 'text-[#cf9200]',
    inkHex: '#cf9200',
    borderClass: 'border-[#cf9200]/85',
    bgSoftClass: 'bg-amber-400/20',
    pillClass: 'bg-amber-400 text-amber-950 border-amber-200',
  },
  black: {
    label: 'Black',
    swatchClass: 'bg-[#161616]',
    textClass: 'text-[#161616]',
    inkHex: '#161616',
    borderClass: 'border-[#161616]/85',
    bgSoftClass: 'bg-zinc-900/12',
    pillClass: 'bg-zinc-900 text-amber-100 border-zinc-500',
  },
  green: {
    label: 'Green',
    swatchClass: 'bg-[#138a36]',
    textClass: 'text-[#138a36]',
    inkHex: '#138a36',
    borderClass: 'border-[#138a36]/80',
    bgSoftClass: 'bg-emerald-600/14',
    pillClass: 'bg-[#138a36] text-white border-emerald-400',
  },
};

export function formatSeatLabel(seat: Seat): string {
  return seat.charAt(0).toUpperCase() + seat.slice(1);
}

export function formatTrumpLabel(trump: TrumpSuit | null): string {
  if (!trump) return 'Choosing...';
  return `${SUIT_META[trump].label} Trump`;
}
