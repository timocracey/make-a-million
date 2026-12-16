import { describe, expect, it } from 'vitest';
import {
  applyAiTurn,
  chooseAiBidAction,
  chooseAiCard,
  chooseAiKittyAndTrump,
} from './ai.js';
import {
  createGame,
  getLegalCards,
  getValidBidBounds,
  passBid,
  placeBid,
  playCard,
  resolveKittyAndTrump,
  startNextHand,
} from './engine.js';
import { Card, GameState, SEATS } from './types.js';

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe('AI bot full-game legality and strategy', () => {
  it('plays 15 complete full games (4 AI bots) to $1,000,000 with 100% legal moves', () => {
    for (let seed = 1; seed <= 15; seed++) {
      const rng = createSeededRng(seed * 7919);
      let state = createGame({ dealer: SEATS[seed % 4], rng });
      let handGuard = 0;

      while (state.phase !== 'game_over') {
        expect(handGuard).toBeLessThan(40);
        handGuard++;

        let actionGuard = 0;
        while (state.phase !== 'hand_over' && state.phase !== 'game_over') {
          expect(actionGuard).toBeLessThan(200);
          actionGuard++;

          const seat = state.currentTurn!;
          expect(seat).not.toBeNull();

          if (state.phase === 'bidding') {
            const decision = chooseAiBidAction(state, seat);
            if (decision.type === 'bid') {
              const bounds = getValidBidBounds(state);
              expect(bounds).not.toBeNull();
              expect(decision.amount).toBeGreaterThanOrEqual(bounds!.min);
              expect(decision.amount).toBeLessThanOrEqual(bounds!.max);
              expect(decision.amount % bounds!.increment).toBe(0);
              state = placeBid(state, seat, decision.amount);
            } else {
              state = passBid(state, seat, rng);
            }
          } else if (state.phase === 'kitty_and_trump') {
            const decision = chooseAiKittyAndTrump(state, seat);
            expect(decision.buryCardIds).toHaveLength(2);
            expect(decision.buryCardIds[0]).not.toBe(decision.buryCardIds[1]);
            const handIds = new Set(state.hands[seat].map((c) => c.id));
            expect(handIds.has(decision.buryCardIds[0])).toBe(true);
            expect(handIds.has(decision.buryCardIds[1])).toBe(true);
            state = resolveKittyAndTrump(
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

        // Verify hand scoring invariant
        const summary = state.lastHandSummary!;
        expect(summary).not.toBeNull();
        expect(
          summary.breakdown.NS.totalEarned + summary.breakdown.EW.totalEarned,
        ).toBe(1_000_000);
        expect(state.completedTricks).toHaveLength(12);

        if (state.phase === 'hand_over') {
          state = startNextHand(state, rng);
        }
      }

      expect(state.phase).toBe('game_over');
      expect(state.winner).not.toBeNull();
      expect(state.scores[state.winner!]).toBeGreaterThanOrEqual(1_000_000);
    }
  });

  it('executes single turns cleanly via applyAiTurn', () => {
    const rng = createSeededRng(2026);
    let state = createGame({ dealer: 'north', rng });

    while (state.phase !== 'hand_over' && state.phase !== 'game_over') {
      state = applyAiTurn(state, state.currentTurn!, rng);
    }

    expect(state.completedTricks).toHaveLength(12);
    expect(state.lastHandSummary).not.toBeNull();
  });

  it('prefers burying off-suit high-point cards rather than Bull cards', () => {
    let state = createGame({ dealer: 'north', rng: createSeededRng(11) });
    state = placeBid(state, 'east', 600_000);
    state = passBid(state, 'south');
    state = passBid(state, 'west');
    state = passBid(state, 'north');

    // Give East a clear spade suit + both Bulls + off-suit $100k hearts & $50k clubs
    const customHand: Card[] = [
      { id: 'bull-1', kind: 'bull', bullIndex: 1 },
      { id: 'bull-2', kind: 'bull', bullIndex: 2 },
      { id: 'spades-120000', kind: 'suited', suit: 'spades', denomination: 120_000 },
      { id: 'spades-110000', kind: 'suited', suit: 'spades', denomination: 110_000 },
      { id: 'spades-100000', kind: 'suited', suit: 'spades', denomination: 100_000 },
      { id: 'spades-90000', kind: 'suited', suit: 'spades', denomination: 90_000 },
      { id: 'spades-80000', kind: 'suited', suit: 'spades', denomination: 80_000 },
      { id: 'spades-70000', kind: 'suited', suit: 'spades', denomination: 70_000 },
      { id: 'hearts-100000', kind: 'suited', suit: 'hearts', denomination: 100_000 },
      { id: 'clubs-50000', kind: 'suited', suit: 'clubs', denomination: 50_000 },
      { id: 'diamonds-30000', kind: 'suited', suit: 'diamonds', denomination: 30_000 },
      { id: 'diamonds-60000', kind: 'suited', suit: 'diamonds', denomination: 60_000 },
      { id: 'diamonds-70000', kind: 'suited', suit: 'diamonds', denomination: 70_000 },
      { id: 'diamonds-80000', kind: 'suited', suit: 'diamonds', denomination: 80_000 },
    ];

    const customState: GameState = {
      ...state,
      hands: {
        ...state.hands,
        east: customHand,
      },
    };

    const decision = chooseAiKittyAndTrump(customState, 'east');
    expect(decision.trumpSuit).toBe('spades');
    expect(decision.buryCardIds).not.toContain('bull-1');
    expect(decision.buryCardIds).not.toContain('bull-2');
    expect(decision.buryCardIds).toContain('hearts-100000');
    expect(decision.buryCardIds).toContain('clubs-50000');
  });
});
