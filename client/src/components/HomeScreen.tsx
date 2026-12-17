import { useState, type FormEvent } from 'react';
import {
  BookOpen,
  Bot,
  DoorOpen,
  Sparkles,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';

interface HomeScreenProps {
  connected: boolean;
  isBusy: boolean;
  initialPlayerName: string;
  initialRoomCode: string;
  onPlaySolo: (playerName: string) => void;
  onCreateRoom: (hostName: string) => void;
  onJoinRoom: (roomCode: string, playerName: string) => void;
  onOpenRules: () => void;
}

export function HomeScreen({
  connected,
  isBusy,
  initialPlayerName,
  initialRoomCode,
  onPlaySolo,
  onCreateRoom,
  onJoinRoom,
  onOpenRules,
}: HomeScreenProps) {
  const [playerName, setPlayerName] = useState(initialPlayerName || '');
  const [roomCode, setRoomCode] = useState(initialRoomCode || '');

  const handleJoinSubmit = (e: FormEvent) => {
    e.preventDefault();
    onJoinRoom(roomCode, playerName);
  };

  return (
    <div className="min-h-screen felt-surface flex flex-col items-center justify-center px-4 py-10 relative overflow-hidden">
      {/* Subtle vintage corner filigree */}
      <div className="pointer-events-none absolute inset-4 rounded-3xl border border-amber-400/15" />

      <div className="relative z-10 w-full max-w-xl">
        {/* Top connection + rules bar */}
        <div className="flex items-center justify-between mb-6 px-1">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/25 bg-emerald-950/75 px-3 py-1 text-xs font-medium">
            {connected ? (
              <>
                <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-200">Table Connected</span>
              </>
            ) : (
              <>
                <WifiOff className="w-3.5 h-3.5 text-rose-400 animate-pulse" />
                <span className="text-rose-200">Connecting to Server...</span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onOpenRules}
            className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-emerald-950/75 px-3.5 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-400/15 transition cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            How to Play
          </button>
        </div>

        {/* Main vintage banknote medallion card */}
        <div className="rounded-3xl border-2 border-amber-400/40 bg-[#08291b]/90 shadow-[0_25px_70px_rgba(0,0,0,0.65)] backdrop-blur-md p-6 sm:p-8">
          <div className="text-center mb-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/10 px-4 py-1 text-[11px] font-semibold uppercase tracking-[0.26em] text-amber-300 mb-3">
              <Sparkles className="w-3.5 h-3.5" />
              Parker Brothers Classic • Est. 1934
            </div>
            <h1 className="font-banknote text-4xl sm:text-5xl font-extrabold tracking-tight text-amber-100 drop-shadow-sm">
              Make a Million
            </h1>
            <p className="mt-2 text-sm text-emerald-100/80 max-w-md mx-auto">
              Official 55-card partnership trick-taking. Bid the contract, claim
              the 3-card Widow, command Tiger, Bull (2×), and Bear ($0), and be
              the first team to{' '}
              <span className="font-ledger font-bold text-amber-300">
                $1,000,000
              </span>
              .
            </p>
          </div>

          {/* Player Name Input */}
          <div className="mb-6">
            <label
              htmlFor="player-name"
              className="block text-xs font-semibold uppercase tracking-wider text-amber-200/80 mb-2"
            >
              Your Name at the Table
            </label>
            <input
              id="player-name"
              type="text"
              maxLength={20}
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              placeholder="e.g. Rockefeller, Clara, Tycoon..."
              className="w-full rounded-xl border border-amber-400/35 bg-emerald-950/90 px-4 py-3 text-base text-amber-50 placeholder:text-emerald-200/40 focus:border-amber-300 focus:outline-none focus:ring-2 focus:ring-amber-400/30 transition"
            />
          </div>

          {/* Primary Play Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-6">
            <button
              type="button"
              disabled={!connected || isBusy}
              onClick={() => onPlaySolo(playerName)}
              className="group relative flex flex-col items-start gap-1.5 rounded-2xl border-2 border-amber-300/80 bg-gradient-to-br from-amber-400 via-amber-500 to-amber-600 p-4 text-left text-emerald-950 shadow-lg hover:brightness-105 active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer"
            >
              <div className="flex items-center gap-2 font-bold text-base">
                <Bot className="w-5 h-5" />
                Play Solo vs. AI
              </div>
              <p className="text-xs text-emerald-950/80 leading-snug">
                Jump straight into a 4-player table with 3 smart AI bots.
              </p>
            </button>

            <button
              type="button"
              disabled={!connected || isBusy}
              onClick={() => onCreateRoom(playerName)}
              className="group flex flex-col items-start gap-1.5 rounded-2xl border border-amber-400/45 bg-emerald-900/75 p-4 text-left text-amber-100 shadow-lg hover:bg-emerald-800/80 hover:border-amber-300/70 active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer"
            >
              <div className="flex items-center gap-2 font-bold text-base text-amber-200">
                <Users className="w-5 h-5" />
                Create Multiplayer Room
              </div>
              <p className="text-xs text-emerald-100/75 leading-snug">
                Get a 4-letter code for friends + optional AI bots.
              </p>
            </button>
          </div>

          {/* Divider */}
          <div className="relative my-6 flex items-center">
            <div className="flex-grow border-t border-amber-400/20" />
            <span className="mx-3 text-[11px] font-semibold uppercase tracking-widest text-amber-200/60">
              Or Join a Friend&apos;s Room
            </span>
            <div className="flex-grow border-t border-amber-400/20" />
          </div>

          {/* Join Room Form */}
          <form onSubmit={handleJoinSubmit} className="flex gap-2.5">
            <input
              type="text"
              maxLength={4}
              value={roomCode}
              onChange={(e) =>
                setRoomCode(
                  e.target.value.replace(/[^a-zA-Z]/g, '').toUpperCase(),
                )
              }
              placeholder="CODE"
              aria-label="4-letter room code"
              className="w-32 sm:w-36 rounded-xl border border-amber-400/35 bg-emerald-950/90 px-4 py-3 text-center font-ledger text-lg font-bold tracking-[0.28em] text-amber-200 placeholder:text-emerald-200/30 uppercase focus:border-amber-300 focus:outline-none focus:ring-2 focus:ring-amber-400/30"
            />
            <button
              type="submit"
              disabled={!connected || isBusy || roomCode.trim().length !== 4}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-amber-400/50 bg-amber-400/15 px-5 py-3 text-sm font-semibold text-amber-100 hover:bg-amber-400/25 disabled:opacity-45 disabled:cursor-not-allowed transition cursor-pointer"
            >
              <DoorOpen className="w-4 h-4" />
              Join Room
            </button>
          </form>

          {initialRoomCode && (
            <p className="mt-3 text-center text-xs text-amber-300/90">
              Invite link detected for room{' '}
              <span className="font-ledger font-bold">{initialRoomCode}</span> —
              enter your name and click <strong>Join Room</strong>.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
