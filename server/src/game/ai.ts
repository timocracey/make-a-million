import { getCardMoneyValue } from './config.js';
import {
  determineTrickWinner,
  getEffectiveSuit,
  getLegalCards,
  getPartner,
  getValidBidBounds,
  isBear,
  isBull,
  isBullOrBear,
  isTiger,
  passBid,
  placeBid,
  playCard,
  resolveNestAndTrump,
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

export interface AiNestDecision {
  readonly buryCardIds: readonly [string, string, string];
  readonly trumpSuit: TrumpSuit;
}

function isSuited(card: Card): card is SuitedCard {
  return card.kind === 'suited';
}

function countBySuit(hand: readonly Card[]): Record<Suit, SuitedCard[]> {
  const grouped: Record<Suit, SuitedCard[]> = {
    red: [],
    yellow: [],
    black: [],
    green: [],
  };
  for (const card of hand) {
    if (isSuited(card)) {
      grouped[card.suit].push(card);
    }
  }
  for (const suit of SUITS) {
    grouped[suit].sort((a, b) => b.rankOrder - a.rankOrder);
  }
  return grouped;
}

function evaluateSuitTrumpStrength(
  suitCards: readonly SuitedCard[],
  hasTiger: boolean,
): number {
  let score = suitCards.length * 22 + (hasTiger ? 35 : 0);
  for (const card of suitCards) {
    if (card.rank === '40k') score += 30;
    else if (card.rank === '30k') score += 24;
    else if (card.rank === '15k') score += 18;
    else if (card.rank === '11') score += 12;
    else if (card.rank === '10k') score += 9;
  }
  return score;
}

/**
 * Estimates maximum comfortable bid (rounded down to $5,000 multiple)
 * for a 13-card hand in the 55-card ($400k base + Bull 2x) deck.
 */
export function estimateHandBidCap(state: GameState, seat: Seat): number {
  const hand = state.hands[seat];
  const hasTiger = hand.some(isTiger);
  const hasBull = hand.some(isBull);
  const hasBear = hand.some(isBear);
  const bySuit = countBySuit(hand);

  let bestSuit: Suit = 'red';
  let bestSuitScore = -1;
  for (const suit of SUITS) {
    const score = evaluateSuitTrumpStrength(bySuit[suit], hasTiger);
    if (score > bestSuitScore) {
      bestSuitScore = score;
      bestSuit = suit;
    }
  }

  let estimate = 115_000;
  if (hasTiger) estimate += 55_000;
  if (hasBull) estimate += 30_000;
  if (hasBear) estimate += 10_000;

  const trumpCards = bySuit[bestSuit];
  if (trumpCards.length >= 4) {
    estimate += (trumpCards.length - 3) * 20_000;
  }
  for (const card of trumpCards) {
    if (card.rank === '40k') estimate += 25_000;
    else if (card.rank === '30k') estimate += 20_000;
    else if (card.rank === '15k') estimate += 15_000;
    else if (card.rank === '11') estimate += 10_000;
    else if (card.rank === '10k') estimate += 5_000;
  }

  // Side-suit winners and short-suit voids/singletons
  for (const suit of SUITS) {
    if (suit === bestSuit) continue;
    const cards = bySuit[suit];
    if (cards.length === 0) estimate += 15_000;
    else if (cards.length === 1) estimate += 5_000;
    for (const card of cards) {
      if (card.rank === '40k') estimate += 15_000;
      else if (card.rank === '30k') estimate += 10_000;
    }
  }

  const multiple = state.config.bidMultiple;
  const rounded = Math.floor(estimate / multiple) * multiple;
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

  // Avoid pushing partner unnecessarily unless holding a huge hand
  if (partnerLeading && cap < bounds.min + 45_000) {
    return { type: 'pass' };
  }

  if (bounds.min <= cap) {
    return { type: 'bid', amount: bounds.min };
  }

  // Prevent endless redeals if all 4 bots keep passing
  if (
    state.redealCount >= 2 &&
    state.bidding.highestBid === null &&
    state.bidding.passedSeats.length === 3
  ) {
    return { type: 'bid', amount: bounds.min };
  }

  return { type: 'pass' };
}

/**
 * Chooses 3 cards to discard face-down into the Nest and names Trump color.
 * Strategy:
 * - Never bury Tiger, Bull, or Bear.
 * - Avoid burying Money cards unnecessarily (keep $40k/$30k/$15k winners & Bull targets).
 * - Prefer discarding low zero-value off-suit cards (1, 2, 3, 4, 7, 8, 9),
 *   especially to void a short side suit.
 */
export function chooseAiNestAndTrump(
  state: GameState,
  seat: Seat,
): AiNestDecision {
  const hand = state.hands[seat];
  const hasTiger = hand.some(isTiger);
  const bySuit = countBySuit(hand);

  let bestSuit: Suit = 'red';
  let bestSuitScore = -1;
  for (const suit of SUITS) {
    const score = evaluateSuitTrumpStrength(bySuit[suit], hasTiger);
    if (score > bestSuitScore) {
      bestSuitScore = score;
      bestSuit = suit;
    }
  }

  // Consider No Trump only with balanced distribution, strong $40k/$30k stoppers, and Tiger
  const maxSuitLen = Math.max(...SUITS.map((s) => bySuit[s].length));
  const stopperSuits = SUITS.filter((s) =>
    bySuit[s].some((c) => c.rank === '40k' || c.rank === '30k'),
  ).length;
  const trumpSuit: TrumpSuit =
    maxSuitLen <= 4 && stopperSuits >= 3 && hasTiger ? 'no_trump' : bestSuit;

  // Higher discardScore = better candidate to bury face-down in the Nest.
  // Official rule: Must discard non-Money ($0) cards first; only if holding < 3 non-Money
  // cards may remaining Nest slots be filled with Money cards.
  const scoreNonMoneyForBury = (card: Card): number => {
    if (isTiger(card)) return -2_000_000;
    if (isBull(card)) return -1_500_000;
    if (isBear(card)) return -1_200_000;

    const suited = card as SuitedCard;
    const isTrump = trumpSuit !== 'no_trump' && suited.suit === trumpSuit;
    const suitLen = bySuit[suited.suit].length;

    let discardScore = 0;
    if (isTrump) {
      discardScore -= 300_000 + suited.rankOrder * 8_000;
    } else {
      discardScore += 120_000 - suited.rankOrder * 4_000;
      if (trumpSuit !== 'no_trump') {
        if (suitLen === 1) discardScore += 45_000;
        else if (suitLen === 2) discardScore += 22_000;
        else if (suitLen === 3) discardScore += 10_000;
      }
    }
    return discardScore;
  };

  const scoreMoneyForForcedBury = (card: Card): number => {
    const suited = card as SuitedCard;
    const isTrump = trumpSuit !== 'no_trump' && suited.suit === trumpSuit;
    // If forced to bury a Money card, prefer lowest-rank non-trump Money ($5k/$10k)
    return (isTrump ? -200_000 : 0) - suited.moneyValue * 2 - suited.rankOrder * 1_000;
  };

  const nonMoneyCards = hand
    .filter((c) => getCardMoneyValue(c) === 0)
    .sort((a, b) => scoreNonMoneyForBury(b) - scoreNonMoneyForBury(a));

  const moneyCards = hand
    .filter((c) => getCardMoneyValue(c) > 0)
    .sort((a, b) => scoreMoneyForForcedBury(b) - scoreMoneyForForcedBury(a));

  const chosen: Card[] = nonMoneyCards.slice(0, 3);
  if (chosen.length < 3) {
    chosen.push(...moneyCards.slice(0, 3 - chosen.length));
  }

  const buryCardIds: [string, string, string] = [
    chosen[0].id,
    chosen[1].id,
    chosen[2].id,
  ];

  return { buryCardIds, trumpSuit };
}

function cardPowerRank(card: Card, trumpSuit: TrumpSuit): number {
  if (isTiger(card)) return 1_000_000;
  if (isBullOrBear(card)) return -1;
  const suited = card as SuitedCard;
  const trumpBonus =
    trumpSuit !== 'no_trump' && suited.suit === trumpSuit ? 500_000 : 0;
  return trumpBonus + suited.rankOrder;
}

function isSpecialAlreadyPlayed(
  state: GameState,
  predicate: (card: Card) => boolean,
): boolean {
  for (const trick of state.completedTricks) {
    if (trick.plays.some((p) => predicate(p.card))) return true;
  }
  if (state.currentTrick?.plays.some((p) => predicate(p.card))) return true;
  return false;
}

function isTigerAlreadyPlayed(state: GameState): boolean {
  return isSpecialAlreadyPlayed(state, isTiger);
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
  const partner = getPartner(seat);
  const nonBullBear = legalCards.filter((c) => !isBullOrBear(c));

  const hasEligibleInTrick = trick.plays.some((p) => !isBullOrBear(p.card));

  // Leading a trick (or establishing suit after a rare forced Bull/Bear lead)
  if (!hasEligibleInTrick) {
    const isDeclaring =
      state.contract!.declarer === seat || state.contract!.declarer === partner;

    // Lead side-suit $40k boss card early
    const sideBoss = nonBullBear.find(
      (c) =>
        isSuited(c) &&
        c.rank === '40k' &&
        (trumpSuit === 'no_trump' || c.suit !== trumpSuit),
    );
    if (sideBoss) return sideBoss;

    // If declaring with Tiger and still early, pull enemy trumps
    const tigerCard = nonBullBear.find(isTiger);
    if (isDeclaring && tigerCard && trick.trickNumber <= 4) {
      return tigerCard;
    }

    // Lead high suited trump if declaring
    if (isDeclaring && trumpSuit !== 'no_trump') {
      const highTrump = nonBullBear
        .filter((c) => isSuited(c) && c.suit === trumpSuit)
        .sort((a, b) => cardPowerRank(b, trumpSuit) - cardPowerRank(a, trumpSuit))[0];
      if (highTrump && isSuited(highTrump) && highTrump.rankOrder >= 11) {
        return highTrump;
      }
    }

    // Otherwise lead a low zero-value non-trump card
    const pool = nonBullBear.length > 0 ? nonBullBear : legalCards;
    return [...pool].sort((a, b) => {
      const aTrump =
        trumpSuit !== 'no_trump' && getEffectiveSuit(a, trumpSuit) === trumpSuit
          ? 1
          : 0;
      const bTrump =
        trumpSuit !== 'no_trump' && getEffectiveSuit(b, trumpSuit) === trumpSuit
          ? 1
          : 0;
      if (aTrump !== bTrump) return aTrump - bTrump;
      const moneyDiff = getCardMoneyValue(a) - getCardMoneyValue(b);
      if (moneyDiff !== 0) return moneyDiff;
      return cardPowerRank(a, trumpSuit) - cardPowerRank(b, trumpSuit);
    })[0];
  }

  // Following a trick with at least one eligible winner on the table
  const currentWinningPlay = determineTrickWinner(trick.plays, trumpSuit);
  const partnerIsWinning = currentWinningPlay.seat === partner;
  const isFourthSeat = trick.plays.length === 3;
  const tableMoney = trick.plays.reduce(
    (sum, p) => sum + getCardMoneyValue(p.card),
    0,
  );
  const bullIdx = trick.plays.findIndex((p) => isBull(p.card));
  const bearIdx = trick.plays.findIndex((p) => isBear(p.card));
  const bearCurrentlyActive = bearIdx !== -1 && bearIdx > bullIdx;
  const bullCurrentlyActive = bullIdx !== -1 && bullIdx > bearIdx;
  const bullInLegal = legalCards.find(isBull);
  const bearInLegal = legalCards.find(isBear);
  const bearStillOut =
    !isSpecialAlreadyPlayed(state, isBear) && !state.hands[seat].some(isBear);

  const tigerSafe =
    isTigerAlreadyPlayed(state) || state.hands[seat].some(isTiger);

  const partnerLikelySafe =
    partnerIsWinning &&
    (isFourthSeat ||
      isTiger(currentWinningPlay.card) ||
      (isSuited(currentWinningPlay.card) &&
        trumpSuit !== 'no_trump' &&
        currentWinningPlay.card.suit === trumpSuit &&
        currentWinningPlay.card.rank === '40k' &&
        tigerSafe));

  // Case 1: Partner is safely winning this trick!
  if (partnerLikelySafe) {
    // Bull & Bear Order-Matters Rule:
    // - If Bear is ALREADY active on this trick, playing Bull AFTER Bear overrides Bear
    //   and flips $0 -> 2x Money!
    // - If no Bear is on the table, prefer playing Bull in 4th seat (or when Bear is already gone)
    //   so an opponent acting after us can't counter Bull with Bear.
    if (
      bullInLegal &&
      ((bearCurrentlyActive && tableMoney >= 15_000) ||
        (!bearCurrentlyActive &&
          (isFourthSeat || !bearStillOut) &&
          (tableMoney >= 25_000 ||
            (tableMoney >= 15_000 && trick.trickNumber >= 8))) ||
        (!bearCurrentlyActive && tableMoney >= 45_000))
    ) {
      return bullInLegal;
    }

    // Feed Money cards to partner (never play Bear onto partner's Money trick!)
    const safeFeeds = legalCards.filter(
      (c) => !isTiger(c) && !isBull(c) && !isBear(c),
    );
    if (safeFeeds.length > 0) {
      if (bearCurrentlyActive) {
        // Bear is currently wiping this trick to $0 -> don't feed Money cards here!
        return [...safeFeeds].sort((a, b) => {
          const moneyDiff = getCardMoneyValue(a) - getCardMoneyValue(b);
          if (moneyDiff !== 0) return moneyDiff;
          return cardPowerRank(a, trumpSuit) - cardPowerRank(b, trumpSuit);
        })[0];
      }
      return [...safeFeeds].sort((a, b) => {
        const moneyDiff = getCardMoneyValue(b) - getCardMoneyValue(a);
        if (moneyDiff !== 0) return moneyDiff;
        return cardPowerRank(a, trumpSuit) - cardPowerRank(b, trumpSuit);
      })[0];
    }
  }

  // Case 2: Opponents are currently winning (or partner's lead isn't safe yet)
  const winningCards = nonBullBear.filter(
    (card) =>
      determineTrickWinner([...trick.plays, { seat, card }], trumpSuit).seat ===
      seat,
  );

  if (!partnerIsWinning) {
    // Bull & Bear Order-Matters Rule:
    // Playing Bear AFTER an active Bull overrides Bull and wipes 2x -> $0!
    // Also dump Bear onto big un-winnable opponent Money tricks (prefer 4th seat or when Bull is already played).
    const cheapNonTigerWin = winningCards.find((c) => !isTiger(c));
    if (
      bearInLegal &&
      !bearCurrentlyActive &&
      ((bullCurrentlyActive && tableMoney >= 10_000) ||
        (!cheapNonTigerWin && tableMoney >= 25_000) ||
        (winningCards.length === 0 && tableMoney >= 15_000))
    ) {
      return bearInLegal;
    }

    // Try to win the trick if valuable or cheap
    if (winningCards.length > 0 && !bearCurrentlyActive) {
      const sortedWinners = [...winningCards].sort(
        (a, b) => cardPowerRank(a, trumpSuit) - cardPowerRank(b, trumpSuit),
      );
      const cheapestWin = sortedWinners[0];

      const worthSpendingTiger =
        tableMoney >= 25_000 ||
        (bullCurrentlyActive && tableMoney >= 10_000) ||
        trick.trickNumber >= 10;

      if (!isTiger(cheapestWin) || worthSpendingTiger) {
        // In 4th seat, among non-Tiger winners, prefer one carrying high Money (e.g. $40k/$30k)
        if (isFourthSeat) {
          const nonTigerWinners = sortedWinners.filter((c) => !isTiger(c));
          if (nonTigerWinners.length > 0) {
            return [...nonTigerWinners].sort((a, b) => {
              const moneyDiff = getCardMoneyValue(b) - getCardMoneyValue(a);
              if (moneyDiff !== 0) return moneyDiff;
              return cardPowerRank(a, trumpSuit) - cardPowerRank(b, trumpSuit);
            })[0];
          }
        }
        return cheapestWin;
      }
    }
  }

  // Case 3: Duck / slough — avoid giving opponents Money cards or wasting Tiger/Bull/Bear
  const sloughPool = nonBullBear.filter((c) => !isTiger(c));
  const fallbackPool =
    sloughPool.length > 0
      ? sloughPool
      : nonBullBear.length > 0
        ? nonBullBear
        : legalCards;

  return [...fallbackPool].sort((a, b) => {
    const moneyDiff = getCardMoneyValue(a) - getCardMoneyValue(b);
    if (moneyDiff !== 0) return moneyDiff;
    return cardPowerRank(a, trumpSuit) - cardPowerRank(b, trumpSuit);
  })[0];
}

/**
 * Executes a single legal AI turn for the active seat.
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
    case 'nest_and_trump': {
      const decision = chooseAiNestAndTrump(state, seat);
      return resolveNestAndTrump(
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
      throw new Error(`AI cannot act during phase "${state.phase}".`);
  }
}
