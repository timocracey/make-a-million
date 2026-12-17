import { getCardMoneyValue } from './config.js';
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

  // Always declare one of the 4 color suits (Red, Yellow, Black, or Green) as Trump
  const trumpSuit: TrumpSuit = bestSuit;

  // Higher discardScore = better candidate to bury face-down in the Nest.
  // Official rule: Must discard non-Money ($0) cards first; only if holding < 3 non-Money
  // cards may remaining Nest slots be filled with Money cards.
  const scoreNonMoneyForBury = (card: Card): number => {
    if (isTiger(card)) return -2_000_000;
    if (isBull(card)) return -1_500_000;
    if (isBear(card)) return -1_200_000;

    const suited = card as SuitedCard;
    const isTrump = suited.suit === trumpSuit;
    const suitLen = bySuit[suited.suit].length;

    let discardScore = 0;
    if (isTrump) {
      discardScore -= 300_000 + suited.rankOrder * 8_000;
    } else {
      discardScore += 120_000 - suited.rankOrder * 4_000;
      if (suitLen === 1) discardScore += 45_000;
      else if (suitLen === 2) discardScore += 22_000;
      else if (suitLen === 3) discardScore += 10_000;
    }
    return discardScore;
  };

  const scoreMoneyForForcedBury = (card: Card): number => {
    const suited = card as SuitedCard;
    const isTrump = suited.suit === trumpSuit;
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

function sloughSafestCard(
  legalCards: readonly Card[],
  nonBullBear: readonly Card[],
  trumpSuit: TrumpSuit,
): Card {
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
  const tigerSafe =
    isTigerAlreadyPlayed(state) || state.hands[seat].some(isTiger);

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

    // 1. Prefer leading trump to draw out opposing trumps before risking big side-suit Money cards
    if (oppMayTrump && myTrumps.length > 0) {
      const tigerCard = myTrumps.find(isTiger);
      if (
        tigerCard &&
        (isDeclaring || mySideHighMoney.length > 0) &&
        trick.trickNumber <= 8
      ) {
        return tigerCard;
      }

      const suitedTrumps = myTrumps
        .filter((c): c is SuitedCard => isSuited(c) && c.suit === trumpSuit)
        .sort((a, b) => b.rankOrder - a.rankOrder);

      if (suitedTrumps.length > 0) {
        const topTrump = suitedTrumps[0];
        const hasSideMoneyToProtect = mySideHighMoney.length > 0;
        if (
          (topTrump.rank === '40k' && tigerSafe) ||
          (isDeclaring && topTrump.rankOrder >= 11) ||
          (hasSideMoneyToProtect && suitedTrumps.length >= 2)
        ) {
          return topTrump;
        }
      }
    }

    // 2. Lead a SAFE side-suit $40k boss card ONLY if no later opponent is known void & able to trump it
    const safeSideBoss = nonBullBear.find(
      (c) =>
        isSuited(c) &&
        c.rank === '40k' &&
        c.suit !== trumpSuit &&
        !canLaterOpponentTrumpSuit(state, seat, c.suit, voids),
    );
    if (safeSideBoss) return safeSideBoss;

    // 3. Otherwise choose the safest lead: heavily penalize leading high Money cards ($10k-$40k)
    //    into a non-trump suit where a later opponent is known to be void and can trump them!
    const pool = nonBullBear.length > 0 ? nonBullBear : legalCards;
    return [...pool].sort((a, b) => {
      const scoreLeadRisk = (card: Card): number => {
        if (isTiger(card)) return 500; // Save Tiger unless drawing trumps above
        if (isBullOrBear(card)) return 1_000;
        const suited = card as SuitedCard;
        const isTrump = suited.suit === trumpSuit;
        const oppCanRuff =
          !isTrump && canLaterOpponentTrumpSuit(state, seat, suited.suit, voids);
        const money = suited.moneyValue;

        // Strong penalty for leading high Money ($10k+) into a known opponent void/ruff!
        let risk = 0;
        if (oppCanRuff && money >= 10_000) {
          risk += 10_000 + money;
        } else if (oppCanRuff && money > 0) {
          risk += 2_000 + money;
        } else if (money >= 10_000) {
          risk += 1_000 + money / 100;
        } else if (money > 0) {
          risk += 200;
        }

        // Slightly prefer keeping trumps unless non-trump leads are risky
        if (isTrump) {
          risk += oppMayTrump ? 80 : 120;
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

  const partnerWonWithTiger = partnerIsWinning && isTiger(currentWinningPlay.card);
  const partnerWonWithBossTrump =
    partnerIsWinning &&
    isSuited(currentWinningPlay.card) &&
    currentWinningPlay.card.suit === trumpSuit &&
    currentWinningPlay.card.rank === '40k' &&
    tigerSafe;
  const partnerWonWithTrump =
    partnerIsWinning &&
    (partnerWonWithTiger ||
      (isSuited(currentWinningPlay.card) &&
        currentWinningPlay.card.suit === trumpSuit));

  // Partner is ONLY safe if:
  // - We are in 4th seat (no one acts after us), OR
  // - Partner played Tiger, OR
  // - Partner played $40k trump with Tiger accounted for, OR
  // - Partner won with a trump card and opponents are all out of trump!
  // Note: If partner won with a non-trump card and a later opponent is known void in ledSuit
  // and can trump it, partner is definitely NOT safe!
  const partnerLikelySafe =
    partnerIsWinning &&
    (isFourthSeat ||
      partnerWonWithTiger ||
      partnerWonWithBossTrump ||
      (partnerWonWithTrump && !oppMayTrump));

  // Case 1: Partner is safely winning this trick!
  if (partnerLikelySafe) {
    // Bull & Bear Order-Matters Rule:
    // - If Bear is ALREADY active on this trick, playing Bull AFTER Bear overrides Bear
    //   and flips $0 -> 2x Money!
    // - If Bear is NOT on the table yet, avoid playing Bull early (2nd/3rd seat) when a later
    //   player might still hold Bear to override it; play Bull freely in 4th seat or once Bear is gone!
    if (
      bullInLegal &&
      ((bearCurrentlyActive && tableMoney >= 15_000) ||
        (!bearCurrentlyActive &&
          (isFourthSeat || !bearStillOut) &&
          (tableMoney >= 25_000 ||
            (tableMoney >= 15_000 && trick.trickNumber >= 8))))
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

  // Case 1b: Partner is currently winning, NOT guaranteed safe, and a later opponent
  // is known void in the led non-trump suit and can trump it!
  // Never feed high Money cards ($10k-$40k) or Bull into a known opponent ruff!
  if (partnerIsWinning && !partnerLikelySafe && laterOppCanTrumpLed) {
    return sloughSafestCard(legalCards, nonBullBear, trumpSuit);
  }

  // Case 2: Opponents are currently winning
  const winningCards = nonBullBear.filter(
    (card) =>
      determineTrickWinner([...trick.plays, { seat, card }], trumpSuit).seat ===
      seat,
  );

  if (!partnerIsWinning) {
    // Bull & Bear Order-Matters Rule:
    // - Playing Bear AFTER an active Bull overrides Bull and wipes 2x -> $0!
    // - Otherwise prefer playing Bear in 4th seat or when Bull is already played,
    //   so a later opponent can't override Bear with Bull!
    const cheapNonTigerWin = winningCards.find(
      (c) =>
        !isTiger(c) &&
        !(
          laterOppCanTrumpLed &&
          isSuited(c) &&
          c.suit !== trumpSuit &&
          isHighMoneyCard(c)
        ),
    );
    if (
      bearInLegal &&
      !bearCurrentlyActive &&
      ((bullCurrentlyActive && tableMoney >= 10_000) ||
        ((isFourthSeat || !bullStillOut) &&
          ((!cheapNonTigerWin && tableMoney >= 25_000) ||
            (winningCards.length === 0 && tableMoney >= 15_000))) ||
        (winningCards.length === 0 && tableMoney >= 40_000))
    ) {
      return bearInLegal;
    }

    // Try to win the trick if valuable or cheap — BUT avoid feeding high Money cards ($10k-$40k)
    // in a non-trump suit when a later opponent is known to be void and can trump them!
    if (winningCards.length > 0 && !bearCurrentlyActive) {
      const safeWinningCards = laterOppCanTrumpLed
        ? winningCards.filter(
            (c) =>
              getEffectiveSuit(c, trumpSuit) === trumpSuit || !isHighMoneyCard(c),
          )
        : winningCards;

      if (safeWinningCards.length > 0) {
        const sortedWinners = [...safeWinningCards].sort(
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
  }

  // Case 3: Duck / slough — discard lowest-money, safest card
  return sloughSafestCard(legalCards, nonBullBear, trumpSuit);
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
