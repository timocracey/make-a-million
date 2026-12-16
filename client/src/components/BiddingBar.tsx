import { Gavel, SkipForward } from 'lucide-react';
import {
  formatMoney,
  formatSeatLabel,
  formatShortMoney,
  type BidBounds,
  type BiddingState,
  type PublicSeatInfo,
  type Seat,
} from '../types/game.ts';

interface BiddingBarProps {
  bidding: BiddingState;
  validBounds: BidBounds | null;
  isMyTurn: boolean;
  isBusy: boolean;
  seats: Readonly<Record<Seat, PublicSeatInfo>>;
  currentTurn: Seat | null;
  onBid: (amount: number) => void;
  onPass: () => void;
}

export function BiddingBar({
  bidding,
  validBounds,
  isMyTurn,
  isBusy,
  seats,
  currentTurn,
  onBid,
  onPass,
}: BiddingBarProps) {
  const highBidderName = bidding.highestBidder
    ? seats[bidding.highestBidder]?.name || formatSeatLabel(bidding.highestBidder)
    : null;

  // Quick bid buttons:
  // - If opening bid (highestBid === null): offer Min ($550k), +$10k ($560k), +$20k ($570k), +$50k ($600k)
  // - If raising an existing bid: offer +$10k, +$20k, +$50k above current highestBid
  const quickOptions: Array<{ label: string; amount: number }> = [];
  if (validBounds) {
    if (bidding.highestBid === null) {
      const base = validBounds.min; // $550,000
      quickOptions.push({ label: `Open ${formatShortMoney(base)}`, amount: base });
      for (const delta of [10_000, 20_000, 50_000]) {
        const amt = base + delta;
        if (amt <= validBounds.max) {
          quickOptions.push({
            label: `+${formatShortMoney(delta)} (${formatShortMoney(amt)})`,
            amount: amt,
          });
        }
      }
    } else {
      for (const delta of [10_000, 20_000, 50_000]) {
        const amt = bidding.highestBid + delta;
        if (amt >= validBounds.min && amt <= validBounds.max) {
          quickOptions.push({
            label: `+${formatShortMoney(delta)} (${formatShortMoney(amt)})`,
            amount: amt,
          });
        }
      }
    }
  }

  return (
    <div className="w-full max-w-3xl mx-auto rounded-2xl border border-amber-400/40 bg-[#072318]/92 px-4 py-3 shadow-xl backdrop-blur-md">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Current High Bid Badge */}
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-amber-400/20 border border-amber-300/40 flex items-center justify-center text-amber-300 shrink-0">
            <Gavel className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-widest text-amber-300/75 font-semibold">
              Bidding Phase
            </p>
            {bidding.highestBid !== null && highBidderName ? (
              <p className="text-xs sm:text-sm text-amber-50">
                High Bid:{' '}
                <span className="font-ledger font-bold text-amber-300">
                  {formatMoney(bidding.highestBid)}
                </span>{' '}
                <span className="text-emerald-200/80">by {highBidderName}</span>
              </p>
            ) : (
              <p className="text-xs sm:text-sm text-emerald-100/80">
                No bids yet — minimum opening bid{' '}
                <span className="font-ledger font-bold text-amber-300">
                  $550,000
                </span>
              </p>
            )}
          </div>
        </div>

        {/* Action buttons */}
        {isMyTurn ? (
          <div className="flex flex-wrap items-center gap-2">
            {quickOptions.map((opt) => (
              <button
                key={opt.amount}
                type="button"
                disabled={isBusy}
                onClick={() => onBid(opt.amount)}
                className="rounded-xl border border-amber-300/70 bg-gradient-to-b from-amber-400 to-amber-500 px-3 py-2 font-ledger text-xs font-extrabold text-emerald-950 shadow hover:brightness-105 active:scale-[0.98] disabled:opacity-50 transition cursor-pointer"
              >
                {opt.label}
              </button>
            ))}

            <button
              type="button"
              disabled={isBusy}
              onClick={onPass}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/45 bg-rose-950/75 px-3.5 py-2 text-xs font-bold text-rose-200 hover:bg-rose-900/80 disabled:opacity-50 transition cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5" />
              Pass
            </button>
          </div>
        ) : (
          <div className="rounded-xl border border-amber-400/20 bg-emerald-950/70 px-3.5 py-2 text-xs font-medium text-emerald-200/85">
            Waiting for{' '}
            <span className="font-semibold text-amber-200">
              {currentTurn
                ? seats[currentTurn]?.name || formatSeatLabel(currentTurn)
                : '...'}
            </span>{' '}
            to bid...
          </div>
        )}
      </div>
    </div>
  );
}
