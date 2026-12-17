import { describe, expect, it } from 'vitest';
import {
  applyAiTurn,
  canLaterOpponentTrumpSuit,
  chooseAiBidAction,
  chooseAiCard,
  chooseAiNestAndTrump,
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
});
