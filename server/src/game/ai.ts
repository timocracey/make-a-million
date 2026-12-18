import { getCardMoneyValue, RANK_SPECS } from './config.js';
import {
  determineTrickWinner,
  getEffectiveSuit,
  getLegalCards,
  getNextSeat,
  getPartner,
  getTeam,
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
  ActiveTrick,
  Card,
  GameState,
  Rng,
  SEATS,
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
 * for a 13-card hand in the 55-card ($400k base + Bull 2x / Bear $0) deck.
 *
 * Uses conservative Make a Million heuristics:
 * - Discounts expected trick winnings for every missing $40,000 card (ceiling risk),
 *   with extra caution when holding <= 1 $40,000 without Tiger/Bull.
 * - Treats Bear as non-offensive (cancels tricks to $0 and cannot be buried).
 * - Gives Bull a moderate, conditional bonus (vulnerable to a later opponent Bear).
 * - Applies an 80% safety margin to conservative expected trick value.
 * - Gates high bids ($250k+ / $275k+) behind real trump length, top honors/specials,
 *   and a solid Money base already in hand.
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

  const handMoney = hand.reduce((sum, card) => sum + getCardMoneyValue(card), 0);
  let count40k = 0;
  let count30k = 0;
  for (const card of hand) {
    if (isSuited(card)) {
      if (card.rank === '40k') count40k++;
      else if (card.rank === '30k') count30k++;
    }
  }

  const trumpCards = bySuit[bestSuit];
  const effectiveTrumpCount = trumpCards.length + (hasTiger ? 1 : 0);
  const hasTrump40 = trumpCards.some((c) => c.rank === '40k');
  const suitedTrumpTopHonors = trumpCards.filter(
    (c) =>
      c.rank === '40k' ||
      c.rank === '30k' ||
      c.rank === '15k' ||
      c.rank === '11',
  ).length;

  // 1. Baseline expected capture for declaring partnership (partner + 3-card Widow)
  //    plus half of own Money base (raw Money still requires trick control to keep).
  let conservativeExpected = 160_000 + handMoney * 0.5;

  // 2. Trump length & honor control in best suit (with extra willingness for 4+ trumps)
  if (trumpCards.length >= 4) {
    conservativeExpected += 10_000 + (trumpCards.length - 3) * 20_000;
  } else {
    conservativeExpected -= (3 - trumpCards.length) * 18_000;
  }

  for (const card of trumpCards) {
    if (card.rank === '40k') conservativeExpected += 20_000;
    else if (card.rank === '30k') {
      conservativeExpected += hasTrump40 || hasTiger ? 15_000 : 11_000;
    } else if (card.rank === '15k') conservativeExpected += 10_000;
    else if (card.rank === '11') conservativeExpected += 8_000;
    else if (card.rank === '10k') conservativeExpected += 4_000;
  }

  // 3. Special cards
  if (hasTiger) {
    conservativeExpected += 46_000;
  }
  if (hasBull) {
    // Moderate, conditional Bull bonus: requires trump control to land a big trick,
    // and opponents can override Bull with a later-played Bear unless we hold Bear.
    let bullBonus = effectiveTrumpCount >= 5 ? 18_000 : 12_000;
    if (hasTiger) bullBonus += 6_000;
    if (hasBear) bullBonus += 6_000;
    conservativeExpected += bullBonus;
  }
  // Bear cancels tricks to $0 (hurts offensive scoring and cannot be buried in the Widow).
  // Do NOT boost bids for Bear; apply a small offensive drag when held without Bull.
  if (hasBear && !hasBull) {
    conservativeExpected -= 5_000;
  }

  // 4. Side-suit bosses, short-suit voids/singletons, and Widow upside
  let shortSideSuits = 0;
  for (const suit of SUITS) {
    if (suit === bestSuit) continue;
    const cards = bySuit[suit];
    const hasSuit40 = cards.some((c) => c.rank === '40k');
    if (cards.length === 0) {
      shortSideSuits++;
      conservativeExpected += effectiveTrumpCount >= 4 ? 12_000 : 4_000;
    } else if (cards.length === 1) {
      shortSideSuits++;
      conservativeExpected += effectiveTrumpCount >= 4 ? 5_000 : 0;
    } else if (cards.length === 2) {
      shortSideSuits++;
    }
    for (const card of cards) {
      if (card.rank === '40k') conservativeExpected += 14_000;
      else if (card.rank === '30k') {
        // Naked side $30k without its $40k boss is vulnerable to being captured
        conservativeExpected += hasSuit40 ? 8_000 : 3_000;
      }
    }
  }

  // Modest Widow upside when our hand can actually leverage the 3-card draw
  // (e.g., voiding a short side suit or adding trumps/Money to an existing 4+ trump base)
  if (
    effectiveTrumpCount >= 4 &&
    (shortSideSuits >= 1 || suitedTrumpTopHonors >= 2 || hasTiger)
  ) {
    conservativeExpected += 8_000;
  }

  // 5. Missing high-card / ceiling risk discount:
  //    Every missing $40,000 card may sit with opponents (protected or trumped).
  const missing40k = 4 - count40k;
  conservativeExpected -= missing40k * 12_000;
  if (count40k === 0 && !hasTiger && !hasBull) {
    conservativeExpected -= 14_000;
  } else if (count40k <= 1 && !hasTiger && !hasBull) {
    conservativeExpected -= 8_000;
  }
  if (count30k === 0 && count40k <= 1 && !hasTiger) {
    conservativeExpected -= 8_000;
  }

  // 6. Balanced safety margin (88% of conservative estimated value)
  let safeCap = conservativeExpected * 0.88;

  // 6b. Competitive bidding floor ($210k-$215k) on playable hands:
  //     Prevents bots from folding timidly at $175k-$200k when holding a reasonable
  //     trump/Money/special base, while genuinely weak/trash hands still fold below $210k.
  const hasPlayableTrumpBase =
    trumpCards.length >= 4 || (trumpCards.length >= 3 && hasTiger);
  const isPlayableCompetitiveHand =
    hasPlayableTrumpBase &&
    ((handMoney >= 85_000 &&
      (count40k >= 1 || suitedTrumpTopHonors >= 2 || hasTiger || hasBull)) ||
      (handMoney >= 60_000 &&
        (hasTiger ||
          hasBull ||
          (trumpCards.length >= 5 && suitedTrumpTopHonors >= 1))));

  if (isPlayableCompetitiveHand) {
    const competitiveFloor =
      trumpCards.length >= 5 ||
      (hasTiger && handMoney >= 75_000) ||
      (count40k >= 2 && trumpCards.length >= 4)
        ? 215_000
        : 210_000;
    safeCap = Math.max(safeCap, competitiveFloor);
  }

  // 7. Control gates for high bids ($250,000+ and $275,000+)
  const hasHighBidTrumpControl =
    trumpCards.length >= 5 ||
    (trumpCards.length >= 4 && hasTiger && suitedTrumpTopHonors >= 1);
  const hasKeySpecial = hasTiger || hasBull;
  const hasHighBidMoneyBase =
    handMoney >= 100_000 &&
    (count40k >= 2 || (count40k >= 1 && hasTiger && hasBull));

  if (count40k === 0 && !hasTiger) {
    safeCap = Math.min(safeCap, 215_000);
  } else if (count40k <= 1 && !hasTiger && !hasBull) {
    safeCap = Math.min(safeCap, 225_000);
  } else if (count40k <= 1 && !(hasTiger && hasBull)) {
    safeCap = Math.min(safeCap, 245_000);
  }

  if (!(hasHighBidTrumpControl && hasKeySpecial && hasHighBidMoneyBase)) {
    safeCap = Math.min(safeCap, 245_000);
  }

  const hasVeryHighBidControl =
    hasHighBidTrumpControl &&
    count40k >= 2 &&
    handMoney >= 120_000 &&
    (hasTiger || (hasBull && trumpCards.length >= 6 && hasTrump40));

  if (!hasVeryHighBidControl) {
    safeCap = Math.min(safeCap, 265_000);
  }

  const multiple = state.config.bidMultiple;
  const rounded = Math.floor(safeCap / multiple) * multiple;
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
  const highestBidder = state.bidding.highestBidder;
  const highestBid = state.bidding.highestBid;
  const partnerLeading = highestBidder === partner;
  const opponentLeading = highestBidder !== null && !partnerLeading;

  let cap = estimateHandBidCap(state, seat);

  // If an opponent has already bid high ($220k+), that signals opponents hold
  // missing high cards / Tiger — apply extra caution when we lack Tiger and 2+ $40k cards.
  const hand = state.hands[seat];
  const hasTiger = hand.some(isTiger);
  const count40k = hand.filter((c) => isSuited(c) && c.rank === '40k').length;
  if (
    opponentLeading &&
    highestBid !== null &&
    highestBid >= 220_000 &&
    !hasTiger &&
    count40k <= 1
  ) {
    cap = Math.max(0, cap - 10_000);
  }

  // Avoid pushing partner unnecessarily unless holding a clearly stronger hand
  if (partnerLeading && cap < bounds.min + 35_000) {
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

  // Always declare one of the 4 color suits (Red, Yellow, Black, or Green) as Trump
  const trumpSuit: TrumpSuit = bestSuit;

  // Official rules:
  // 1. Never discard Bear, Bull, or Tiger into the Widow.
  // 2. Must discard suited non-Money ($0) numbered cards first; only if holding < 3
  //    suited non-Money cards may remaining Widow slots be filled with Money cards.
  const scoreNonMoneyForBury = (card: SuitedCard): number => {
    const isTrump = card.suit === trumpSuit;
    const suitLen = bySuit[card.suit].length;

    let discardScore = 0;
    if (isTrump) {
      discardScore -= 300_000 + card.rankOrder * 8_000;
    } else {
      discardScore += 120_000 - card.rankOrder * 4_000;
      if (suitLen === 1) discardScore += 45_000;
      else if (suitLen === 2) discardScore += 22_000;
      else if (suitLen === 3) discardScore += 10_000;
    }
    return discardScore;
  };

  const scoreMoneyForForcedBury = (card: SuitedCard): number => {
    const isTrump = card.suit === trumpSuit;
    // If forced to bury a Money card, prefer lowest-rank non-trump Money ($5k/$10k)
    return (isTrump ? -200_000 : 0) - card.moneyValue * 2 - card.rankOrder * 1_000;
  };

  const nonMoneyCards = hand
    .filter((c): c is SuitedCard => isSuited(c) && getCardMoneyValue(c) === 0)
    .sort((a, b) => scoreNonMoneyForBury(b) - scoreNonMoneyForBury(a));

  const moneyCards = hand
    .filter((c): c is SuitedCard => isSuited(c) && getCardMoneyValue(c) > 0)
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
  const trumpBonus = suited.suit === trumpSuit ? 500_000 : 0;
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

/**
 * Infers which color suits each player is known to be void in, using only
 * public played-trick history (prior completed tricks + earlier plays in the
 * current trick). Whenever a player fails to follow the established led suit
 * (e.g., playing another color, trump, Tiger, Bull, or Bear), they are marked
 * void in that led suit.
 */
export function inferKnownVoids(state: GameState): Record<Seat, Set<Suit>> {
  const voids: Record<Seat, Set<Suit>> = {
    north: new Set<Suit>(),
    east: new Set<Suit>(),
    south: new Set<Suit>(),
    west: new Set<Suit>(),
  };

  const trumpSuit = state.contract?.trumpSuit;
  if (!trumpSuit) return voids;

  const tricksToInspect: ReadonlyArray<{ readonly plays: ActiveTrick['plays'] }> =
    state.currentTrick
      ? [...state.completedTricks, state.currentTrick]
      : state.completedTricks;

  for (const trick of tricksToInspect) {
    const firstSuitIndex = trick.plays.findIndex(
      (p) => getEffectiveSuit(p.card, trumpSuit) !== null,
    );
    if (firstSuitIndex === -1) continue;

    const ledSuit = getEffectiveSuit(
      trick.plays[firstSuitIndex].card,
      trumpSuit,
    )!;

    for (let i = firstSuitIndex + 1; i < trick.plays.length; i++) {
      const play = trick.plays[i];
      const playedSuit = getEffectiveSuit(play.card, trumpSuit);
      if (playedSuit !== ledSuit) {
        voids[play.seat].add(ledSuit);
      }
    }
  }

  return voids;
}

/**
 * Counts how many trump cards (13 suited trumps + Tiger = 14 total) remain
 * unaccounted for outside the played tricks and `seat`'s own hand.
 */
export function countUnplayedTrumpsOutsideHand(
  state: GameState,
  seat: Seat,
): number {
  const trumpSuit = state.contract?.trumpSuit;
  if (!trumpSuit) return 0;

  let playedTrumps = 0;
  for (const trick of state.completedTricks) {
    for (const p of trick.plays) {
      if (getEffectiveSuit(p.card, trumpSuit) === trumpSuit) playedTrumps++;
    }
  }
  if (state.currentTrick) {
    for (const p of state.currentTrick.plays) {
      if (getEffectiveSuit(p.card, trumpSuit) === trumpSuit) playedTrumps++;
    }
  }

  const ownTrumps = state.hands[seat].filter(
    (c) => getEffectiveSuit(c, trumpSuit) === trumpSuit,
  ).length;

  return Math.max(0, 14 - playedTrumps - ownTrumps);
}

/**
 * Returns the opponent seats who will act strictly AFTER `seat` in `trick`.
 */
function getLaterOpponentsInTrick(trick: ActiveTrick, seat: Seat): Seat[] {
  const myTeam = getTeam(seat);
  const remainingCount = SEATS.length - trick.plays.length - 1;
  const laterOpponents: Seat[] = [];
  let cursor = seat;
  for (let i = 0; i < remainingCount; i++) {
    cursor = getNextSeat(cursor);
    if (getTeam(cursor) !== myTeam) {
      laterOpponents.push(cursor);
    }
  }
  return laterOpponents;
}

function getAllOpponents(seat: Seat): Seat[] {
  const myTeam = getTeam(seat);
  return SEATS.filter((s) => getTeam(s) !== myTeam);
}

function opponentsMayHoldTrump(
  state: GameState,
  seat: Seat,
  voids: Record<Seat, Set<Suit>>,
): boolean {
  const trumpSuit = state.contract?.trumpSuit;
  if (!trumpSuit) return false;
  if (countUnplayedTrumpsOutsideHand(state, seat) === 0) return false;
  return getAllOpponents(seat).some((opp) => !voids[opp].has(trumpSuit));
}

/**
 * Returns true if at least one opponent acting later in the current trick is
 * known to be void in `suit` (a non-trump color) AND could still hold trump
 * to ruff it.
 */
export function canLaterOpponentTrumpSuit(
  state: GameState,
  seat: Seat,
  suit: Suit,
  voids: Record<Seat, Set<Suit>>,
): boolean {
  const trumpSuit = state.contract?.trumpSuit;
  const trick = state.currentTrick;
  if (!trumpSuit || !trick || suit === trumpSuit) return false;
  if (countUnplayedTrumpsOutsideHand(state, seat) === 0) return false;

  const laterOpps = getLaterOpponentsInTrick(trick, seat);
  return laterOpps.some(
    (opp) => voids[opp].has(suit) && !voids[opp].has(trumpSuit),
  );
}

function isHighMoneyCard(card: Card): boolean {
  return getCardMoneyValue(card) >= 10_000;
}

/**
 * Counts how many completed tricks in the current hand led each color suit
 * (using only public played-trick history).
 */
export function countSuitLeads(state: GameState): Record<Suit, number> {
  const counts: Record<Suit, number> = {
    red: 0,
    yellow: 0,
    black: 0,
    green: 0,
  };
  const trumpSuit = state.contract?.trumpSuit;
  if (!trumpSuit) return counts;

  for (const trick of state.completedTricks) {
    const firstSuitPlay = trick.plays.find(
      (p) => getEffectiveSuit(p.card, trumpSuit) !== null,
    );
    if (!firstSuitPlay) continue;
    const ledSuit = getEffectiveSuit(firstSuitPlay.card, trumpSuit);
    if (ledSuit) counts[ledSuit]++;
  }
  return counts;
}

/**
 * Tracks whether the $40,000 card of each color suit has already been played
 * in prior completed tricks or earlier in the current trick (public info only).
 */
export function getFortyPlayedBySuit(state: GameState): Record<Suit, boolean> {
  const played: Record<Suit, boolean> = {
    red: false,
    yellow: false,
    black: false,
    green: false,
  };
  for (const trick of state.completedTricks) {
    for (const p of trick.plays) {
      if (isSuited(p.card) && p.card.rank === '40k') {
        played[p.card.suit] = true;
      }
    }
  }
  if (state.currentTrick) {
    for (const p of state.currentTrick.plays) {
      if (isSuited(p.card) && p.card.rank === '40k') {
        played[p.card.suit] = true;
      }
    }
  }
  return played;
}

/**
 * Returns true if at least one card of `suit` strictly higher than `rankOrder`
 * has NOT yet been played and is NOT in `seat`'s own hand (public info + own hand only).
 */
function hasHigherUnplayedCardInSuit(
  state: GameState,
  seat: Seat,
  suit: Suit,
  rankOrder: number,
): boolean {
  const knownIds = new Set<string>();
  for (const trick of state.completedTricks) {
    for (const p of trick.plays) knownIds.add(p.card.id);
  }
  if (state.currentTrick) {
    for (const p of state.currentTrick.plays) knownIds.add(p.card.id);
  }
  for (const card of state.hands[seat]) {
    knownIds.add(card.id);
  }

  for (const spec of RANK_SPECS) {
    if (spec.rankOrder > rankOrder) {
      if (!knownIds.has(`${suit}-${spec.id}`)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Returns true when `partner` currently holds the winning card on `trick` and
 * no opponent acting later in the trick can beat it (using only public history + own hand).
 */
function isPartnerWinLockedUp(
  state: GameState,
  seat: Seat,
  winningCard: Card,
  ledSuit: Suit,
  trumpSuit: TrumpSuit,
  voids: Record<Seat, Set<Suit>>,
  tigerSafe: boolean,
): boolean {
  const trick = state.currentTrick!;
  if (trick.plays.length === 3) return true; // 4th seat: nobody acts after us
  if (isTiger(winningCard)) return true;

  const laterOpps = getLaterOpponentsInTrick(trick, seat);
  if (laterOpps.length === 0) return true; // only partner (or nobody) acts after us

  if (!isSuited(winningCard)) return false;

  const laterOppMayHaveTrump =
    countUnplayedTrumpsOutsideHand(state, seat) > 0 &&
    laterOpps.some((opp) => !voids[opp].has(trumpSuit));

  if (winningCard.suit === trumpSuit) {
    if (!laterOppMayHaveTrump) return true;
    return (
      tigerSafe &&
      !hasHigherUnplayedCardInSuit(state, seat, trumpSuit, winningCard.rankOrder)
    );
  }

  // Partner won with a non-trump card in ledSuit: locked up only if no later opponent
  // can trump AND no higher card in ledSuit remains unplayed outside our hand.
  if (laterOppMayHaveTrump) return false;
  return !hasHigherUnplayedCardInSuit(
    state,
    seat,
    ledSuit,
    winningCard.rankOrder,
  );
}

function sloughSafestCard(
  legalCards: readonly Card[],
  nonBullBear: readonly Card[],
  hand: readonly Card[],
  trumpSuit: TrumpSuit,
  partnerIsWinning: boolean,
): Card {
  const sloughPool = nonBullBear.filter((c) => !isTiger(c));
  if (sloughPool.length === 0) {
    if (nonBullBear.length > 0) {
      return nonBullBear[0];
    }
    // Only Bull and/or Bear are legal: never Bear partner's trick or Bull opponent's trick
    const bull = legalCards.find(isBull);
    const bear = legalCards.find(isBear);
    if (partnerIsWinning && bull) return bull;
    if (!partnerIsWinning && bear) return bear;
    return legalCards[0];
  }

  // Count how many cards we hold per suit and whether that suit has a high Money card ($30k/$40k)
  // so we prefer dumping unattached low $0 cards rather than unguarding a $30k/$40k holding.
  const suitCounts: Record<Suit, number> = {
    red: 0,
    yellow: 0,
    black: 0,
    green: 0,
  };
  const suitHasBigMoney: Record<Suit, boolean> = {
    red: false,
    yellow: false,
    black: false,
    green: false,
  };
  for (const c of hand) {
    if (isSuited(c)) {
      suitCounts[c.suit]++;
      if (c.moneyValue >= 30_000) suitHasBigMoney[c.suit] = true;
    }
  }

  return [...sloughPool].sort((a, b) => {
    const moneyDiff = getCardMoneyValue(a) - getCardMoneyValue(b);
    if (moneyDiff !== 0) return moneyDiff;

    const aTrump = isSuited(a) && a.suit === trumpSuit ? 1 : 0;
    const bTrump = isSuited(b) && b.suit === trumpSuit ? 1 : 0;
    if (aTrump !== bTrump) return aTrump - bTrump;

    // Preserve a lone low guard protecting a $30k/$40k in a 2-card side suit when possible
    const aGuardPenalty =
      isSuited(a) &&
      a.suit !== trumpSuit &&
      a.moneyValue === 0 &&
      suitHasBigMoney[a.suit] &&
      suitCounts[a.suit] === 2
        ? 1
        : 0;
    const bGuardPenalty =
      isSuited(b) &&
      b.suit !== trumpSuit &&
      b.moneyValue === 0 &&
      suitHasBigMoney[b.suit] &&
      suitCounts[b.suit] === 2
        ? 1
        : 0;
    if (aGuardPenalty !== bGuardPenalty) return aGuardPenalty - bGuardPenalty;

    return cardPowerRank(a, trumpSuit) - cardPowerRank(b, trumpSuit);
  })[0];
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
  const voids = inferKnownVoids(state);
  const oppMayTrump = opponentsMayHoldTrump(state, seat, voids);
  const suitLeadCount = countSuitLeads(state);
  const fortyPlayed = getFortyPlayedBySuit(state);
  const holds40kBySuit: Record<Suit, boolean> = {
    red: false,
    yellow: false,
    black: false,
    green: false,
  };
  for (const card of state.hands[seat]) {
    if (isSuited(card) && card.rank === '40k') {
      holds40kBySuit[card.suit] = true;
    }
  }

  // Remaining-specials awareness tracked from played tricks + own hand
  const tigerPlayed = isTigerAlreadyPlayed(state);
  const holdsTiger = state.hands[seat].some(isTiger);
  const tigerSafe = tigerPlayed || holdsTiger;
  const tigerLiveWithOthers = !tigerSafe;

  const firstSuitPlay = trick.plays.find(
    (p) => getEffectiveSuit(p.card, trumpSuit) !== null,
  );
  const hasEligibleInTrick = Boolean(firstSuitPlay);

  // Leading a trick (or establishing suit after a rare forced Bull/Bear lead)
  if (!hasEligibleInTrick) {
    const isDeclaring =
      state.contract!.declarer === seat || state.contract!.declarer === partner;

    const mySideHighMoney = nonBullBear.filter(
      (c) => isSuited(c) && c.suit !== trumpSuit && isHighMoneyCard(c),
    );
    const myTrumps = nonBullBear.filter(
      (c) => getEffectiveSuit(c, trumpSuit) === trumpSuit,
    );
    const suitedTrumps = myTrumps
      .filter((c): c is SuitedCard => isSuited(c) && c.suit === trumpSuit)
      .sort((a, b) => b.rankOrder - a.rankOrder);
    const ownSuitLengths = countBySuit(state.hands[seat]);
    const tigerCard = myTrumps.find(isTiger);
    const trump40k = suitedTrumps.find((c) => c.rank === '40k');

    // Hard invariant: whenever leading with BOTH Tiger AND $40,000 of trump in hand,
    // NEVER burn Tiger before our own $40,000 of trump!
    const hardBlockTigerLead = Boolean(tigerCard && trump40k);

    // 1. Pull trumps ONLY while opponents may still hold trump (stop bleeding trump once
    //    both opponents are known void in trump or all remaining trumps are accounted for).
    if (oppMayTrump && myTrumps.length > 0) {
      const hasSideMoneyToProtect = mySideHighMoney.length > 0;
      const wantsToPullTrumps =
        isDeclaring || (hasSideMoneyToProtect && suitedTrumps.length >= 2);

      // Rule 1: Holding BOTH Tiger AND $40,000 of trump — lead $40,000 of trump FIRST
      // while keeping Tiger in hand! Nothing can beat $40k trump while we hold Tiger,
      // and burning Tiger first risks letting a newly trump-void opponent Bear $40k later.
      if (hardBlockTigerLead && trump40k) {
        return trump40k;
      }

      if (
        tigerCard &&
        !hardBlockTigerLead &&
        (isDeclaring || mySideHighMoney.length > 0) &&
        trick.trickNumber <= 8
      ) {
        return tigerCard;
      }

      if (suitedTrumps.length > 0) {
        const topTrump = suitedTrumps[0];
        const topTrumpIsUnbeatable =
          tigerSafe &&
          !hasHigherUnplayedCardInSuit(
            state,
            seat,
            trumpSuit,
            topTrump.rankOrder,
          );

        // Only lead top high-Money trump ($40k/$30k/$15k) when Tiger is already gone/held
        // AND no higher suited trump remains unplayed outside our hand.
        if (topTrumpIsUnbeatable && (wantsToPullTrumps || topTrump.rank === '40k')) {
          return topTrump;
        }

        // While Tiger (or a higher suited trump) is still live, pull trumps / flush out Tiger
        // with a low or mid $0 trump (1-9 or 11) rather than risking $40k/$30k/$15k trump!
        if (wantsToPullTrumps) {
          const safeFlushTrumps = suitedTrumps
            .filter((c) => c.moneyValue === 0)
            .sort((a, b) => a.rankOrder - b.rankOrder);
          if (safeFlushTrumps.length > 0) {
            return safeFlushTrumps[0];
          }
        }
      }
    }

    // 2. Cash safe side-suit winners:
    //    - When opponents are OUT of trump (!oppMayTrump), stop bleeding trump and cash
    //      any guaranteed side-suit boss winner ($40k, or $30k/$15k once higher cards are gone).
    //    - While opponents may hold trump, strongly favor cashing a non-trump $40,000 on
    //      the FIRST round of that suit (suitLeadCount === 0) before players go void on round 2.
    const sideSuited = nonBullBear.filter(
      (c): c is SuitedCard => isSuited(c) && c.suit !== trumpSuit,
    );

    if (!oppMayTrump) {
      const guaranteedSideWinners = sideSuited
        .filter(
          (c) => !hasHigherUnplayedCardInSuit(state, seat, c.suit, c.rankOrder),
        )
        .sort((a, b) => {
          const moneyDiff = b.moneyValue - a.moneyValue;
          if (moneyDiff !== 0) return moneyDiff;
          const leadDiff = suitLeadCount[a.suit] - suitLeadCount[b.suit];
          if (leadDiff !== 0) return leadDiff;
          return b.rankOrder - a.rankOrder;
        });
      if (guaranteedSideWinners.length > 0) {
        return guaranteedSideWinners[0];
      }
    }

    const firstRoundSafeSide40k = sideSuited
      .filter(
        (c) =>
          c.rank === '40k' &&
          suitLeadCount[c.suit] === 0 &&
          !canLaterOpponentTrumpSuit(state, seat, c.suit, voids),
      )
      .sort(
        (a, b) =>
          ownSuitLengths[a.suit].length - ownSuitLengths[b.suit].length,
      );
    if (firstRoundSafeSide40k.length > 0) {
      return firstRoundSafeSide40k[0];
    }

    // 3. Otherwise choose the safest lead:
    //    - Hard-suppress leading Tiger whenever we also hold $40,000 of trump
    //    - When !oppMayTrump, strongly avoid bleeding remaining trumps while non-trump leads exist
    //    - Strongly penalize high trump Money ($40k/$30k/$15k) while Tiger or a higher trump is live
    //    - Strongly penalize leading high non-trump Money ($10k-$40k) into a known opponent void/ruff
    //      or on a 2nd+ round of a side suit while opponents may still hold trump
    const basePool = nonBullBear.length > 0 ? nonBullBear : legalCards;
    const filteredPool = hardBlockTigerLead
      ? basePool.filter((c) => !isTiger(c))
      : basePool;
    const pool = filteredPool.length > 0 ? filteredPool : basePool;

    return [...pool].sort((a, b) => {
      const scoreLeadRisk = (card: Card): number => {
        if (isTiger(card)) {
          if (hardBlockTigerLead) return 999_999;
          return !oppMayTrump ? 4_800 : 500;
        }
        if (isBullOrBear(card)) return 10_000;
        const suited = card as SuitedCard;
        const isTrump = suited.suit === trumpSuit;
        const oppCanRuff =
          !isTrump && canLaterOpponentTrumpSuit(state, seat, suited.suit, voids);
        const money = suited.moneyValue;

        let risk = 0;
        if (isTrump) {
          const higherTrumpOut = hasHigherUnplayedCardInSuit(
            state,
            seat,
            trumpSuit,
            suited.rankOrder,
          );
          if (!oppMayTrump) {
            // Opponents are out of trump -> save our remaining trumps for ruffing/control
            // instead of bleeding them while we still have non-trump cards to lead!
            risk += 4_000 + (money > 0 ? 100 : 0);
          } else if (tigerLiveWithOthers || higherTrumpOut) {
            // Huge penalty for leading high trump Money ($40k/$30k/$15k) while Tiger or higher trump is live!
            if (money >= 30_000) {
              risk += 25_000 + money;
            } else if (money >= 15_000) {
              risk += 15_000 + money;
            } else if (money >= 10_000) {
              risk += 4_000 + money / 10;
            } else if (money > 0) {
              risk += 1_500;
            } else {
              // Low/mid $0 trump is a reasonable trump-flushing lead
              risk += 60;
            }
          } else {
            // Tiger is gone/held and no higher suited trump remains -> genuinely safe boss trump
            risk += 100;
          }
        } else {
          // Non-trump leads: strong penalty for leading high Money ($10k+) into a known opponent void/ruff,
          // for leading a $30k card while that suit's $40k is still unplayed,
          // or risking a 2nd+ round side-suit high Money card while opponents still hold trump
          const secondRoundSideRisk =
            oppMayTrump && suitLeadCount[suited.suit] >= 1;
          const unprotected30kLead =
            suited.rank === '30k' && !fortyPlayed[suited.suit];

          if (oppCanRuff && money >= 10_000) {
            risk += 10_000 + money;
          } else if (unprotected30kLead) {
            risk += 12_000 + money;
          } else if (oppCanRuff && money > 0) {
            risk += 2_000 + money;
          } else if (secondRoundSideRisk && money >= 30_000) {
            risk += 4_500 + money / 10;
          } else if (money >= 10_000) {
            risk += 1_000 + money / 100;
          } else if (money > 0) {
            risk += 200;
          }
        }

        // Prefer lower rank when leading a passive/safe card
        risk += suited.rankOrder;
        return risk;
      };

      return scoreLeadRisk(a) - scoreLeadRisk(b);
    })[0];
  }

  // Following a trick with at least one eligible winner on the table
  const ledSuit = getEffectiveSuit(firstSuitPlay!.card, trumpSuit)!;
  const laterOppCanTrumpLed =
    ledSuit !== trumpSuit && canLaterOpponentTrumpSuit(state, seat, ledSuit, voids);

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
  const bullStillOut =
    !isSpecialAlreadyPlayed(state, isBull) && !state.hands[seat].some(isBull);

  const partnerLikelySafe =
    partnerIsWinning &&
    isPartnerWinLockedUp(
      state,
      seat,
      currentWinningPlay.card,
      ledSuit,
      trumpSuit,
      voids,
      tigerSafe,
    );

  // Rule 4: 40-30 Combo — when partner is currently winning with the $40,000 of a suit
  // and remaining later players are unlikely to beat/trump it, play the $30,000 of that
  // same suit right now to lock in $70,000 before the $30,000 can get trumped on round 2!
  const partnerWonWith40k =
    partnerIsWinning &&
    isSuited(currentWinningPlay.card) &&
    currentWinningPlay.card.rank === '40k';
  if (partnerWonWith40k && !bearCurrentlyActive) {
    const partner40kSuit = (currentWinningPlay.card as SuitedCard).suit;
    const partner40kSafeForCombo =
      partner40kSuit === trumpSuit
        ? isFourthSeat || tigerSafe
        : isFourthSeat ||
          !oppMayTrump ||
          (!laterOppCanTrumpLed && suitLeadCount[partner40kSuit] === 0);

    if (partner40kSafeForCombo) {
      const matching30k = legalCards.find(
        (c) =>
          isSuited(c) && c.suit === partner40kSuit && c.rank === '30k',
      );
      if (matching30k) {
        return matching30k;
      }
    }
  }

  // Case 1: Partner has this trick locked up!
  if (partnerLikelySafe) {
    const safeFeeds = legalCards.filter(
      (c) => !isTiger(c) && !isBull(c) && !isBear(c),
    );
    const nonTrumpFeeds = safeFeeds.filter(
      (c) => isSuited(c) && c.suit !== trumpSuit,
    );
    const bestNonTrumpFeedMoney = nonTrumpFeeds.reduce(
      (max, c) => Math.max(max, getCardMoneyValue(c)),
      0,
    );

    // Bull & Bear Order-Matters Rule:
    // - If Bear is ALREADY active on this trick, playing Bull AFTER Bear overrides Bear
    //   and flips $0 -> 2x Money (since there is only one Bear, no later opponent can re-Bear it)!
    // - If Bear is NOT on the table yet, avoid dropping Bull early when a later opponent
    //   might still hold Bear to cancel it; play Bull in 4th seat or once Bear is accounted for,
    //   and prefer feeding a bigger non-trump Money card if that banks more than doubling early.
    if (
      bullInLegal &&
      ((bearCurrentlyActive && tableMoney >= 15_000) ||
        (!bearCurrentlyActive &&
          (isFourthSeat || !bearStillOut) &&
          (tableMoney >= 25_000 ||
            (tableMoney >= 15_000 && trick.trickNumber >= 8)) &&
          (tableMoney >= bestNonTrumpFeedMoney || trick.trickNumber >= 10)))
    ) {
      return bullInLegal;
    }

    if (safeFeeds.length > 0) {
      if (bearCurrentlyActive) {
        // Bear is currently wiping this trick to $0 -> slough safely, never feed Money!
        return sloughSafestCard(
          legalCards,
          nonBullBear,
          state.hands[seat],
          trumpSuit,
          true,
        );
      }

      // Never over-trump or waste a trump card onto partner's already-locked trick
      // when we have any non-trump legal card to feed or slough!
      if (nonTrumpFeeds.length > 0) {
        return [...nonTrumpFeeds].sort((a, b) => {
          const moneyDiff = getCardMoneyValue(b) - getCardMoneyValue(a);
          if (moneyDiff !== 0) return moneyDiff;
          return cardPowerRank(a, trumpSuit) - cardPowerRank(b, trumpSuit);
        })[0];
      }

      // Forced to follow trump on partner's locked-up trick:
      // Preserve boss trumps ($40k trump, or top remaining trump) when cheaper trumps exist!
      const nonBossTrumps = safeFeeds.filter((c) => {
        if (!isSuited(c) || c.suit !== trumpSuit) return true;
        if (c.rank === '40k') return false;
        if (
          c.rank === '30k' &&
          !hasHigherUnplayedCardInSuit(state, seat, trumpSuit, c.rankOrder)
        ) {
          return false;
        }
        return true;
      });
      const trumpFeedPool =
        nonBossTrumps.length > 0 && trick.trickNumber < 11
          ? nonBossTrumps
          : safeFeeds;

      return [...trumpFeedPool].sort((a, b) => {
        const moneyDiff = getCardMoneyValue(b) - getCardMoneyValue(a);
        if (moneyDiff !== 0) return moneyDiff;
        return cardPowerRank(a, trumpSuit) - cardPowerRank(b, trumpSuit);
      })[0];
    }

    // Only Tiger / Bull / Bear remain legal -> avoid Bear on partner's Money trick
    return sloughSafestCard(
      legalCards,
      nonBullBear,
      state.hands[seat],
      trumpSuit,
      true,
    );
  }

  // Case 1b: Partner is currently winning, NOT guaranteed safe, and a later opponent
  // is known void in the led non-trump suit and can trump it!
  // Never feed high Money cards ($10k-$40k) or Bull into a known opponent ruff!
  if (partnerIsWinning && !partnerLikelySafe && laterOppCanTrumpLed) {
    return sloughSafestCard(
      legalCards,
      nonBullBear,
      state.hands[seat],
      trumpSuit,
      true,
    );
  }

  // Case 1c: Partner is currently winning in 3rd seat with a weak card that 4th seat
  // opponent can easily beat — protect a Money pot cheaply in ledSuit without wasting Tiger/trump.
  if (
    partnerIsWinning &&
    !partnerLikelySafe &&
    !laterOppCanTrumpLed &&
    !bearCurrentlyActive &&
    isSuited(currentWinningPlay.card) &&
    currentWinningPlay.card.suit === ledSuit &&
    currentWinningPlay.card.suit !== trumpSuit &&
    currentWinningPlay.card.rankOrder <= 9 &&
    tableMoney >= 15_000
  ) {
    const safeLedSuitProtectors = nonBullBear
      .filter(
        (c): c is SuitedCard =>
          isSuited(c) &&
          c.suit === ledSuit &&
          c.rankOrder > (currentWinningPlay.card as SuitedCard).rankOrder &&
          (!isHighMoneyCard(c) ||
            (!oppMayTrump &&
              !hasHigherUnplayedCardInSuit(state, seat, ledSuit, c.rankOrder))),
      )
      .sort((a, b) => a.rankOrder - b.rankOrder);
    if (safeLedSuitProtectors.length > 0) {
      return safeLedSuitProtectors[0];
    }
  }

  // Case 2: Opponents are currently winning
  const winningCards = nonBullBear.filter(
    (card) =>
      determineTrickWinner([...trick.plays, { seat, card }], trumpSuit).seat ===
      seat,
  );

  if (!partnerIsWinning) {
    // Protect $30,000 cards while that suit's $40,000 has NOT been played yet:
    // Unless we are 4th seat (guaranteed safe win as last player) or hold the $40k ourselves,
    // don't throw $30,000 into an unplayed $40,000 when we have any safer legal card!
    const isVulnerable30k = (c: Card): boolean => {
      if (!isSuited(c) || c.rank !== '30k') return false;
      if (fortyPlayed[c.suit] || holds40kBySuit[c.suit]) return false;
      if (isFourthSeat) return false;
      return true;
    };

    const safeWinningCards = winningCards.filter((c) => {
      if (isVulnerable30k(c)) return false;
      if (
        laterOppCanTrumpLed &&
        getEffectiveSuit(c, trumpSuit) !== trumpSuit &&
        isHighMoneyCard(c)
      ) {
        return false;
      }
      return true;
    });

    // Don't burn a trump ruff on a $0 trick when we have a safe non-Money off-suit discard
    const hasZeroNonTrumpSlough = nonBullBear.some(
      (c) =>
        isSuited(c) &&
        c.suit !== trumpSuit &&
        getCardMoneyValue(c) === 0,
    );
    const practicalWinningCards =
      tableMoney === 0 && !bullCurrentlyActive && hasZeroNonTrumpSlough
        ? safeWinningCards.filter(
            (c) =>
              !(
                ledSuit !== trumpSuit &&
                getEffectiveSuit(c, trumpSuit) === trumpSuit
              ),
          )
        : safeWinningCards;

    const cheapNonTigerWin = practicalWinningCards.find((c) => !isTiger(c));
    const canWinBullPotWithTiger =
      bullCurrentlyActive &&
      tableMoney >= 15_000 &&
      practicalWinningCards.some(isTiger);

    // Bull & Bear Order-Matters Rule (Smarter Bear Usage):
    // - Never waste Bear when we can safely win a Money/Bull pot ourselves!
    // - Never dump Bear on low/empty tricks ($0 or small early pots).
    // - Use Bear to override an opponent's active Bull (2x -> $0) or neutralize a big
    //   Money trick we cannot win (preferring 4th seat or once Bull is accounted for).
    if (
      bearInLegal &&
      !bearCurrentlyActive &&
      !cheapNonTigerWin &&
      !canWinBullPotWithTiger &&
      ((bullCurrentlyActive && tableMoney >= 10_000) ||
        ((isFourthSeat || !bullStillOut) &&
          ((practicalWinningCards.length === 0 &&
            (tableMoney >= 25_000 ||
              (tableMoney >= 15_000 && trick.trickNumber >= 9))) ||
            tableMoney >= 30_000)) ||
        (practicalWinningCards.length === 0 && tableMoney >= 40_000))
    ) {
      return bearInLegal;
    }

    // Don't let an opponent walk away with a Money trick if a cheap trump or safe card can take it!
    if (practicalWinningCards.length > 0 && !bearCurrentlyActive) {
      const sortedWinners = [...practicalWinningCards].sort(
        (a, b) => cardPowerRank(a, trumpSuit) - cardPowerRank(b, trumpSuit),
      );
      const cheapestWin = sortedWinners[0];

      const worthSpendingTiger =
        tableMoney >= 20_000 ||
        (bullCurrentlyActive && tableMoney >= 10_000) ||
        (trick.trickNumber >= 10 && tableMoney >= 10_000);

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

  // Case 3: Duck / slough — discard lowest-money, safest card
  return sloughSafestCard(
    legalCards,
    nonBullBear,
    state.hands[seat],
    trumpSuit,
    partnerIsWinning,
  );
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
