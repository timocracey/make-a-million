import { BookOpen, LogOut, ScrollText, Trophy } from 'lucide-react';
import {
  formatMoney,
  formatShortMoney,
  formatTrumpLabel,
  getTeam,
  SUIT_META,
  type RoomView,
  type SanitizedGameState,
} from '../types/game.ts';

interface TopScoreboardProps {
  room: RoomView;
  game: SanitizedGameState;
  onOpenLedger: () => void;
  onOpenRules: () => void;
  onLeaveRoom: () => void;
}

export function TopScoreboard({
  room,
  game,
  onOpenLedger,
  onOpenRules,
  onLeaveRoom,
}: TopScoreboardProps) {
  const myTeam = room.mySeat ? getTeam(room.mySeat) : 'NS';
  const nsPct = Math.max(0, Math.min(100, (game.scores.NS / 1_000_000) * 100));
  const ewPct = Math.max(0, Math.min(100, (game.scores.EW / 1_000_000) * 100));
  const trump = game.contract?.trumpSuit ?? null;

  return (
    <header className="w-full border-b border-amber-400/25 bg-[#051a11]/95 backdrop-blur-md px-3 sm:px-5 py-2.5 shadow-lg">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
        {/* Left: Brand + Room Code */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onLeaveRoom}
            title="Return to Home"
            className="inline-flex items-center gap-1 rounded-lg border border-amber-400/25 bg-emerald-950/80 px-2.5 py-1.5 text-xs font-medium text-amber-200/90 hover:bg-emerald-900 transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Exit</span>
          </button>

          <div>
            <div className="flex items-center gap-2">
              <span className="font-banknote text-base sm:text-lg font-bold text-amber-200 leading-none">
                Make a Million
              </span>
              <span className="rounded bg-amber-400/15 border border-amber-400/30 px-1.5 py-0.5 font-ledger text-[10px] font-bold tracking-widest text-amber-300">
                {room.mode === 'solo' ? 'SOLO' : room.roomCode}
              </span>
            </div>
            <p className="text-[11px] text-emerald-200/70">
              Hand #{game.handNumber}
              {game.phase === 'playing' && game.currentTrick
                ? ` • Trick ${game.currentTrick.trickNumber} / 13`
                : game.phase === 'nest_and_trump'
                  ? ' • Widow & Trump'
                  : game.phase === 'bidding'
                    ? ' • Bidding'
                    : game.phase === 'hand_over'
                      ? ' • Hand Summary'
                      : ' • Match Over'}
            </p>
          </div>
        </div>

        {/* Center: Cumulative Team Scores toward $1,000,000 */}
        <div className="flex items-center gap-2.5 sm:gap-4 flex-1 justify-center max-w-xl">
          <div
            className={`flex-1 min-w-[130px] rounded-xl border px-3 py-1.5 ${
              myTeam === 'NS'
                ? 'border-emerald-400/50 bg-emerald-950/90'
                : 'border-amber-400/20 bg-emerald-950/50'
            }`}
          >
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-emerald-200">
                Team N / S{' '}
                {myTeam === 'NS' && (
                  <span className="text-[9px] uppercase tracking-wider text-amber-300 ml-0.5">
                    (You)
                  </span>
                )}
              </span>
              <span className="font-ledger font-bold text-amber-200">
                {formatMoney(game.scores.NS)}
              </span>
            </div>
            <div className="mt-1 h-1.5 w-full rounded-full bg-emerald-900/90 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-amber-300 transition-all duration-500"
                style={{ width: `${nsPct}%` }}
              />
            </div>
          </div>

          <div className="hidden md:flex flex-col items-center text-[10px] text-amber-300/60 font-ledger">
            <Trophy className="w-3.5 h-3.5 text-amber-400/70 mb-0.5" />
            <span>$1M</span>
          </div>

          <div
            className={`flex-1 min-w-[130px] rounded-xl border px-3 py-1.5 ${
              myTeam === 'EW'
                ? 'border-sky-400/50 bg-slate-950/90'
                : 'border-amber-400/20 bg-slate-950/50'
            }`}
          >
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-sky-200">
                Team E / W{' '}
                {myTeam === 'EW' && (
                  <span className="text-[9px] uppercase tracking-wider text-amber-300 ml-0.5">
                    (You)
                  </span>
                )}
              </span>
              <span className="font-ledger font-bold text-amber-200">
                {formatMoney(game.scores.EW)}
              </span>
            </div>
            <div className="mt-1 h-1.5 w-full rounded-full bg-slate-800/90 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-400 to-amber-300 transition-all duration-500"
                style={{ width: `${ewPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Right: Active Contract / Trump + Rules */}
        <div className="flex items-center gap-2">
          {game.contract ? (
            <div className="rounded-xl border border-amber-300/40 bg-amber-400/12 px-3 py-1.5 text-right">
              <p className="text-[10px] uppercase tracking-wider text-amber-300/80 font-semibold leading-none">
                Contract ({game.contract.declaringTeam})
              </p>
              <p className="font-ledger text-xs font-bold text-amber-100 mt-0.5 flex items-center justify-end gap-1.5">
                <span>{formatShortMoney(game.contract.bidAmount)}</span>
                <span>•</span>
                {trump && (
                  <span
                    className={`inline-block w-2.5 h-2.5 rounded-full ${SUIT_META[trump].swatchClass} ring-1 ring-white/50`}
                  />
                )}
                <span className="text-amber-300">
                  {formatTrumpLabel(trump)}
                </span>
              </p>
            </div>
          ) : (
            <div className="hidden sm:block rounded-xl border border-amber-400/20 bg-emerald-950/60 px-3 py-1.5 text-xs text-amber-200/75">
              Bidding Open
            </div>
          )}

          <button
            type="button"
            onClick={onOpenLedger}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-400/12 px-2.5 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-400/20 transition cursor-pointer"
          >
            <ScrollText className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Score Ledger</span>
            {game.roundHistory.length > 0 && (
              <span className="rounded bg-amber-400/25 px-1.5 py-[1px] font-ledger text-[10px] font-bold text-amber-200">
                {game.roundHistory.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenRules}
            className="inline-flex items-center gap-1 rounded-lg border border-amber-400/30 bg-emerald-950/80 px-2.5 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-400/15 transition cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Rules</span>
          </button>
        </div>
      </div>
    </header>
  );
}
