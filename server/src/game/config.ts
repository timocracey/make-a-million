import {
  Card,
  GameConfig,
  RankId,
  RankSpec,
  SUITS,
} from './types.js';

/**
 * Official 55-card Parker Brothers Make a Million rank table (highest -> lowest).
 * Note: There is intentionally NO 6 card.
 *
 * Money per suit:
 *   $40,000 + $30,000 + $15,000 + $10,000 + $5,000 = $100,000
 * Across 4 color suits (Red, Yellow, Black, Green):
 *   4 x $100,000 = $400,000 base deck Money value.
 * Plus 3 Special Cards (Tiger, Bull, Bear) worth $0 each = 55 cards total.
 */
export const RANK_SPECS: readonly RankSpec[] = [
  { id: '40k', label: '$40,000', shortLabel: '$40K', rankOrder: 13, moneyValue: 40_000 },
  { id: '30k', label: '$30,000', shortLabel: '$30K', rankOrder: 12, moneyValue: 30_000 },
  { id: '15k', label: '$15,000', shortLabel: '$15K', rankOrder: 11, moneyValue: 15_000 },
  { id: '11', label: '11', shortLabel: '11', rankOrder: 10, moneyValue: 0 },
  { id: '10k', label: '$10,000', shortLabel: '$10K', rankOrder: 9, moneyValue: 10_000 },
  { id: '9', label: '9', shortLabel: '9', rankOrder: 8, moneyValue: 0 },
  { id: '8', label: '8', shortLabel: '8', rankOrder: 7, moneyValue: 0 },
  { id: '7', label: '7', shortLabel: '7', rankOrder: 6, moneyValue: 0 },
  { id: '5k', label: '$5,000', shortLabel: '$5K', rankOrder: 5, moneyValue: 5_000 },
  { id: '4', label: '4', shortLabel: '4', rankOrder: 4, moneyValue: 0 },
  { id: '3', label: '3', shortLabel: '3', rankOrder: 3, moneyValue: 0 },
  { id: '2', label: '2', shortLabel: '2', rankOrder: 2, moneyValue: 0 },
  { id: '1', label: '1', shortLabel: '1', rankOrder: 1, moneyValue: 0 },
] as const;

export const RANK_SPEC_BY_ID: Readonly<Record<RankId, RankSpec>> = Object.fromEntries(
  RANK_SPECS.map((spec) => [spec.id, spec]),
) as Record<RankId, RankSpec>;

export const DEFAULT_GAME_CONFIG: GameConfig = {
  suits: SUITS,
  ranks: RANK_SPECS,
  specialCards: ['tiger', 'bull', 'bear'],
  minBid: 175_000,
  maxBid: 600_000,
  minBidRaise: 10_000,
  bidMultiple: 5_000,
  winningScore: 1_000_000,
  handSize: 13,
  nestSize: 3,
  tricksPerHand: 13,
};

export function getCardMoneyValue(card: Card): number {
  return card.moneyValue;
}

export function calculateBaseDeckMoney(
  config: GameConfig = DEFAULT_GAME_CONFIG,
): number {
  const perSuit = config.ranks.reduce((sum, r) => sum + r.moneyValue, 0);
  return perSuit * config.suits.length;
}

export function validateGameConfig(config: GameConfig): void {
  const expectedDeckSize =
    config.suits.length * config.ranks.length + config.specialCards.length;
  const dealtCards = config.handSize * 4 + config.nestSize;
  if (expectedDeckSize !== dealtCards) {
    throw new Error(
      `Invalid deck config: ${expectedDeckSize} cards in deck does not match ${dealtCards} dealt cards.`,
    );
  }
  if (config.handSize !== config.tricksPerHand) {
    throw new Error(
      `Invalid hand config: handSize (${config.handSize}) must match tricksPerHand (${config.tricksPerHand}).`,
    );
  }
  if (config.minBid % config.bidMultiple !== 0) {
    throw new Error(
      `Invalid bid config: minBid (${config.minBid}) must be divisible by bidMultiple (${config.bidMultiple}).`,
    );
  }
  if (config.minBidRaise % config.bidMultiple !== 0) {
    throw new Error(
      `Invalid bid config: minBidRaise (${config.minBidRaise}) must be divisible by bidMultiple (${config.bidMultiple}).`,
    );
  }
}
