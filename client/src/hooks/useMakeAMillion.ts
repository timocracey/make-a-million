import { useCallback, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import {
  clearActiveRoom,
  getOrCreatePlayerToken,
  getSavedPlayerName,
  getSavedSession,
  saveActiveRoom,
  savePlayerName,
} from '../lib/storage.ts';
import type { RoomView, Seat, TrumpSuit } from '../types/game.ts';

type AckResponse<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string } };

function getRoomCodeFromUrl(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    return code ? code.trim().toUpperCase().slice(0, 4) : '';
  } catch {
    return '';
  }
}

function setRoomCodeInUrl(roomCode: string | null): void {
  try {
    const url = new URL(window.location.href);
    if (roomCode) {
      url.searchParams.set('room', roomCode);
    } else {
      url.searchParams.delete('room');
    }
    window.history.replaceState({}, '', url.toString());
  } catch {
    // Ignore history errors
  }
}

const SERVER_URL = import.meta.env.VITE_SERVER_URL ?? '';

export function useMakeAMillion() {
  const socketRef = useRef<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [room, setRoom] = useState<RoomView | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [initialUrlRoomCode] = useState<string>(() => getRoomCodeFromUrl());
  const [savedPlayerName, setSavedPlayerName] = useState<string>(() =>
    getSavedPlayerName(),
  );

  const clearError = useCallback(() => setErrorMessage(null), []);

  const applyRoomView = useCallback((view: RoomView) => {
    setRoom(view);
    saveActiveRoom(view.roomCode, view.playerToken);
    if (view.mode === 'multiplayer') {
      setRoomCodeInUrl(view.roomCode);
    }
  }, []);

  useEffect(() => {
    const socket = io(SERVER_URL || undefined, {
      transports: ['websocket', 'polling'],
      autoConnect: true,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      // Auto-reconnect if we have a saved session matching the current URL (or no URL override)
      const saved = getSavedSession();
      const urlCode = getRoomCodeFromUrl();
      if (saved && (!urlCode || urlCode === saved.roomCode)) {
        socket.emit(
          'room:reconnect',
          { roomCode: saved.roomCode, playerToken: saved.playerToken },
          (resp: AckResponse<RoomView>) => {
            if (resp.ok) {
              applyRoomView(resp.data);
            } else {
              // Room expired (e.g. server restarted) -> clear stale code
              clearActiveRoom();
            }
          },
        );
      }
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('room:state', (view: RoomView) => {
      setRoom(view);
      saveActiveRoom(view.roomCode, view.playerToken);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [applyRoomView]);

  const emitAction = useCallback(
    <TPayload extends object>(
      event: string,
      payload: TPayload,
      onSuccess?: (view: RoomView) => void,
    ) => {
      const socket = socketRef.current;
      if (!socket || !socket.connected) {
        setErrorMessage('Not connected to game server. Please wait a moment.');
        return;
      }

      setErrorMessage(null);
      setIsBusy(true);
      socket.emit(event, payload, (resp: AckResponse<RoomView>) => {
        setIsBusy(false);
        if (resp.ok) {
          applyRoomView(resp.data);
          onSuccess?.(resp.data);
        } else {
          setErrorMessage(resp.error.message);
        }
      });
    },
    [applyRoomView],
  );

  const createSoloGame = useCallback(
    (playerName: string) => {
      const cleanName = playerName.trim() || 'Player';
      savePlayerName(cleanName);
      setSavedPlayerName(cleanName);
      const playerToken = getOrCreatePlayerToken();
      emitAction('room:create_solo', {
        playerName: cleanName,
        playerToken,
        preferredSeat: 'south',
        autoStart: true,
      });
    },
    [emitAction],
  );

  const createMultiplayerRoom = useCallback(
    (hostName: string) => {
      const cleanName = hostName.trim() || 'Host';
      savePlayerName(cleanName);
      setSavedPlayerName(cleanName);
      const playerToken = getOrCreatePlayerToken();
      emitAction('room:create_private', {
        hostName: cleanName,
        playerToken,
        preferredSeat: 'south',
      });
    },
    [emitAction],
  );

  const joinMultiplayerRoom = useCallback(
    (roomCode: string, playerName: string) => {
      const normalized = roomCode.trim().toUpperCase();
      if (normalized.length !== 4) {
        setErrorMessage('Please enter a 4-letter room code.');
        return;
      }
      const cleanName = playerName.trim() || 'Player';
      savePlayerName(cleanName);
      setSavedPlayerName(cleanName);
      const playerToken = getOrCreatePlayerToken();
      emitAction('room:join', {
        roomCode: normalized,
        playerName: cleanName,
        playerToken,
      });
    },
    [emitAction],
  );

  const switchSeat = useCallback(
    (targetSeat: Seat) => {
      if (!room) return;
      emitAction('room:switch_seat', {
        roomCode: room.roomCode,
        playerToken: room.playerToken,
        targetSeat,
      });
    },
    [emitAction, room],
  );

  const setSeatBot = useCallback(
    (seat: Seat, isBot: boolean) => {
      if (!room) return;
      emitAction('room:set_seat_bot', {
        roomCode: room.roomCode,
        playerToken: room.playerToken,
        seat,
        isBot,
      });
    },
    [emitAction, room],
  );

  const startMatch = useCallback(() => {
    if (!room) return;
    emitAction('room:start', {
      roomCode: room.roomCode,
      playerToken: room.playerToken,
    });
  }, [emitAction, room]);

  const placeBid = useCallback(
    (amount: number) => {
      if (!room) return;
      emitAction('game:bid', {
        roomCode: room.roomCode,
        playerToken: room.playerToken,
        amount,
      });
    },
    [emitAction, room],
  );

  const passBid = useCallback(() => {
    if (!room) return;
    emitAction('game:pass', {
      roomCode: room.roomCode,
      playerToken: room.playerToken,
    });
  }, [emitAction, room]);

  const confirmKittyAndTrump = useCallback(
    (buryCardIds: [string, string], trumpSuit: TrumpSuit) => {
      if (!room) return;
      emitAction('game:kitty_and_trump', {
        roomCode: room.roomCode,
        playerToken: room.playerToken,
        buryCardIds,
        trumpSuit,
      });
    },
    [emitAction, room],
  );

  const playCard = useCallback(
    (cardId: string) => {
      if (!room) return;
      emitAction('game:play_card', {
        roomCode: room.roomCode,
        playerToken: room.playerToken,
        cardId,
      });
    },
    [emitAction, room],
  );

  const dealNextHand = useCallback(() => {
    if (!room) return;
    emitAction('game:next_hand', {
      roomCode: room.roomCode,
      playerToken: room.playerToken,
    });
  }, [emitAction, room]);

  const leaveRoom = useCallback(() => {
    clearActiveRoom();
    setRoomCodeInUrl(null);
    setRoom(null);
    setErrorMessage(null);
  }, []);

  return {
    connected,
    room,
    errorMessage,
    isBusy,
    initialUrlRoomCode,
    savedPlayerName,
    clearError,
    createSoloGame,
    createMultiplayerRoom,
    joinMultiplayerRoom,
    switchSeat,
    setSeatBot,
    startMatch,
    placeBid,
    passBid,
    confirmKittyAndTrump,
    playCard,
    dealNextHand,
    leaveRoom,
  };
}
