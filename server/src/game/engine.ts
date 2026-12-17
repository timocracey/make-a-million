import {
  DEFAULT_GAME_CONFIG,
  getCardMoneyValue,
  validateGameConfig,
} from './config.js';
import {
  ActiveTrick,
  BidBounds,
  BiddingState,
  Card,
  CompletedTrick,
  EffectiveSuit,
  GameConfig,
  GameState,
  HandScoreSummary,
  PlayedCard,
  Rng,
  RoundRecord,
  SEATS,
  Seat,
  Suit,
  Team,
  TrickResolution,
  TrumpSuit,
} from './types.js';

export class GameError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'GameError';
    this.code = code;
  }
}

export function getTeam(seat: Seat): Team {
  return seat === 'north' || seat === 'south' ? 'NS' : 'EW';
}

export function getOpposingTeam(team: Team): Team {
  return team === 'NS' ? 'EW' : 'NS';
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

export function getNextSeat(seat: Seat): Seat {
  const idx = SEATS.indexOf(seat);
  return SEATS[(idx + 1) % SEATS.length];
}

export function isTiger(card: Card): boolean {
  return card.kind === 'special' && card.special === 'tiger';
}

export function isBull(card: Card): boolean {
  return card.kind === 'special' && card.special === 'bull';
}

export function isBear(card: Card): boolean {
  return card.kind === 'special' && card.special === 'bear';
}

export function isBullOrBear(card: Card): boolean {
  return isBull(card) || isBear(card);
}

export function createDeck(
  config: GameConfig = DEFAULT_GAME_CONFIG,
): Card[] {
  const deck: Card[] = [];

  for (const suit of config.suits) {
    for (const rankSpec of config.ranks) {
      deck.push({
        id: `${suit}-${rankSpec.id}`,
        kind: 'suited',
        suit,
        rank: rankSpec.id,
        rankOrder: rankSpec.rankOrder,
        moneyValue: rankSpec.moneyValue,
      });
    }
  }

  for (const special of config.specialCards) {
    deck.push({
      id: special,
      kind: 'special',
      special,
      moneyValue: 0,
    });
  }

  return deck;
}

export function shuffleDeck(
  deck: readonly Card[],
  rng: Rng = Math.random,
): Card[] {
  const copy = [...deck];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function sortHand(cards: readonly Card[]): Card[] {
  const suitOrder: Record<string, number> = {
    red: 0,
    yellow: 1,
    black: 2,
    green: 3,
  };
  const specialOrder: Record<string, number> = {
    tiger: 0,
    bull: 1,
    bear: 2,
  };

  return [...cards].sort((a, b) => {
    if (a.kind === 'special' && b.kind === 'special') {
      return specialOrder[a.special] - specialOrder[b.special];
    }
    if (a.kind === 'special') return 1;
    if (b.kind === 'special') return -1;
    if (a.suit !== b.suit) {
      return suitOrder[a.suit] - suitOrder[b.suit];
    }
    return b.rankOrder - a.rankOrder;
  });
}

/**
 * Automatic misdeal threshold: if any player's initial 13-card dealt hand has
 * total Money cards <= $15,000, the deck automatically reshuffles and redeals
 * until all 4 players have strictly more than $15,000 (at least $20,000).
 */
export const MISDEAL_MONEY_THRESHOLD = 15_000;
const MAX_MISDEAL_RETRIES = 10_000;

export function getHandMoneyTotal(cards: readonly Card[]): number {
  return cards.reduce((sum, card) => sum + getCardMoneyValue(card), 0);
}

export function isMisdeal(hands: Readonly<Record<Seat, readonly Card[]>>): boolean {
  return SEATS.some((seat) => getHandMoneyTotal(hands[seat]) <= MISDEAL_MONEY_THRESHOLD);
}

function sliceDeckIntoHands(
  deck: readonly Card[],
  config: GameConfig,
): { hands: Record<Seat, Card[]>; nest: Card[] } {
  const hands: Record<Seat, Card[]> = {
    north: [],
    east: [],
    south: [],
    west: [],
  };

  let cursor = 0;
  for (const seat of SEATS) {
    hands[seat] = sortHand(deck.slice(cursor, cursor + config.handSize));
    cursor += config.handSize;
  }

  const nest = deck.slice(cursor, cursor + config.nestSize);
  return { hands, nest };
}

function dealCards(
  config: GameConfig,
  rng: Rng,
  deckOverride?: readonly Card[],
): { hands: Record<Seat, Card[]>; nest: Card[] } {
  const expectedSize = config.handSize * SEATS.length + config.nestSize;

  if (deckOverride) {
    if (deckOverride.length !== expectedSize) {
      throw new GameError(
        'INVALID_DECK_SIZE',
        `Expected ${expectedSize} cards to deal, received ${deckOverride.length}.`,
      );
    }
    return sliceDeckIntoHands(deckOverride, config);
  }

  const baseDeck = createDeck(config);
  if (baseDeck.length !== expectedSize) {
    throw new GameError(
      'INVALID_DECK_SIZE',
      `Expected ${expectedSize} cards to deal, received ${baseDeck.length}.`,
    );
  }

  for (let attempt = 0; attempt < MAX_MISDEAL_RETRIES; attempt++) {
    const shuffled = shuffleDeck(baseDeck, rng);
    const dealt = sliceDeckIntoHands(shuffled, config);
    if (!isMisdeal(dealt.hands)) {
      return dealt;
    }
  }

  throw new GameError(
    'MISDEAL_LIMIT_EXCEEDED',
    `Unable to deal a valid hand (all players > $${MISDEAL_MONEY_THRESHOLD.toLocaleString()}) after ${MAX_MISDEAL_RETRIES} attempts.`,
  );
}

function createInitialBiddingState(): BiddingState {
  return {
    highestBid: null,
    highestBidder: null,
    passedSeats: [],
    history: [],
  };
}

export interface CreateGameOptions {
  readonly dealer?: Seat;
  readonly config?: GameConfig;
  readonly rng?: Rng;
  readonly deckOverride?: readonly Card[];
}

export function createGame(options: CreateGameOptions = {}): GameState {
  const config = options.config ?? DEFAULT_GAME_CONFIG;
  validateGameConfig(config);

  const dealer = options.dealer ?? 'north';
  const rng = options.rng ?? Math.random;
  const { hands, nest } = dealCards(config, rng, options.deckOverride);

  return {
    config,
    phase: 'bidding',
    handNumber: 1,
    redealCount: 0,
    dealer,
    currentTurn: getNextSeat(dealer),
    hands,
    nest,
    widowCardIds: [],
    buriedCards: [],
    bidding: createInitialBiddingState(),
    contract: null,
    currentTrick: null,
    trickResolution: null,
    lastCompletedTrick: null,
    completedTricks: [],
    capturedCards: { NS: [], EW: [] },
    scores: { NS: 0, EW: 0 },
    lastHandSummary: null,
    handHistory: [],
    roundHistory: [],
    winner: null,
  };
}

export function startNextHand(
  state: GameState,
  rng: Rng = Math.random,
  deckOverride?: readonly Card[],
): GameState {
  if (state.phase !== 'hand_over') {
    throw new GameError(
      'INVALID_PHASE',
      `Cannot start next hand during phase "${state.phase}".`,
    );
  }

  const nextDealer = getNextSeat(state.dealer);
  const { hands, nest } = dealCards(state.config, rng, deckOverride);

  return {
    ...state,
    phase: 'bidding',
    handNumber: state.handNumber + 1,
    redealCount: 0,
    dealer: nextDealer,
    currentTurn: getNextSeat(nextDealer),
    hands,
    nest,
    widowCardIds: [],
    buriedCards: [],
    bidding: createInitialBiddingState(),
    contract: null,
    currentTrick: null,
    trickResolution: null,
    lastCompletedTrick: null,
    completedTricks: [],
    capturedCards: { NS: [], EW: [] },
  };
}

export function getValidBidBounds(state: GameState): BidBounds | null {
  if (state.phase !== 'bidding') {
    return null;
  }

  const { minBid, maxBid, minBidRaise, bidMultiple } = state.config;
  const nextMin =
    state.bidding.highestBid === null
      ? minBid
      : state.bidding.highestBid + minBidRaise;

  if (nextMin > maxBid) {
    return null;
  }

  return {
    min: nextMin,
    max: maxBid,
    minRaise: minBidRaise,
    multiple: bidMultiple,
  };
}

function findNextActiveBidder(
  fromSeat: Seat,
  passedSeats: readonly Seat[],
): Seat | null {
  let candidate = getNextSeat(fromSeat);
  for (let i = 0; i < SEATS.length; i++) {
    if (!passedSeats.includes(candidate)) {
      return candidate;
    }
    candidate = getNextSeat(candidate);
  }
  return null;
}

export function placeBid(
  state: GameState,
  seat: Seat,
  amount: number,
): GameState {
  if (state.phase !== 'bidding') {
    throw new GameError(
      'INVALID_PHASE',
      `Cannot place a bid during phase "${state.phase}".`,
    );
  }
  if (state.currentTurn !== seat) {
    throw new GameError(
      'NOT_YOUR_TURN',
      `It is ${state.currentTurn}'s turn to bid, not ${seat}'s.`,
    );
  }
  if (state.bidding.passedSeats.includes(seat)) {
    throw new GameError(
      'ALREADY_PASSED',
      `Seat ${seat} has already passed and cannot bid.`,
    );
  }

  const bounds = getValidBidBounds(state);
  if (!bounds) {
    throw new GameError(
      'MAX_BID_REACHED',
      `Maximum bid of $${state.config.maxBid.toLocaleString()} has already been reached; you must pass.`,
    );
  }

  if (
    !Number.isInteger(amount) ||
    amount < bounds.min ||
    amount > bounds.max ||
    amount % bounds.multiple !== 0
  ) {
    throw new GameError(
      'INVALID_BID_AMOUNT',
      `Bid $${amount.toLocaleString()} is invalid. Must be between $${bounds.min.toLocaleString()} and $${bounds.max.toLocaleString()}, divisible by $${bounds.multiple.toLocaleString()} (minimum raise $${bounds.minRaise.toLocaleString()}).`,
    );
  }

  const nextBidding: BiddingState = {
    highestBid: amount,
    highestBidder: seat,
    passedSeats: state.bidding.passedSeats,
    history: [...state.bidding.history, { seat, type: 'bid', amount }],
  };

  if (nextBidding.passedSeats.length === SEATS.length - 1) {
    return awardContractAndGrantNest(state, nextBidding);
  }

  const nextTurn = findNextActiveBidder(seat, nextBidding.passedSeats);
  return {
    ...state,
    bidding: nextBidding,
    currentTurn: nextTurn,
  };
}

export function passBid(
  state: GameState,
  seat: Seat,
  redealRng: Rng = Math.random,
  redealDeckOverride?: readonly Card[],
): GameState {
  if (state.phase !== 'bidding') {
    throw new GameError(
      'INVALID_PHASE',
      `Cannot pass during phase "${state.phase}".`,
    );
  }
  if (state.currentTurn !== seat) {
    throw new GameError(
      'NOT_YOUR_TURN',
      `It is ${state.currentTurn}'s turn to bid, not ${seat}'s.`,
    );
  }
  if (state.bidding.passedSeats.includes(seat)) {
    throw new GameError('ALREADY_PASSED', `Seat ${seat} has already passed.`);
  }

  const passedSeats = [...state.bidding.passedSeats, seat];
  const nextBidding: BiddingState = {
    ...state.bidding,
    passedSeats,
    history: [...state.bidding.history, { seat, type: 'pass' }],
  };

  // All 4 passed without any bid -> redeal and rotate dealer clockwise
  if (passedSeats.length === SEATS.length && nextBidding.highestBidder === null) {
    const nextDealer = getNextSeat(state.dealer);
    const { hands, nest } = dealCards(state.config, redealRng, redealDeckOverride);
    return {
      ...state,
      phase: 'bidding',
      redealCount: state.redealCount + 1,
      dealer: nextDealer,
      currentTurn: getNextSeat(nextDealer),
      hands,
      nest,
      widowCardIds: [],
      buriedCards: [],
      bidding: createInitialBiddingState(),
      contract: null,
    };
  }

  // 3 players passed and a high bidder exists -> contract won!
  if (passedSeats.length === SEATS.length - 1 && nextBidding.highestBidder !== null) {
    return awardContractAndGrantNest(state, nextBidding);
  }

  const nextTurn = findNextActiveBidder(seat, passedSeats);
  return {
    ...state,
    bidding: nextBidding,
    currentTurn: nextTurn,
  };
}

function awardContractAndGrantNest(
  state: GameState,
  bidding: BiddingState,
): GameState {
  const declarer = bidding.highestBidder!;
  const bidAmount = bidding.highestBid!;

  const widowCardIds = state.nest.map((c) => c.id);
  const updatedHand = sortHand([...state.hands[declarer], ...state.nest]);

  return {
    ...state,
    phase: 'nest_and_trump',
    currentTurn: declarer,
    bidding,
    hands: {
      ...state.hands,
      [declarer]: updatedHand,
    },
    nest: [],
    widowCardIds,
    contract: {
      declarer,
      declaringTeam: getTeam(declarer),
      bidAmount,
      trumpSuit: null,
    },
  };
}

export function resolveNestAndTrump(
  state: GameState,
  seat: Seat,
  buryCardIds: readonly string[],
  trumpSuit: TrumpSuit,
): GameState {
  if (state.phase !== 'nest_and_trump') {
    throw new GameError(
      'INVALID_PHASE',
      `Cannot return Widow cards or name trump during phase "${state.phase}".`,
    );
  }
  if (!state.contract || state.contract.declarer !== seat || state.currentTurn !== seat) {
    throw new GameError(
      'NOT_DECLARER',
      `Only the high bidder (${state.contract?.declarer}) may resolve the Widow and select trump.`,
    );
  }
  if (
    typeof trumpSuit !== 'string' ||
    !state.config.suits.includes(trumpSuit as Suit)
  ) {
    throw new GameError(
      'INVALID_TRUMP_SUIT',
      'You must declare one of the 4 Trump colors (Red, Yellow, Black, or Green).',
    );
  }
  if (buryCardIds.length !== state.config.nestSize) {
    throw new GameError(
      'INVALID_BURY_COUNT',
      `Must return exactly ${state.config.nestSize} cards to the Widow, got ${buryCardIds.length}.`,
    );
  }

  const uniqueIds = new Set(buryCardIds);
  if (uniqueIds.size !== buryCardIds.length) {
    throw new GameError(
      'DUPLICATE_BURY_CARD',
      'Cannot discard the same card twice.',
    );
  }

  const declarerHand = state.hands[seat];
  const buriedCards: Card[] = [];
  for (const id of buryCardIds) {
    const found = declarerHand.find((c) => c.id === id);
    if (!found) {
      throw new GameError(
        'CARD_NOT_IN_HAND',
        `Card "${id}" is not in ${seat}'s hand.`,
      );
    }
    buriedCards.push(found);
  }

  // Disallow Bear, Bull, and Tiger in the Widow
  const forbiddenSpecial = buriedCards.find((c) => c.kind === 'special');
  if (forbiddenSpecial) {
    throw new GameError(
      'SPECIAL_CARD_IN_WIDOW_FORBIDDEN',
      'Cannot place Bear, Bull, or Tiger into the Widow.',
    );
  }

  // No Money cards in the Widow unless forced:
  // Only suited non-Money cards ($0 numbered cards) are eligible non-Money discards
  // (since Bear, Bull, and Tiger are never allowed in the Widow).
  const eligibleNonMoneyInHandCount = declarerHand.filter(
    (c) => c.kind === 'suited' && getCardMoneyValue(c) === 0,
  ).length;
  const requiredNonMoneyCount = Math.min(
    state.config.nestSize,
    eligibleNonMoneyInHandCount,
  );
  const buriedNonMoneyCount = buriedCards.filter(
    (c) => c.kind === 'suited' && getCardMoneyValue(c) === 0,
  ).length;
  if (buriedNonMoneyCount < requiredNonMoneyCount) {
    throw new GameError(
      'MONEY_CARD_IN_NEST_FORBIDDEN',
      eligibleNonMoneyInHandCount >= state.config.nestSize
        ? `Cannot place Money cards into the Widow while holding ${eligibleNonMoneyInHandCount} non-Money numbered cards.`
        : `Must return all ${eligibleNonMoneyInHandCount} non-Money numbered card(s) to the Widow before placing Money cards.`,
    );
  }

  const remainingHand = declarerHand.filter((c) => !uniqueIds.has(c.id));

  const firstTrick: ActiveTrick = {
    trickNumber: 1,
    leader: seat,
    plays: [],
  };

  return {
    ...state,
    phase: 'playing',
    currentTurn: seat,
    hands: {
      ...state.hands,
      [seat]: remainingHand,
    },
    widowCardIds: [],
    buriedCards,
    contract: {
      ...state.contract,
      trumpSuit,
    },
    currentTrick: firstTrick,
  };
}

/**
 * Effective suit of a card for follow-suit rules:
 * - Suited cards belong to their color suit (red, yellow, black, green).
 * - Tiger always belongs to the declared Trump color suit.
 * - Bull and Bear have NO color suit (return null).
 */
export function getEffectiveSuit(
  card: Card,
  trumpSuit: TrumpSuit,
): EffectiveSuit | null {
  if (card.kind === 'suited') {
    return card.suit;
  }
  if (card.special === 'tiger') {
    return trumpSuit;
  }
  return null;
}

/**
 * Legal card validation:
 * - On lead: Bull and Bear cannot be led unless the player holds ONLY Bull/Bear.
 * - When following: find the led effective suit (the first non-Bull/Bear play).
 *   - If no suit has been established yet (forced Bull/Bear lead): same lead rule applies.
 *   - Otherwise, if the player holds any card matching the led effective suit
 *     (including Tiger when Trump is led), they MUST play one of those cards.
 *   - If void in the led effective suit, they may play ANY card in hand
 *     (including Tiger, Trump, Bull, Bear, or off-suit).
 */
export function getLegalCards(state: GameState, seat: Seat): readonly Card[] {
  if (
    state.phase !== 'playing' ||
    state.trickResolution !== null ||
    state.currentTurn !== seat ||
    !state.currentTrick ||
    !state.contract?.trumpSuit
  ) {
    return [];
  }

  const hand = state.hands[seat];
  if (hand.length === 0) {
    return [];
  }

  const trumpSuit = state.contract.trumpSuit;

  // Find the first card that establishes a suit (ignores forced Bull/Bear leads)
  const firstSuitPlay = state.currentTrick.plays.find(
    (p) => getEffectiveSuit(p.card, trumpSuit) !== null,
  );

  if (!firstSuitPlay) {
    // Leading (or following a forced Bull/Bear lead where no suit is established yet):
    // Cannot lead Bull or Bear unless no other cards remain in hand.
    const nonBullBear = hand.filter((c) => !isBullOrBear(c));
    return nonBullBear.length > 0 ? nonBullBear : hand;
  }

  const ledSuit = getEffectiveSuit(firstSuitPlay.card, trumpSuit)!;
  const matchingSuit = hand.filter(
    (card) => getEffectiveSuit(card, trumpSuit) === ledSuit,
  );

  return matchingSuit.length > 0 ? matchingSuit : hand;
}

/**
 * Determines the winner of a trick.
 * Rules:
 *   1. Neither Bull nor Bear can EVER win a trick.
 *   2. Tiger always wins if played (even in No Trump).
 *   3. Otherwise, highest rankOrder Trump color card wins (when trump is named).
 *   4. Otherwise, highest rankOrder card of the led color suit wins.
 */
export function determineTrickWinner(
  plays: readonly PlayedCard[],
  trumpSuit: TrumpSuit,
): PlayedCard {
  const eligible = plays.filter((p) => !isBullOrBear(p.card));
  if (eligible.length === 0) {
    throw new GameError(
      'NO_ELIGIBLE_WINNER',
      'Trick has no eligible winning card (only Bull/Bear played).',
    );
  }

  // 1. Tiger always beats everything
  const tigerPlay = eligible.find((p) => isTiger(p.card));
  if (tigerPlay) {
    return tigerPlay;
  }

  // 2. Highest suited Trump card
  const suitedTrumps = eligible.filter(
    (p) => p.card.kind === 'suited' && p.card.suit === trumpSuit,
  );
  if (suitedTrumps.length > 0) {
    return suitedTrumps.reduce((best, current) =>
      current.card.kind === 'suited' &&
      best.card.kind === 'suited' &&
      current.card.rankOrder > best.card.rankOrder
        ? current
        : best,
    );
  }

  // 3. Highest card of the led color suit (first eligible card must be suited)
  const ledPlay = eligible[0];
  if (ledPlay.card.kind !== 'suited') {
    return ledPlay;
  }
  const ledColor = ledPlay.card.suit;

  return eligible
    .filter((p) => p.card.kind === 'suited' && p.card.suit === ledColor)
    .reduce((best, current) =>
      current.card.kind === 'suited' &&
      best.card.kind === 'suited' &&
      current.card.rankOrder > best.card.rankOrder
        ? current
        : best,
    );
}

export interface TrickValueResult {
  readonly rawMoneyPoints: number;
  readonly hadBull: boolean;
  readonly hadBear: boolean;
  readonly multiplier: 0 | 1 | 2;
  readonly effectiveValue: number;
}

/**
 * Calculates the dollar value of a trick:
 * - Sum Money cards ($40k, $30k, $15k, $10k, $5k).
 * - If both Bull and Bear are played in the same trick, whichever was played LAST wins:
 *     - Bull then Bear -> Bear overrides Bull ($0, multiplier 0).
 *     - Bear then Bull -> Bull overrides Bear (2x, multiplier 2).
 * - If only Bear is played -> $0 (multiplier 0).
 * - If only Bull is played -> rawMoneyPoints * 2 (multiplier 2).
 * - Otherwise -> rawMoneyPoints (multiplier 1).
 */
export function calculateTrickValue(
  plays: readonly PlayedCard[],
): TrickValueResult {
  const rawMoneyPoints = plays.reduce(
    (sum, p) => sum + getCardMoneyValue(p.card),
    0,
  );
  const bullIndex = plays.findIndex((p) => isBull(p.card));
  const bearIndex = plays.findIndex((p) => isBear(p.card));
  const hadBull = bullIndex !== -1;
  const hadBear = bearIndex !== -1;

  if (hadBull && hadBear) {
    if (bullIndex > bearIndex) {
      return {
        rawMoneyPoints,
        hadBull,
        hadBear,
        multiplier: 2,
        effectiveValue: rawMoneyPoints * 2,
      };
    }
    return {
      rawMoneyPoints,
      hadBull,
      hadBear,
      multiplier: 0,
      effectiveValue: 0,
    };
  }

  if (hadBear) {
    return {
      rawMoneyPoints,
      hadBull,
      hadBear,
      multiplier: 0,
      effectiveValue: 0,
    };
  }
  if (hadBull) {
    return {
      rawMoneyPoints,
      hadBull,
      hadBear,
      multiplier: 2,
      effectiveValue: rawMoneyPoints * 2,
    };
  }
  return {
    rawMoneyPoints,
    hadBull,
    hadBear,
    multiplier: 1,
    effectiveValue: rawMoneyPoints,
  };
}

export function playCard(
  state: GameState,
  seat: Seat,
  cardId: string,
): GameState {
  if (
    state.phase !== 'playing' ||
    !state.currentTrick ||
    !state.contract?.trumpSuit
  ) {
    throw new GameError(
      'INVALID_PHASE',
      `Cannot play a card during phase "${state.phase}".`,
    );
  }
  if (state.trickResolution !== null) {
    throw new GameError(
      'TRICK_RESOLVING',
      'Cannot play a card while the completed trick is resolving.',
    );
  }
  if (state.currentTurn !== seat) {
    throw new GameError(
      'NOT_YOUR_TURN',
      `It is ${state.currentTurn}'s turn to play, not ${seat}'s.`,
    );
  }

  const hand = state.hands[seat];
  const card = hand.find((c) => c.id === cardId);
  if (!card) {
    throw new GameError(
      'CARD_NOT_IN_HAND',
      `Card "${cardId}" is not in ${seat}'s hand.`,
    );
  }

  const legalCards = getLegalCards(state, seat);
  if (!legalCards.some((c) => c.id === cardId)) {
    if (state.currentTrick.plays.length === 0 && isBullOrBear(card)) {
      throw new GameError(
        'CANNOT_LEAD_BULL_OR_BEAR',
        `Cannot lead ${card.id} while holding other cards.`,
      );
    }
    throw new GameError(
      'ILLEGAL_CARD_PLAY',
      `Seat ${seat} cannot legally play "${cardId}" on this trick.`,
    );
  }

  const updatedHand = hand.filter((c) => c.id !== cardId);
  const updatedPlays: PlayedCard[] = [
    ...state.currentTrick.plays,
    { seat, card },
  ];

  const updatedHands: Record<Seat, readonly Card[]> = {
    ...state.hands,
    [seat]: updatedHand,
  };

  // Trick still in progress (< 4 cards)
  if (updatedPlays.length < SEATS.length) {
    return {
      ...state,
      hands: updatedHands,
      currentTrick: {
        ...state.currentTrick,
        plays: updatedPlays,
      },
      currentTurn: getNextSeat(seat),
    };
  }

  // 4th card played -> keep all 4 cards visible on table with trickResolution metadata
  // until sweepCompletedTrick() clears the table after the display pause.
  const winningPlay = determineTrickWinner(
    updatedPlays,
    state.contract.trumpSuit,
  );
  const winnerSeat = winningPlay.seat;
  const winnerTeam = getTeam(winnerSeat);
  const valueResult = calculateTrickValue(updatedPlays);

  const trickResolution: TrickResolution = {
    winnerSeat,
    winnerTeam,
    trickValue: valueResult.effectiveValue,
    rawMoneyPoints: valueResult.rawMoneyPoints,
    hadBull: valueResult.hadBull,
    hadBear: valueResult.hadBear,
    multiplier: valueResult.multiplier,
  };

  return {
    ...state,
    hands: updatedHands,
    currentTrick: {
      ...state.currentTrick,
      plays: updatedPlays,
    },
    trickResolution,
    currentTurn: null,
  };
}

/**
 * Sweeps a resolved 4-card trick off the table to the winning team, saves it into
 * `lastCompletedTrick`, and advances to the next trick (or scores the hand after trick 13).
 */
export function sweepCompletedTrick(state: GameState): GameState {
  if (
    state.phase !== 'playing' ||
    !state.currentTrick ||
    !state.trickResolution
  ) {
    throw new GameError(
      'NO_TRICK_TO_SWEEP',
      'There is no resolved trick waiting to be swept.',
    );
  }

  const res = state.trickResolution;
  const completedTrick: CompletedTrick = {
    trickNumber: state.currentTrick.trickNumber,
    leader: state.currentTrick.leader,
    plays: state.currentTrick.plays,
    winner: res.winnerSeat,
    winnerTeam: res.winnerTeam,
    rawMoneyPoints: res.rawMoneyPoints,
    hadBull: res.hadBull,
    hadBear: res.hadBear,
    multiplier: res.multiplier,
    cardPoints: res.trickValue,
  };

  const updatedCompletedTricks = [...state.completedTricks, completedTrick];
  const updatedCapturedCards: Record<Team, readonly Card[]> = {
    ...state.capturedCards,
    [res.winnerTeam]: [
      ...state.capturedCards[res.winnerTeam],
      ...state.currentTrick.plays.map((p) => p.card),
    ],
  };

  if (state.currentTrick.trickNumber < state.config.tricksPerHand) {
    const nextTrick: ActiveTrick = {
      trickNumber: state.currentTrick.trickNumber + 1,
      leader: res.winnerSeat,
      plays: [],
    };
    return {
      ...state,
      currentTrick: nextTrick,
      trickResolution: null,
      lastCompletedTrick: completedTrick,
      completedTricks: updatedCompletedTricks,
      capturedCards: updatedCapturedCards,
      currentTurn: res.winnerSeat,
    };
  }

  return scoreCompletedHand({
    ...state,
    currentTrick: null,
    trickResolution: null,
    lastCompletedTrick: completedTrick,
    completedTricks: updatedCompletedTricks,
    capturedCards: updatedCapturedCards,
    currentTurn: null,
  });
}

function scoreCompletedHand(state: GameState): GameState {
  const contract = state.contract!;
  const declaringTeam = contract.declaringTeam;
  const defendingTeam = getOpposingTeam(declaringTeam);

  const capturedByTeam: Record<Team, number> = { NS: 0, EW: 0 };
  for (const trick of state.completedTricks) {
    capturedByTeam[trick.winnerTeam] += trick.cardPoints;
  }

  const buriedNestMoney = state.buriedCards.reduce(
    (sum, c) => sum + getCardMoneyValue(c),
    0,
  );

  const nestByTeam: Record<Team, number> = {
    NS: declaringTeam === 'NS' ? buriedNestMoney : 0,
    EW: declaringTeam === 'EW' ? buriedNestMoney : 0,
  };

  const earnedByTeam: Record<Team, number> = {
    NS: capturedByTeam.NS + nestByTeam.NS,
    EW: capturedByTeam.EW + nestByTeam.EW,
  };

  const madeBid = earnedByTeam[declaringTeam] >= contract.bidAmount;

  const deltaByTeam: Record<Team, number> = { NS: 0, EW: 0 };
  deltaByTeam[declaringTeam] = madeBid
    ? earnedByTeam[declaringTeam]
    : -contract.bidAmount;
  deltaByTeam[defendingTeam] = earnedByTeam[defendingTeam];

  const newScores: Record<Team, number> = {
    NS: state.scores.NS + deltaByTeam.NS,
    EW: state.scores.EW + deltaByTeam.EW,
  };

  const summary: HandScoreSummary = {
    handNumber: state.handNumber,
    dealer: state.dealer,
    highestBidder: contract.declarer,
    declaringTeam,
    defendingTeam,
    bidAmount: contract.bidAmount,
    trumpSuit: contract.trumpSuit!,
    madeBid,
    buriedCards: state.buriedCards,
    breakdown: {
      NS: {
        capturedTrickPoints: capturedByTeam.NS,
        buriedNestPoints: nestByTeam.NS,
        totalEarned: earnedByTeam.NS,
        scoreDelta: deltaByTeam.NS,
        cumulativeScoreAfter: newScores.NS,
      },
      EW: {
        capturedTrickPoints: capturedByTeam.EW,
        buriedNestPoints: nestByTeam.EW,
        totalEarned: earnedByTeam.EW,
        scoreDelta: deltaByTeam.EW,
        cumulativeScoreAfter: newScores.EW,
      },
    },
  };

  const roundRecord: RoundRecord = {
    roundNumber: state.handNumber,
    declarerTeam: declaringTeam,
    declarerSeat: contract.declarer,
    trumpSuit: contract.trumpSuit!,
    bidAmount: contract.bidAmount,
    nsCaptured: earnedByTeam.NS,
    ewCaptured: earnedByTeam.EW,
    contractMade: madeBid,
    nsRoundDelta: deltaByTeam.NS,
    ewRoundDelta: deltaByTeam.EW,
    nsCumulative: newScores.NS,
    ewCumulative: newScores.EW,
  };

  const winner = determineGameWinner(
    newScores,
    state.config.winningScore,
    declaringTeam,
  );

  return {
    ...state,
    phase: winner ? 'game_over' : 'hand_over',
    scores: newScores,
    lastHandSummary: summary,
    handHistory: [...state.handHistory, summary],
    roundHistory: [...state.roundHistory, roundRecord],
    winner,
  };
}

function determineGameWinner(
  scores: Readonly<Record<Team, number>>,
  winningScore: number,
  declaringTeam: Team,
): Team | null {
  const nsReached = scores.NS >= winningScore;
  const ewReached = scores.EW >= winningScore;

  if (!nsReached && !ewReached) return null;
  if (nsReached && !ewReached) return 'NS';
  if (ewReached && !nsReached) return 'EW';

  if (scores.NS > scores.EW) return 'NS';
  if (scores.EW > scores.NS) return 'EW';
  return declaringTeam;
}
