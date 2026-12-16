import { ArrowRight, Award, CheckCircle2, RotateCcw, XCircle } from 'lucide-react';
import {
  formatMoney,
  formatSeatLabel,
  formatTrumpLabel,
  type HandScoreSummary,
  type PublicSeatInfo,
  type Seat,
  type Team,
} from '../types/game.ts';
import { BanknoteCard } from './BanknoteCard.tsx';

interface RoundSummaryModalProps {
  summary: HandScoreSummary;
  winner: Team | null;
  seats: Readonly<Record<Seat, PublicSeatInfo>>;
  isBusy: boolean;
  onDealNextHand: () => void;
  onReturnHome: () => void;
}

export function RoundSummaryModal({
  summary,
  winner,
  seats,
  isBusy,
  onDealNextHand,
  onReturnHome,
}: RoundSummaryModalProps) {
  const declarerName =
    seats[summary.highestBidder]?.name || formatSeatLabel(summary.highestBidder);
  const lastTrickWinnerName =
    seats[summary.lastTrickWinner]?.name ||
    formatSeatLabel(summary.lastTrickWinner);

  const ns = summary.breakdown.NS;
  const ew = summary.breakdown.EW;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="w-full max-w-2xl rounded-3xl border-2 border-amber-400/50 bg-[#072418] shadow-[0_30px_80px_rgba(0,0,0,0.85)] overflow-hidden my-auto">
        {/* Header Banner */}
        <div
          className={`px-6 py-5 border-b border-amber-400/25 ${
            winner
              ? 'bg-gradient-to-r from-amber-500/30 via-amber-400/20 to-amber-500/30'
              : summary.madeBid
                ? 'bg-emerald-900/60'
                : 'bg-rose-950/60'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-amber-300">
                Hand #{summary.handNumber} Ledger
              </p>
              <h2 className="font-banknote text-2xl sm:text-3xl font-extrabold text-amber-100 mt-1 flex items-center gap-2">
                {winner ? (
                  <>
                    <Award className="w-7 h-7 text-amber-300" />
                    Team {winner === 'NS' ? 'North / South' : 'East / West'}{' '}
                    Wins!
                  </>
                ) : summary.madeBid ? (
                  <>
                    <CheckCircle2 className="w-6 h-6 text-emerald-400" />
                    Contract Made!
                  </>
                ) : (
                  <>
                    <XCircle className="w-6 h-6 text-rose-400" />
                    Contract Set!
                  </>
                )}
              </h2>
            </div>

            <div className="rounded-xl border border-amber-300/35 bg-emerald-950/85 px-3.5 py-2 text-right">
              <p className="text-[10px] uppercase tracking-wider text-amber-300/75">
                Bid ({summary.declaringTeam})
              </p>
              <p className="font-ledger text-sm font-bold text-amber-200">
                {formatMoney(summary.bidAmount)}
              </p>
              <p className="text-[11px] text-emerald-200/75">
                {declarerName} • {formatTrumpLabel(summary.trumpSuit)}
              </p>
            </div>
          </div>
        </div>

        {/* Ledger Table */}
        <div className="p-6 space-y-5">
          <div className="overflow-x-auto rounded-2xl border border-amber-400/25 bg-emerald-950/65">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-amber-400/20 text-xs uppercase tracking-wider text-amber-300/80">
                  <th className="py-3 px-4 text-left font-semibold">
                    Category
                  </th>
                  <th className="py-3 px-4 text-right font-semibold text-emerald-200">
                    Team N / S
                  </th>
                  <th className="py-3 px-4 text-right font-semibold text-sky-200">
                    Team E / W
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-amber-400/10 font-ledger text-xs sm:text-sm">
                <tr>
                  <td className="py-2.5 px-4 font-sans text-emerald-100/85">
                    Captured Trick Cards
                  </td>
                  <td className="py-2.5 px-4 text-right text-amber-100">
                    {formatMoney(ns.capturedCardPoints)}
                  </td>
                  <td className="py-2.5 px-4 text-right text-amber-100">
                    {formatMoney(ew.capturedCardPoints)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-sans text-emerald-100/85">
                    Buried Kitty Cards
                  </td>
                  <td className="py-2.5 px-4 text-right text-amber-100">
                    {formatMoney(ns.buriedKittyPoints)}
                  </td>
                  <td className="py-2.5 px-4 text-right text-amber-100">
                    {formatMoney(ew.buriedKittyPoints)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-sans text-emerald-100/85">
                    12th Trick Bonus{' '}
                    <span className="text-xs text-amber-300/75">
                      ({lastTrickWinnerName})
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-right text-amber-100">
                    {formatMoney(ns.lastTrickBonus)}
                  </td>
                  <td className="py-2.5 px-4 text-right text-amber-100">
                    {formatMoney(ew.lastTrickBonus)}
                  </td>
                </tr>
                <tr className="bg-emerald-900/35 font-semibold">
                  <td className="py-2.5 px-4 font-sans text-amber-200">
                    Hand Earned Total
                  </td>
                  <td className="py-2.5 px-4 text-right text-amber-200">
                    {formatMoney(ns.totalEarned)}
                  </td>
                  <td className="py-2.5 px-4 text-right text-amber-200">
                    {formatMoney(ew.totalEarned)}
                  </td>
                </tr>
                <tr className="font-bold">
                  <td className="py-3 px-4 font-sans text-amber-100">
                    Hand Score Change
                  </td>
                  <td
                    className={`py-3 px-4 text-right ${
                      ns.scoreDelta < 0 ? 'text-rose-400' : 'text-emerald-300'
                    }`}
                  >
                    {ns.scoreDelta >= 0 ? '+' : ''}
                    {formatMoney(ns.scoreDelta)}
                  </td>
                  <td
                    className={`py-3 px-4 text-right ${
                      ew.scoreDelta < 0 ? 'text-rose-400' : 'text-emerald-300'
                    }`}
                  >
                    {ew.scoreDelta >= 0 ? '+' : ''}
                    {formatMoney(ew.scoreDelta)}
                  </td>
                </tr>
                <tr className="bg-amber-400/10 font-extrabold text-sm sm:text-base">
                  <td className="py-3.5 px-4 font-sans text-amber-200">
                    Cumulative Total
                  </td>
                  <td className="py-3.5 px-4 text-right text-amber-200">
                    {formatMoney(ns.cumulativeScoreAfter)}
                  </td>
                  <td className="py-3.5 px-4 text-right text-amber-200">
                    {formatMoney(ew.cumulativeScoreAfter)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Revealed Buried Kitty Cards */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 rounded-2xl border border-amber-400/20 bg-emerald-950/50 px-4 py-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Revealed Kitty Burial
              </p>
              <p className="text-xs text-emerald-100/75 mt-0.5">
                Buried by {declarerName} — counted toward Team{' '}
                {summary.declaringTeam}.
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              {summary.buriedCards.map((card) => (
                <BanknoteCard key={card.id} card={card} size="sm" />
              ))}
            </div>
          </div>

          {/* Action Footer */}
          <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
            {winner ? (
              <button
                type="button"
                onClick={onReturnHome}
                className="inline-flex items-center gap-2 rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-400 via-amber-500 to-amber-400 px-6 py-3 text-sm font-extrabold uppercase tracking-wider text-emerald-950 shadow-xl hover:brightness-105 transition cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Return to Home
              </button>
            ) : (
              <button
                type="button"
                disabled={isBusy}
                onClick={onDealNextHand}
                className="inline-flex items-center gap-2 rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-400 via-amber-500 to-amber-400 px-6 py-3 text-sm font-extrabold uppercase tracking-wider text-emerald-950 shadow-xl hover:brightness-105 disabled:opacity-50 transition cursor-pointer"
              >
                Deal Next Hand
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
