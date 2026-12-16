import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GAME_CONFIG,
  calculateDeckPoints,
  calculateHandTotalPoints,
  getCardPoints,
  validateGameConfig,
} from './config.js';
import {
  GameError,
  createDeck,
  createGame,
  determineTrickWinner,
  getLegalCards,
  getNextSeat,
  getTeam,
  passBid,
  placeBid,
  playCard,
  resolveKittyAndTrump,
  shuffleDeck,
  startNextHand,
} from './engine.js';
import { Card, GameState, PlayedCard, SEATS, Seat, TrumpSuit } from './types.js';

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function makeSuited(
  suit: 'diamonds' | 'spades' | 'hearts' | 'clubs',
  denomination:
    | 10_000
    | 20_000
    | 30_000
    | 40_000
    | 50_000
    | 60_000
    | 70_000
    | 80_000
    | 90_000
    | 100_000
    | 110_000
    | 120_000,
): Card {
  return {
    id: `${suit}-${denomination}`,
    kind: 'suited',
    suit,
    denomination,
  };
}

const BULL_1: Card = { id: 'bull-1', kind: 'bull', bullIndex: 1 };
const BULL_2: Card = { id: 'bull-2', kind: 'bull', bullIndex: 2 };

describe('Deck creation, scoring config, and dealing', () => {
  it('creates an exact 50-card Make a Million deck', () => {
    const deck = createDeck();
    expect(deck).toHaveLength(50);

    const uniqueIds = new Set(deck.map((c) => c.id));
    expect(uniqueIds.size).toBe(50);

    const suited = deck.filter((c) => c.kind === 'suited');
    const bulls = deck.filter((c) => c.kind === 'bull');
    expect(suited).toHaveLength(48);
    expect(bulls).toHaveLength(2);

    for (const suit of DEFAULT_GAME_CONFIG.suits) {
      const suitCards = suited.filter(
        (c) => c.kind === 'suited' && c.suit === suit,
      );
      expect(suitCards).toHaveLength(12);
    }
  });

  it('has card points + last-trick bonus totaling exactly $1,000,000', () => {
    expect(calculateDeckPoints(DEFAULT_GAME_CONFIG)).toBe(900_000);
    expect(DEFAULT_GAME_CONFIG.lastTrickBonus).toBe(100_000);
    expect(calculateHandTotalPoints(DEFAULT_GAME_CONFIG)).toBe(1_000_000);

    const deck = createDeck();
    const deckSum = deck.reduce((sum, c) => sum + getCardPoints(c), 0);
    expect(deckSum).toBe(900_000);
    expect(() => validateGameConfig(DEFAULT_GAME_CONFIG)).not.toThrow();
  });

  it('deals 12 cards to each player and 2 cards to the kitty without duplicates', () => {
    const state = createGame({ dealer: 'north', rng: createSeededRng(42) });

    expect(state.phase).toBe('bidding');
    expect(state.dealer).toBe('north');
    expect(state.currentTurn).toBe('east'); // left of dealer
    expect(state.kitty).toHaveLength(2);

    const allDealt: Card[] = [...state.kitty];
    for (const seat of SEATS) {
      expect(state.hands[seat]).toHaveLength(12);
      allDealt.push(...state.hands[seat]);
    }
    expect(allDealt).toHaveLength(50);
    expect(new Set(allDealt.map((c) => c.id)).size).toBe(50);
  });

  it('produces deterministic shuffles with a seeded RNG', () => {
    const deck = createDeck();
    const s1 = shuffleDeck(deck, createSeededRng(12345));
    const s2 = shuffleDeck(deck, createSeededRng(12345));
    expect(s1.map((c) => c.id)).toEqual(s2.map((c) => c.id));
  });
});

describe('Bidding phase', () => {
  it('enforces turn order, minimum/maximum bids, increments, and skips passed seats', () => {
    let state = createGame({ dealer: 'north', rng: createSeededRng(1) });
    expect(state.currentTurn).toBe('east');

    // Out-of-turn bid rejected
    expect(() => placeBid(state, 'south', 550_000)).toThrow(GameError);

    // Below minimum bid rejected
    expect(() => placeBid(state, 'east', 540_000)).toThrow(GameError);

    // Non-$10k increment rejected
    expect(() => placeBid(state, 'east', 555_000)).toThrow(GameError);

    // Above maximum bid rejected
    expect(() => placeBid(state, 'east', 1_010_000)).toThrow(GameError);

    // East bids $550,000
    state = placeBid(state, 'east', 550_000);
    expect(state.bidding.highestBid).toBe(550_000);
    expect(state.bidding.highestBidder).toBe('east');
    expect(state.currentTurn).toBe('south');

    // South cannot match highest bid
    expect(() => placeBid(state, 'south', 550_000)).toThrow(GameError);

    // South passes
    state = passBid(state, 'south');
    expect(state.currentTurn).toBe('west');

    // West bids $600,000
    state = placeBid(state, 'west', 600_000);
    expect(state.currentTurn).toBe('north');

    // North passes
    state = passBid(state, 'north');
    expect(state.currentTurn).toBe('east'); // South already passed, East is still active

    // East bids $650,000 -> skips South and goes to West
    state = placeBid(state, 'east', 650_000);
    expect(state.currentTurn).toBe('west');

    // West passes -> 3 players passed, East wins contract and gets kitty
    state = passBid(state, 'west');
    expect(state.phase).toBe('kitty_and_trump');
    expect(state.currentTurn).toBe('east');
    expect(state.contract).toEqual({
      declarer: 'east',
      declaringTeam: 'EW',
      bidAmount: 650_000,
      trumpSuit: null,
    });
    expect(state.hands.east).toHaveLength(14);
    expect(state.kitty).toHaveLength(0);
  });

  it('redeals and rotates dealer clockwise when all 4 players pass', () => {
    const initial = createGame({ dealer: 'north', rng: createSeededRng(7) });
    let state = passBid(initial, 'east');
    state = passBid(state, 'south');
    state = passBid(state, 'west');
    state = passBid(state, 'north', createSeededRng(99));

    expect(state.phase).toBe('bidding');
    expect(state.redealCount).toBe(1);
    expect(state.dealer).toBe('east');
    expect(state.currentTurn).toBe('south');
    expect(state.bidding.history).toHaveLength(0);
    expect(state.bidding.passedSeats).toHaveLength(0);
    expect(state.hands.north).toHaveLength(12);
    expect(state.kitty).toHaveLength(2);
  });

  it('allows bidding up to $1,000,000 and forces remaining players to pass', () => {
    let state = createGame({ dealer: 'west', rng: createSeededRng(10) });
    state = placeBid(state, 'north', 1_000_000);
    expect(() => placeBid(state, 'east', 1_010_000)).toThrow(GameError);

    state = passBid(state, 'east');
    state = passBid(state, 'south');
    state = passBid(state, 'west');

    expect(state.phase).toBe('kitty_and_trump');
    expect(state.contract?.declarer).toBe('north');
    expect(state.contract?.bidAmount).toBe(1_000_000);
  });
});

describe('Kitty and Trump phase', () => {
  function setupKittyPhase(): GameState {
    let state = createGame({ dealer: 'north', rng: createSeededRng(21) });
    state = placeBid(state, 'east', 600_000);
    state = passBid(state, 'south');
    state = passBid(state, 'west');
    state = passBid(state, 'north');
    return state;
  }

  it('lets high bidder bury 2 cards and name trump (or No Trump), then lead trick 1', () => {
    const state = setupKittyPhase();
    const buryIds = [state.hands.east[0].id, state.hands.east[1].id];

    // Wrong seat rejected
    expect(() =>
      resolveKittyAndTrump(state, 'north', buryIds, 'spades'),
    ).toThrow(GameError);

    // Wrong count rejected
    expect(() =>
      resolveKittyAndTrump(state, 'east', [buryIds[0]], 'spades'),
    ).toThrow(GameError);

    // Duplicate card rejected
    expect(() =>
      resolveKittyAndTrump(state, 'east', [buryIds[0], buryIds[0]], 'spades'),
    ).toThrow(GameError);

    // Card not in hand rejected
    const otherSeatCard = state.hands.north[0].id;
    expect(() =>
      resolveKittyAndTrump(state, 'east', [buryIds[0], otherSeatCard], 'spades'),
    ).toThrow(GameError);

    // Valid resolution with No Trump
    const playing = resolveKittyAndTrump(state, 'east', buryIds, 'no_trump');
    expect(playing.phase).toBe('playing');
    expect(playing.hands.east).toHaveLength(12);
    expect(playing.buriedCards.map((c) => c.id)).toEqual(buryIds);
    expect(playing.contract?.trumpSuit).toBe('no_trump');
    expect(playing.currentTurn).toBe('east');
    expect(playing.currentTrick?.trickNumber).toBe(1);
    expect(playing.currentTrick?.leader).toBe('east');
  });
});

describe('Bull tie-breaking and trick winner determination', () => {
  it('lets highest card of led suit win when no trumps or Bulls are played', () => {
    const plays: PlayedCard[] = [
      { seat: 'north', card: makeSuited('hearts', 60_000) },
      { seat: 'east', card: makeSuited('hearts', 110_000) },
      { seat: 'south', card: makeSuited('clubs', 120_000) }, // off-suit high card
      { seat: 'west', card: makeSuited('hearts', 90_000) },
    ];
    expect(determineTrickWinner(plays, 'spades').seat).toBe('east');
  });

  it('lets a suited trump beat a higher non-trump card', () => {
    const plays: PlayedCard[] = [
      { seat: 'north', card: makeSuited('hearts', 120_000) },
      { seat: 'east', card: makeSuited('spades', 10_000) },
      { seat: 'south', card: makeSuited('spades', 30_000) },
      { seat: 'west', card: makeSuited('hearts', 100_000) },
    ];
    expect(determineTrickWinner(plays, 'spades').seat).toBe('south');
  });

  it('treats Bull as higher than the $120k trump card', () => {
    const plays: PlayedCard[] = [
      { seat: 'north', card: makeSuited('spades', 120_000) },
      { seat: 'east', card: BULL_1 },
      { seat: 'south', card: makeSuited('spades', 110_000) },
      { seat: 'west', card: makeSuited('hearts', 120_000) },
    ];
    expect(determineTrickWinner(plays, 'spades').seat).toBe('east');
  });

  it('breaks Bull ties in favor of the SECOND Bull played (regardless of Bull index)', () => {
    // Bull-2 played first, Bull-1 played fourth -> fourth player (west) wins
    const plays1: PlayedCard[] = [
      { seat: 'north', card: BULL_2 },
      { seat: 'east', card: makeSuited('spades', 120_000) },
      { seat: 'south', card: makeSuited('spades', 110_000) },
      { seat: 'west', card: BULL_1 },
    ];
    expect(determineTrickWinner(plays1, 'spades').seat).toBe('west');

    // Bull-1 played second, Bull-2 played third -> third player (south) wins
    const plays2: PlayedCard[] = [
      { seat: 'north', card: makeSuited('diamonds', 100_000) },
      { seat: 'east', card: BULL_1 },
      { seat: 'south', card: BULL_2 },
      { seat: 'west', card: makeSuited('diamonds', 120_000) },
    ];
    expect(determineTrickWinner(plays2, 'hearts').seat).toBe('south');

    // Also applies in No Trump
    expect(determineTrickWinner(plays2, 'no_trump').seat).toBe('south');
  });

  it('lets a single Bull beat suited cards in No Trump', () => {
    const plays: PlayedCard[] = [
      { seat: 'north', card: makeSuited('clubs', 120_000) },
      { seat: 'east', card: makeSuited('clubs', 100_000) },
      { seat: 'south', card: BULL_1 },
      { seat: 'west', card: makeSuited('clubs', 90_000) },
    ];
    expect(determineTrickWinner(plays, 'no_trump').seat).toBe('south');
  });
});

describe('Legal card validation (following suit & Bulls)', () => {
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
      currentTurn: plays.length === 0 ? leader : getNextSeat(plays[plays.length - 1].seat),
      hands,
      kitty: [],
      buriedCards: [makeSuited('clubs', 30_000), makeSuited('clubs', 60_000)],
      contract: {
        declarer: leader,
        declaringTeam: getTeam(leader),
        bidAmount: 600_000,
        trumpSuit,
      },
      currentTrick: {
        trickNumber: 1,
        leader,
        plays,
      },
    };
  }

  it('requires following the led non-trump suit even when holding trumps or a Bull', () => {
    const state = makePlayingState(
      {
        north: [makeSuited('hearts', 80_000)],
        east: [
          makeSuited('hearts', 40_000),
          makeSuited('spades', 120_000),
          BULL_1,
        ],
        south: [makeSuited('clubs', 50_000)],
        west: [makeSuited('diamonds', 50_000)],
      },
      'spades',
      'north',
      [{ seat: 'north', card: makeSuited('hearts', 80_000) }],
    );

    const legal = getLegalCards(state, 'east');
    expect(legal.map((c) => c.id)).toEqual(['hearts-40000']);

    expect(() => playCard(state, 'east', 'bull-1')).toThrow(GameError);
    expect(() => playCard(state, 'east', 'spades-120000')).toThrow(GameError);
    expect(() => playCard(state, 'east', 'hearts-40000')).not.toThrow();
  });

  it('allows playing any card (including trump or Bull) when void in the led suit', () => {
    const state = makePlayingState(
      {
        north: [makeSuited('hearts', 80_000)],
        east: [
          makeSuited('spades', 50_000),
          makeSuited('clubs', 20_000),
          BULL_1,
        ],
        south: [makeSuited('clubs', 50_000)],
        west: [makeSuited('diamonds', 50_000)],
      },
      'spades',
      'north',
      [{ seat: 'north', card: makeSuited('hearts', 80_000) }],
    );

    const legal = getLegalCards(state, 'east');
    expect(legal).toHaveLength(3);
  });

  it('treats Bulls as part of the trump suit when trump or a Bull is led', () => {
    // Suited trump led, East holds only Bull-1 + off-suit -> must play Bull-1
    const state1 = makePlayingState(
      {
        north: [makeSuited('spades', 70_000)],
        east: [BULL_1, makeSuited('hearts', 100_000)],
        south: [makeSuited('clubs', 50_000)],
        west: [makeSuited('diamonds', 50_000)],
      },
      'spades',
      'north',
      [{ seat: 'north', card: makeSuited('spades', 70_000) }],
    );
    expect(getLegalCards(state1, 'east').map((c) => c.id)).toEqual(['bull-1']);

    // Bull-1 led when spades is trump, East holds spades-30k + hearts-100k -> must follow trump (spades)
    const state2 = makePlayingState(
      {
        north: [BULL_1],
        east: [makeSuited('spades', 30_000), makeSuited('hearts', 100_000)],
        south: [makeSuited('clubs', 50_000)],
        west: [makeSuited('diamonds', 50_000)],
      },
      'spades',
      'north',
      [{ seat: 'north', card: BULL_1 }],
    );
    expect(getLegalCards(state2, 'east').map((c) => c.id)).toEqual([
      'spades-30000',
    ]);
  });

  it('requires following Bull with the other Bull when a Bull is led in No Trump', () => {
    const state = makePlayingState(
      {
        north: [BULL_1],
        east: [BULL_2, makeSuited('hearts', 100_000)],
        south: [makeSuited('clubs', 50_000)],
        west: [makeSuited('diamonds', 50_000)],
      },
      'no_trump',
      'north',
      [{ seat: 'north', card: BULL_1 }],
    );
    expect(getLegalCards(state, 'east').map((c) => c.id)).toEqual(['bull-2']);
  });
});

describe('Full hand scoring and match completion', () => {
  /**
   * Builds a deterministic 50-card deck arranged so that:
   * - North holds all 12 spades ($10k..$120k) -> 220k points
   * - East holds all 12 hearts ($10k..$120k)  -> 220k points
   * - South holds all 12 clubs ($10k..$120k)  -> 220k points
   * - West holds all 12 diamonds ($10k..$120k)-> 220k points
   * - Kitty holds Bull-1 ($10k) and Bull-2 ($10k) -> 20k points
   */
  function buildCleanSuitDeck(): Card[] {
    const suits: Array<'spades' | 'hearts' | 'clubs' | 'diamonds'> = [
      'spades',
      'hearts',
      'clubs',
      'diamonds',
    ];
    const deck: Card[] = [];
    for (const suit of suits) {
      for (const denom of DEFAULT_GAME_CONFIG.denominations) {
        deck.push(makeSuited(suit, denom));
      }
    }
    deck.push(BULL_1, BULL_2);
    return deck;
  }

  it('awards full captured + buried kitty + last-trick bonus when declarer makes bid', () => {
    // Dealer is west -> north bids first
    let state = createGame({
      dealer: 'west',
      deckOverride: buildCleanSuitDeck(),
    });

    // North bids $850,000, others pass -> North (NS) gets both Bulls from kitty
    state = placeBid(state, 'north', 850_000);
    state = passBid(state, 'east');
    state = passBid(state, 'south');
    state = passBid(state, 'west');

    // North buries Bull-1 ($10k) and Spades-$100k ($100k) = $110,000 in kitty, names Spades trump
    state = resolveKittyAndTrump(
      state,
      'north',
      ['bull-1', 'spades-100000'],
      'spades',
    );

    // North has 11 spades + Bull-2 (all trumps!), so North wins all 12 tricks -> $1,000,000!
    while (state.phase === 'playing') {
      const seat = state.currentTurn!;
      const legal = getLegalCards(state, seat);
      state = playCard(state, seat, legal[0].id);
    }

    expect(state.phase).toBe('game_over');
    expect(state.winner).toBe('NS');
    expect(state.lastHandSummary).not.toBeNull();
    expect(state.lastHandSummary!.madeBid).toBe(true);
    expect(state.lastHandSummary!.breakdown.NS.buriedKittyPoints).toBe(110_000);
    expect(state.lastHandSummary!.breakdown.NS.lastTrickBonus).toBe(100_000);
    expect(state.lastHandSummary!.breakdown.NS.capturedCardPoints).toBe(790_000);
    expect(state.lastHandSummary!.breakdown.NS.totalEarned).toBe(1_000_000);
    expect(state.lastHandSummary!.breakdown.EW.totalEarned).toBe(0);
    expect(state.scores).toEqual({ NS: 1_000_000, EW: 0 });
  });

  it('subtracts bid from declaring team when they fail their bid while defenders keep earned points', () => {
    let state = createGame({
      dealer: 'west',
      deckOverride: buildCleanSuitDeck(),
    });

    // North bids $700,000 (NS declares), but names Hearts (East's suit!) as trump!
    state = placeBid(state, 'north', 700_000);
    state = passBid(state, 'east');
    state = passBid(state, 'south');
    state = passBid(state, 'west');

    // North buries two zero-point spades ($30k, $60k) and names Hearts trump
    state = resolveKittyAndTrump(
      state,
      'north',
      ['spades-30000', 'spades-60000'],
      'hearts',
    );

    // Play all 12 tricks deterministically (highest legal card first)
    while (state.phase === 'playing') {
      const seat = state.currentTurn!;
      const legal = getLegalCards(state, seat);
      state = playCard(state, seat, legal[0].id);
    }

    const summary = state.lastHandSummary!;
    expect(summary.madeBid).toBe(false);
    expect(
      summary.breakdown.NS.totalEarned + summary.breakdown.EW.totalEarned,
    ).toBe(1_000_000);
    expect(summary.breakdown.NS.totalEarned).toBeLessThan(700_000);

    // Declaring team loses their bid amount; defending team keeps their earned points
    expect(summary.breakdown.NS.scoreDelta).toBe(-700_000);
    expect(summary.breakdown.EW.scoreDelta).toBe(summary.breakdown.EW.totalEarned);
    expect(state.scores.NS).toBe(-700_000);
    expect(state.scores.EW).toBe(summary.breakdown.EW.totalEarned);

    // Since neither team reached $1,000,000, hand_over allows starting hand 2
    expect(state.phase).toBe('hand_over');
    expect(state.winner).toBeNull();

    const hand2 = startNextHand(state, createSeededRng(55));
    expect(hand2.phase).toBe('bidding');
    expect(hand2.handNumber).toBe(2);
    expect(hand2.dealer).toBe('north'); // rotated from west
    expect(hand2.currentTurn).toBe('east');
    expect(hand2.scores).toEqual(state.scores);
  });
});
