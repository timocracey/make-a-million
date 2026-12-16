import {
  DEFAULT_GAME_CONFIG,
  getCardPoints,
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
  SEATS,
  Seat,
  Team,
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

export function createDeck(
  config: GameConfig = DEFAULT_GAME_CONFIG,
): Card[] {
  const deck: Card[] = [];

  for (const suit of config.suits) {
    for (const denomination of config.denominations) {
      deck.push({
        id: `${suit}-${denomination}`,
        kind: 'suited',
        suit,
        denomination,
      });
    }
  }

  deck.push({ id: 'bull-1', kind: 'bull', bullIndex: 1 });
  deck.push({ id: 'bull-2', kind: 'bull', bullIndex: 2 });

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
    spades: 0,
    hearts: 1,
    clubs: 2,
    diamonds: 3,
  };

  return [...cards].sort((a, b) => {
    if (a.kind === 'bull' && b.kind === 'bull') {
      return a.bullIndex - b.bullIndex;
    }
    if (a.kind === 'bull') return 1;
    if (b.kind === 'bull') return -1;
    if (a.suit !== b.suit) {
      return suitOrder[a.suit] - suitOrder[b.suit];
    }
    return b.denomination - a.denomination;
  });
}

function dealCards(
  config: GameConfig,
  rng: Rng,
  deckOverride?: readonly Card[],
): { hands: Record<Seat, Card[]>; kitty: Card[] } {
  const deck = deckOverride ? [...deckOverride] : shuffleDeck(createDeck(config), rng);
  const expectedSize = config.handSize * SEATS.length + config.kittySize;
  if (deck.length !== expectedSize) {
    throw new GameError(
      'INVALID_DECK_SIZE',
      `Expected ${expectedSize} cards to deal, received ${deck.length}.`,
    );
  }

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

  const kitty = deck.slice(cursor, cursor + config.kittySize);
  return { hands, kitty };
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
  const { hands, kitty } = dealCards(config, rng, options.deckOverride);

  return {
    config,
    phase: 'bidding',
    handNumber: 1,
    redealCount: 0,
    dealer,
    currentTurn: getNextSeat(dealer),
    hands,
    kitty,
    buriedCards: [],
    bidding: createInitialBiddingState(),
    contract: null,
    currentTrick: null,
    completedTricks: [],
    capturedCards: { NS: [], EW: [] },
    scores: { NS: 0, EW: 0 },
    lastHandSummary: null,
    handHistory: [],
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
  const { hands, kitty } = dealCards(state.config, rng, deckOverride);

  return {
    ...state,
    phase: 'bidding',
    handNumber: state.handNumber + 1,
    redealCount: 0,
    dealer: nextDealer,
    currentTurn: getNextSeat(nextDealer),
    hands,
    kitty,
    buriedCards: [],
    bidding: createInitialBiddingState(),
    contract: null,
    currentTrick: null,
    completedTricks: [],
    capturedCards: { NS: [], EW: [] },
  };
}

export function getValidBidBounds(state: GameState): BidBounds | null {
  if (state.phase !== 'bidding') {
    return null;
  }

  const { minBid, maxBid, bidIncrement } = state.config;
  const nextMin =
    state.bidding.highestBid === null
      ? minBid
      : state.bidding.highestBid + bidIncrement;

  if (nextMin > maxBid) {
    return null;
  }

  return {
    min: nextMin,
    max: maxBid,
    increment: bidIncrement,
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
    (amount - state.config.minBid) % state.config.bidIncrement !== 0
  ) {
    throw new GameError(
      'INVALID_BID_AMOUNT',
      `Bid $${amount.toLocaleString()} is invalid. Must be between $${bounds.min.toLocaleString()} and $${bounds.max.toLocaleString()} in increments of $${bounds.increment.toLocaleString()}.`,
    );
  }

  const nextBidding: BiddingState = {
    highestBid: amount,
    highestBidder: seat,
    passedSeats: state.bidding.passedSeats,
    history: [...state.bidding.history, { seat, type: 'bid', amount }],
  };

  // If 3 others had already passed (shouldn't happen before this bid, but guarded), award contract
  if (nextBidding.passedSeats.length === 3) {
    return awardContractAndGrantKitty(state, nextBidding);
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

  // All 4 passed without any bid -> redeal with next dealer clockwise
  if (passedSeats.length === SEATS.length && nextBidding.highestBidder === null) {
    const nextDealer = getNextSeat(state.dealer);
    const { hands, kitty } = dealCards(state.config, redealRng, redealDeckOverride);
    return {
      ...state,
      phase: 'bidding',
      redealCount: state.redealCount + 1,
      dealer: nextDealer,
      currentTurn: getNextSeat(nextDealer),
      hands,
      kitty,
      buriedCards: [],
      bidding: createInitialBiddingState(),
      contract: null,
    };
  }

  // 3 players passed and a high bidder exists -> contract won!
  if (passedSeats.length === SEATS.length - 1 && nextBidding.highestBidder !== null) {
    return awardContractAndGrantKitty(state, nextBidding);
  }

  const nextTurn = findNextActiveBidder(seat, passedSeats);
  return {
    ...state,
    bidding: nextBidding,
    currentTurn: nextTurn,
  };
}

function awardContractAndGrantKitty(
  state: GameState,
  bidding: BiddingState,
): GameState {
  const declarer = bidding.highestBidder!;
  const bidAmount = bidding.highestBid!;

  const updatedHand = sortHand([...state.hands[declarer], ...state.kitty]);

  return {
    ...state,
    phase: 'kitty_and_trump',
    currentTurn: declarer,
    bidding,
    hands: {
      ...state.hands,
      [declarer]: updatedHand,
    },
    kitty: [],
    contract: {
      declarer,
      declaringTeam: getTeam(declarer),
      bidAmount,
      trumpSuit: null,
    },
  };
}

export function resolveKittyAndTrump(
  state: GameState,
  seat: Seat,
  buryCardIds: readonly string[],
  trumpSuit: TrumpSuit,
): GameState {
  if (state.phase !== 'kitty_and_trump') {
    throw new GameError(
      'INVALID_PHASE',
      `Cannot bury kitty cards or name trump during phase "${state.phase}".`,
    );
  }
  if (!state.contract || state.contract.declarer !== seat || state.currentTurn !== seat) {
    throw new GameError(
      'NOT_DECLARER',
      `Only the high bidder (${state.contract?.declarer}) may resolve the kitty and select trump.`,
    );
  }
  if (
    trumpSuit !== 'no_trump' &&
    !state.config.suits.includes(trumpSuit)
  ) {
    throw new GameError(
      'INVALID_TRUMP_SUIT',
      `Invalid trump suit "${trumpSuit}".`,
    );
  }
  if (buryCardIds.length !== state.config.kittySize) {
    throw new GameError(
      'INVALID_BURY_COUNT',
      `Must bury exactly ${state.config.kittySize} cards, got ${buryCardIds.length}.`,
    );
  }

  const uniqueIds = new Set(buryCardIds);
  if (uniqueIds.size !== buryCardIds.length) {
    throw new GameError(
      'DUPLICATE_BURY_CARD',
      'Cannot bury the same card twice.',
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
 * - Bull cards count as the highest trumps, so when a trump suit is active
 *   they belong to that trump suit; in No Trump, Bulls form their own trump suit ('bull').
 * - Suited cards belong to their printed suit.
 */
export function getEffectiveSuit(
  card: Card,
  trumpSuit: TrumpSuit,
): EffectiveSuit {
  if (card.kind === 'bull') {
    return trumpSuit === 'no_trump' ? 'bull' : trumpSuit;
  }
  return card.suit;
}

export function getLegalCards(state: GameState, seat: Seat): readonly Card[] {
  if (
    state.phase !== 'playing' ||
    state.currentTurn !== seat ||
    !state.currentTrick ||
    !state.contract?.trumpSuit
  ) {
    return [];
  }

  const hand = state.hands[seat];
  if (state.currentTrick.plays.length === 0) {
    return hand;
  }

  const trumpSuit = state.contract.trumpSuit;
  const ledSuit = getEffectiveSuit(state.currentTrick.plays[0].card, trumpSuit);
  const matchingSuit = hand.filter(
    (card) => getEffectiveSuit(card, trumpSuit) === ledSuit,
  );

  return matchingSuit.length > 0 ? matchingSuit : hand;
}

/**
 * Determines the winner of a completed trick (or partial trick for AI evaluation).
 * Precedence:
 *   1. Bull cards are the highest trumps. If both Bulls are played in the same
 *      trick, the SECOND Bull played wins the trick.
 *   2. If a trump suit is named and at least one suited trump is played, the
 *      highest denomination suited trump wins.
 *   3. Otherwise, the highest denomination card of the led suit wins.
 */
export function determineTrickWinner(
  plays: readonly PlayedCard[],
  trumpSuit: TrumpSuit,
): PlayedCard {
  if (plays.length === 0) {
    throw new GameError(
      'EMPTY_TRICK',
      'Cannot determine the winner of an empty trick.',
    );
  }

  // 1. Bulls beat everything; second Bull played wins if both are present
  const bullPlays = plays.filter((p) => p.card.kind === 'bull');
  if (bullPlays.length > 0) {
    return bullPlays[bullPlays.length - 1];
  }

  // 2. Suited trumps (when trump suit is named)
  if (trumpSuit !== 'no_trump') {
    const suitedTrumps = plays.filter(
      (p) => p.card.kind === 'suited' && p.card.suit === trumpSuit,
    );
    if (suitedTrumps.length > 0) {
      return suitedTrumps.reduce((best, current) =>
        current.card.kind === 'suited' &&
        best.card.kind === 'suited' &&
        current.card.denomination > best.card.denomination
          ? current
          : best,
      );
    }
  }

  // 3. Highest card of the led suit (plays[0] must be suited because no Bulls were played)
  const ledCard = plays[0].card;
  if (ledCard.kind !== 'suited') {
    return plays[0];
  }
  const ledSuit = ledCard.suit;

  return plays
    .filter((p) => p.card.kind === 'suited' && p.card.suit === ledSuit)
    .reduce((best, current) =>
      current.card.kind === 'suited' &&
      best.card.kind === 'suited' &&
      current.card.denomination > best.card.denomination
        ? current
        : best,
    );
}

export function playCard(
  state: GameState,
  seat: Seat,
  cardId: string,
): GameState {
  if (state.phase !== 'playing' || !state.currentTrick || !state.contract?.trumpSuit) {
    throw new GameError(
      'INVALID_PHASE',
      `Cannot play a card during phase "${state.phase}".`,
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
    const ledSuit = getEffectiveSuit(
      state.currentTrick.plays[0].card,
      state.contract.trumpSuit,
    );
    throw new GameError(
      'MUST_FOLLOW_SUIT',
      `Seat ${seat} must follow suit (${ledSuit}) and cannot play "${cardId}".`,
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

  // Trick still in progress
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

  // Trick complete (4 cards played)
  const winningPlay = determineTrickWinner(
    updatedPlays,
    state.contract.trumpSuit,
  );
  const winner = winningPlay.seat;
  const winnerTeam = getTeam(winner);
  const trickCardPoints = updatedPlays.reduce(
    (sum, p) => sum + getCardPoints(p.card, state.config),
    0,
  );

  const completedTrick: CompletedTrick = {
    trickNumber: state.currentTrick.trickNumber,
    leader: state.currentTrick.leader,
    plays: updatedPlays,
    winner,
    winnerTeam,
    cardPoints: trickCardPoints,
  };

  const updatedCompletedTricks = [...state.completedTricks, completedTrick];
  const updatedCapturedCards: Record<Team, readonly Card[]> = {
    ...state.capturedCards,
    [winnerTeam]: [
      ...state.capturedCards[winnerTeam],
      ...updatedPlays.map((p) => p.card),
    ],
  };

  // More tricks remain in this hand
  if (state.currentTrick.trickNumber < state.config.tricksPerHand) {
    const nextTrick: ActiveTrick = {
      trickNumber: state.currentTrick.trickNumber + 1,
      leader: winner,
      plays: [],
    };
    return {
      ...state,
      hands: updatedHands,
      currentTrick: nextTrick,
      completedTricks: updatedCompletedTricks,
      capturedCards: updatedCapturedCards,
      currentTurn: winner,
    };
  }

  // 12th trick finished -> score the hand
  return scoreCompletedHand({
    ...state,
    hands: updatedHands,
    currentTrick: null,
    completedTricks: updatedCompletedTricks,
    capturedCards: updatedCapturedCards,
    currentTurn: null,
  });
}

function scoreCompletedHand(state: GameState): GameState {
  const contract = state.contract!;
  const declaringTeam = contract.declaringTeam;
  const defendingTeam = getOpposingTeam(declaringTeam);

  const lastTrick = state.completedTricks[state.completedTricks.length - 1];
  const lastTrickWinner = lastTrick.winner;
  const lastTrickWinnerTeam = lastTrick.winnerTeam;

  const capturedPointsNS = state.capturedCards.NS.reduce(
    (sum, c) => sum + getCardPoints(c, state.config),
    0,
  );
  const capturedPointsEW = state.capturedCards.EW.reduce(
    (sum, c) => sum + getCardPoints(c, state.config),
    0,
  );
  const buriedKittyPoints = state.buriedCards.reduce(
    (sum, c) => sum + getCardPoints(c, state.config),
    0,
  );

  const capturedByTeam: Record<Team, number> = {
    NS: capturedPointsNS,
    EW: capturedPointsEW,
  };
  const kittyByTeam: Record<Team, number> = {
    NS: declaringTeam === 'NS' ? buriedKittyPoints : 0,
    EW: declaringTeam === 'EW' ? buriedKittyPoints : 0,
  };
  const lastTrickBonusByTeam: Record<Team, number> = {
    NS: lastTrickWinnerTeam === 'NS' ? state.config.lastTrickBonus : 0,
    EW: lastTrickWinnerTeam === 'EW' ? state.config.lastTrickBonus : 0,
  };

  const earnedByTeam: Record<Team, number> = {
    NS: capturedByTeam.NS + kittyByTeam.NS + lastTrickBonusByTeam.NS,
    EW: capturedByTeam.EW + kittyByTeam.EW + lastTrickBonusByTeam.EW,
  };

  const madeBid = earnedByTeam[declaringTeam] >= contract.bidAmount;

  const deltaByTeam: Record<Team, number> = {
    NS: 0,
    EW: 0,
  };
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
    lastTrickWinner,
    lastTrickWinnerTeam,
    buriedCards: state.buriedCards,
    breakdown: {
      NS: {
        capturedCardPoints: capturedByTeam.NS,
        buriedKittyPoints: kittyByTeam.NS,
        lastTrickBonus: lastTrickBonusByTeam.NS,
        totalEarned: earnedByTeam.NS,
        scoreDelta: deltaByTeam.NS,
        cumulativeScoreAfter: newScores.NS,
      },
      EW: {
        capturedCardPoints: capturedByTeam.EW,
        buriedKittyPoints: kittyByTeam.EW,
        lastTrickBonus: lastTrickBonusByTeam.EW,
        totalEarned: earnedByTeam.EW,
        scoreDelta: deltaByTeam.EW,
        cumulativeScoreAfter: newScores.EW,
      },
    },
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

  if (!nsReached && !ewReached) {
    return null;
  }
  if (nsReached && !ewReached) {
    return 'NS';
  }
  if (ewReached && !nsReached) {
    return 'EW';
  }

  // Both teams reached winningScore on the same hand: higher score wins; exact tie goes to declarers
  if (scores.NS > scores.EW) return 'NS';
  if (scores.EW > scores.NS) return 'EW';
  return declaringTeam;
}
