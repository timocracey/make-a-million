import crypto from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import { applyAiTurn } from '../game/ai.js';
import {
  createGame,
  getLegalCards,
  getValidBidBounds,
  passBid,
  placeBid,
  playCard,
  resolveNestAndTrump,
  startNextHand,
  sweepCompletedTrick,
} from '../game/engine.js';
import {
  ActiveTrick,
  BidBounds,
  BiddingState,
  Card,
  CompletedTrick,
  GamePhase,
  GameState,
  HandScoreSummary,
  Rng,
  RoundRecord,
  SEATS,
  Seat,
  Team,
  TrickResolution,
  TrumpSuit,
} from '../game/types.js';

export type RoomMode = 'solo' | 'multiplayer';
export type RoomStatus = 'lobby' | 'in_game';

export class RoomError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'RoomError';
    this.code = code;
  }
}

export interface EmptySeatSlot {
  readonly kind: 'empty';
}

export interface BotSeatSlot {
  readonly kind: 'bot';
  readonly name: string;
}

export interface HumanSeatSlot {
  readonly kind: 'human';
  readonly playerToken: string;
  name: string;
  socketId: string | null;
  connected: boolean;
  isHost: boolean;
}

export type SeatSlot = EmptySeatSlot | BotSeatSlot | HumanSeatSlot;

export interface PublicSeatInfo {
  readonly seat: Seat;
  readonly kind: 'empty' | 'bot' | 'human';
  readonly name: string | null;
  readonly connected: boolean;
  readonly isHost: boolean;
  readonly isYou: boolean;
}

export interface SanitizedGameState {
  readonly phase: GamePhase;
  readonly handNumber: number;
  readonly redealCount: number;
  readonly dealer: Seat;
  readonly currentTurn: Seat | null;
  readonly mySeat: Seat | null;
  readonly myHand: readonly Card[];
  readonly handCounts: Readonly<Record<Seat, number>>;
  readonly nestCount: number;
  readonly widowCardIds: readonly string[];
  readonly buriedCount: number;
  readonly bidding: BiddingState;
  readonly validBidBounds: BidBounds | null;
  readonly contract: GameState['contract'];
  readonly currentTrick: ActiveTrick | null;
  readonly trickResolution: TrickResolution | null;
  readonly lastCompletedTrick: CompletedTrick | null;
  readonly completedTricks: readonly CompletedTrick[];
  readonly legalCardIds: readonly string[];
  readonly capturedCardCounts: Readonly<Record<Team, number>>;
  readonly scores: Readonly<Record<Team, number>>;
  readonly lastHandSummary: HandScoreSummary | null;
  readonly handHistory: readonly HandScoreSummary[];
  readonly roundHistory: readonly RoundRecord[];
  readonly winner: Team | null;
}

export interface RoomView {
  readonly roomCode: string;
  readonly mode: RoomMode;
  readonly status: RoomStatus;
  readonly mySeat: Seat | null;
  readonly playerToken: string;
  readonly isHost: boolean;
  readonly seats: Readonly<Record<Seat, PublicSeatInfo>>;
  readonly game: SanitizedGameState | null;
}

export interface InternalRoom {
  readonly roomCode: string;
  readonly mode: RoomMode;
  status: RoomStatus;
  readonly seats: Record<Seat, SeatSlot>;
  game: GameState | null;
  botTimer: ReturnType<typeof setTimeout> | null;
  sweepTimer: ReturnType<typeof setTimeout> | null;
  readonly rng: Rng;
}

export interface RoomManagerOptions {
  readonly botDelayMs?: number;
  /** Pause in ms after the 4th card of a trick is played before sweeping (default 2200ms). */
  readonly trickResolutionDelayMs?: number;
  readonly rng?: Rng;
  readonly onRoomUpdated?: (roomCode: string) => void;
}

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const ROOM_CODE_LENGTH = 4;

const BOT_NAMES: Record<Seat, string> = {
  north: 'Bot North',
  east: 'Bot East',
  south: 'Bot South',
  west: 'Bot West',
};

export function sanitizeGameStateForSeat(
  state: GameState,
  viewerSeat: Seat | null,
): SanitizedGameState {
  const handCounts: Record<Seat, number> = {
    north: state.hands.north.length,
    east: state.hands.east.length,
    south: state.hands.south.length,
    west: state.hands.west.length,
  };

  const myHand = viewerSeat ? state.hands[viewerSeat] : [];
  const legalCardIds =
    viewerSeat && state.phase === 'playing' && state.currentTurn === viewerSeat
      ? getLegalCards(state, viewerSeat).map((c) => c.id)
      : [];
  const validBidBounds =
    viewerSeat && state.phase === 'bidding' && state.currentTurn === viewerSeat
      ? getValidBidBounds(state)
      : null;

  const widowCardIds =
    viewerSeat &&
    state.phase === 'nest_and_trump' &&
    state.contract?.declarer === viewerSeat
      ? state.widowCardIds
      : [];

  return {
    phase: state.phase,
    handNumber: state.handNumber,
    redealCount: state.redealCount,
    dealer: state.dealer,
    currentTurn: state.currentTurn,
    mySeat: viewerSeat,
    myHand,
    handCounts,
    nestCount: state.nest.length,
    widowCardIds,
    buriedCount: state.buriedCards.length,
    bidding: state.bidding,
    validBidBounds,
    contract: state.contract,
    currentTrick: state.currentTrick,
    trickResolution: state.trickResolution,
    lastCompletedTrick: state.lastCompletedTrick,
    completedTricks: state.completedTricks,
    legalCardIds,
    capturedCardCounts: {
      NS: state.capturedCards.NS.length,
      EW: state.capturedCards.EW.length,
    },
    scores: state.scores,
    lastHandSummary: state.lastHandSummary,
    handHistory: state.handHistory,
    roundHistory: state.roundHistory,
    winner: state.winner,
  };
}

export class RoomManager {
  private readonly rooms = new Map<string, InternalRoom>();
  private readonly socketToSession = new Map<
    string,
    { roomCode: string; playerToken: string }
  >();
  private readonly botDelayMs: number;
  private readonly trickResolutionDelayMs: number;
  private readonly defaultRng: Rng;
  private readonly onRoomUpdated?: (roomCode: string) => void;

  constructor(options: RoomManagerOptions = {}) {
    this.botDelayMs = options.botDelayMs ?? 450;
    this.trickResolutionDelayMs = options.trickResolutionDelayMs ?? 2200;
    this.defaultRng = options.rng ?? Math.random;
    this.onRoomUpdated = options.onRoomUpdated;
  }

  private normalizeCode(code: string): string {
    return code.trim().toUpperCase();
  }

  private generateRoomCode(): string {
    for (let attempt = 0; attempt < 200; attempt++) {
      let code = '';
      for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
        const idx = Math.floor(this.defaultRng() * ROOM_CODE_ALPHABET.length);
        code += ROOM_CODE_ALPHABET[idx];
      }
      if (!this.rooms.has(code)) {
        return code;
      }
    }
    throw new RoomError(
      'CODE_GENERATION_FAILED',
      'Unable to allocate unique room code.',
    );
  }

  private generatePlayerToken(): string {
    return crypto.randomUUID();
  }

  private requireRoom(roomCode: string): InternalRoom {
    const normalized = this.normalizeCode(roomCode);
    const room = this.rooms.get(normalized);
    if (!room) {
      throw new RoomError('ROOM_NOT_FOUND', `Room "${normalized}" does not exist.`);
    }
    return room;
  }

  private findSeatByToken(
    room: InternalRoom,
    playerToken: string,
  ): { seat: Seat; slot: HumanSeatSlot } | null {
    for (const seat of SEATS) {
      const slot = room.seats[seat];
      if (slot.kind === 'human' && slot.playerToken === playerToken) {
        return { seat, slot };
      }
    }
    return null;
  }

  private requirePlayerInRoom(
    room: InternalRoom,
    playerToken: string,
  ): { seat: Seat; slot: HumanSeatSlot } {
    const found = this.findSeatByToken(room, playerToken);
    if (!found) {
      throw new RoomError(
        'PLAYER_NOT_IN_ROOM',
        `Player is not seated in room "${room.roomCode}".`,
      );
    }
    return found;
  }

  private bindSocket(
    socketId: string | null | undefined,
    roomCode: string,
    playerToken: string,
    slot: HumanSeatSlot,
  ): void {
    if (slot.socketId && slot.socketId !== socketId) {
      this.socketToSession.delete(slot.socketId);
    }
    if (socketId) {
      slot.socketId = socketId;
      slot.connected = true;
      this.socketToSession.set(socketId, { roomCode, playerToken });
    } else {
      slot.socketId = null;
      slot.connected = true;
    }
  }

  createSoloRoom(params: {
    playerName: string;
    playerToken?: string;
    socketId?: string | null;
    preferredSeat?: Seat;
    autoStart?: boolean;
    rng?: Rng;
  }): RoomView {
    const roomCode = this.generateRoomCode();
    const playerToken = params.playerToken?.trim() || this.generatePlayerToken();
    const humanSeat: Seat = params.preferredSeat ?? 'south';
    const name = params.playerName.trim() || 'Player';

    const seats: Record<Seat, SeatSlot> = {
      north: { kind: 'bot', name: BOT_NAMES.north },
      east: { kind: 'bot', name: BOT_NAMES.east },
      south: { kind: 'bot', name: BOT_NAMES.south },
      west: { kind: 'bot', name: BOT_NAMES.west },
    };

    const humanSlot: HumanSeatSlot = {
      kind: 'human',
      playerToken,
      name,
      socketId: null,
      connected: true,
      isHost: true,
    };
    seats[humanSeat] = humanSlot;

    const room: InternalRoom = {
      roomCode,
      mode: 'solo',
      status: 'lobby',
      seats,
      game: null,
      botTimer: null,
      sweepTimer: null,
      rng: params.rng ?? this.defaultRng,
    };

    this.rooms.set(roomCode, room);
    this.bindSocket(params.socketId, roomCode, playerToken, humanSlot);

    if (params.autoStart !== false) {
      this.startGameInternal(room);
    } else {
      this.notifyUpdate(roomCode);
    }

    return this.buildRoomView(room, playerToken);
  }

  createPrivateRoom(params: {
    hostName: string;
    playerToken?: string;
    socketId?: string | null;
    preferredSeat?: Seat;
    rng?: Rng;
  }): RoomView {
    const roomCode = this.generateRoomCode();
    const playerToken = params.playerToken?.trim() || this.generatePlayerToken();
    const hostSeat: Seat = params.preferredSeat ?? 'south';
    const name = params.hostName.trim() || 'Host';

    const seats: Record<Seat, SeatSlot> = {
      north: { kind: 'empty' },
      east: { kind: 'empty' },
      south: { kind: 'empty' },
      west: { kind: 'empty' },
    };

    const hostSlot: HumanSeatSlot = {
      kind: 'human',
      playerToken,
      name,
      socketId: null,
      connected: true,
      isHost: true,
    };
    seats[hostSeat] = hostSlot;

    const room: InternalRoom = {
      roomCode,
      mode: 'multiplayer',
      status: 'lobby',
      seats,
      game: null,
      botTimer: null,
      sweepTimer: null,
      rng: params.rng ?? this.defaultRng,
    };

    this.rooms.set(roomCode, room);
    this.bindSocket(params.socketId, roomCode, playerToken, hostSlot);
    this.notifyUpdate(roomCode);

    return this.buildRoomView(room, playerToken);
  }

  joinRoom(params: {
    roomCode: string;
    playerName: string;
    playerToken?: string;
    socketId?: string | null;
    preferredSeat?: Seat;
  }): RoomView {
    const room = this.requireRoom(params.roomCode);
    const trimmedName = params.playerName.trim() || 'Player';

    if (params.playerToken) {
      const existing = this.findSeatByToken(room, params.playerToken);
      if (existing) {
        if (params.playerName.trim()) {
          existing.slot.name = trimmedName;
        }
        this.bindSocket(
          params.socketId,
          room.roomCode,
          existing.slot.playerToken,
          existing.slot,
        );
        this.notifyUpdate(room.roomCode);
        return this.buildRoomView(room, existing.slot.playerToken);
      }
    }

    if (room.status !== 'lobby') {
      throw new RoomError(
        'ROOM_IN_PROGRESS',
        `Room "${room.roomCode}" is already in progress. Reconnect with your saved player token to rejoin.`,
      );
    }

    if (room.mode === 'solo') {
      throw new RoomError(
        'SOLO_ROOM_PRIVATE',
        `Room "${room.roomCode}" is a solo match.`,
      );
    }

    let targetSeat: Seat | null = null;
    if (params.preferredSeat && room.seats[params.preferredSeat].kind !== 'human') {
      targetSeat = params.preferredSeat;
    } else {
      targetSeat =
        SEATS.find((s) => room.seats[s].kind === 'empty') ??
        SEATS.find((s) => room.seats[s].kind === 'bot') ??
        null;
    }

    if (!targetSeat) {
      throw new RoomError(
        'ROOM_FULL',
        `Room "${room.roomCode}" already has 4 human players.`,
      );
    }

    const playerToken = params.playerToken?.trim() || this.generatePlayerToken();
    const humanSlot: HumanSeatSlot = {
      kind: 'human',
      playerToken,
      name: trimmedName,
      socketId: null,
      connected: true,
      isHost: false,
    };

    room.seats[targetSeat] = humanSlot;
    this.bindSocket(params.socketId, room.roomCode, playerToken, humanSlot);
    this.notifyUpdate(room.roomCode);

    return this.buildRoomView(room, playerToken);
  }

  reconnectPlayer(params: {
    roomCode: string;
    playerToken: string;
    socketId?: string | null;
  }): RoomView {
    const room = this.requireRoom(params.roomCode);
    const existing = this.findSeatByToken(room, params.playerToken);
    if (!existing) {
      throw new RoomError(
        'RECONNECT_FAILED',
        `No player matching that token exists in room "${room.roomCode}".`,
      );
    }

    this.bindSocket(
      params.socketId,
      room.roomCode,
      existing.slot.playerToken,
      existing.slot,
    );
    this.notifyUpdate(room.roomCode);
    return this.buildRoomView(room, existing.slot.playerToken);
  }

  handleDisconnect(socketId: string): { roomCode: string; seat: Seat } | null {
    const session = this.socketToSession.get(socketId);
    if (!session) return null;

    this.socketToSession.delete(socketId);
    const room = this.rooms.get(session.roomCode);
    if (!room) return null;

    const existing = this.findSeatByToken(room, session.playerToken);
    if (!existing) return null;

    if (existing.slot.socketId === socketId) {
      existing.slot.socketId = null;
      existing.slot.connected = false;
      this.notifyUpdate(room.roomCode);
    }

    return { roomCode: room.roomCode, seat: existing.seat };
  }

  switchSeat(params: {
    roomCode: string;
    playerToken: string;
    targetSeat: Seat;
  }): RoomView {
    const room = this.requireRoom(params.roomCode);
    if (room.status !== 'lobby') {
      throw new RoomError(
        'GAME_ALREADY_STARTED',
        'Cannot switch seats once the game has started.',
      );
    }

    const { seat: currentSeat, slot: playerSlot } = this.requirePlayerInRoom(
      room,
      params.playerToken,
    );

    if (currentSeat === params.targetSeat) {
      return this.buildRoomView(room, params.playerToken);
    }

    const targetSlot = room.seats[params.targetSeat];
    if (targetSlot.kind === 'human') {
      throw new RoomError(
        'SEAT_OCCUPIED',
        `Seat "${params.targetSeat}" is already occupied by ${targetSlot.name}.`,
      );
    }

    room.seats[params.targetSeat] = playerSlot;
    room.seats[currentSeat] =
      targetSlot.kind === 'bot'
        ? { kind: 'bot', name: BOT_NAMES[currentSeat] }
        : { kind: 'empty' };

    this.notifyUpdate(room.roomCode);
    return this.buildRoomView(room, params.playerToken);
  }

  setSeatBot(params: {
    roomCode: string;
    playerToken: string;
    seat: Seat;
    isBot: boolean;
  }): RoomView {
    const room = this.requireRoom(params.roomCode);
    if (room.status !== 'lobby') {
      throw new RoomError(
        'GAME_ALREADY_STARTED',
        'Cannot modify bots after the game has started.',
      );
    }

    const { slot: requester } = this.requirePlayerInRoom(
      room,
      params.playerToken,
    );
    if (!requester.isHost) {
      throw new RoomError('HOST_ONLY', 'Only the room host can configure AI seats.');
    }

    if (room.seats[params.seat].kind === 'human') {
      throw new RoomError(
        'SEAT_OCCUPIED',
        `Seat "${params.seat}" is occupied by a human player.`,
      );
    }

    room.seats[params.seat] = params.isBot
      ? { kind: 'bot', name: BOT_NAMES[params.seat] }
      : { kind: 'empty' };

    this.notifyUpdate(room.roomCode);
    return this.buildRoomView(room, params.playerToken);
  }

  startGame(params: {
    roomCode: string;
    playerToken: string;
    dealer?: Seat;
  }): RoomView {
    const room = this.requireRoom(params.roomCode);
    if (room.status !== 'lobby') {
      throw new RoomError(
        'GAME_ALREADY_STARTED',
        `Room "${room.roomCode}" is already playing.`,
      );
    }

    const { slot: requester } = this.requirePlayerInRoom(
      room,
      params.playerToken,
    );
    if (!requester.isHost) {
      throw new RoomError('HOST_ONLY', 'Only the room host can start the game.');
    }

    this.startGameInternal(room, params.dealer);
    return this.buildRoomView(room, params.playerToken);
  }

  private startGameInternal(room: InternalRoom, dealer?: Seat): void {
    for (const seat of SEATS) {
      if (room.seats[seat].kind === 'empty') {
        room.seats[seat] = { kind: 'bot', name: BOT_NAMES[seat] };
      }
    }

    room.status = 'in_game';
    room.game = createGame({
      dealer: dealer ?? 'north',
      rng: room.rng,
    });

    this.notifyUpdate(room.roomCode);
    this.scheduleOrRunBotTurns(room);
  }

  handleBid(params: {
    roomCode: string;
    playerToken: string;
    amount: number;
  }): RoomView {
    const room = this.requireRoom(params.roomCode);
    if (!room.game) {
      throw new RoomError('GAME_NOT_STARTED', 'Game has not started yet.');
    }
    const { seat } = this.requirePlayerInRoom(room, params.playerToken);
    room.game = placeBid(room.game, seat, params.amount);
    this.notifyUpdate(room.roomCode);
    this.scheduleOrRunBotTurns(room);
    return this.buildRoomView(room, params.playerToken);
  }

  handlePass(params: { roomCode: string; playerToken: string }): RoomView {
    const room = this.requireRoom(params.roomCode);
    if (!room.game) {
      throw new RoomError('GAME_NOT_STARTED', 'Game has not started yet.');
    }
    const { seat } = this.requirePlayerInRoom(room, params.playerToken);
    room.game = passBid(room.game, seat, room.rng);
    this.notifyUpdate(room.roomCode);
    this.scheduleOrRunBotTurns(room);
    return this.buildRoomView(room, params.playerToken);
  }

  handleNestAndTrump(params: {
    roomCode: string;
    playerToken: string;
    buryCardIds: readonly string[];
    trumpSuit: TrumpSuit | null | undefined | string;
  }): RoomView {
    const room = this.requireRoom(params.roomCode);
    if (!room.game) {
      throw new RoomError('GAME_NOT_STARTED', 'Game has not started yet.');
    }
    const { seat } = this.requirePlayerInRoom(room, params.playerToken);
    if (
      typeof params.trumpSuit !== 'string' ||
      !room.game.config.suits.includes(params.trumpSuit as TrumpSuit)
    ) {
      throw new RoomError(
        'INVALID_TRUMP_SUIT',
        'You must declare one of the 4 Trump colors (Red, Yellow, Black, or Green).',
      );
    }
    room.game = resolveNestAndTrump(
      room.game,
      seat,
      params.buryCardIds,
      params.trumpSuit as TrumpSuit,
    );
    this.notifyUpdate(room.roomCode);
    this.scheduleOrRunBotTurns(room);
    return this.buildRoomView(room, params.playerToken);
  }

  handlePlayCard(params: {
    roomCode: string;
    playerToken: string;
    cardId: string;
  }): RoomView {
    const room = this.requireRoom(params.roomCode);
    if (!room.game) {
      throw new RoomError('GAME_NOT_STARTED', 'Game has not started yet.');
    }
    const { seat } = this.requirePlayerInRoom(room, params.playerToken);
    room.game = playCard(room.game, seat, params.cardId);
    this.notifyUpdate(room.roomCode);
    this.advanceAutomation(room);
    return this.buildRoomView(room, params.playerToken);
  }

  handleStartNextHand(params: {
    roomCode: string;
    playerToken: string;
  }): RoomView {
    const room = this.requireRoom(params.roomCode);
    if (!room.game) {
      throw new RoomError('GAME_NOT_STARTED', 'Game has not started yet.');
    }
    this.requirePlayerInRoom(room, params.playerToken);
    room.game = startNextHand(room.game, room.rng);
    this.notifyUpdate(room.roomCode);
    this.scheduleOrRunBotTurns(room);
    return this.buildRoomView(room, params.playerToken);
  }

  getRoomViewForPlayer(roomCode: string, playerToken: string): RoomView {
    const room = this.requireRoom(roomCode);
    return this.buildRoomView(room, playerToken);
  }

  getConnectedSessions(
    roomCode: string,
  ): Array<{ socketId: string; playerToken: string; seat: Seat }> {
    const room = this.rooms.get(this.normalizeCode(roomCode));
    if (!room) return [];

    const sessions: Array<{ socketId: string; playerToken: string; seat: Seat }> =
      [];
    for (const seat of SEATS) {
      const slot = room.seats[seat];
      if (slot.kind === 'human' && slot.connected && slot.socketId) {
        sessions.push({
          socketId: slot.socketId,
          playerToken: slot.playerToken,
          seat,
        });
      }
    }
    return sessions;
  }

  getInternalGameState(roomCode: string): GameState | null {
    return this.rooms.get(this.normalizeCode(roomCode))?.game ?? null;
  }

  clearAllTimers(): void {
    for (const room of this.rooms.values()) {
      if (room.botTimer) {
        clearTimeout(room.botTimer);
        room.botTimer = null;
      }
      if (room.sweepTimer) {
        clearTimeout(room.sweepTimer);
        room.sweepTimer = null;
      }
    }
  }

  private isBotTurn(room: InternalRoom): boolean {
    if (!room.game || !room.game.currentTurn) return false;
    if (room.game.trickResolution !== null) return false;
    if (
      room.game.phase !== 'bidding' &&
      room.game.phase !== 'nest_and_trump' &&
      room.game.phase !== 'playing'
    ) {
      return false;
    }
    return room.seats[room.game.currentTurn].kind === 'bot';
  }

  private advanceAutomation(room: InternalRoom): void {
    if (room.game?.trickResolution) {
      this.scheduleOrRunTrickSweep(room);
      return;
    }
    this.scheduleOrRunBotTurns(room);
  }

  private scheduleOrRunTrickSweep(room: InternalRoom): void {
    if (room.botTimer) {
      clearTimeout(room.botTimer);
      room.botTimer = null;
    }
    if (room.sweepTimer) {
      clearTimeout(room.sweepTimer);
      room.sweepTimer = null;
    }

    if (!room.game?.trickResolution) return;

    if (this.trickResolutionDelayMs === 0) {
      room.game = sweepCompletedTrick(room.game);
      this.notifyUpdate(room.roomCode);
      this.advanceAutomation(room);
      return;
    }

    room.sweepTimer = setTimeout(() => {
      room.sweepTimer = null;
      if (!room.game?.trickResolution) return;
      room.game = sweepCompletedTrick(room.game);
      this.notifyUpdate(room.roomCode);
      this.advanceAutomation(room);
    }, this.trickResolutionDelayMs);
  }

  private scheduleOrRunBotTurns(room: InternalRoom): void {
    if (room.botTimer) {
      clearTimeout(room.botTimer);
      room.botTimer = null;
    }

    if (room.game?.trickResolution) {
      this.scheduleOrRunTrickSweep(room);
      return;
    }

    if (this.botDelayMs === 0) {
      let guard = 0;
      while (guard < 300) {
        if (room.game?.trickResolution) {
          if (this.trickResolutionDelayMs === 0) {
            room.game = sweepCompletedTrick(room.game);
            this.notifyUpdate(room.roomCode);
            guard++;
            continue;
          }
          // Pause for the configured trick-resolution delay before sweeping
          this.scheduleOrRunTrickSweep(room);
          return;
        }
        if (!this.isBotTurn(room)) break;
        const seat = room.game!.currentTurn!;
        room.game = applyAiTurn(room.game!, seat, room.rng);
        this.notifyUpdate(room.roomCode);
        guard++;
      }
      return;
    }

    if (!this.isBotTurn(room)) {
      return;
    }

    room.botTimer = setTimeout(() => {
      room.botTimer = null;
      if (!this.isBotTurn(room)) return;
      const seat = room.game!.currentTurn!;
      room.game = applyAiTurn(room.game!, seat, room.rng);
      this.notifyUpdate(room.roomCode);
      this.advanceAutomation(room);
    }, this.botDelayMs);
  }

  private buildRoomView(room: InternalRoom, playerToken: string): RoomView {
    const found = this.findSeatByToken(room, playerToken);
    const mySeat = found?.seat ?? null;
    const isHost = found?.slot.isHost ?? false;

    const seats = {} as Record<Seat, PublicSeatInfo>;
    for (const seat of SEATS) {
      const slot = room.seats[seat];
      if (slot.kind === 'empty') {
        seats[seat] = {
          seat,
          kind: 'empty',
          name: null,
          connected: false,
          isHost: false,
          isYou: false,
        };
      } else if (slot.kind === 'bot') {
        seats[seat] = {
          seat,
          kind: 'bot',
          name: slot.name,
          connected: true,
          isHost: false,
          isYou: false,
        };
      } else {
        seats[seat] = {
          seat,
          kind: 'human',
          name: slot.name,
          connected: slot.connected,
          isHost: slot.isHost,
          isYou: slot.playerToken === playerToken,
        };
      }
    }

    return {
      roomCode: room.roomCode,
      mode: room.mode,
      status: room.status,
      mySeat,
      playerToken,
      isHost,
      seats,
      game: room.game ? sanitizeGameStateForSeat(room.game, mySeat) : null,
    };
  }

  private notifyUpdate(roomCode: string): void {
    this.onRoomUpdated?.(roomCode);
  }
}

type AckResponse<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string } };

type AckCallback<T> = (response: AckResponse<T>) => void;

function wrapSocketAction<T>(action: () => T, ack?: AckCallback<T>): void {
  try {
    const data = action();
    ack?.({ ok: true, data });
  } catch (err) {
    const code =
      err instanceof RoomError || (err instanceof Error && 'code' in err)
        ? String((err as { code: string }).code)
        : 'INTERNAL_ERROR';
    const message =
      err instanceof Error ? err.message : 'Unexpected server error.';
    ack?.({ ok: false, error: { code, message } });
  }
}

export function broadcastRoomViews(
  io: Server,
  roomManager: RoomManager,
  roomCode: string,
): void {
  const sessions = roomManager.getConnectedSessions(roomCode);
  for (const session of sessions) {
    const view = roomManager.getRoomViewForPlayer(roomCode, session.playerToken);
    io.to(session.socketId).emit('room:state', view);
  }
}

export function registerSocketHandlers(
  io: Server,
  roomManager: RoomManager,
): void {
  io.on('connection', (socket: Socket) => {
    socket.on(
      'room:create_solo',
      (
        payload: {
          playerName: string;
          playerToken?: string;
          preferredSeat?: Seat;
          autoStart?: boolean;
        },
        ack?: AckCallback<RoomView>,
      ) => {
        wrapSocketAction(
          () =>
            roomManager.createSoloRoom({
              playerName: payload.playerName,
              playerToken: payload.playerToken,
              socketId: socket.id,
              preferredSeat: payload.preferredSeat,
              autoStart: payload.autoStart,
            }),
          ack,
        );
      },
    );

    socket.on(
      'room:create_private',
      (
        payload: {
          hostName: string;
          playerToken?: string;
          preferredSeat?: Seat;
        },
        ack?: AckCallback<RoomView>,
      ) => {
        wrapSocketAction(
          () =>
            roomManager.createPrivateRoom({
              hostName: payload.hostName,
              playerToken: payload.playerToken,
              socketId: socket.id,
              preferredSeat: payload.preferredSeat,
            }),
          ack,
        );
      },
    );

    socket.on(
      'room:join',
      (
        payload: {
          roomCode: string;
          playerName: string;
          playerToken?: string;
          preferredSeat?: Seat;
        },
        ack?: AckCallback<RoomView>,
      ) => {
        wrapSocketAction(
          () =>
            roomManager.joinRoom({
              roomCode: payload.roomCode,
              playerName: payload.playerName,
              playerToken: payload.playerToken,
              socketId: socket.id,
              preferredSeat: payload.preferredSeat,
            }),
          ack,
        );
      },
    );

    socket.on(
      'room:reconnect',
      (
        payload: { roomCode: string; playerToken: string },
        ack?: AckCallback<RoomView>,
      ) => {
        wrapSocketAction(
          () =>
            roomManager.reconnectPlayer({
              roomCode: payload.roomCode,
              playerToken: payload.playerToken,
              socketId: socket.id,
            }),
          ack,
        );
      },
    );

    socket.on(
      'room:switch_seat',
      (
        payload: { roomCode: string; playerToken: string; targetSeat: Seat },
        ack?: AckCallback<RoomView>,
      ) => {
        wrapSocketAction(() => roomManager.switchSeat(payload), ack);
      },
    );

    socket.on(
      'room:set_seat_bot',
      (
        payload: {
          roomCode: string;
          playerToken: string;
          seat: Seat;
          isBot: boolean;
        },
        ack?: AckCallback<RoomView>,
      ) => {
        wrapSocketAction(() => roomManager.setSeatBot(payload), ack);
      },
    );

    socket.on(
      'room:start',
      (
        payload: { roomCode: string; playerToken: string; dealer?: Seat },
        ack?: AckCallback<RoomView>,
      ) => {
        wrapSocketAction(() => roomManager.startGame(payload), ack);
      },
    );

    socket.on(
      'game:bid',
      (
        payload: { roomCode: string; playerToken: string; amount: number },
        ack?: AckCallback<RoomView>,
      ) => {
        wrapSocketAction(() => roomManager.handleBid(payload), ack);
      },
    );

    socket.on(
      'game:pass',
      (
        payload: { roomCode: string; playerToken: string },
        ack?: AckCallback<RoomView>,
      ) => {
        wrapSocketAction(() => roomManager.handlePass(payload), ack);
      },
    );

    socket.on(
      'game:nest_and_trump',
      (
        payload: {
          roomCode: string;
          playerToken: string;
          buryCardIds: string[];
          trumpSuit: TrumpSuit;
        },
        ack?: AckCallback<RoomView>,
      ) => {
        wrapSocketAction(() => roomManager.handleNestAndTrump(payload), ack);
      },
    );

    socket.on(
      'game:play_card',
      (
        payload: { roomCode: string; playerToken: string; cardId: string },
        ack?: AckCallback<RoomView>,
      ) => {
        wrapSocketAction(() => roomManager.handlePlayCard(payload), ack);
      },
    );

    socket.on(
      'game:next_hand',
      (
        payload: { roomCode: string; playerToken: string },
        ack?: AckCallback<RoomView>,
      ) => {
        wrapSocketAction(() => roomManager.handleStartNextHand(payload), ack);
      },
    );

    socket.on('disconnect', () => {
      roomManager.handleDisconnect(socket.id);
    });
  });
}
