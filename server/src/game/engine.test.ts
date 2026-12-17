import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GAME_CONFIG,
  RANK_SPEC_BY_ID,
  calculateBaseDeckMoney,
  getCardMoneyValue,
  validateGameConfig,
} from './config.js';
import {
  GameError,
  MISDEAL_MONEY_THRESHOLD,
  calculateTrickValue,
  createDeck,
  createGame,
  determineTrickWinner,
  getHandMoneyTotal,
  getLegalCards,
  getNextSeat,
  getTeam,
  isMisdeal,
  passBid,
  placeBid,
  playCard,
  resolveNestAndTrump,
  shuffleDeck,
  startNextHand,
  sweepCompletedTrick,
} from './engine.js';
import {
  Card,
  GameState,
  PlayedCard,
  RankId,
  SEATS,
  Seat,
  Suit,
  TrumpSuit,
} from './types.js';

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function makeSuited(suit: Suit, rank: RankId): Card {
  const spec = RANK_SPEC_BY_ID[rank];
  return {
    id: `${suit}-${rank}`,
    kind: 'suited',
    suit,
    rank,
    rankOrder: spec.rankOrder,
    moneyValue: spec.moneyValue,
  };
}

const TIGER: Card = { id: 'tiger', kind: 'special', special: 'tiger', moneyValue: 0 };
const BULL: Card = { id: 'bull', kind: 'special', special: 'bull', moneyValue: 0 };
const BEAR: Card = { id: 'bear', kind: 'special', special: 'bear', moneyValue: 0 };

describe('55-Card Deck, Money Values, and Dealing', () => {
  it('creates an exact 55-card Make a Million deck with 4 color suits, 13 ranks (no 6), and Tiger/Bull/Bear', () => {
    const deck = createDeck();
    expect(deck).toHaveLength(55);
    expect(new Set(deck.map((c) => c.id)).size).toBe(55);

    const suited = deck.filter((c) => c.kind === 'suited');
    const specials = deck.filter((c) => c.kind === 'special');
    expect(suited).toHaveLength(52);
    expect(specials.map((c) => c.id).sort()).toEqual(['bear', 'bull', 'tiger']);

    for (const suit of ['red', 'yellow', 'black', 'green'] as const) {
      const suitCards = suited.filter(
        (c) => c.kind === 'suited' && c.suit === suit,
      );
      expect(suitCards).toHaveLength(13);
      // Verify exact rank order (highest -> lowest) and NO 6 card
      expect(suitCards.map((c) => (c.kind === 'suited' ? c.rank : ''))).toEqual([
        '40k',
        '30k',
        '15k',
        '11',
        '10k',
        '9',
        '8',
        '7',
        '5k',
        '4',
        '3',
        '2',
        '1',
      ]);
      const suitMoney = suitCards.reduce((sum, c) => sum + getCardMoneyValue(c), 0);
      expect(suitMoney).toBe(100_000);
    }

    expect(calculateBaseDeckMoney(DEFAULT_GAME_CONFIG)).toBe(400_000);
    expect(getCardMoneyValue(TIGER)).toBe(0);
    expect(getCardMoneyValue(BULL)).toBe(0);
    expect(getCardMoneyValue(BEAR)).toBe(0);
    expect(() => validateGameConfig(DEFAULT_GAME_CONFIG)).not.toThrow();
  });

  it('deals 13 cards to each of 4 players and 3 cards to the Nest without duplicates', () => {
    const state = createGame({ dealer: 'north', rng: createSeededRng(42) });

    expect(state.phase).toBe('bidding');
    expect(state.dealer).toBe('north');
    expect(state.currentTurn).toBe('east');
    expect(state.nest).toHaveLength(3);

    const allDealt: Card[] = [...state.nest];
    for (const seat of SEATS) {
      expect(state.hands[seat]).toHaveLength(13);
      allDealt.push(...state.hands[seat]);
    }
    expect(allDealt).toHaveLength(55);
    expect(new Set(allDealt.map((c) => c.id)).size).toBe(55);
  });

  it('produces deterministic shuffles with a seeded RNG', () => {
    const deck = createDeck();
    const s1 = shuffleDeck(deck, createSeededRng(999));
    const s2 = shuffleDeck(deck, createSeededRng(999));
    expect(s1.map((c) => c.id)).toEqual(s2.map((c) => c.id));
  });

  it('prevents misdeals across 100 consecutive deals so every player has strictly > $15,000 in Money cards', () => {
    const rng = createSeededRng(20261217);

    for (let dealIdx = 0; dealIdx < 100; dealIdx++) {
      const state = createGame({ dealer: SEATS[dealIdx % 4], rng });
      for (const seat of SEATS) {
        expect(state.hands[seat]).toHaveLength(13);
        const totalMoney = getHandMoneyTotal(state.hands[seat]);
        expect(totalMoney).toBeGreaterThan(MISDEAL_MONEY_THRESHOLD);
        expect(totalMoney).toBeGreaterThanOrEqual(20_000);
      }
      expect(isMisdeal(state.hands)).toBe(false);
    }

    // Verify boundary behavior of isMisdeal ($15,000 -> misdeal; $20,000 -> valid)
    const validHand13 = [
      makeSuited('red', '15k'),
      makeSuited('red', '5k'), // $20,000 total
      makeSuited('red', '11'),
      makeSuited('red', '9'),
      makeSuited('red', '8'),
      makeSuited('red', '7'),
      makeSuited('red', '4'),
      makeSuited('red', '3'),
      makeSuited('red', '2'),
      makeSuited('red', '1'),
      makeSuited('green', '4'),
      makeSuited('green', '3'),
      makeSuited('green', '2'),
    ];
    const misdealHand13 = [
      makeSuited('red', '15k'), // $15,000 total (<= $15,000 -> misdeal!)
      makeSuited('red', '11'),
      makeSuited('red', '9'),
      makeSuited('red', '8'),
      makeSuited('red', '7'),
      makeSuited('red', '4'),
      makeSuited('red', '3'),
      makeSuited('red', '2'),
      makeSuited('red', '1'),
      makeSuited('green', '4'),
      makeSuited('green', '3'),
      makeSuited('green', '2'),
      makeSuited('green', '1'),
    ];

    expect(
      isMisdeal({
        north: validHand13,
        east: validHand13,
        south: validHand13,
        west: validHand13,
      }),
    ).toBe(false);

    expect(
      isMisdeal({
        north: validHand13,
        east: misdealHand13,
        south: validHand13,
        west: validHand13,
      }),
    ).toBe(true);
  });
});

describe('Bidding & 3-Card Nest Phase', () => {
  it('enforces $175k min bid, $5k divisibility, $10k minimum raise, and awards 3-card Nest (16 cards)', () => {
    let state = createGame({ dealer: 'north', rng: createSeededRng(1) });
    const dealtNestIds = state.nest.map((c) => c.id);
    expect(state.widowCardIds).toEqual([]);
    expect(state.currentTurn).toBe('east');

    // Reject below minimum ($175,000) and non-$5k multiples
    expect(() => placeBid(state, 'east', 170_000)).toThrow(GameError);
    expect(() => placeBid(state, 'east', 177_000)).toThrow(GameError);

    // East opens at $175,000
    state = placeBid(state, 'east', 175_000);
    expect(state.bidding.highestBid).toBe(175_000);
    expect(state.currentTurn).toBe('south');

    // South cannot raise by only $5,000 (minimum raise is $10,000)
    expect(() => placeBid(state, 'south', 180_000)).toThrow(GameError);

    // South CAN raise by $15,000 to $190,000 (divisible by $5k and >= $10k raise)
    state = placeBid(state, 'south', 190_000);
    expect(state.bidding.highestBid).toBe(190_000);
    expect(state.bidding.highestBidder).toBe('south');

    // West, North, East pass -> South wins contract and receives 3-card Nest (16 cards)
    state = passBid(state, 'west');
    state = passBid(state, 'north');
    state = passBid(state, 'east');

    expect(state.phase).toBe('nest_and_trump');
    expect(state.currentTurn).toBe('south');
    expect(state.hands.south).toHaveLength(16);
    expect(state.nest).toHaveLength(0);
    expect(state.widowCardIds).toEqual(dealtNestIds);
    expect(state.contract).toEqual({
      declarer: 'south',
      declaringTeam: 'NS',
      bidAmount: 190_000,
      trumpSuit: null,
    });

    // Must bury exactly 3 distinct cards
    const bury2 = [state.hands.south[0].id, state.hands.south[1].id];
    expect(() => resolveNestAndTrump(state, 'south', bury2, 'red')).toThrow(
      GameError,
    );

    // Pick 3 suited non-Money cards (respecting Widow discard rules)
    const nonMoneyIds = state.hands.south
      .filter((c) => c.kind === 'suited' && c.moneyValue === 0)
      .slice(0, 3)
      .map((c) => c.id);
    const playing = resolveNestAndTrump(state, 'south', nonMoneyIds, 'green');
    expect(playing.phase).toBe('playing');
    expect(playing.hands.south).toHaveLength(13);
    expect(playing.widowCardIds).toEqual([]);
    expect(playing.buriedCards).toHaveLength(3);
    expect(playing.contract?.trumpSuit).toBe('green');
    expect(playing.currentTrick?.trickNumber).toBe(1);
    expect(playing.currentTurn).toBe('south');
  });

  it('rejects Money cards in the Nest when >= 3 non-Money cards are available, and allows them only when forced (< 3 non-Money)', () => {
    let state = createGame({ dealer: 'north', rng: createSeededRng(15) });
    state = placeBid(state, 'east', 175_000);
    state = passBid(state, 'south');
    state = passBid(state, 'west');
    state = passBid(state, 'north');

    // Case 1: Normal hand with plenty of suited non-Money cards -> burying a Money card is rejected
    const eastMoney = state.hands.east.find((c) => c.moneyValue > 0)!;
    const eastNonMoney = state.hands.east.filter(
      (c) => c.kind === 'suited' && c.moneyValue === 0,
    );
    expect(eastNonMoney.length).toBeGreaterThanOrEqual(3);

    expect(() =>
      resolveNestAndTrump(
        state,
        'east',
        [eastMoney.id, eastNonMoney[0].id, eastNonMoney[1].id],
        'red',
      ),
    ).toThrow(GameError);

    try {
      resolveNestAndTrump(
        state,
        'east',
        [eastMoney.id, eastNonMoney[0].id, eastNonMoney[1].id],
        'red',
      );
    } catch (err) {
      expect(err).toBeInstanceOf(GameError);
      expect((err as GameError).code).toBe('MONEY_CARD_IN_NEST_FORBIDDEN');
    }

    // Case 2: Forced hand with 14 Money cards and only 2 non-Money cards
    const forcedHand: Card[] = [
      // 14 Money cards
      makeSuited('red', '40k'),
      makeSuited('red', '30k'),
      makeSuited('red', '15k'),
      makeSuited('red', '10k'),
      makeSuited('red', '5k'),
      makeSuited('yellow', '40k'),
      makeSuited('yellow', '30k'),
      makeSuited('yellow', '15k'),
      makeSuited('yellow', '10k'),
      makeSuited('yellow', '5k'),
      makeSuited('black', '40k'),
      makeSuited('black', '30k'),
      makeSuited('black', '15k'),
      makeSuited('black', '10k'),
      // Only 2 non-Money cards
      makeSuited('green', '1'),
      makeSuited('green', '2'),
    ];
    const forcedState: GameState = {
      ...state,
      hands: {
        ...state.hands,
        east: forcedHand,
      },
    };

    // Trying to discard only 1 non-Money + 2 Money is still rejected (must discard ALL 2 non-Money first!)
    expect(() =>
      resolveNestAndTrump(
        forcedState,
        'east',
        ['green-1', 'yellow-5k', 'red-5k'],
        'red',
      ),
    ).toThrow(GameError);

    // Discarding both non-Money cards + 1 Money card ($5k) is allowed!
    const resolved = resolveNestAndTrump(
      forcedState,
      'east',
      ['green-1', 'green-2', 'yellow-5k'],
      'red',
    );
    expect(resolved.phase).toBe('playing');
    expect(resolved.buriedCards.map((c) => c.id)).toEqual([
      'green-1',
      'green-2',
      'yellow-5k',
    ]);
    expect(resolved.hands.east).toHaveLength(13);
  });

  it('rejects discarding Bear, Bull, or Tiger into the Widow', () => {
    let state = createGame({ dealer: 'north', rng: createSeededRng(16) });
    state = placeBid(state, 'east', 175_000);
    state = passBid(state, 'south');
    state = passBid(state, 'west');
    state = passBid(state, 'north');

    const handWithSpecials: Card[] = [
      TIGER,
      BULL,
      BEAR,
      makeSuited('red', '40k'),
      makeSuited('red', '30k'),
      makeSuited('red', '15k'),
      makeSuited('red', '10k'),
      makeSuited('red', '5k'),
      makeSuited('yellow', '40k'),
      makeSuited('yellow', '30k'),
      makeSuited('green', '1'),
      makeSuited('green', '2'),
      makeSuited('green', '3'),
      makeSuited('black', '4'),
      makeSuited('black', '7'),
      makeSuited('black', '8'),
    ];
    const specialState: GameState = {
      ...state,
      hands: {
        ...state.hands,
        east: handWithSpecials,
      },
    };

    for (const specialId of ['bear', 'bull', 'tiger']) {
      let caught: unknown = null;
      try {
        resolveNestAndTrump(
          specialState,
          'east',
          [specialId, 'green-1', 'green-2'],
          'red',
        );
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeInstanceOf(GameError);
      expect((caught as GameError).code).toBe('SPECIAL_CARD_IN_WIDOW_FORBIDDEN');
    }

    // Valid discard of 3 plain non-Money suited cards succeeds
    const valid = resolveNestAndTrump(
      specialState,
      'east',
      ['green-1', 'green-2', 'green-3'],
      'red',
    );
    expect(valid.phase).toBe('playing');
    expect(valid.buriedCards.map((c) => c.id)).toEqual([
      'green-1',
      'green-2',
      'green-3',
    ]);
  });

  it('rejects null, undefined, NO_TRUMP, or invalid Trump suits when confirming the Nest contract', () => {
    let state = createGame({ dealer: 'north', rng: createSeededRng(18) });
    state = placeBid(state, 'east', 175_000);
    state = passBid(state, 'south');
    state = passBid(state, 'west');
    state = passBid(state, 'north');

    const nonMoneyIds = state.hands.east
      .filter((c) => c.kind === 'suited' && c.moneyValue === 0)
      .slice(0, 3)
      .map((c) => c.id);

    const invalidTrumps: unknown[] = [
      null,
      undefined,
      '',
      'no_trump',
      'NO_TRUMP',
      'blue',
    ];

    for (const invalidTrump of invalidTrumps) {
      let caught: unknown = null;
      try {
        resolveNestAndTrump(
          state,
          'east',
          nonMoneyIds,
          invalidTrump as TrumpSuit,
        );
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeInstanceOf(GameError);
      expect((caught as GameError).code).toBe('INVALID_TRUMP_SUIT');
    }

    // Valid color suit succeeds
    const valid = resolveNestAndTrump(state, 'east', nonMoneyIds, 'yellow');
    expect(valid.phase).toBe('playing');
    expect(valid.contract?.trumpSuit).toBe('yellow');
  });

  it('redeals and rotates dealer when all 4 players pass', () => {
    let state = createGame({ dealer: 'north', rng: createSeededRng(7) });
    state = passBid(state, 'east');
    state = passBid(state, 'south');
    state = passBid(state, 'west');
    state = passBid(state, 'north', createSeededRng(8));

    expect(state.phase).toBe('bidding');
    expect(state.redealCount).toBe(1);
    expect(state.dealer).toBe('east');
    expect(state.currentTurn).toBe('south');
    expect(state.nest).toHaveLength(3);
  });
});

describe('Trick Winner, Special Cards (Tiger, Bull, Bear), and Trick Value Calculation', () => {
  it('enforces exact rank ordering ($40k > $30k > $15k > 11 > $10k > 9 > 8 > 7 > $5k > 4)', () => {
    const plays1: PlayedCard[] = [
      { seat: 'north', card: makeSuited('red', '10k') },
      { seat: 'east', card: makeSuited('red', '11') },
      { seat: 'south', card: makeSuited('red', '9') },
      { seat: 'west', card: makeSuited('green', '40k') },
    ];
    // 11 beats $10k!
    expect(determineTrickWinner(plays1, 'black').seat).toBe('east');

    const plays2: PlayedCard[] = [
      { seat: 'north', card: makeSuited('yellow', '5k') },
      { seat: 'east', card: makeSuited('yellow', '7') },
      { seat: 'south', card: makeSuited('yellow', '4') },
      { seat: 'west', card: makeSuited('yellow', '3') },
    ];
    // 7 beats $5k, and $5k beats 4!
    expect(determineTrickWinner(plays2, 'black').seat).toBe('east');
  });

  it('lets Tiger beat the $40k Trump card', () => {
    const plays: PlayedCard[] = [
      { seat: 'north', card: makeSuited('red', '40k') },
      { seat: 'east', card: TIGER },
      { seat: 'south', card: makeSuited('red', '30k') },
      { seat: 'west', card: makeSuited('green', '40k') },
    ];
    expect(determineTrickWinner(plays, 'red').seat).toBe('east');
  });

  it('never lets Bull or Bear win a trick (even against the lowest 1 card)', () => {
    const plays: PlayedCard[] = [
      { seat: 'north', card: makeSuited('black', '1') },
      { seat: 'east', card: BULL },
      { seat: 'south', card: BEAR },
      { seat: 'west', card: makeSuited('green', '40k') }, // off-suit non-trump
    ];
    expect(determineTrickWinner(plays, 'red').seat).toBe('north');
  });

  it('applies Bull 2x, Bear $0, and order-matters override when both Bull and Bear are played', () => {
    // Normal trick: $40k + $30k + $15k + 11 = $85,000
    const normal = calculateTrickValue([
      { seat: 'north', card: makeSuited('red', '40k') },
      { seat: 'east', card: makeSuited('red', '30k') },
      { seat: 'south', card: makeSuited('red', '15k') },
      { seat: 'west', card: makeSuited('red', '11') },
    ]);
    expect(normal).toEqual({
      rawMoneyPoints: 85_000,
      hadBull: false,
      hadBear: false,
      multiplier: 1,
      effectiveValue: 85_000,
    });

    // Bull trick: ($40k + $30k + $15k) * 2 = $170,000
    const withBull = calculateTrickValue([
      { seat: 'north', card: makeSuited('red', '40k') },
      { seat: 'east', card: makeSuited('red', '30k') },
      { seat: 'south', card: makeSuited('red', '15k') },
      { seat: 'west', card: BULL },
    ]);
    expect(withBull).toEqual({
      rawMoneyPoints: 85_000,
      hadBull: true,
      hadBear: false,
      multiplier: 2,
      effectiveValue: 170_000,
    });

    // Bear trick: cancels to $0
    const withBear = calculateTrickValue([
      { seat: 'north', card: makeSuited('red', '40k') },
      { seat: 'east', card: makeSuited('red', '30k') },
      { seat: 'south', card: BEAR },
      { seat: 'west', card: makeSuited('red', '10k') },
    ]);
    expect(withBear).toEqual({
      rawMoneyPoints: 80_000,
      hadBull: false,
      hadBear: true,
      multiplier: 0,
      effectiveValue: 0,
    });

    // (a) Bull played earlier, Bear played later -> Bear overrides Bull -> $0!
    const bullThenBear = calculateTrickValue([
      { seat: 'north', card: makeSuited('red', '40k') },
      { seat: 'east', card: makeSuited('red', '30k') },
      { seat: 'south', card: BULL },
      { seat: 'west', card: BEAR },
    ]);
    expect(bullThenBear).toEqual({
      rawMoneyPoints: 70_000,
      hadBull: true,
      hadBear: true,
      multiplier: 0,
      effectiveValue: 0,
    });

    // (b) Bear played earlier, Bull played later -> Bull overrides Bear -> 2x ($140,000)!
    const bearThenBull = calculateTrickValue([
      { seat: 'north', card: makeSuited('red', '40k') },
      { seat: 'east', card: BEAR },
      { seat: 'south', card: makeSuited('red', '30k') },
      { seat: 'west', card: BULL },
    ]);
    expect(bearThenBull).toEqual({
      rawMoneyPoints: 70_000,
      hadBull: true,
      hadBear: true,
      multiplier: 2,
      effectiveValue: 140_000,
    });
  });
});

describe('Legal Card Validation (Following Suit, Tiger, Bull, Bear)', () => {
  function makePlayingState(
    hands: Record<Seat, Card[]>,
    trumpSuit: TrumpSuit,
    leader: Seat = 'north',
    plays: PlayedCard[] = [],
  ): GameState {
    const base = createGame({ dealer: 'west', rng: createSeededRng(3) });
    return {
      ...base,
      phase: 'playing',
      currentTurn:
        plays.length === 0
          ? leader
          : getNextSeat(plays[plays.length - 1].seat),
      hands,
      nest: [],
      buriedCards: [
        makeSuited('black', '1'),
        makeSuited('black', '2'),
        makeSuited('black', '3'),
      ],
      contract: {
        declarer: leader,
        declaringTeam: getTeam(leader),
        bidAmount: 200_000,
        trumpSuit,
      },
      currentTrick: {
        trickNumber: 1,
        leader,
        plays,
      },
    };
  }

  it('forbids leading Bull or Bear while holding other cards, but allows leading them when no other cards remain', () => {
    const stateWithOther = makePlayingState(
      {
        north: [BULL, BEAR, makeSuited('red', '7')],
        east: [makeSuited('red', '4')],
        south: [makeSuited('red', '3')],
        west: [makeSuited('red', '2')],
      },
      'green',
    );
    expect(getLegalCards(stateWithOther, 'north').map((c) => c.id)).toEqual([
      'red-7',
    ]);
    expect(() => playCard(stateWithOther, 'north', 'bull')).toThrow(GameError);
    expect(() => playCard(stateWithOther, 'north', 'bear')).toThrow(GameError);

    // Only Bull and Bear left -> allowed to lead either!
    const stateOnlyBullBear = makePlayingState(
      {
        north: [BULL, BEAR],
        east: [makeSuited('red', '4')],
        south: [makeSuited('red', '3')],
        west: [makeSuited('red', '2')],
      },
      'green',
    );
    expect(getLegalCards(stateOnlyBullBear, 'north').map((c) => c.id)).toEqual([
      'bull',
      'bear',
    ]);
    expect(() => playCard(stateOnlyBullBear, 'north', 'bull')).not.toThrow();
  });

  it('forbids playing Tiger, Bull, or Bear when holding the led non-trump color', () => {
    const state = makePlayingState(
      {
        north: [makeSuited('yellow', '15k')],
        east: [makeSuited('yellow', '4'), TIGER, BULL, BEAR],
        south: [makeSuited('green', '8')],
        west: [makeSuited('black', '8')],
      },
      'red',
      'north',
      [{ seat: 'north', card: makeSuited('yellow', '15k') }],
    );

    expect(getLegalCards(state, 'east').map((c) => c.id)).toEqual(['yellow-4']);
    expect(() => playCard(state, 'east', 'tiger')).toThrow(GameError);
    expect(() => playCard(state, 'east', 'bull')).toThrow(GameError);
    expect(() => playCard(state, 'east', 'bear')).toThrow(GameError);
  });

  it('allows playing Tiger, Bull, or Bear when void in the led color', () => {
    const state = makePlayingState(
      {
        north: [makeSuited('yellow', '15k')],
        east: [makeSuited('green', '4'), TIGER, BULL, BEAR],
        south: [makeSuited('green', '8')],
        west: [makeSuited('black', '8')],
      },
      'red',
      'north',
      [{ seat: 'north', card: makeSuited('yellow', '15k') }],
    );

    expect(getLegalCards(state, 'east')).toHaveLength(4);
  });

  it('treats Tiger as part of Trump suit when Trump is led (while Bull and Bear have no suit)', () => {
    // Red (Trump) led; East holds Tiger + Bull + Bear + Green-9 -> MUST play Tiger!
    const state1 = makePlayingState(
      {
        north: [makeSuited('red', '11')],
        east: [TIGER, BULL, BEAR, makeSuited('green', '9')],
        south: [makeSuited('green', '8')],
        west: [makeSuited('black', '8')],
      },
      'red',
      'north',
      [{ seat: 'north', card: makeSuited('red', '11') }],
    );
    expect(getLegalCards(state1, 'east').map((c) => c.id)).toEqual(['tiger']);

    // Tiger led when Red is Trump; East holds Red-4 + Bull -> MUST follow Trump (Red-4)
    const state2 = makePlayingState(
      {
        north: [TIGER],
        east: [makeSuited('red', '4'), BULL, makeSuited('green', '9')],
        south: [makeSuited('green', '8')],
        west: [makeSuited('black', '8')],
      },
      'red',
      'north',
      [{ seat: 'north', card: TIGER }],
    );
    expect(getLegalCards(state2, 'east').map((c) => c.id)).toEqual(['red-4']);
  });
});

describe('Full 13-Trick Hand Scoring (Nest Money, Bull 2x, Bear $0, Set Penalty)', () => {
  /**
   * Builds a clean 55-card deck:
   * - North: all 13 Red cards ($100k)
   * - East:  all 13 Yellow cards ($100k)
   * - South: all 13 Black cards ($100k)
   * - West:  all 13 Green cards ($100k)
   * - Nest:  Tiger, Bull, Bear ($0)
   */
  function buildCleanColorDeck(): Card[] {
    const deck: Card[] = [];
    for (const suit of ['red', 'yellow', 'black', 'green'] as const) {
      for (const spec of DEFAULT_GAME_CONFIG.ranks) {
        deck.push(makeSuited(suit, spec.id));
      }
    }
    deck.push(TIGER, BULL, BEAR);
    return deck;
  }

  it('scores a full 13-trick hand with buried Nest Money cards and Bull doubling', () => {
    let state = createGame({
      dealer: 'west',
      deckOverride: buildCleanColorDeck(),
    });

    // North bids $400,000, gets Tiger, Bull, Bear from Nest
    state = placeBid(state, 'north', 400_000);
    state = passBid(state, 'east');
    state = passBid(state, 'south');
    state = passBid(state, 'west');

    // North buries 3 plain non-Money cards (Red-1, Red-2, Red-3 -> $0 Widow), keeps Tiger + Bull + Bear + 10 Reds
    state = resolveNestAndTrump(
      state,
      'north',
      ['red-1', 'red-2', 'red-3'],
      'red',
    );

    // Play 13 tricks (first legal card each turn), sweeping after each 4-card trick resolution:
    while (state.phase === 'playing') {
      if (state.trickResolution) {
        expect(state.currentTrick?.plays).toHaveLength(4);
        expect(state.currentTurn).toBeNull();
        // Card plays must be blocked during trick resolution pause
        expect(() =>
          playCard(state, 'north', state.hands.north[0]?.id ?? 'red-1'),
        ).toThrow(GameError);
        state = sweepCompletedTrick(state);
        expect(state.lastCompletedTrick).not.toBeNull();
        expect(state.lastCompletedTrick!.plays).toHaveLength(4);
        continue;
      }
      const seat = state.currentTurn!;
      const legal = getLegalCards(state, seat);
      state = playCard(state, seat, legal[0].id);
    }

    expect(state.completedTricks).toHaveLength(13);
    const summary = state.lastHandSummary!;
    expect(summary).not.toBeNull();
    expect(summary.breakdown.NS.buriedNestPoints).toBe(0);
    expect(summary.breakdown.EW.buriedNestPoints).toBe(0);
    // Verify at least one trick had Bull multiplier 2
    const bullTrick = state.completedTricks.find((t) => t.hadBull);
    expect(bullTrick).toBeDefined();
    expect(bullTrick!.multiplier).toBe(2);
    expect(bullTrick!.cardPoints).toBe(bullTrick!.rawMoneyPoints * 2);
  });

  it('subtracts full bid when declaring team fails while defenders keep every dollar captured', () => {
    let state = createGame({
      dealer: 'west',
      deckOverride: buildCleanColorDeck(),
    });

    // North bids $350,000, but declares Yellow (East's suit!) as trump -> guaranteed set!
    state = placeBid(state, 'north', 350_000);
    state = passBid(state, 'east');
    state = passBid(state, 'south');
    state = passBid(state, 'west');

    state = resolveNestAndTrump(
      state,
      'north',
      ['red-1', 'red-2', 'red-3'],
      'yellow',
    );

    while (state.phase === 'playing') {
      if (state.trickResolution) {
        state = sweepCompletedTrick(state);
        continue;
      }
      const seat = state.currentTurn!;
      const legal = getLegalCards(state, seat);
      state = playCard(state, seat, legal[0].id);
    }

    const summary = state.lastHandSummary!;
    expect(summary.madeBid).toBe(false);
    expect(summary.breakdown.NS.scoreDelta).toBe(-350_000);
    expect(summary.breakdown.EW.scoreDelta).toBe(summary.breakdown.EW.totalEarned);
    expect(state.scores.NS).toBe(-350_000);
    expect(state.scores.EW).toBe(summary.breakdown.EW.totalEarned);
    expect(state.phase).toBe('hand_over');

    // Start hand 2 cleanly
    const hand2 = startNextHand(state, createSeededRng(77));
    expect(hand2.phase).toBe('bidding');
    expect(hand2.handNumber).toBe(2);
    expect(hand2.dealer).toBe('north');
    expect(hand2.hands.north).toHaveLength(13);
    expect(hand2.nest).toHaveLength(3);
  });

  it('tracks exact roundHistory deltas and cumulative totals across 4+ consecutive hands (made bids and sets)', () => {
    // Helper to play out all 13 tricks deterministically (first legal card each turn)
    function playFullHand(initialState: GameState): GameState {
      let s = initialState;
      while (s.phase === 'playing') {
        if (s.trickResolution) {
          s = sweepCompletedTrick(s);
          continue;
        }
        const seat = s.currentTurn!;
        const legal = getLegalCards(s, seat);
        s = playCard(s, seat, legal[0].id);
      }
      return s;
    }

    // Round 1 (Dealer: West -> North bids first):
    // North (NS) bids $250,000, buries Bear + Red-1 + Red-2 ($0 Nest), names Red trump -> NS MAKES bid!
    let state = createGame({
      dealer: 'west',
      deckOverride: buildCleanColorDeck(),
    });
    state = placeBid(state, 'north', 250_000);
    state = passBid(state, 'east');
    state = passBid(state, 'south');
    state = passBid(state, 'west');
    state = resolveNestAndTrump(
      state,
      'north',
      ['red-1', 'red-2', 'red-3'],
      'red',
    );
    state = playFullHand(state);

    expect(state.phase).toBe('hand_over');
    expect(state.roundHistory).toHaveLength(1);
    const r1 = state.roundHistory[0];
    expect(r1.roundNumber).toBe(1);
    expect(r1.declarerTeam).toBe('NS');
    expect(r1.declarerSeat).toBe('north');
    expect(r1.trumpSuit).toBe('red');
    expect(r1.bidAmount).toBe(250_000);
    expect(r1.contractMade).toBe(true);
    expect(r1.nsCaptured).toBeGreaterThanOrEqual(250_000);
    expect(r1.nsRoundDelta).toBe(r1.nsCaptured);
    expect(r1.ewRoundDelta).toBe(r1.ewCaptured);
    expect(r1.nsCumulative).toBe(r1.nsRoundDelta);
    expect(r1.ewCumulative).toBe(r1.ewRoundDelta);

    // Round 2 (Dealer: North -> East bids first):
    // East (EW) bids $350,000, names Red (North's suit!) as trump -> EW GETS SET!
    state = startNextHand(state, createSeededRng(2), buildCleanColorDeck());
    state = placeBid(state, 'east', 350_000);
    state = passBid(state, 'south');
    state = passBid(state, 'west');
    state = passBid(state, 'north');
    state = resolveNestAndTrump(
      state,
      'east',
      ['yellow-1', 'yellow-2', 'yellow-3'],
      'red',
    );
    state = playFullHand(state);

    expect(state.phase).toBe('hand_over');
    expect(state.roundHistory).toHaveLength(2);
    const r2 = state.roundHistory[1];
    expect(r2.roundNumber).toBe(2);
    expect(r2.declarerTeam).toBe('EW');
    expect(r2.declarerSeat).toBe('east');
    expect(r2.trumpSuit).toBe('red');
    expect(r2.bidAmount).toBe(350_000);
    expect(r2.contractMade).toBe(false);
    expect(r2.ewRoundDelta).toBe(-350_000);
    expect(r2.nsRoundDelta).toBe(r2.nsCaptured);
    expect(r2.nsCumulative).toBe(r1.nsCumulative + r2.nsRoundDelta);
    expect(r2.ewCumulative).toBe(r1.ewCumulative - 350_000);

    // Round 3 (Dealer: East -> South bids first):
    // South (NS) bids $350,000, names Yellow (East's suit!) as trump -> NS GETS SET!
    state = startNextHand(state, createSeededRng(3), buildCleanColorDeck());
    state = placeBid(state, 'south', 350_000);
    state = passBid(state, 'west');
    state = passBid(state, 'north');
    state = passBid(state, 'east');
    state = resolveNestAndTrump(
      state,
      'south',
      ['black-1', 'black-2', 'black-3'],
      'yellow',
    );
    state = playFullHand(state);

    expect(state.phase).toBe('hand_over');
    expect(state.roundHistory).toHaveLength(3);
    const r3 = state.roundHistory[2];
    expect(r3.roundNumber).toBe(3);
    expect(r3.declarerTeam).toBe('NS');
    expect(r3.declarerSeat).toBe('south');
    expect(r3.trumpSuit).toBe('yellow');
    expect(r3.bidAmount).toBe(350_000);
    expect(r3.contractMade).toBe(false);
    expect(r3.nsRoundDelta).toBe(-350_000);
    expect(r3.ewRoundDelta).toBe(r3.ewCaptured);
    expect(r3.nsCumulative).toBe(r2.nsCumulative - 350_000);
    expect(r3.ewCumulative).toBe(r2.ewCumulative + r3.ewRoundDelta);

    // Round 4 (Dealer: South -> West bids first):
    // West (EW) bids $200,000, buries 3 plain non-Money cards (Green-1, Green-2, Green-3), names Green trump -> EW MAKES bid!
    state = startNextHand(state, createSeededRng(4), buildCleanColorDeck());
    state = placeBid(state, 'west', 200_000);
    state = passBid(state, 'north');
    state = passBid(state, 'east');
    state = passBid(state, 'south');
    state = resolveNestAndTrump(
      state,
      'west',
      ['green-1', 'green-2', 'green-3'],
      'green',
    );
    state = playFullHand(state);

    expect(state.roundHistory).toHaveLength(4);
    const r4 = state.roundHistory[3];
    expect(r4.roundNumber).toBe(4);
    expect(r4.declarerTeam).toBe('EW');
    expect(r4.declarerSeat).toBe('west');
    expect(r4.trumpSuit).toBe('green');
    expect(r4.bidAmount).toBe(200_000);
    expect(r4.contractMade).toBe(true);
    expect(r4.ewCaptured).toBeGreaterThanOrEqual(200_000);
    expect(r4.ewRoundDelta).toBe(r4.ewCaptured);
    expect(r4.nsRoundDelta).toBe(r4.nsCaptured);
    expect(r4.nsCumulative).toBe(r3.nsCumulative + r4.nsRoundDelta);
    expect(r4.ewCumulative).toBe(r3.ewCumulative + r4.ewRoundDelta);

    // Final invariant: sum of all round deltas === cumulative totals === state.scores
    const totalNsDelta = state.roundHistory.reduce(
      (sum, r) => sum + r.nsRoundDelta,
      0,
    );
    const totalEwDelta = state.roundHistory.reduce(
      (sum, r) => sum + r.ewRoundDelta,
      0,
    );
    expect(totalNsDelta).toBe(r4.nsCumulative);
    expect(totalEwDelta).toBe(r4.ewCumulative);
    expect(state.scores).toEqual({
      NS: r4.nsCumulative,
      EW: r4.ewCumulative,
    });
  });
});
