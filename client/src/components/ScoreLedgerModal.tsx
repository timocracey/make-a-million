import { ScrollText, X } from 'lucide-react';
import {
  formatMoney,
  formatShortMoney,
  SUIT_META,
  type RoundRecord,
  type Team,
  type TrumpSuit,
} from '../types/game.ts';

function formatBidAndTrump(
  declarerTeam: Team,
  bidAmount: number,
  trumpSuit: TrumpSuit,
): { teamLabel: string; bidShort: string; trumpName: string; swatchClass: string | null } {
  const teamLabel = declarerTeam === 'NS' ? 'N/S' : 'E/W';
  const bidShort = formatShortMoney(bidAmount);
  if (trumpSuit === 'no_trump') {
    return { teamLabel, bidShort, trumpName: 'No Trump', swatchClass: null };
  }
  return {
    teamLabel,
    bidShort,
    trumpName: SUIT_META[trumpSuit].label,
    swatchClass: SUIT_META[trumpSuit].swatchClass,
  };
}

interface ScoreLedgerTableProps {
  rounds: readonly RoundRecord[];
  compact?: boolean;
}

export function ScoreLedgerTable({
  rounds,
  compact = false,
}: ScoreLedgerTableProps) {
  if (rounds.length === 0) {
    return (
      <div className="rounded-2xl border border-amber-400/20 bg-emerald-950/55 px-5 py-8 text-center">
        <p className="text-sm font-medium text-amber-100/85">
          No completed hands yet.
        </p>
        <p className="text-xs text-emerald-200/65 mt-1">
          Finish Hand #1 to record your first entry in the Score Ledger.
        </p>
      </div>
    );
  }

  const cellPad = compact ? 'py-2 px-2.5' : 'py-2.5 px-3';
  const textSize = compact ? 'text-[11px]' : 'text-xs sm:text-[13px]';

  return (
    <div className="overflow-x-auto rounded-2xl border border-amber-400/25 bg-emerald-950/65">
      <table className={`w-full border-collapse ${textSize}`}>
        <thead>
          <tr className="border-b border-amber-400/25 bg-emerald-950/90 text-[10px] uppercase tracking-wider text-amber-300/80">
            <th className={`${cellPad} text-left font-semibold whitespace-nowrap`}>
              Round
            </th>
            <th className={`${cellPad} text-left font-semibold whitespace-nowrap`}>
              Bid &amp; Trump
            </th>
            <th className={`${cellPad} text-right font-semibold text-emerald-200/85 whitespace-nowrap`}>
              N/S Captured
            </th>
            <th className={`${cellPad} text-right font-semibold text-emerald-200 whitespace-nowrap`}>
              N/S +/-
            </th>
            <th className={`${cellPad} text-right font-bold text-emerald-100 whitespace-nowrap`}>
              N/S Total
            </th>
            <th className={`${cellPad} text-right font-semibold text-sky-200/85 whitespace-nowrap border-l border-amber-400/15`}>
              E/W Captured
            </th>
            <th className={`${cellPad} text-right font-semibold text-sky-200 whitespace-nowrap`}>
              E/W +/-
            </th>
            <th className={`${cellPad} text-right font-bold text-sky-100 whitespace-nowrap`}>
              E/W Total
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-amber-400/10 font-ledger">
          {rounds.map((r, idx) => {
            const bidInfo = formatBidAndTrump(
              r.declarerTeam,
              r.bidAmount,
              r.trumpSuit,
            );
            const nsWasSet = r.declarerTeam === 'NS' && !r.contractMade;
            const ewWasSet = r.declarerTeam === 'EW' && !r.contractMade;
            const isLatest = idx === rounds.length - 1;

            return (
              <tr
                key={r.roundNumber}
                className={
                  isLatest
                    ? 'bg-amber-400/[0.08]'
                    : idx % 2 === 1
                      ? 'bg-emerald-950/40'
                      : ''
                }
              >
                <td className={`${cellPad} text-left font-bold text-amber-200 whitespace-nowrap`}>
                  #{r.roundNumber}
                </td>
                <td className={`${cellPad} text-left font-sans whitespace-nowrap`}>
                  <span className="inline-flex items-center gap-1.5 text-amber-100">
                    <span
                      className={`font-bold ${
                        r.declarerTeam === 'NS'
                          ? 'text-emerald-300'
                          : 'text-sky-300'
                      }`}
                    >
                      {bidInfo.teamLabel}
                    </span>
                    <span className="font-ledger font-semibold text-amber-200">
                      {bidInfo.bidShort}
                    </span>
                    <span className="text-amber-300/50">•</span>
                    {bidInfo.swatchClass && (
                      <span
                        className={`inline-block w-2 h-2 rounded-full ${bidInfo.swatchClass} ring-1 ring-white/40`}
                      />
                    )}
                    <span className="text-emerald-100/90">
                      {bidInfo.trumpName}
                    </span>
                  </span>
                </td>

                {/* N/S Columns */}
                <td className={`${cellPad} text-right text-emerald-100/75 whitespace-nowrap`}>
                  {formatMoney(r.nsCaptured)}
                </td>
                <td className={`${cellPad} text-right whitespace-nowrap`}>
                  <span className="inline-flex items-center justify-end gap-1">
                    {nsWasSet && (
                      <span className="rounded bg-rose-500/90 px-1.5 py-[1px] font-sans text-[9px] font-black uppercase tracking-wider text-white">
                        SET
                      </span>
                    )}
                    <span
                      className={
                        r.nsRoundDelta < 0
                          ? 'font-bold text-rose-400'
                          : r.nsRoundDelta > 0
                            ? 'font-semibold text-emerald-300'
                            : 'text-emerald-100/60'
                      }
                    >
                      {r.nsRoundDelta > 0 ? '+' : ''}
                      {formatMoney(r.nsRoundDelta)}
                    </span>
                  </span>
                </td>
                <td
                  className={`${cellPad} text-right font-extrabold whitespace-nowrap ${
                    r.nsCumulative < 0 ? 'text-rose-300' : 'text-amber-100'
                  }`}
                >
                  {formatMoney(r.nsCumulative)}
                </td>

                {/* E/W Columns */}
                <td className={`${cellPad} text-right text-sky-100/75 whitespace-nowrap border-l border-amber-400/15`}>
                  {formatMoney(r.ewCaptured)}
                </td>
                <td className={`${cellPad} text-right whitespace-nowrap`}>
                  <span className="inline-flex items-center justify-end gap-1">
                    {ewWasSet && (
                      <span className="rounded bg-rose-500/90 px-1.5 py-[1px] font-sans text-[9px] font-black uppercase tracking-wider text-white">
                        SET
                      </span>
                    )}
                    <span
                      className={
                        r.ewRoundDelta < 0
                          ? 'font-bold text-rose-400'
                          : r.ewRoundDelta > 0
                            ? 'font-semibold text-emerald-300'
                            : 'text-sky-100/60'
                      }
                    >
                      {r.ewRoundDelta > 0 ? '+' : ''}
                      {formatMoney(r.ewRoundDelta)}
                    </span>
                  </span>
                </td>
                <td
                  className={`${cellPad} text-right font-extrabold whitespace-nowrap ${
                    r.ewCumulative < 0 ? 'text-rose-300' : 'text-amber-100'
                  }`}
                >
                  {formatMoney(r.ewCumulative)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

interface ScoreLedgerModalProps {
  rounds: readonly RoundRecord[];
  scores: Readonly<Record<Team, number>>;
  onClose: () => void;
}

export function ScoreLedgerModal({
  rounds,
  scores,
  onClose,
}: ScoreLedgerModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl rounded-3xl border-2 border-amber-400/45 bg-[#072418] text-amber-50 shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-amber-400/25 bg-emerald-950/75">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-400/15 border border-amber-300/40 flex items-center justify-center text-amber-300">
              <ScrollText className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-[0.22em] text-amber-300 font-bold">
                Match Accounting
              </p>
              <h2 className="font-banknote text-2xl font-bold text-amber-100 leading-tight">
                Round-by-Round Score Ledger
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close score ledger"
            className="rounded-xl border border-amber-400/30 bg-emerald-900/70 p-2 text-amber-200 hover:bg-emerald-800 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4 max-h-[76vh] overflow-y-auto">
          {/* Running totals summary strip */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-emerald-400/30 bg-emerald-950/70 px-4 py-3 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-200">
                Team N / S Current Total
              </span>
              <span className="font-ledger text-base sm:text-lg font-extrabold text-amber-200">
                {formatMoney(scores.NS)}
              </span>
            </div>
            <div className="rounded-2xl border border-sky-400/30 bg-slate-950/70 px-4 py-3 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-sky-200">
                Team E / W Current Total
              </span>
              <span className="font-ledger text-base sm:text-lg font-extrabold text-amber-200">
                {formatMoney(scores.EW)}
              </span>
            </div>
          </div>

          <ScoreLedgerTable rounds={rounds} />
        </div>

        <div className="px-6 py-3.5 border-t border-amber-400/20 bg-emerald-950/70 flex items-center justify-between">
          <p className="text-[11px] text-emerald-200/70">
            First partnership to{' '}
            <span className="font-ledger font-bold text-amber-300">
              $1,000,000
            </span>{' '}
            wins the match.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-amber-400 px-5 py-2 text-xs font-extrabold uppercase tracking-wider text-emerald-950 hover:brightness-105 transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
