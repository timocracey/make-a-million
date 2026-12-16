import {
  Card,
  DENOMINATIONS,
  Denomination,
  GameConfig,
  SUITS,
} from './types.js';

/**
 * Exact card point mapping for Make a Million.
 *
 * Total points per hand = $1,000,000:
 *   - 4 suits x ($100k + $50k + $40k + $20k + $10k) = 4 x $220,000 = $880,000
 *   - 2 Bull cards x $10,000                                        =  $20,000
 *   - 12th (last) trick bonus                                       = $100,000
 *   --------------------------------------------------------------------------
 *   Hand total                                                      = $1,000,000
 *
 * Every point value is an exact multiple of the $10,000 bid increment, and
 * every scoring suited card's point value equals its printed denomination.
 * Tweak `CARD_POINT_VALUES`, `BULL_POINT_VALUE`, or `LAST_TRICK_BONUS` here
 * if you prefer a house-rule scoring variant.
 */
export const CARD_POINT_VALUES: Readonly<Record<Denomination, number>> = {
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

export const DEFAULT_GAME_CONFIG: GameConfig = {
  suits: SUITS,
  denominations: DENOMINATIONS,
  bullCount: 2,
  cardPointValues: CARD_POINT_VALUES,
  bullPointValue: 10_000,
  lastTrickBonus: 100_000,
  handTotalPoints: 1_000_000,
  minBid: 550_000,
  maxBid: 1_000_000,
  bidIncrement: 10_000,
  winningScore: 1_000_000,
  handSize: 12,
  kittySize: 2,
  tricksPerHand: 12,
};

export function getCardPoints(
  card: Card,
  config: GameConfig = DEFAULT_GAME_CONFIG,
): number {
  if (card.kind === 'bull') {
    return config.bullPointValue;
  }
  return config.cardPointValues[card.denomination] ?? 0;
}

export function calculateDeckPoints(
  config: GameConfig = DEFAULT_GAME_CONFIG,
): number {
  const perSuit = config.denominations.reduce(
    (sum, denom) => sum + (config.cardPointValues[denom] ?? 0),
    0,
  );
  return perSuit * config.suits.length + config.bullCount * config.bullPointValue;
}

export function calculateHandTotalPoints(
  config: GameConfig = DEFAULT_GAME_CONFIG,
): number {
  return calculateDeckPoints(config) + config.lastTrickBonus;
}

export function validateGameConfig(config: GameConfig): void {
  const expectedDeckSize =
    config.suits.length * config.denominations.length + config.bullCount;
  const dealtCards = config.handSize * 4 + config.kittySize;
  if (expectedDeckSize !== dealtCards) {
    throw new Error(
      `Invalid deck config: ${expectedDeckSize} cards in deck does not match ${dealtCards} dealt cards.`,
    );
  }
  const actualHandTotal = calculateHandTotalPoints(config);
  if (actualHandTotal !== config.handTotalPoints) {
    throw new Error(
      `Invalid scoring config: deck points + last-trick bonus (${actualHandTotal}) !== handTotalPoints (${config.handTotalPoints}).`,
    );
  }
}
