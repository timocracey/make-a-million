import { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  Check,
  Copy,
  Crown,
  Play,
  User,
  UserPlus,
} from 'lucide-react';
import {
  formatSeatLabel,
  getTeam,
  type PublicSeatInfo,
  type RoomView,
  type Seat,
} from '../types/game.ts';

interface LobbyScreenProps {
  room: RoomView;
  isBusy: boolean;
  onSwitchSeat: (targetSeat: Seat) => void;
  onSetSeatBot: (seat: Seat, isBot: boolean) => void;
  onStartMatch: () => void;
  onLeaveRoom: () => void;
  onOpenRules: () => void;
}

export function LobbyScreen({
  room,
  isBusy,
  onSwitchSeat,
  onSetSeatBot,
  onStartMatch,
  onLeaveRoom,
  onOpenRules,
}: LobbyScreenProps) {
  const [copied, setCopied] = useState(false);

  const shareUrl = `${window.location.origin}${window.location.pathname}?room=${room.roomCode}`;

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback if clipboard unavailable
      setCopied(false);
    }
  };

  const renderSeatCard = (seat: Seat) => {
    const info: PublicSeatInfo = room.seats[seat];
    const team = getTeam(seat);
    const isNS = team === 'NS';
    const canSitHere = info.kind !== 'human';

    return (
      <div
        key={seat}
        className={`rounded-2xl border p-4 transition shadow-lg ${
          info.isYou
            ? 'border-amber-300 bg-amber-400/15 ring-2 ring-amber-300/35'
            : isNS
              ? 'border-emerald-400/35 bg-emerald-950/80'
              : 'border-sky-400/35 bg-slate-950/75'
        }`}
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span className="font-banknote text-lg font-bold text-amber-100">
              {formatSeatLabel(seat)}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                isNS
                  ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
                  : 'bg-sky-500/20 text-sky-200 border border-sky-400/30'
              }`}
            >
              Team {team === 'NS' ? 'N / S' : 'E / W'}
            </span>
          </div>

          {info.isHost && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 border border-amber-300/40 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
              <Crown className="w-3 h-3" />
              Host
            </span>
          )}
        </div>

        {/* Occupant details */}
        <div className="flex items-center gap-3 min-h-[44px] mb-3">
          {info.kind === 'human' && (
            <>
              <div className="w-9 h-9 rounded-full bg-amber-400/20 border border-amber-300/40 flex items-center justify-center text-amber-200 shrink-0">
                <User className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="font-semibold text-sm text-amber-50 truncate">
                  {info.name}{' '}
                  {info.isYou && (
                    <span className="text-amber-300 font-normal">(You)</span>
                  )}
                </p>
                <p className="text-xs text-emerald-200/70 flex items-center gap-1.5">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      info.connected ? 'bg-emerald-400' : 'bg-rose-400'
                    }`}
                  />
                  {info.connected ? 'Connected' : 'Reconnecting...'}
                </p>
              </div>
            </>
          )}

          {info.kind === 'bot' && (
            <>
              <div className="w-9 h-9 rounded-full bg-indigo-400/20 border border-indigo-300/40 flex items-center justify-center text-indigo-200 shrink-0">
                <Bot className="w-4 h-4" />
              </div>
              <div>
                <p className="font-semibold text-sm text-indigo-100">
                  {info.name}
                </p>
                <p className="text-xs text-indigo-200/70">AI Partner / Bot</p>
              </div>
            </>
          )}

          {info.kind === 'empty' && (
            <>
              <div className="w-9 h-9 rounded-full border border-dashed border-amber-200/30 flex items-center justify-center text-amber-200/40 shrink-0">
                <UserPlus className="w-4 h-4" />
              </div>
              <div>
                <p className="font-medium text-sm text-amber-100/60">
                  Open Seat
                </p>
                <p className="text-xs text-emerald-200/50">
                  Waiting for player (or auto-fills AI on start)
                </p>
              </div>
            </>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          {canSitHere && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onSwitchSeat(seat)}
              className="flex-1 rounded-lg border border-amber-300/40 bg-amber-400/15 px-3 py-1.5 text-xs font-semibold text-amber-100 hover:bg-amber-400/25 disabled:opacity-50 transition cursor-pointer"
            >
              Sit Here
            </button>
          )}

          {room.isHost && info.kind !== 'human' && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onSetSeatBot(seat, info.kind !== 'bot')}
              className="flex-1 rounded-lg border border-emerald-400/30 bg-emerald-900/70 px-3 py-1.5 text-xs font-semibold text-emerald-100 hover:bg-emerald-800/80 disabled:opacity-50 transition cursor-pointer"
            >
              {info.kind === 'bot' ? 'Set Open Seat' : 'Add AI Bot'}
            </button>
          )}

          {info.kind === 'human' && !info.isYou && (
            <span className="text-[11px] text-emerald-200/50 italic">
              Seat taken
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen felt-surface px-4 py-6 sm:py-10 flex flex-col items-center justify-center">
      <div className="w-full max-w-4xl">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <button
            type="button"
            onClick={onLeaveRoom}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/30 bg-emerald-950/80 px-3.5 py-2 text-xs font-semibold text-amber-100 hover:bg-emerald-900 transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Leave Lobby
          </button>

          <button
            type="button"
            onClick={onOpenRules}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/30 bg-emerald-950/80 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-400/15 transition cursor-pointer"
          >
            <BookOpen className="w-4 h-4" />
            How to Play
          </button>
        </div>

        {/* Lobby Panel */}
        <div className="rounded-3xl border-2 border-amber-400/35 bg-[#072619]/92 shadow-[0_25px_70px_rgba(0,0,0,0.6)] p-5 sm:p-8">
          {/* Header & Room Code */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 mb-6 border-b border-amber-400/20">
            <div>
              <p className="text-xs uppercase tracking-[0.22em] text-amber-300/80 font-semibold">
                Private Multiplayer Lobby
              </p>
              <h1 className="font-banknote text-3xl font-bold text-amber-100 mt-1">
                Pick Your Partnership
              </h1>
              <p className="text-xs text-emerald-100/75 mt-1">
                North &amp; South team up against East &amp; West. Any Open Seat
                fills with an AI bot when the match starts.
              </p>
            </div>

            <div className="flex items-center gap-3 rounded-2xl border border-amber-300/45 bg-emerald-950/90 px-4 py-3 shrink-0">
              <div>
                <p className="text-[10px] uppercase tracking-widest text-amber-300/75 font-semibold">
                  Room Code
                </p>
                <p className="font-ledger text-2xl font-bold tracking-[0.24em] text-amber-200">
                  {room.roomCode}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyInvite}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400/20 border border-amber-300/40 px-3 py-2 text-xs font-semibold text-amber-100 hover:bg-amber-400/30 transition cursor-pointer"
                title="Copy invite link"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-300" />
                    Copied!
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy Link
                  </>
                )}
              </button>
            </div>
          </div>

          {/* 4-Seat Partnership Grid (Compass / Team grouped) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-7">
            {/* Team North / South */}
            <div className="rounded-2xl border border-emerald-400/25 bg-emerald-950/40 p-4">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-banknote text-lg font-bold text-emerald-200">
                  Team North / South
                </h2>
                <span className="text-xs font-ledger text-emerald-300/80">
                  Partnership A
                </span>
              </div>
              <div className="space-y-3">
                {renderSeatCard('north')}
                {renderSeatCard('south')}
              </div>
            </div>

            {/* Team East / West */}
            <div className="rounded-2xl border border-sky-400/25 bg-slate-950/35 p-4">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-banknote text-lg font-bold text-sky-200">
                  Team East / West
                </h2>
                <span className="text-xs font-ledger text-sky-300/80">
                  Partnership B
                </span>
              </div>
              <div className="space-y-3">
                {renderSeatCard('east')}
                {renderSeatCard('west')}
              </div>
            </div>
          </div>

          {/* Start Match Footer */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-5 border-t border-amber-400/20">
            <p className="text-xs text-emerald-100/70">
              {room.isHost
                ? 'Ready whenever you are — open seats will automatically be played by AI bots.'
                : 'Waiting for the room host to start the match...'}
            </p>
            {room.isHost ? (
              <button
                type="button"
                disabled={isBusy}
                onClick={onStartMatch}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-amber-300/90 bg-gradient-to-r from-amber-400 via-amber-500 to-amber-400 px-8 py-3.5 text-sm font-extrabold uppercase tracking-wider text-emerald-950 shadow-xl hover:brightness-105 active:scale-[0.99] disabled:opacity-50 transition cursor-pointer"
              >
                <Play className="w-4 h-4 fill-emerald-950" />
                Start Match
              </button>
            ) : (
              <div className="rounded-xl border border-amber-300/30 bg-emerald-950/70 px-5 py-2.5 text-xs font-semibold text-amber-200">
                Seated at {room.mySeat ? formatSeatLabel(room.mySeat) : '—'}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
