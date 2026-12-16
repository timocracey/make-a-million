const STORAGE_KEYS = {
  playerToken: 'mam_player_token',
  playerName: 'mam_player_name',
  roomCode: 'mam_room_code',
} as const;

export interface SavedSession {
  readonly roomCode: string;
  readonly playerToken: string;
  readonly playerName: string;
}

export function getOrCreatePlayerToken(): string {
  try {
    const existing = localStorage.getItem(STORAGE_KEYS.playerToken);
    if (existing && existing.trim().length > 0) {
      return existing;
    }
    const created =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `p-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(STORAGE_KEYS.playerToken, created);
    return created;
  } catch {
    return `p-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function getSavedPlayerName(): string {
  try {
    return localStorage.getItem(STORAGE_KEYS.playerName) ?? '';
  } catch {
    return '';
  }
}

export function savePlayerName(name: string): void {
  try {
    localStorage.setItem(STORAGE_KEYS.playerName, name.trim());
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function getSavedSession(): SavedSession | null {
  try {
    const roomCode = localStorage.getItem(STORAGE_KEYS.roomCode);
    const playerToken = localStorage.getItem(STORAGE_KEYS.playerToken);
    const playerName = localStorage.getItem(STORAGE_KEYS.playerName) ?? '';
    if (roomCode && playerToken) {
      return { roomCode, playerToken, playerName };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveActiveRoom(roomCode: string, playerToken: string): void {
  try {
    localStorage.setItem(STORAGE_KEYS.roomCode, roomCode.toUpperCase());
    localStorage.setItem(STORAGE_KEYS.playerToken, playerToken);
  } catch {
    // Ignore storage failures
  }
}

export function clearActiveRoom(): void {
  try {
    localStorage.removeItem(STORAGE_KEYS.roomCode);
  } catch {
    // Ignore storage failures
  }
}
