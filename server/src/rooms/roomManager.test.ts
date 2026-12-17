import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  chooseAiBidAction,
  chooseAiCard,
  chooseAiNestAndTrump,
} from '../game/ai.js';
import { GameError } from '../game/engine.js';
import { RoomError, RoomManager } from './roomManager.js';

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe('RoomManager — solo play, private rooms, seat switching, hidden hands, and reconnection', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('supports solo play against 3 AI bots and finishes a full 13-trick hand legally', () => {
    const updates: string[] = [];
    const manager = new RoomManager({
      botDelayMs: 0,
      trickResolutionDelayMs: 0,
      rng: createSeededRng(101),
      onRoomUpdated: (code) => updates.push(code),
    });

    let view = manager.createSoloRoom({
      playerName: 'Alice',
      socketId: 'sock-alice',
    });

    expect(view.roomCode).toMatch(/^[A-Z]{4}$/);
    expect(view.mode).toBe('solo');
    expect(view.status).toBe('in_game');
    expect(view.mySeat).toBe('south');
    expect(view.seats.south.kind).toBe('human');
    expect(view.seats.north.kind).toBe('bot');
    expect(view.seats.east.kind).toBe('bot');
    expect(view.seats.west.kind).toBe('bot');
    expect(view.game).not.toBeNull();
    expect(updates.length).toBeGreaterThan(0);

    let guard = 0;
    while (
      view.game!.phase !== 'hand_over' &&
      view.game!.phase !== 'game_over'
    ) {
      expect(guard).toBeLessThan(120);
      guard++;
      expect(view.game!.currentTurn).toBe('south');

      const internal = manager.getInternalGameState(view.roomCode)!;
      if (view.game!.phase === 'bidding') {
        const decision = chooseAiBidAction(internal, 'south');
        view =
          decision.type === 'bid'
            ? manager.handleBid({
                roomCode: view.roomCode,
                playerToken: view.playerToken,
                amount: decision.amount,
              })
            : manager.handlePass({
                roomCode: view.roomCode,
                playerToken: view.playerToken,
              });
      } else if (view.game!.phase === 'nest_and_trump') {
        const decision = chooseAiNestAndTrump(internal, 'south');
        view = manager.handleNestAndTrump({
          roomCode: view.roomCode,
          playerToken: view.playerToken,
          buryCardIds: decision.buryCardIds,
          trumpSuit: decision.trumpSuit,
        });
      } else if (view.game!.phase === 'playing') {
        const chosen = chooseAiCard(internal, 'south');
        expect(view.game!.legalCardIds).toContain(chosen.id);
        view = manager.handlePlayCard({
          roomCode: view.roomCode,
          playerToken: view.playerToken,
          cardId: chosen.id,
        });
      }
    }

    expect(view.game!.completedTricks).toHaveLength(13);
    expect(view.game!.lastHandSummary).not.toBeNull();
    expect(view.game!.roundHistory).toHaveLength(1);
    expect(view.game!.roundHistory[0].roundNumber).toBe(1);
    expect(view.game!.roundHistory[0].nsCumulative).toBe(view.game!.scores.NS);
    expect(view.game!.roundHistory[0].ewCumulative).toBe(view.game!.scores.EW);
  });

  it('supports private 4-letter rooms, mixed humans + bots, and seat switching in lobby', () => {
    const manager = new RoomManager({
      botDelayMs: 0,
      rng: createSeededRng(202),
    });

    const hostView = manager.createPrivateRoom({
      hostName: 'Host',
      socketId: 'sock-1',
    });
    expect(hostView.roomCode).toMatch(/^[A-Z]{4}$/);
    expect(hostView.status).toBe('lobby');
    expect(hostView.mySeat).toBe('south');
    expect(hostView.isHost).toBe(true);

    const p2View = manager.joinRoom({
      roomCode: hostView.roomCode.toLowerCase(),
      playerName: 'Bob',
      socketId: 'sock-2',
    });
    expect(p2View.mySeat).toBe('north');

    manager.setSeatBot({
      roomCode: hostView.roomCode,
      playerToken: hostView.playerToken,
      seat: 'east',
      isBot: true,
    });

    const bobSwitched = manager.switchSeat({
      roomCode: hostView.roomCode,
      playerToken: p2View.playerToken,
      targetSeat: 'east',
    });
    expect(bobSwitched.mySeat).toBe('east');
    expect(bobSwitched.seats.north.kind).toBe('bot');

    const started = manager.startGame({
      roomCode: hostView.roomCode,
      playerToken: hostView.playerToken,
    });
    expect(started.status).toBe('in_game');
    expect(started.seats.west.kind).toBe('bot');
  });

  it('strictly hides other players hands and face-down 3-card Nest per player view', () => {
    const manager = new RoomManager({
      botDelayMs: 0,
      rng: createSeededRng(303),
    });

    const host = manager.createPrivateRoom({
      hostName: 'NorthPlayer',
      preferredSeat: 'north',
      socketId: 's1',
    });
    const east = manager.joinRoom({
      roomCode: host.roomCode,
      playerName: 'EastPlayer',
      preferredSeat: 'east',
      socketId: 's2',
    });

    manager.startGame({
      roomCode: host.roomCode,
      playerToken: host.playerToken,
      dealer: 'north',
    });

    const northView = manager.getRoomViewForPlayer(
      host.roomCode,
      host.playerToken,
    );
    const eastView = manager.getRoomViewForPlayer(
      host.roomCode,
      east.playerToken,
    );
    const rawState = manager.getInternalGameState(host.roomCode)!;

    expect(northView.game!.myHand).toEqual(rawState.hands.north);
    expect(eastView.game!.myHand).toEqual(rawState.hands.east);

    const northJson = JSON.stringify(northView);
    for (const hiddenCard of [
      ...rawState.hands.east,
      ...rawState.hands.south,
      ...rawState.hands.west,
      ...rawState.nest,
    ]) {
      expect(northJson).not.toContain(`"${hiddenCard.id}"`);
    }

    expect(northView.game!.nestCount).toBe(3);
    expect(northView.game!.widowCardIds).toEqual([]);
    expect(eastView.game!.widowCardIds).toEqual([]);
    expect(northView.game!.handCounts).toEqual({
      north: 13,
      east: 13,
      south: 13,
      west: 13,
    });

    // East wins bid with a high bid so South/West bots pass -> North passes -> East enters nest_and_trump
    const expectedWidowIds = rawState.nest.map((c) => c.id);
    manager.handleBid({
      roomCode: host.roomCode,
      playerToken: east.playerToken,
      amount: 550_000,
    });
    manager.handlePass({
      roomCode: host.roomCode,
      playerToken: host.playerToken,
    });

    const eastNestView = manager.getRoomViewForPlayer(
      host.roomCode,
      east.playerToken,
    );
    const northNestView = manager.getRoomViewForPlayer(
      host.roomCode,
      host.playerToken,
    );
    expect(eastNestView.game!.phase).toBe('nest_and_trump');
    // Only the declarer (East) sees widowCardIds; North sees []
    expect(eastNestView.game!.widowCardIds).toEqual(expectedWidowIds);
    expect(northNestView.game!.widowCardIds).toEqual([]);

    // Reject missing or NO_TRUMP declaration in RoomManager before confirming
    const eastNonMoneyIds = eastNestView.game!.myHand
      .filter((c) => c.kind === 'suited' && c.moneyValue === 0)
      .slice(0, 3)
      .map((c) => c.id);
    for (const badTrump of [null, undefined, 'no_trump', 'NO_TRUMP']) {
      expect(() =>
        manager.handleNestAndTrump({
          roomCode: host.roomCode,
          playerToken: east.playerToken,
          buryCardIds: eastNonMoneyIds,
          trumpSuit: badTrump,
        }),
      ).toThrow(RoomError);
    }

    // Confirm Nest discards with a valid color suit -> widowCardIds clears for everyone
    const afterConfirm = manager.handleNestAndTrump({
      roomCode: host.roomCode,
      playerToken: east.playerToken,
      buryCardIds: eastNonMoneyIds,
      trumpSuit: 'red',
    });
    expect(afterConfirm.game!.phase).toBe('playing');
    expect(afterConfirm.game!.widowCardIds).toEqual([]);
  });

  it('preserves seat and restores private hand on localStorage token reconnection', () => {
    const manager = new RoomManager({
      botDelayMs: 0,
      rng: createSeededRng(404),
    });

    const created = manager.createSoloRoom({
      playerName: 'ReturningPlayer',
      playerToken: 'persisted-token-55card',
      socketId: 'socket-initial',
      preferredSeat: 'south',
    });

    const handBeforeDisconnect = created.game!.myHand.map((c) => c.id);

    manager.handleDisconnect('socket-initial');
    expect(manager.getConnectedSessions(created.roomCode)).toHaveLength(0);

    expect(() =>
      manager.joinRoom({
        roomCode: created.roomCode,
        playerName: 'Intruder',
        playerToken: 'unknown',
        socketId: 'socket-intruder',
      }),
    ).toThrow(RoomError);

    const reconnected = manager.reconnectPlayer({
      roomCode: created.roomCode,
      playerToken: 'persisted-token-55card',
      socketId: 'socket-reconnected',
    });

    expect(reconnected.mySeat).toBe('south');
    expect(reconnected.seats.south.connected).toBe(true);
    expect(reconnected.game!.myHand.map((c) => c.id)).toEqual(
      handBeforeDisconnect,
    );
  });

  it('holds all 4 cards with trickResolution for 2.2s, blocks plays during pause, then sweeps and saves lastCompletedTrick', () => {
    vi.useFakeTimers();

    const manager = new RoomManager({
      botDelayMs: 0,
      trickResolutionDelayMs: 2200,
      rng: createSeededRng(505),
    });

    let view = manager.createSoloRoom({
      playerName: 'Tim',
      socketId: 'sock-tim',
      preferredSeat: 'south',
    });

    // Finish bidding & nest_and_trump synchronously (botDelayMs: 0)
    while (
      view.game!.phase === 'bidding' ||
      view.game!.phase === 'nest_and_trump'
    ) {
      const internal = manager.getInternalGameState(view.roomCode)!;
      if (view.game!.phase === 'bidding') {
        const decision = chooseAiBidAction(internal, 'south');
        view =
          decision.type === 'bid'
            ? manager.handleBid({
                roomCode: view.roomCode,
                playerToken: view.playerToken,
                amount: decision.amount,
              })
            : manager.handlePass({
                roomCode: view.roomCode,
                playerToken: view.playerToken,
              });
      } else {
        const decision = chooseAiNestAndTrump(internal, 'south');
        view = manager.handleNestAndTrump({
          roomCode: view.roomCode,
          playerToken: view.playerToken,
          buryCardIds: decision.buryCardIds,
          trumpSuit: decision.trumpSuit,
        });
      }
    }

    // Play South's card in Trick 1 (bots finish any remaining cards in Trick 1)
    expect(view.game!.phase).toBe('playing');
    const internalBeforePlay = manager.getInternalGameState(view.roomCode)!;
    const chosen = chooseAiCard(internalBeforePlay, 'south');
    view = manager.handlePlayCard({
      roomCode: view.roomCode,
      playerToken: view.playerToken,
      cardId: chosen.id,
    });

    // Trick 1 has all 4 cards visible on the table and trickResolution populated!
    expect(view.game!.currentTrick).not.toBeNull();
    expect(view.game!.currentTrick!.plays).toHaveLength(4);
    expect(view.game!.trickResolution).not.toBeNull();
    expect(view.game!.trickResolution!.winnerSeat).toBeTruthy();
    expect(typeof view.game!.trickResolution!.trickValue).toBe('number');
    expect(typeof view.game!.trickResolution!.hadBull).toBe('boolean');
    expect(typeof view.game!.trickResolution!.hadBear).toBe('boolean');
    expect(view.game!.currentTurn).toBeNull();
    expect(view.game!.lastCompletedTrick).toBeNull();

    // New card plays are blocked while the trick is resolving
    const anyCardInHand = view.game!.myHand[0];
    expect(() =>
      manager.handlePlayCard({
        roomCode: view.roomCode,
        playerToken: view.playerToken,
        cardId: anyCardInHand.id,
      }),
    ).toThrow(GameError);

    // At 2199ms, trick is STILL held on the table
    vi.advanceTimersByTime(2199);
    const stillPaused = manager.getRoomViewForPlayer(
      view.roomCode,
      view.playerToken,
    );
    expect(stillPaused.game!.trickResolution).not.toBeNull();
    expect(stillPaused.game!.currentTrick!.plays).toHaveLength(4);

    // At 2200ms, trick sweeps, saves lastCompletedTrick, and advances to Trick 2!
    vi.advanceTimersByTime(1);
    const afterSweep = manager.getRoomViewForPlayer(
      view.roomCode,
      view.playerToken,
    );
    expect(afterSweep.game!.trickResolution).toBeNull();
    expect(afterSweep.game!.lastCompletedTrick).not.toBeNull();
    expect(afterSweep.game!.lastCompletedTrick!.trickNumber).toBe(1);
    expect(afterSweep.game!.lastCompletedTrick!.plays).toHaveLength(4);
    expect(afterSweep.game!.currentTrick!.trickNumber).toBe(2);
    expect(afterSweep.game!.currentTurn).toBe('south');

    manager.clearAllTimers();
  });
});
