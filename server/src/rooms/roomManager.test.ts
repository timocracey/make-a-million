import { describe, expect, it } from 'vitest';
import {
  chooseAiBidAction,
  chooseAiCard,
  chooseAiKittyAndTrump,
} from '../game/ai.js';
import { RoomError, RoomManager } from './roomManager.js';

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe('RoomManager — solo play, private rooms, seat switching, hidden hands, and reconnection', () => {
  it('supports solo play against 3 AI bots and finishes a full hand legally', () => {
    const updates: string[] = [];
    const manager = new RoomManager({
      botDelayMs: 0,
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

    // Human plays through a full hand with bots automatically stepping their turns
    let guard = 0;
    while (
      view.game!.phase !== 'hand_over' &&
      view.game!.phase !== 'game_over'
    ) {
      expect(guard).toBeLessThan(100);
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
      } else if (view.game!.phase === 'kitty_and_trump') {
        const decision = chooseAiKittyAndTrump(internal, 'south');
        view = manager.handleKittyAndTrump({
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

    expect(view.game!.completedTricks).toHaveLength(12);
    expect(view.game!.lastHandSummary).not.toBeNull();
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

    // Second player joins with lowercase room code
    const p2View = manager.joinRoom({
      roomCode: hostView.roomCode.toLowerCase(),
      playerName: 'Bob',
      socketId: 'sock-2',
    });
    expect(p2View.mySeat).toBe('north');
    expect(p2View.isHost).toBe(false);

    // Non-host cannot configure bots or start game
    expect(() =>
      manager.setSeatBot({
        roomCode: hostView.roomCode,
        playerToken: p2View.playerToken,
        seat: 'east',
        isBot: true,
      }),
    ).toThrow(RoomError);

    expect(() =>
      manager.startGame({
        roomCode: hostView.roomCode,
        playerToken: p2View.playerToken,
      }),
    ).toThrow(RoomError);

    // Host enables bot at East
    manager.setSeatBot({
      roomCode: hostView.roomCode,
      playerToken: hostView.playerToken,
      seat: 'east',
      isBot: true,
    });

    // Bob switches from North to East (swapping with the bot!)
    const bobSwitched = manager.switchSeat({
      roomCode: hostView.roomCode,
      playerToken: p2View.playerToken,
      targetSeat: 'east',
    });
    expect(bobSwitched.mySeat).toBe('east');
    expect(bobSwitched.seats.east.kind).toBe('human');
    expect(bobSwitched.seats.north.kind).toBe('bot');

    // Bob cannot switch onto South (occupied by Host)
    expect(() =>
      manager.switchSeat({
        roomCode: hostView.roomCode,
        playerToken: p2View.playerToken,
        targetSeat: 'south',
      }),
    ).toThrow(RoomError);

    // Host starts game -> remaining empty seat (West) auto-filled with AI bot
    const started = manager.startGame({
      roomCode: hostView.roomCode,
      playerToken: hostView.playerToken,
    });
    expect(started.status).toBe('in_game');
    expect(started.seats.south.kind).toBe('human');
    expect(started.seats.east.kind).toBe('human');
    expect(started.seats.north.kind).toBe('bot');
    expect(started.seats.west.kind).toBe('bot');

    // Seat switching blocked once game started
    expect(() =>
      manager.switchSeat({
        roomCode: hostView.roomCode,
        playerToken: p2View.playerToken,
        targetSeat: 'west',
      }),
    ).toThrow(RoomError);
  });

  it('strictly hides other players hands and face-down kitty per player view', () => {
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
      dealer: 'north', // east (human) bids first, so no bot moves yet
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

    // Each player sees only their own 12 cards
    expect(northView.game!.myHand).toEqual(rawState.hands.north);
    expect(eastView.game!.myHand).toEqual(rawState.hands.east);

    // No card overlap between North's hand and East's hand
    const northIds = new Set(northView.game!.myHand.map((c) => c.id));
    for (const card of eastView.game!.myHand) {
      expect(northIds.has(card.id)).toBe(false);
    }

    // Serialized payload for North contains NONE of East's, South's, West's, or Kitty's card IDs
    const northJson = JSON.stringify(northView);
    for (const hiddenCard of [
      ...rawState.hands.east,
      ...rawState.hands.south,
      ...rawState.hands.west,
      ...rawState.kitty,
    ]) {
      expect(northJson).not.toContain(`"${hiddenCard.id}"`);
    }

    // Kitty count is visible, but card faces are never exposed
    expect(northView.game!.kittyCount).toBe(2);
    expect(northView.game!.handCounts).toEqual({
      north: 12,
      east: 12,
      south: 12,
      west: 12,
    });
  });

  it('preserves seat and restores private hand on localStorage token reconnection', () => {
    const manager = new RoomManager({
      botDelayMs: 0,
      rng: createSeededRng(404),
    });

    const created = manager.createSoloRoom({
      playerName: 'ReturningPlayer',
      playerToken: 'persisted-localstorage-token-123',
      socketId: 'socket-initial',
      preferredSeat: 'south',
    });

    const handBeforeDisconnect = created.game!.myHand.map((c) => c.id);

    // Simulate page refresh / network drop
    const disconnected = manager.handleDisconnect('socket-initial');
    expect(disconnected).toEqual({ roomCode: created.roomCode, seat: 'south' });

    const midDisconnectView = manager.getRoomViewForPlayer(
      created.roomCode,
      'persisted-localstorage-token-123',
    );
    expect(midDisconnectView.seats.south.connected).toBe(false);
    expect(manager.getConnectedSessions(created.roomCode)).toHaveLength(0);

    // Stranger cannot join an in-progress match
    expect(() =>
      manager.joinRoom({
        roomCode: created.roomCode,
        playerName: 'Intruder',
        playerToken: 'unknown-token',
        socketId: 'socket-intruder',
      }),
    ).toThrow(RoomError);

    // Reconnect using saved localStorage roomCode + playerToken on a new socket
    const reconnected = manager.reconnectPlayer({
      roomCode: created.roomCode,
      playerToken: 'persisted-localstorage-token-123',
      socketId: 'socket-reconnected',
    });

    expect(reconnected.mySeat).toBe('south');
    expect(reconnected.seats.south.connected).toBe(true);
    expect(reconnected.game!.myHand.map((c) => c.id)).toEqual(
      handBeforeDisconnect,
    );
    expect(manager.getConnectedSessions(created.roomCode)).toEqual([
      {
        socketId: 'socket-reconnected',
        playerToken: 'persisted-localstorage-token-123',
        seat: 'south',
      },
    ]);
  });
});
