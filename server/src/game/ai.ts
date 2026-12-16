import { getCardPoints } from './config.js';
import {
  determineTrickWinner,
  getEffectiveSuit,
  getLegalCards,
  getPartner,
  getValidBidBounds,
  passBid,
  placeBid,
  playCard,
  resolveKittyAndTrump,
} from './engine.js';
import {
  Card,
  GameState,
  Rng,
  SUITS,
  Seat,
  Suit,
  SuitedCard,
  TrumpSuit,
} from './types.js';

export type AiBidDecision =
  | { readonly type: 'bid'; readonly amount: number }
  | { readonly type: 'pass' };

export interface AiKittyDecision {
  readonly buryCardIds: readonly [string, string];
  readonly trumpSuit: TrumpSuit;
}

function isSuited(card: Card): card is SuitedCard {
  return card.kind === 'suited';
}

function countBySuit(hand: readonly Card[]): Record<Suit, SuitedCard[]> {
  const grouped: Record<Suit, SuitedCard[]> = {
    diamonds: [],
    spades: [],
    hearts: [],
    clubs: [],
  };
  for (const card of hand) {
    if (isSuited(card)) {
      grouped[card.suit].push(card);
    }
  }
  for (const suit of SUITS) {
    grouped[suit].sort((a, b) => b.denomination - a.denomination);
  }
  return grouped;
}

function evaluateSuitTrumpStrength(
  suitCards: readonly SuitedCard[],
  bullCount: number,
): number {
  let score = suitCards.length * 22 + bullCount * 35;
  for (const card of suitCards) {
    if (card.denomination === 120_000) score += 28;
    else if (card.denomination === 110_000) score += 22;
    else if (card.denomination === 100_000) score += 18;
    else if (card.denomination === 90_000) score += 12;
    else if (card.denomination === 80_000) score += 7;
  }
  return score;
}

/**
 * Estimates the maximum bid (in dollars, rounded down to $10k increment)
 * that a bot feels comfortable declaring with its current 12-card hand.
 */
export function estimateHandBidCap(state: GameState, seat: Seat): number {
  const hand = state.hands[seat];
  const bulls = hand.filter((c) => c.kind === 'bull').length;
  const bySuit = countBySuit(hand);

  let bestSuit: Suit = 'spades';
  let bestSuitScore = -1;
  for (const suit of SUITS) {
    const score = evaluateSuitTrumpStrength(bySuit[suit], bulls);
    if (score > bestSuitScore) {
      bestSuitScore = score;
      bestSuit = suit;
    }
  }

  let estimate = 470_000;
  estimate += bulls * 85_000;

  const trumpCards = bySuit[bestSuit];
  if (trumpCards.length >= 4) {
    estimate += (trumpCards.length - 3) * 35_000;
  }
  for (const card of trumpCards) {
    if (card.denomination === 120_000) estimate += 45_000;
    else if (card.denomination === 110_000) estimate += 35_000;
    else if (card.denomination === 100_000) estimate += 25_000;
    else if (card.denomination === 90_000) estimate += 15_000;
  }

  // Side-suit high-card winners and voids/singletons
  for (const suit of SUITS) {
    if (suit === bestSuit) continue;
    const cards = bySuit[suit];
    if (cards.length === 0) estimate += 25_000;
    else if (cards.length === 1) estimate += 10_000;
    for (const card of cards) {
      if (card.denomination === 120_000) estimate += 25_000;
      else if (card.denomination === 110_000) estimate += 15_000;
    }
  }

  const increment = state.config.bidIncrement;
  const rounded = Math.floor(estimate / increment) * increment;
  return Math.min(state.config.maxBid, Math.max(0, rounded));
}

export function chooseAiBidAction(
  state: GameState,
  seat: Seat,
): AiBidDecision {
  const bounds = getValidBidBounds(state);
  if (!bounds) {
    return { type: 'pass' };
  }

  const partner = getPartner(seat);
  const partnerLeading = state.bidding.highestBidder === partner;
  const cap = estimateHandBidCap(state, seat);

  // Avoid pointlessly outbidding partner unless we have a monster hand
  if (partnerLeading && cap < bounds.min + 80_000) {
    return { type: 'pass' };
  }

  if (bounds.min <= cap) {
    return { type: 'bid', amount: bounds.min };
  }

  // Prevent excessive consecutive all-pass redeals when all 4 players are bots
  if (
    state.redealCount >= 2 &&
    state.bidding.highestBid === null &&
    state.bidding.passedSeats.length === 3
  ) {
    return { type: 'bid', amount: bounds.min };
  }

  return { type: 'pass' };
}

export function chooseAiKittyAndTrump(
  state: GameState,
  seat: Seat,
): AiKittyDecision {
  const hand = state.hands[seat];
  const bulls = hand.filter((c) => c.kind === 'bull').length;
  const bySuit = countBySuit(hand);

  let bestSuit: Suit = 'spades';
  let bestSuitScore = -1;
  for (const suit of SUITS) {
    const score = evaluateSuitTrumpStrength(bySuit[suit], bulls);
    if (score > bestSuitScore) {
      bestSuitScore = score;
      bestSuit = suit;
    }
  }

  // Consider No Trump if hand is balanced with high stoppers across suits
  const maxSuitLen = Math.max(...SUITS.map((s) => bySuit[s].length));
  const stopperSuits = SUITS.filter((s) =>
    bySuit[s].some((c) => c.denomination >= 110_000),
  ).length;
  const trumpSuit: TrumpSuit =
    maxSuitLen <= 4 && stopperSuits >= 3 && bulls >= 1 ? 'no_trump' : bestSuit;

  // Score every card by how desirable it is to bury in the kitty:
  // Higher bury score = better to bury (safe guaranteed points for declaring team,
  // while keeping Bulls, high trumps, and $120k boss cards in hand).
  const scoredForBury = hand.map((card) => {
    const points = getCardPoints(card, state.config);
    if (card.kind === 'bull') {
      // Never bury a Bull unless literally forced
      return { card, buryScore: -1_000_000 };
    }

    const isTrump = trumpSuit !== 'no_trump' && card.suit === trumpSuit;
    const suitLen = bySuit[card.suit].length;
    let buryScore = points * 2;

    if (isTrump) {
      buryScore -= 180_000;
      if (card.denomination >= 90_000) {
        buryScore -= 120_000;
      }
    } else {
      // Protect $120k boss cards so we can win tricks with them
      if (card.denomination === 120_000) {
        buryScore -= 90_000;
      } else if (card.denomination === 110_000) {
        buryScore -= 40_000;
      }

      // Bonus for shortening/voiding a side suit when playing with trump
      if (trumpSuit !== 'no_trump') {
        if (suitLen === 1) buryScore += 35_000;
        else if (suitLen === 2) buryScore += 18_000;
      }

      // Prefer discarding lower non-point cards over medium-high non-point cards
      if (points === 0) {
        buryScore -= card.denomination * 0.25;
      }
    }

    return { card, buryScore };
  });

  scoredForBury.sort((a, b) => b.buryScore - a.buryScore);
  const buryCardIds: [string, string] = [
    scoredForBury[0].card.id,
    scoredForBury[1].card.id,
  ];

  return { buryCardIds, trumpSuit };
}

function cardPowerRank(card: Card, trumpSuit: TrumpSuit): number {
  if (card.kind === 'bull') {
    return 1_000_000 + card.bullIndex;
  }
  const trumpBonus =
    trumpSuit !== 'no_trump' && card.suit === trumpSuit ? 500_000 : 0;
  return trumpBonus + card.denomination;
}

function countRemainingUnplayedBulls(state: GameState, seat: Seat): number {
  const playedBullIds = new Set<string>();
  for (const trick of state.completedTricks) {
    for (const p of trick.plays) {
      if (p.card.kind === 'bull') playedBullIds.add(p.card.id);
    }
  }
  if (state.currentTrick) {
    for (const p of state.currentTrick.plays) {
      if (p.card.kind === 'bull') playedBullIds.add(p.card.id);
    }
  }
  const ownBulls = state.hands[seat].filter((c) => c.kind === 'bull').length;
  return Math.max(0, 2 - playedBullIds.size - ownBulls);
}

export function chooseAiCard(state: GameState, seat: Seat): Card {
  const legalCards = getLegalCards(state, seat);
  if (legalCards.length === 0) {
    throw new Error(`No legal cards available for AI seat "${seat}".`);
  }
  if (legalCards.length === 1) {
    return legalCards[0];
  }

  const trick = state.currentTrick!;
  const trumpSuit = state.contract!.trumpSuit!;
  const isLastTrick = trick.trickNumber === state.config.tricksPerHand;
  const partner = getPartner(seat);

  // Leading a trick
  if (trick.plays.length === 0) {
    const otherBullsOut = countRemainingUnplayedBulls(state, seat);
    const nonBulls = legalCards.filter((c) => c.kind !== 'bull');

    // If holding a Bull and no other unplayed Bull is out, it's a guaranteed trick winner
    const ownBull = legalCards.find((c) => c.kind === 'bull');
    if (ownBull && otherBullsOut === 0 && (isLastTrick || trick.trickNumber >= 9)) {
      return ownBull;
    }

    // Prefer leading a boss $120k suited card (non-trump first, then trump)
    const nonTrumpBoss = nonBulls.find(
      (c) =>
        isSuited(c) &&
        c.denomination === 120_000 &&
        (trumpSuit === 'no_trump' || c.suit !== trumpSuit),
    );
    if (nonTrumpBoss) {
      return nonTrumpBoss;
    }

    // If declarer team, pull trumps with high suited trumps early
    const isDeclaring = state.contract!.declarer === seat || state.contract!.declarer === partner;
    if (isDeclaring && trumpSuit !== 'no_trump') {
      const suitedTrumps = nonBulls
        .filter((c) => isSuited(c) && c.suit === trumpSuit)
        .sort((a, b) =>
          isSuited(a) && isSuited(b) ? b.denomination - a.denomination : 0,
        );
      if (suitedTrumps.length > 0 && isSuited(suitedTrumps[0]) && suitedTrumps[0].denomination >= 100_000) {
        return suitedTrumps[0];
      }
    }

    // Otherwise lead a low-point card from a non-trump suit (preferring lowest points, then lowest rank)
    const candidates = nonBulls.length > 0 ? nonBulls : legalCards;
    return [...candidates].sort((a, b) => {
      const aTrump = trumpSuit !== 'no_trump' && getEffectiveSuit(a, trumpSuit) === trumpSuit ? 1 : 0;
      const bTrump = trumpSuit !== 'no_trump' && getEffectiveSuit(b, trumpSuit) === trumpSuit ? 1 : 0;
      if (aTrump !== bTrump) return aTrump - bTrump;
      const ptsDiff = getCardPoints(a, state.config) - getCardPoints(b, state.config);
      if (ptsDiff !== 0) return ptsDiff;
      return cardPowerRank(a, trumpSuit) - cardPowerRank(b, trumpSuit);
    })[0];
  }

  // Following in a trick
  const currentWinningPlay = determineTrickWinner(trick.plays, trumpSuit);
  const partnerIsWinning = currentWinningPlay.seat === partner;
  const isFourthSeat = trick.plays.length === 3;
  const tablePoints = trick.plays.reduce(
    (sum, p) => sum + getCardPoints(p.card, state.config),
    0,
  );
  const trickValue = tablePoints + (isLastTrick ? state.config.lastTrickBonus : 0);

  // If partner is safely winning (4th seat, or partner played a Bull with no rival Bull out, or $120k trump)
  const partnerLikelySafe =
    partnerIsWinning &&
    (isFourthSeat ||
      (currentWinningPlay.card.kind === 'bull' &&
        countRemainingUnplayedBulls(state, seat) === 0) ||
      (isSuited(currentWinningPlay.card) &&
        trumpSuit !== 'no_trump' &&
        currentWinningPlay.card.suit === trumpSuit &&
        currentWinningPlay.card.denomination === 120_000));

  if (partnerLikelySafe) {
    // Feed the highest-point non-Bull card without wasting a high trump unnecessarily
    const feedable = legalCards.filter((c) => c.kind !== 'bull');
    const pool = feedable.length > 0 ? feedable : legalCards;
    return [...pool].sort((a, b) => {
      const ptsDiff = getCardPoints(b, state.config) - getCardPoints(a, state.config);
      if (ptsDiff !== 0) return ptsDiff;
      return cardPowerRank(a, trumpSuit) - cardPowerRank(b, trumpSuit);
    })[0];
  }

  // Determine which legal cards would take the lead right now
  const winningCards = legalCards.filter(
    (card) =>
      determineTrickWinner([...trick.plays, { seat, card }], trumpSuit).seat ===
      seat,
  );

  // Decide whether to win the trick
  if (winningCards.length > 0 && !partnerIsWinning) {
    // Sort winning cards from cheapest power to highest power
    const sortedWinners = [...winningCards].sort(
      (a, b) => cardPowerRank(a, trumpSuit) - cardPowerRank(b, trumpSuit),
    );
    const cheapestWin = sortedWinners[0];

    // If a non-Bull can win, or if the trick has meaningful points (or is the last trick, or opponent played a Bull we can counter with 2nd Bull!)
    const opponentPlayedBull = trick.plays.some(
      (p) => p.card.kind === 'bull' && p.seat !== partner,
    );
    const worthWinning =
      cheapestWin.kind !== 'bull' ||
      trickValue >= 40_000 ||
      isLastTrick ||
      opponentPlayedBull ||
      isFourthSeat;

    if (worthWinning) {
      // In 4th seat, if multiple non-Bull winners exist, prefer one that carries points (like winning with $100k!)
      if (isFourthSeat) {
        const nonBullWinners = sortedWinners.filter((c) => c.kind !== 'bull');
        if (nonBullWinners.length > 0) {
          return [...nonBullWinners].sort((a, b) => {
            const ptsDiff = getCardPoints(b, state.config) - getCardPoints(a, state.config);
            if (ptsDiff !== 0) return ptsDiff;
            return cardPowerRank(a, trumpSuit) - cardPowerRank(b, trumpSuit);
          })[0];
        }
      }
      return cheapestWin;
    }
  }

  // Cannot win (or choosing to duck): slough lowest-point, weakest card
  return [...legalCards].sort((a, b) => {
    const ptsDiff = getCardPoints(a, state.config) - getCardPoints(b, state.config);
    if (ptsDiff !== 0) return ptsDiff;
    return cardPowerRank(a, trumpSuit) - cardPowerRank(b, trumpSuit);
  })[0];
}

/**
 * Executes a single legal AI turn for the current active seat.
 */
export function applyAiTurn(
  state: GameState,
  seat: Seat,
  rng: Rng = Math.random,
): GameState {
  if (state.currentTurn !== seat) {
    throw new Error(
      `applyAiTurn called for "${seat}", but currentTurn is "${state.currentTurn}".`,
    );
  }

  switch (state.phase) {
    case 'bidding': {
      const decision = chooseAiBidAction(state, seat);
      return decision.type === 'bid'
        ? placeBid(state, seat, decision.amount)
        : passBid(state, seat, rng);
    }
    case 'kitty_and_trump': {
      const decision = chooseAiKittyAndTrump(state, seat);
      return resolveKittyAndTrump(
        state,
        seat,
        decision.buryCardIds,
        decision.trumpSuit,
      );
    }
    case 'playing': {
      const card = chooseAiCard(state, seat);
      return playCard(state, seat, card.id);
    }
    default:
      throw new Error(
        `AI cannot act during phase "${state.phase}".`,
      );
  }
}
