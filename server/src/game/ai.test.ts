import { describe, expect, it } from 'vitest';
import {
  applyAiTurn,
  canLaterOpponentTrumpSuit,
  chooseAiBidAction,
  chooseAiCard,
  chooseAiNestAndTrump,
  countSuitLeads,
  estimateHandBidCap,
  getFortyPlayedBySuit,
  inferKnownVoids,
} from './ai.js';
import { RANK_SPEC_BY_ID } from './config.js';
import {
  createGame,
  getLegalCards,
  getTeam,
  getValidBidBounds,
  passBid,
  placeBid,
  playCard,
  resolveNestAndTrump,
  startNextHand,
  sweepCompletedTrick,
} from './engine.js';
import { Card, GameState, RankId, SEATS, Suit } from './types.js';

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

describe('AI bots — official 55-card Make a Million legality and tactics', () => {
  it('plays 15 complete full games (4 AI bots) to $1,000,000 with 100% legal moves', () => {
    for (let seed = 1; seed <= 15; seed++) {
      const rng = createSeededRng(seed * 6151);
      let state = createGame({ dealer: SEATS[seed % 4], rng });
      let handGuard = 0;

      while (state.phase !== 'game_over') {
        expect(handGuard).toBeLessThan(60);
        handGuard++;

        let actionGuard = 0;
        while (state.phase !== 'hand_over' && state.phase !== 'game_over') {
          expect(actionGuard).toBeLessThan(300);
          actionGuard++;

          if (state.trickResolution) {
            expect(state.currentTrick?.plays).toHaveLength(4);
            state = sweepCompletedTrick(state);
            continue;
          }

          const seat = state.currentTurn!;
          expect(seat).not.toBeNull();

          if (state.phase === 'bidding') {
            const decision = chooseAiBidAction(state, seat);
            if (decision.type === 'bid') {
              const bounds = getValidBidBounds(state);
              expect(bounds).not.toBeNull();
              expect(decision.amount).toBeGreaterThanOrEqual(bounds!.min);
              expect(decision.amount).toBeLessThanOrEqual(bounds!.max);
              expect(decision.amount % bounds!.multiple).toBe(0);
              state = placeBid(state, seat, decision.amount);
            } else {
              state = passBid(state, seat, rng);
            }
          } else if (state.phase === 'nest_and_trump') {
            const decision = chooseAiNestAndTrump(state, seat);
            expect(['red', 'yellow', 'black', 'green']).toContain(
              decision.trumpSuit,
            );
            expect(decision.buryCardIds).toHaveLength(3);
            expect(new Set(decision.buryCardIds).size).toBe(3);
            const handIds = new Set(state.hands[seat].map((c) => c.id));
            for (const id of decision.buryCardIds) {
              expect(handIds.has(id)).toBe(true);
            }
            state = resolveNestAndTrump(
              state,
              seat,
              decision.buryCardIds,
              decision.trumpSuit,
            );
          } else if (state.phase === 'playing') {
            const legal = getLegalCards(state, seat);
            const chosen = chooseAiCard(state, seat);
            expect(legal.some((c) => c.id === chosen.id)).toBe(true);
            state = playCard(state, seat, chosen.id);
          }
        }

        expect(state.completedTricks).toHaveLength(13);
        expect(state.lastHandSummary).not.toBeNull();

        if (state.phase === 'hand_over') {
          state = startNextHand(state, rng);
        }
      }

      expect(state.phase).toBe('game_over');
      expect(state.winner).not.toBeNull();
      expect(state.scores[state.winner!]).toBeGreaterThanOrEqual(1_000_000);
    }
  });

  it('plays Bull onto a big Money trick that partner is safely winning', () => {
    const base = createGame({ dealer: 'west', rng: createSeededRng(2) });
    // North (partner of South) played Tiger, East played $40k, West played $30k; South is 4th seat and void in yellow
    const state: GameState = {
      ...base,
      phase: 'playing',
      currentTurn: 'south',
      contract: {
        declarer: 'north',
        declaringTeam: getTeam('north'),
        bidAmount: 250_000,
        trumpSuit: 'red',
      },
      hands: {
        north: [makeSuited('red', '11')],
        east: [makeSuited('green', '4')],
        south: [BULL, makeSuited('green', '2'), makeSuited('black', '3')],
        west: [makeSuited('black', '4')],
      },
      currentTrick: {
        trickNumber: 3,
        leader: 'east',
        plays: [
          { seat: 'east', card: makeSuited('yellow', '40k') },
          { seat: 'north', card: TIGER },
          { seat: 'west', card: makeSuited('yellow', '30k') },
        ],
      },
    };

    const chosen = chooseAiCard(state, 'south');
    expect(chosen.id).toBe('bull');
  });

  it('plays Bull AFTER an opponent Bear when partner is winning a Money trick to flip $0 -> 2x', () => {
    const base = createGame({ dealer: 'west', rng: createSeededRng(22) });
    // North (partner) played Tiger winning $40k, West (opponent) dumped Bear -> South plays Bull last to override Bear to 2x!
    const state: GameState = {
      ...base,
      phase: 'playing',
      currentTurn: 'south',
      contract: {
        declarer: 'north',
        declaringTeam: getTeam('north'),
        bidAmount: 250_000,
        trumpSuit: 'red',
      },
      hands: {
        north: [makeSuited('red', '11')],
        east: [makeSuited('green', '4')],
        south: [BULL, makeSuited('green', '2'), makeSuited('black', '3')],
        west: [makeSuited('black', '4')],
      },
      currentTrick: {
        trickNumber: 5,
        leader: 'east',
        plays: [
          { seat: 'east', card: makeSuited('yellow', '40k') },
          { seat: 'north', card: TIGER },
          { seat: 'west', card: BEAR },
        ],
      },
    };

    const chosen = chooseAiCard(state, 'south');
    expect(chosen.id).toBe('bull');
  });

  it('dumps Bear onto a big Money trick that opponents are winning', () => {
    const base = createGame({ dealer: 'west', rng: createSeededRng(3) });
    // East (opponent) played Tiger winning $70k; South is 4th seat, void in yellow, holds Bear
    const state: GameState = {
      ...base,
      phase: 'playing',
      currentTurn: 'south',
      contract: {
        declarer: 'east',
        declaringTeam: 'EW',
        bidAmount: 250_000,
        trumpSuit: 'red',
      },
      hands: {
        north: [makeSuited('red', '11')],
        east: [makeSuited('green', '4')],
        south: [BEAR, makeSuited('green', '2'), makeSuited('black', '3')],
        west: [makeSuited('black', '4')],
      },
      currentTrick: {
        trickNumber: 4,
        leader: 'west',
        plays: [
          { seat: 'west', card: makeSuited('yellow', '40k') },
          { seat: 'north', card: makeSuited('yellow', '30k') },
          { seat: 'east', card: TIGER },
        ],
      },
    };

    const chosen = chooseAiCard(state, 'south');
    expect(chosen.id).toBe('bear');
  });

  it('avoids burying Tiger, Bull, Bear, and Money cards unnecessarily in the 3-card Nest', () => {
    let state = createGame({ dealer: 'north', rng: createSeededRng(11) });
    state = placeBid(state, 'east', 200_000);
    state = passBid(state, 'south');
    state = passBid(state, 'west');
    state = passBid(state, 'north');

    const customHand: Card[] = [
      TIGER,
      BULL,
      BEAR,
      makeSuited('red', '40k'),
      makeSuited('red', '30k'),
      makeSuited('red', '15k'),
      makeSuited('red', '11'),
      makeSuited('red', '10k'),
      makeSuited('red', '9'),
      makeSuited('yellow', '40k'),
      makeSuited('green', '30k'),
      makeSuited('black', '15k'),
      makeSuited('black', '1'),
      makeSuited('green', '2'),
      makeSuited('yellow', '3'),
      makeSuited('black', '4'),
    ];

    const customState: GameState = {
      ...state,
      hands: {
        ...state.hands,
        east: customHand,
      },
    };

    const decision = chooseAiNestAndTrump(customState, 'east');
    expect(decision.trumpSuit).toBe('red');
    expect(decision.buryCardIds).toHaveLength(3);
    expect(decision.buryCardIds).not.toContain('tiger');
    expect(decision.buryCardIds).not.toContain('bull');
    expect(decision.buryCardIds).not.toContain('bear');
    expect(decision.buryCardIds).not.toContain('yellow-40k');
    expect(decision.buryCardIds).not.toContain('green-30k');
    expect(decision.buryCardIds).not.toContain('black-15k');

    // Also verify applyAiTurn advances seamlessly
    const next = applyAiTurn(customState, 'east', createSeededRng(5));
    expect(next.phase).toBe('playing');
    expect(next.buriedCards).toHaveLength(3);
  });

  it('infers suit voids from prior tricks (off-suit color or Bear) and avoids leading high Money into a known opponent ruff', () => {
    const base = createGame({ dealer: 'west', rng: createSeededRng(41) });

    // Completed Trick 1: Green was led; West played Bear (proving West is void in Green!)
    const trick1 = {
      trickNumber: 1,
      leader: 'north' as const,
      plays: [
        { seat: 'north' as const, card: makeSuited('green', '11') },
        { seat: 'east' as const, card: makeSuited('green', '7') },
        { seat: 'south' as const, card: makeSuited('green', '4') },
        { seat: 'west' as const, card: BEAR },
      ],
      winner: 'north' as const,
      winnerTeam: 'NS' as const,
      rawMoneyPoints: 0,
      hadBull: false,
      hadBear: true,
      multiplier: 0 as const,
      cardPoints: 0,
    };

    // Trick 2: South is on lead holding Green $40k, Green $30k, and safe Yellow 3 (Red is trump)
    const state: GameState = {
      ...base,
      phase: 'playing',
      currentTurn: 'south',
      contract: {
        declarer: 'north',
        declaringTeam: 'NS',
        bidAmount: 225_000,
        trumpSuit: 'red',
      },
      completedTricks: [trick1],
      hands: {
        north: [makeSuited('yellow', '11')],
        east: [makeSuited('yellow', '9')],
        south: [
          makeSuited('green', '40k'),
          makeSuited('green', '30k'),
          makeSuited('yellow', '3'),
        ],
        west: [makeSuited('red', '8')],
      },
      currentTrick: {
        trickNumber: 2,
        leader: 'south',
        plays: [],
      },
    };

    const voids = inferKnownVoids(state);
    expect(voids.west.has('green')).toBe(true);
    expect(voids.west.has('red')).toBe(false);
    expect(canLaterOpponentTrumpSuit(state, 'south', 'green', voids)).toBe(true);
    expect(canLaterOpponentTrumpSuit(state, 'south', 'yellow', voids)).toBe(false);

    // South must NOT lead Green $40k or $30k into West's known Green void + Red trump!
    const chosen = chooseAiCard(state, 'south');
    expect(chosen.id).toBe('yellow-3');
  });

  it('draws out opposing trumps before leading big side-suit Money cards', () => {
    const base = createGame({ dealer: 'west', rng: createSeededRng(42) });

    // South is on lead holding Tiger + Red trumps + Green $40k while opponents still hold trumps
    const state: GameState = {
      ...base,
      phase: 'playing',
      currentTurn: 'south',
      contract: {
        declarer: 'south',
        declaringTeam: 'NS',
        bidAmount: 250_000,
        trumpSuit: 'red',
      },
      completedTricks: [],
      hands: {
        north: [makeSuited('yellow', '8')],
        east: [makeSuited('red', '7')],
        south: [
          TIGER,
          makeSuited('red', '11'),
          makeSuited('green', '40k'),
          makeSuited('yellow', '2'),
        ],
        west: [makeSuited('red', '4')],
      },
      currentTrick: {
        trickNumber: 1,
        leader: 'south',
        plays: [],
      },
    };

    const chosen = chooseAiCard(state, 'south');
    expect(chosen.id).toBe('tiger');
  });

  it('avoids playing a high Money card when following a non-trump suit that a later opponent is known void in and can trump', () => {
    const base = createGame({ dealer: 'west', rng: createSeededRng(43) });

    // Trick 1 proved West is void in Green (West played Black 1 on a Green lead)
    const trick1 = {
      trickNumber: 1,
      leader: 'north' as const,
      plays: [
        { seat: 'north' as const, card: makeSuited('green', '9') },
        { seat: 'east' as const, card: makeSuited('green', '8') },
        { seat: 'south' as const, card: makeSuited('green', '7') },
        { seat: 'west' as const, card: makeSuited('black', '1') },
      ],
      winner: 'north' as const,
      winnerTeam: 'NS' as const,
      rawMoneyPoints: 0,
      hadBull: false,
      hadBear: false,
      multiplier: 1 as const,
      cardPoints: 0,
    };

    // Trick 2: East leads Green 11, South (2nd seat) holds Green $40k and Green 2; West acts 4th and is void in Green!
    const state: GameState = {
      ...base,
      phase: 'playing',
      currentTurn: 'south',
      contract: {
        declarer: 'east',
        declaringTeam: 'EW',
        bidAmount: 225_000,
        trumpSuit: 'red',
      },
      completedTricks: [trick1],
      hands: {
        north: [makeSuited('green', '3')],
        east: [makeSuited('black', '4')],
        south: [makeSuited('green', '40k'), makeSuited('green', '2')],
        west: [makeSuited('red', '11')],
      },
      currentTrick: {
        trickNumber: 2,
        leader: 'east',
        plays: [{ seat: 'east', card: makeSuited('green', '11') }],
      },
    };

    // South must duck with Green 2 instead of feeding Green $40k into West's known Green void + trump!
    const chosen = chooseAiCard(state, 'south');
    expect(chosen.id).toBe('green-2');
  });

  it('holds Bull in 3rd seat when Bear is still unplayed so 4th seat opponent cannot override Bull with Bear', () => {
    const base = createGame({ dealer: 'west', rng: createSeededRng(44) });

    // North (partner) played Tiger winning $40k in 2nd seat; South (3rd seat) holds Bull and Black 2;
    // West (4th seat opponent) acts after South and Bear has NOT been played yet!
    const state: GameState = {
      ...base,
      phase: 'playing',
      currentTurn: 'south',
      contract: {
        declarer: 'north',
        declaringTeam: 'NS',
        bidAmount: 250_000,
        trumpSuit: 'red',
      },
      completedTricks: [],
      hands: {
        north: [makeSuited('red', '11')],
        east: [makeSuited('yellow', '3')],
        south: [BULL, makeSuited('black', '2')],
        west: [BEAR],
      },
      currentTrick: {
        trickNumber: 2,
        leader: 'east',
        plays: [
          { seat: 'east', card: makeSuited('yellow', '40k') },
          { seat: 'north', card: TIGER },
        ],
      },
    };

    // Because Bear is still unplayed and West acts 4th, South should hold Bull instead of exposing it!
    const chosen = chooseAiCard(state, 'south');
    expect(chosen.id).toBe('black-2');
  });

  it('caps bids well below $275,000 when a strong-but-imperfect hand is missing 3 of the 4 $40,000 cards', () => {
    const base = createGame({ dealer: 'north', rng: createSeededRng(50) });

    // Strong-looking 5-trump hand with Bear, side $30k & $15k, and a void,
    // BUT holding only 1 of the 4 $40,000 cards (another player holds the other 3!) and no Tiger/Bull.
    const imperfectStrongHand: Card[] = [
      makeSuited('red', '40k'),
      makeSuited('red', '30k'),
      makeSuited('red', '15k'),
      makeSuited('red', '11'),
      makeSuited('red', '10k'),
      makeSuited('yellow', '30k'),
      makeSuited('yellow', '15k'),
      makeSuited('yellow', '9'),
      makeSuited('green', '8'),
      makeSuited('green', '7'),
      makeSuited('green', '4'),
      makeSuited('green', '2'),
      BEAR,
    ];

    // Even if the same 1-$40k hand has Tiger instead of Bear, missing 3 $40k cards
    // should still cap it well below $275,000 (and below $250,000).
    const oneFortyWithTigerHand: Card[] = [
      ...imperfectStrongHand.slice(0, 12),
      TIGER,
    ];

    // Hand with 0 $40k cards even with both Tiger and Bull
    const zeroFortyWithTigerBullHand: Card[] = [
      makeSuited('red', '30k'),
      makeSuited('red', '15k'),
      makeSuited('red', '11'),
      makeSuited('red', '10k'),
      makeSuited('red', '9'),
      makeSuited('yellow', '30k'),
      makeSuited('yellow', '15k'),
      makeSuited('yellow', '7'),
      makeSuited('green', '8'),
      makeSuited('green', '4'),
      makeSuited('green', '2'),
      TIGER,
      BULL,
    ];

    const state1: GameState = {
      ...base,
      phase: 'bidding',
      currentTurn: 'east',
      hands: { ...base.hands, east: imperfectStrongHand },
    };
    const cap1 = estimateHandBidCap(state1, 'east');
    // Competes solidly on a 5-trump hand, yet still caps well below $275k (<= $225k without Tiger/Bull)
    expect(cap1).toBeGreaterThanOrEqual(195_000);
    expect(cap1).toBeLessThanOrEqual(225_000);

    // Must pass when the table bid is already $225,000 (never pushing toward $275k)
    const contestedState: GameState = {
      ...state1,
      bidding: {
        ...state1.bidding,
        highestBid: 225_000,
        highestBidder: 'south',
      },
    };
    expect(chooseAiBidAction(contestedState, 'east')).toEqual({ type: 'pass' });

    const state2: GameState = {
      ...state1,
      hands: { ...base.hands, east: oneFortyWithTigerHand },
    };
    const cap2 = estimateHandBidCap(state2, 'east');
    expect(cap2).toBeGreaterThanOrEqual(215_000);
    expect(cap2).toBeLessThan(250_000);

    const state3: GameState = {
      ...state1,
      hands: { ...base.hands, east: zeroFortyWithTigerBullHand },
    };
    const cap3 = estimateHandBidCap(state3, 'east');
    expect(cap3).toBeLessThan(250_000);
  });

  it('contests solid 4+ trump hands instead of passing timidly at opening bids', () => {
    const base = createGame({ dealer: 'north', rng: createSeededRng(52) });

    // Solid 4-trump hand with $40k + $30k + $15k + short side suit (Widow upside) and 2 $40k cards
    const solidContenderHand: Card[] = [
      makeSuited('red', '40k'),
      makeSuited('red', '30k'),
      makeSuited('red', '11'),
      makeSuited('red', '7'),
      makeSuited('yellow', '40k'),
      makeSuited('yellow', '15k'),
      makeSuited('yellow', '8'),
      makeSuited('green', '9'),
      makeSuited('green', '4'),
      makeSuited('green', '3'),
      makeSuited('green', '2'),
      makeSuited('black', '10k'),
      makeSuited('black', '1'),
    ];

    const state: GameState = {
      ...base,
      phase: 'bidding',
      currentTurn: 'east',
      hands: { ...base.hands, east: solidContenderHand },
    };
    const cap = estimateHandBidCap(state, 'east');
    expect(cap).toBeGreaterThanOrEqual(200_000);
    expect(cap).toBeLessThan(250_000);

    // Actively opens at $175,000 and contests a $185,000 table bid
    expect(chooseAiBidAction(state, 'east')).toEqual({ type: 'bid', amount: 175_000 });
    const contested: GameState = {
      ...state,
      bidding: { ...state.bidding, highestBid: 185_000, highestBidder: 'south' },
    };
    expect(chooseAiBidAction(contested, 'east')).toEqual({ type: 'bid', amount: 195_000 });
  });

  it('does not treat Bear as a bid-boosting card and requires true control to bid $250,000+', () => {
    const base = createGame({ dealer: 'north', rng: createSeededRng(51) });

    // Identical hand with vs. without Bear (replacing a low zero-value card)
    const withoutBear: Card[] = [
      makeSuited('red', '40k'),
      makeSuited('red', '30k'),
      makeSuited('red', '15k'),
      makeSuited('red', '11'),
      makeSuited('red', '9'),
      makeSuited('yellow', '40k'),
      makeSuited('yellow', '7'),
      makeSuited('green', '8'),
      makeSuited('green', '4'),
      makeSuited('green', '3'),
      makeSuited('black', '7'),
      makeSuited('black', '3'),
      makeSuited('black', '2'),
    ];
    const withBear: Card[] = [...withoutBear.slice(0, 12), BEAR];

    const capNoBear = estimateHandBidCap(
      { ...base, hands: { ...base.hands, east: withoutBear } },
      'east',
    );
    const capWithBear = estimateHandBidCap(
      { ...base, hands: { ...base.hands, east: withBear } },
      'east',
    );
    expect(capWithBear).toBeLessThanOrEqual(capNoBear);

    // High Money + Tiger but weak trump length (only 3 cards in longest suit) cannot bid >= $250k
    const weakTrumpHand: Card[] = [
      TIGER,
      makeSuited('red', '40k'),
      makeSuited('red', '30k'),
      makeSuited('red', '15k'),
      makeSuited('yellow', '40k'),
      makeSuited('yellow', '30k'),
      makeSuited('yellow', '4'),
      makeSuited('green', '40k'),
      makeSuited('green', '8'),
      makeSuited('green', '2'),
      makeSuited('black', '15k'),
      makeSuited('black', '7'),
      makeSuited('black', '1'),
    ];
    const capWeakTrump = estimateHandBidCap(
      { ...base, hands: { ...base.hands, east: weakTrumpHand } },
      'east',
    );
    expect(capWeakTrump).toBeLessThan(250_000);

    // Genuine powerhouse: 5 strong trumps + Tiger + 2 $40k cards + $140k Money + void CAN bid >= $250k
    const powerhouseHand: Card[] = [
      TIGER,
      makeSuited('red', '40k'),
      makeSuited('red', '30k'),
      makeSuited('red', '15k'),
      makeSuited('red', '11'),
      makeSuited('red', '7'),
      makeSuited('yellow', '40k'),
      makeSuited('yellow', '15k'),
      makeSuited('yellow', '9'),
      makeSuited('yellow', '4'),
      makeSuited('green', '8'),
      makeSuited('green', '3'),
      makeSuited('green', '2'),
    ];
    const capPowerhouse = estimateHandBidCap(
      { ...base, hands: { ...base.hands, east: powerhouseHand } },
      'east',
    );
    expect(capPowerhouse).toBeGreaterThanOrEqual(250_000);
  });

  it('does not waste a high trump onto a trick partner already locked up with Tiger', () => {
    const base = createGame({ dealer: 'west', rng: createSeededRng(53) });

    // North (partner) played Tiger on East's Yellow $30k lead.
    // South (4th seat, void in Yellow) holds Red $40k (trump) and Black $15k (off-suit).
    // South must feed Black $15k and preserve Red $40k trump for a future trick!
    const state: GameState = {
      ...base,
      phase: 'playing',
      currentTurn: 'south',
      contract: {
        declarer: 'north',
        declaringTeam: 'NS',
        bidAmount: 225_000,
        trumpSuit: 'red',
      },
      hands: {
        north: [makeSuited('red', '11')],
        east: [makeSuited('green', '4')],
        south: [
          makeSuited('red', '40k'),
          makeSuited('black', '15k'),
          makeSuited('green', '2'),
        ],
        west: [makeSuited('black', '7')],
      },
      currentTrick: {
        trickNumber: 3,
        leader: 'east',
        plays: [
          { seat: 'east', card: makeSuited('yellow', '30k') },
          { seat: 'north', card: TIGER },
          { seat: 'west', card: makeSuited('yellow', '2') },
        ],
      },
    };

    const chosen = chooseAiCard(state, 'south');
    expect(chosen.id).toBe('black-15k');
  });

  it('trumps to win an opponent Bull + Money trick instead of wasting Bear to cancel it to $0', () => {
    const base = createGame({ dealer: 'west', rng: createSeededRng(54) });

    // East led Yellow $40k, North played Yellow 2, West dumped Bull (2x = $80k!).
    // South (4th seat, void in Yellow) holds Red 7 (cheap trump) AND Bear.
    // South should trump with Red 7 to capture +$80,000 rather than Bear-canceling it to $0!
    const state: GameState = {
      ...base,
      phase: 'playing',
      currentTurn: 'south',
      contract: {
        declarer: 'east',
        declaringTeam: 'EW',
        bidAmount: 225_000,
        trumpSuit: 'red',
      },
      hands: {
        north: [makeSuited('green', '4')],
        east: [makeSuited('black', '9')],
        south: [makeSuited('red', '7'), BEAR, makeSuited('black', '2')],
        west: [makeSuited('green', '3')],
      },
      currentTrick: {
        trickNumber: 4,
        leader: 'east',
        plays: [
          { seat: 'east', card: makeSuited('yellow', '40k') },
          { seat: 'north', card: makeSuited('yellow', '2') },
          { seat: 'west', card: BULL },
        ],
      },
    };

    const chosen = chooseAiCard(state, 'south');
    expect(chosen.id).toBe('red-7');
  });

  it('saves Bear on an empty $0 trick and sloughs an unattached low non-Money card without unguarding $30k', () => {
    const base = createGame({ dealer: 'west', rng: createSeededRng(55) });

    // Opponent (East) is winning a $0 Yellow trick in 4th seat.
    // South (void in Yellow) holds Bear, Green $30k + Green 2 (guarded $30k), and Black 3 (unattached).
    // South must NOT waste Bear on a $0 trick and should slough Black 3 rather than unguarding Green $30k!
    const state: GameState = {
      ...base,
      phase: 'playing',
      currentTurn: 'south',
      contract: {
        declarer: 'east',
        declaringTeam: 'EW',
        bidAmount: 200_000,
        trumpSuit: 'red',
      },
      hands: {
        north: [makeSuited('green', '4')],
        east: [makeSuited('black', '9')],
        south: [
          BEAR,
          makeSuited('green', '30k'),
          makeSuited('green', '2'),
          makeSuited('black', '3'),
        ],
        west: [makeSuited('green', '7')],
      },
      currentTrick: {
        trickNumber: 2,
        leader: 'east',
        plays: [
          { seat: 'east', card: makeSuited('yellow', '11') },
          { seat: 'north', card: makeSuited('yellow', '7') },
          { seat: 'west', card: makeSuited('yellow', '4') },
        ],
      },
    };

    const chosen = chooseAiCard(state, 'south');
    expect(chosen.id).toBe('black-3');
  });

  it('avoids leading $40,000/$30,000/$15,000 trump on Trick 1 while Tiger is still live and leads a lower Green card instead', () => {
    const base = createGame({ dealer: 'west', rng: createSeededRng(56) });

    // Declarer (North) leads Trick 1 with Green as trump, holding $40k, $30k, $15k, 7, 3 of Green
    // while Tiger is still unaccounted for (West holds Tiger).
    const trick1State: GameState = {
      ...base,
      phase: 'playing',
      currentTurn: 'north',
      contract: {
        declarer: 'north',
        declaringTeam: 'NS',
        bidAmount: 215_000,
        trumpSuit: 'green',
      },
      completedTricks: [],
      hands: {
        north: [
          makeSuited('green', '40k'),
          makeSuited('green', '30k'),
          makeSuited('green', '15k'),
          makeSuited('green', '7'),
          makeSuited('green', '3'),
          makeSuited('yellow', '9'),
          makeSuited('black', '4'),
        ],
        east: [makeSuited('green', '8'), makeSuited('red', '4')],
        south: [makeSuited('green', '4'), makeSuited('yellow', '2')],
        west: [TIGER, makeSuited('green', '2')],
      },
      currentTrick: {
        trickNumber: 1,
        leader: 'north',
        plays: [],
      },
    };

    const leadWithTigerLive = chooseAiCard(trick1State, 'north');
    expect(leadWithTigerLive.id).not.toBe('green-40k');
    expect(leadWithTigerLive.id).not.toBe('green-30k');
    expect(leadWithTigerLive.id).not.toBe('green-15k');
    expect(leadWithTigerLive.kind === 'suited' && leadWithTigerLive.suit).toBe('green');
    expect(leadWithTigerLive.id).toBe('green-3');

    // If North holds ONLY high-Money Green trumps ($40k/$30k) plus safe off-suit cards while Tiger is live,
    // North must lead a safe off-suit card instead of feeding $40k Green to Tiger.
    const noLowTrumpState: GameState = {
      ...trick1State,
      hands: {
        ...trick1State.hands,
        north: [
          makeSuited('green', '40k'),
          makeSuited('green', '30k'),
          makeSuited('yellow', '9'),
          makeSuited('black', '4'),
        ],
      },
    };
    const safeNonTrumpLead = chooseAiCard(noLowTrumpState, 'north');
    expect(safeNonTrumpLead.id).not.toBe('green-40k');
    expect(safeNonTrumpLead.id).not.toBe('green-30k');

    // Once Tiger has been played in Trick 1, North can safely lead $40,000 GREEN on Trick 2!
    const trick1WithTigerPlayed = {
      trickNumber: 1,
      leader: 'north' as const,
      plays: [
        { seat: 'north' as const, card: makeSuited('green', '3') },
        { seat: 'east' as const, card: makeSuited('green', '8') },
        { seat: 'south' as const, card: makeSuited('green', '4') },
        { seat: 'west' as const, card: TIGER },
      ],
      winner: 'west' as const,
      winnerTeam: 'EW' as const,
      rawMoneyPoints: 0,
      hadBull: false,
      hadBear: false,
      multiplier: 1 as const,
      cardPoints: 0,
    };
    const trick2TigerGoneState: GameState = {
      ...trick1State,
      completedTricks: [trick1WithTigerPlayed],
      hands: {
        north: [
          makeSuited('green', '40k'),
          makeSuited('green', '30k'),
          makeSuited('green', '7'),
          makeSuited('yellow', '9'),
        ],
        east: [makeSuited('green', '9'), makeSuited('red', '4')],
        south: [makeSuited('yellow', '2')],
        west: [makeSuited('green', '2')],
      },
      currentTrick: {
        trickNumber: 2,
        leader: 'north',
        plays: [],
      },
    };
    const leadAfterTigerGone = chooseAiCard(trick2TigerGoneState, 'north');
    expect(leadAfterTigerGone.id).toBe('green-40k');
  });

  it('prefers leading $40,000 of trump before Tiger when holding BOTH Tiger and $40,000 of trump', () => {
    const base = createGame({ dealer: 'west', rng: createSeededRng(57) });

    // South (declarer) leads Trick 1 with Red as trump, holding BOTH Tiger AND Red $40,000.
    // South should lead Red $40,000 first while keeping Tiger in hand!
    const state: GameState = {
      ...base,
      phase: 'playing',
      currentTurn: 'south',
      contract: {
        declarer: 'south',
        declaringTeam: 'NS',
        bidAmount: 250_000,
        trumpSuit: 'red',
      },
      completedTricks: [],
      hands: {
        north: [makeSuited('yellow', '8')],
        east: [makeSuited('red', '7')],
        south: [
          TIGER,
          makeSuited('red', '40k'),
          makeSuited('red', '11'),
          makeSuited('green', '40k'),
          makeSuited('yellow', '2'),
        ],
        west: [makeSuited('red', '4'), BEAR],
      },
      currentTrick: {
        trickNumber: 1,
        leader: 'south',
        plays: [],
      },
    };

    const chosen = chooseAiCard(state, 'south');
    expect(chosen.id).toBe('red-40k');
  });

  it('stops leading trump when both opponents are known to be void in trump and cashes safe side-suit winners instead', () => {
    const base = createGame({ dealer: 'west', rng: createSeededRng(58) });

    // Trick 1 led Red (trump); BOTH opponents (East and West) failed to follow Red!
    const trick1BothOppsVoidTrump = {
      trickNumber: 1,
      leader: 'south' as const,
      plays: [
        { seat: 'south' as const, card: makeSuited('red', '40k') },
        { seat: 'west' as const, card: makeSuited('black', '1') },
        { seat: 'north' as const, card: makeSuited('red', '3') },
        { seat: 'east' as const, card: makeSuited('yellow', '2') },
      ],
      winner: 'south' as const,
      winnerTeam: 'NS' as const,
      rawMoneyPoints: 40_000,
      hadBull: false,
      hadBear: false,
      multiplier: 1 as const,
      cardPoints: 40_000,
    };

    // Trick 2: South holds Tiger + Red $30k + Red 9 (trumps) AND Yellow $40k + Green 7 (side suits).
    // Since both opponents are void in Red trump, South must stop bleeding trump and cash Yellow $40k!
    const stateWithSideBoss: GameState = {
      ...base,
      phase: 'playing',
      currentTurn: 'south',
      contract: {
        declarer: 'south',
        declaringTeam: 'NS',
        bidAmount: 240_000,
        trumpSuit: 'red',
      },
      completedTricks: [trick1BothOppsVoidTrump],
      hands: {
        north: [makeSuited('yellow', '4')],
        east: [makeSuited('yellow', '8')],
        south: [
          TIGER,
          makeSuited('red', '30k'),
          makeSuited('red', '9'),
          makeSuited('yellow', '40k'),
          makeSuited('green', '7'),
        ],
        west: [makeSuited('green', '9')],
      },
      currentTrick: {
        trickNumber: 2,
        leader: 'south',
        plays: [],
      },
    };

    const chosen1 = chooseAiCard(stateWithSideBoss, 'south');
    expect(chosen1.id).toBe('yellow-40k');

    // Even without a side $40k boss, South still avoids bleeding remaining trumps when a non-trump card exists!
    const stateNoSideBoss: GameState = {
      ...stateWithSideBoss,
      hands: {
        ...stateWithSideBoss.hands,
        south: [
          TIGER,
          makeSuited('red', '9'),
          makeSuited('green', '7'),
          makeSuited('black', '4'),
        ],
      },
    };
    const chosen2 = chooseAiCard(stateNoSideBoss, 'south');
    expect(chosen2.kind === 'suited' && chosen2.suit !== 'red').toBe(true);
  });

  it('cashes a side-suit $40,000 on round 1 of that suit instead of deferring to round 2', () => {
    const base = createGame({ dealer: 'west', rng: createSeededRng(59) });

    // Trick 1 was Green (round 1 of Green already happened); Yellow has NOT been led yet (round 1 of Yellow).
    const trick1GreenLed = {
      trickNumber: 1,
      leader: 'north' as const,
      plays: [
        { seat: 'north' as const, card: makeSuited('green', '9') },
        { seat: 'east' as const, card: makeSuited('green', '8') },
        { seat: 'south' as const, card: makeSuited('green', '11') },
        { seat: 'west' as const, card: makeSuited('green', '2') },
      ],
      winner: 'south' as const,
      winnerTeam: 'NS' as const,
      rawMoneyPoints: 0,
      hadBull: false,
      hadBear: false,
      multiplier: 1 as const,
      cardPoints: 0,
    };

    // Trick 2: Defender South is on lead holding Yellow $40k (round 1!), Green $40k (round 2!),
    // Black 3, and Red 7 (trump). South should cash Yellow $40k on round 1 of Yellow!
    const state: GameState = {
      ...base,
      phase: 'playing',
      currentTurn: 'south',
      contract: {
        declarer: 'east',
        declaringTeam: 'EW',
        bidAmount: 210_000,
        trumpSuit: 'red',
      },
      completedTricks: [trick1GreenLed],
      hands: {
        north: [makeSuited('yellow', '3')],
        east: [makeSuited('red', '11'), makeSuited('yellow', '4')],
        south: [
          makeSuited('green', '40k'),
          makeSuited('yellow', '40k'),
          makeSuited('black', '3'),
          makeSuited('red', '7'),
        ],
        west: [makeSuited('red', '4'), makeSuited('yellow', '7')],
      },
      currentTrick: {
        trickNumber: 2,
        leader: 'south',
        plays: [],
      },
    };

    const leadCounts = countSuitLeads(state);
    expect(leadCounts.green).toBe(1);
    expect(leadCounts.yellow).toBe(0);

    const chosen = chooseAiCard(state, 'south');
    expect(chosen.id).toBe('yellow-40k');
  });

  it('plays $30,000 onto partner winning $40,000 of the same suit (40-30 combo)', () => {
    const base = createGame({ dealer: 'west', rng: createSeededRng(60) });

    // Round 1 of Yellow: North (partner) leads Yellow $40,000, East follows Yellow 4.
    // South (3rd seat) holds Yellow $30,000 and Yellow 2; West (4th seat) is not known void in Yellow.
    // South should play Yellow $30,000 right now to secure the $70,000 40-30 combo!
    const sideSuitComboState: GameState = {
      ...base,
      phase: 'playing',
      currentTurn: 'south',
      contract: {
        declarer: 'north',
        declaringTeam: 'NS',
        bidAmount: 225_000,
        trumpSuit: 'red',
      },
      completedTricks: [],
      hands: {
        north: [makeSuited('red', '11')],
        east: [makeSuited('red', '7')],
        south: [makeSuited('yellow', '30k'), makeSuited('yellow', '2')],
        west: [makeSuited('yellow', '8'), makeSuited('red', '4')],
      },
      currentTrick: {
        trickNumber: 1,
        leader: 'north',
        plays: [
          { seat: 'north', card: makeSuited('yellow', '40k') },
          { seat: 'east', card: makeSuited('yellow', '4') },
        ],
      },
    };

    const sideComboPlay = chooseAiCard(sideSuitComboState, 'south');
    expect(sideComboPlay.id).toBe('yellow-30k');

    // Also verify 40-30 combo in the trump suit when partner leads Red $40,000 and Tiger is safe (held by South)!
    const trumpComboState: GameState = {
      ...sideSuitComboState,
      hands: {
        north: [makeSuited('yellow', '8')],
        east: [makeSuited('red', '4')],
        south: [TIGER, makeSuited('red', '30k'), makeSuited('red', '2')],
        west: [makeSuited('red', '7')],
      },
      currentTrick: {
        trickNumber: 1,
        leader: 'north',
        plays: [
          { seat: 'north', card: makeSuited('red', '40k') },
          { seat: 'east', card: makeSuited('red', '4') },
        ],
      },
    };

    const trumpComboPlay = chooseAiCard(trumpComboState, 'south');
    expect(trumpComboPlay.id).toBe('red-30k');
  });

  it('hard-blocks leading Tiger whenever holding BOTH Tiger and $40,000 of trump across all lead scenarios', () => {
    const base = createGame({ dealer: 'west', rng: createSeededRng(61) });

    // Scenario A: Late trick (Trick 10), defender (not declarer), no side high Money, opponents may hold trump
    const lateDefenderState: GameState = {
      ...base,
      phase: 'playing',
      currentTurn: 'east',
      contract: {
        declarer: 'south',
        declaringTeam: 'NS',
        bidAmount: 225_000,
        trumpSuit: 'green',
      },
      completedTricks: [],
      hands: {
        north: [makeSuited('green', '8'), makeSuited('yellow', '3')],
        east: [TIGER, makeSuited('green', '40k'), makeSuited('yellow', '7')],
        south: [makeSuited('green', '4'), makeSuited('black', '2')],
        west: [makeSuited('black', '4'), makeSuited('yellow', '2')],
      },
      currentTrick: {
        trickNumber: 10,
        leader: 'east',
        plays: [],
      },
    };
    const lateLead = chooseAiCard(lateDefenderState, 'east');
    expect(lateLead.id).not.toBe('tiger');
    expect(lateLead.id).toBe('green-40k');

    // Scenario B: Opponents are known void in trump, holding ONLY Tiger + $40,000 of trump
    const trick1VoidTrump = {
      trickNumber: 1,
      leader: 'south' as const,
      plays: [
        { seat: 'south' as const, card: makeSuited('green', '11') },
        { seat: 'west' as const, card: makeSuited('black', '1') },
        { seat: 'north' as const, card: makeSuited('green', '3') },
        { seat: 'east' as const, card: makeSuited('yellow', '2') },
      ],
      winner: 'south' as const,
      winnerTeam: 'NS' as const,
      rawMoneyPoints: 0,
      hadBull: false,
      hadBear: false,
      multiplier: 1 as const,
      cardPoints: 0,
    };
    const onlyTigerAnd40kState: GameState = {
      ...base,
      phase: 'playing',
      currentTurn: 'south',
      contract: {
        declarer: 'south',
        declaringTeam: 'NS',
        bidAmount: 225_000,
        trumpSuit: 'green',
      },
      completedTricks: [trick1VoidTrump],
      hands: {
        north: [makeSuited('yellow', '4')],
        east: [makeSuited('yellow', '8')],
        south: [TIGER, makeSuited('green', '40k')],
        west: [makeSuited('black', '9')],
      },
      currentTrick: {
        trickNumber: 12,
        leader: 'south',
        plays: [],
      },
    };
    const endgameLead = chooseAiCard(onlyTigerAnd40kState, 'south');
    expect(endgameLead.id).not.toBe('tiger');
    expect(endgameLead.id).toBe('green-40k');
  });

  it('contests playable hands past $175,000 into the $210,000-$215,000 range while trash hands still fold', () => {
    const base = createGame({ dealer: 'north', rng: createSeededRng(62) });

    // Typical playable hand: 4 trumps ($30k, $15k, 9, 4) + side $40k + $10k + $5k = $100k Money, no specials
    const playableHand: Card[] = [
      makeSuited('red', '30k'),
      makeSuited('red', '15k'),
      makeSuited('red', '9'),
      makeSuited('red', '4'),
      makeSuited('yellow', '40k'),
      makeSuited('yellow', '10k'),
      makeSuited('yellow', '7'),
      makeSuited('green', '5k'),
      makeSuited('green', '8'),
      makeSuited('green', '3'),
      makeSuited('green', '2'),
      makeSuited('black', '11'),
      makeSuited('black', '1'),
    ];

    const stateAt175: GameState = {
      ...base,
      phase: 'bidding',
      currentTurn: 'east',
      hands: { ...base.hands, east: playableHand },
      bidding: {
        ...base.bidding,
        highestBid: 175_000,
        highestBidder: 'south',
      },
    };

    const playableCap = estimateHandBidCap(stateAt175, 'east');
    expect(playableCap).toBeGreaterThanOrEqual(210_000);
    expect(playableCap).toBeLessThanOrEqual(225_000);

    // Must NOT fold to an opponent's $175,000 bid — raises to $185,000 and contests to $210,000!
    expect(chooseAiBidAction(stateAt175, 'east')).toEqual({
      type: 'bid',
      amount: 185_000,
    });
    const stateAt200: GameState = {
      ...stateAt175,
      bidding: {
        ...stateAt175.bidding,
        highestBid: 200_000,
        highestBidder: 'south',
      },
    };
    expect(chooseAiBidAction(stateAt200, 'east')).toEqual({
      type: 'bid',
      amount: 210_000,
    });

    // Genuinely weak/trash hand (flat distribution, low Money, no $40k, no specials) still folds below $210,000
    const trashHand: Card[] = [
      makeSuited('red', '10k'),
      makeSuited('red', '7'),
      makeSuited('red', '2'),
      makeSuited('yellow', '5k'),
      makeSuited('yellow', '8'),
      makeSuited('yellow', '3'),
      makeSuited('green', '5k'),
      makeSuited('green', '9'),
      makeSuited('green', '4'),
      makeSuited('green', '1'),
      makeSuited('black', '7'),
      makeSuited('black', '3'),
      makeSuited('black', '2'),
    ];
    const trashCap = estimateHandBidCap(
      { ...stateAt175, hands: { ...base.hands, east: trashHand } },
      'east',
    );
    expect(trashCap).toBeLessThan(175_000);
    expect(
      chooseAiBidAction(
        { ...stateAt175, hands: { ...base.hands, east: trashHand } },
        'east',
      ),
    ).toEqual({ type: 'pass' });
  });

  it('protects $30,000 YELLOW while $40,000 YELLOW is unplayed and plays a lower Yellow card instead', () => {
    const base = createGame({ dealer: 'west', rng: createSeededRng(63) });

    // Case 1: Following suit in 2nd seat — East leads Yellow 11, South holds Yellow $30k + Yellow 7 + Yellow 2
    // while Yellow $40k has NOT been played yet (West holds Yellow $40k).
    const follow2ndSeatState: GameState = {
      ...base,
      phase: 'playing',
      currentTurn: 'south',
      contract: {
        declarer: 'east',
        declaringTeam: 'EW',
        bidAmount: 215_000,
        trumpSuit: 'red',
      },
      completedTricks: [],
      hands: {
        north: [makeSuited('yellow', '8')],
        east: [makeSuited('red', '7')],
        south: [
          makeSuited('yellow', '30k'),
          makeSuited('yellow', '7'),
          makeSuited('yellow', '2'),
        ],
        west: [makeSuited('yellow', '40k')],
      },
      currentTrick: {
        trickNumber: 1,
        leader: 'east',
        plays: [{ seat: 'east', card: makeSuited('yellow', '11') }],
      },
    };

    expect(getFortyPlayedBySuit(follow2ndSeatState).yellow).toBe(false);
    const chosen2nd = chooseAiCard(follow2ndSeatState, 'south');
    expect(chosen2nd.id).not.toBe('yellow-30k');
    expect(chosen2nd.id).toBe('yellow-2');

    // Case 2: Leading Yellow while Yellow $40k is unplayed — South must lead a low Yellow card, not $30k!
    const leadYellowState: GameState = {
      ...follow2ndSeatState,
      currentTrick: {
        trickNumber: 1,
        leader: 'south',
        plays: [],
      },
    };
    const chosenLead = chooseAiCard(leadYellowState, 'south');
    expect(chosenLead.id).not.toBe('yellow-30k');
    expect(chosenLead.id).toBe('yellow-2');

    // Case 3 (Exception c): In 4th seat (last player to act), Yellow $30k is guaranteed to win safely!
    const fourthSeatSafeState: GameState = {
      ...follow2ndSeatState,
      currentTrick: {
        trickNumber: 1,
        leader: 'west',
        plays: [
          { seat: 'west', card: makeSuited('yellow', '9') },
          { seat: 'north', card: makeSuited('yellow', '4') },
          { seat: 'east', card: makeSuited('yellow', '11') },
        ],
      },
    };
    const chosen4th = chooseAiCard(fourthSeatSafeState, 'south');
    expect(chosen4th.id).toBe('yellow-30k');

    // Case 4: Once Yellow $40k HAS been played in Trick 1, South can safely win with Yellow $30k in 2nd seat!
    const trick1Yellow40Played = {
      trickNumber: 1,
      leader: 'north' as const,
      plays: [
        { seat: 'north' as const, card: makeSuited('yellow', '40k') },
        { seat: 'east' as const, card: makeSuited('yellow', '4') },
        { seat: 'south' as const, card: makeSuited('yellow', '3') },
        { seat: 'west' as const, card: makeSuited('yellow', '1') },
      ],
      winner: 'north' as const,
      winnerTeam: 'NS' as const,
      rawMoneyPoints: 40_000,
      hadBull: false,
      hadBear: false,
      multiplier: 1 as const,
      cardPoints: 40_000,
    };
    const after40PlayedState: GameState = {
      ...follow2ndSeatState,
      completedTricks: [trick1Yellow40Played],
      currentTrick: {
        trickNumber: 2,
        leader: 'east',
        plays: [{ seat: 'east', card: makeSuited('yellow', '11') }],
      },
    };
    expect(getFortyPlayedBySuit(after40PlayedState).yellow).toBe(true);
    const chosenAfter40 = chooseAiCard(after40PlayedState, 'south');
    expect(chosenAfter40.id).toBe('yellow-30k');
  });
});
