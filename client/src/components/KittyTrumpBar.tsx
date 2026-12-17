import { CheckCircle2, Sparkles } from 'lucide-react';
import {
  formatShortMoney,
  getCardMoneyValue,
  SUIT_META,
  SUITS,
  type Card,
  type TrumpSuit,
} from '../types/game.ts';

interface KittyTrumpBarProps {
  isDeclarer: boolean;
  declarerName: string;
  bidAmount: number;
  selectedBuryCards: readonly Card[];
  requiredNonMoney: number;
  maxMoneyAllowed: number;
  selectedTrump: TrumpSuit | null;
  isBusy: boolean;
  onSelectTrump: (trump: TrumpSuit) => void;
  onConfirm: () => void;
}

export function KittyTrumpBar({
  isDeclarer,
  declarerName,
  bidAmount,
  selectedBuryCards,
  requiredNonMoney,
  maxMoneyAllowed,
  selectedTrump,
  isBusy,
  onSelectTrump,
  onConfirm,
}: KittyTrumpBarProps) {
  if (!isDeclarer) {
    return (
      <div className="w-full max-w-2xl mx-auto rounded-2xl border border-amber-400/35 bg-[#072318]/92 px-5 py-3.5 text-center shadow-xl">
        <p className="text-sm text-amber-100">
          <span className="font-bold text-amber-300">{declarerName}</span> won
          the contract at{' '}
          <span className="font-ledger font-bold text-amber-300">
            {formatShortMoney(bidAmount)}
          </span>{' '}
          and is returning 3 cards to the Widow &amp; naming the Trump color...
        </p>
      </div>
    );
  }

  const buriedMoney = selectedBuryCards.reduce(
    (sum, c) => sum + getCardMoneyValue(c),
    0,
  );
  const selectedNonMoneyCount = selectedBuryCards.filter(
    (c) => c.kind === 'suited' && getCardMoneyValue(c) === 0,
  ).length;
  const hasForbiddenSpecial = selectedBuryCards.some(
    (c) => c.kind === 'special',
  );
  const discardsValid =
    selectedBuryCards.length === 3 &&
    !hasForbiddenSpecial &&
    selectedNonMoneyCount >= requiredNonMoney;
  const canConfirm = discardsValid && selectedTrump !== null;

  return (
    <div className="w-full max-w-4xl mx-auto rounded-2xl border-2 border-amber-400/60 bg-[#072318]/95 px-4 py-3.5 shadow-2xl backdrop-blur-md">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Step 1: Discard 3 cards to Widow */}
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-full bg-amber-400/20 border border-amber-300/50 flex items-center justify-center text-amber-300 shrink-0 mt-0.5">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
              You Won the 3-Card Widow ({formatShortMoney(bidAmount)})!
            </p>
            <p className="text-xs text-emerald-100/85 mt-0.5">
              1. Pick{' '}
              <span className="font-bold text-amber-200">
                {selectedBuryCards.length} / 3
              </span>{' '}
              cards to return to the Widow —{' '}
              <span className="text-amber-200/90 font-medium">
                {maxMoneyAllowed === 0
                  ? 'Cannot discard Money, Bear, Bull, or Tiger into the Widow'
                  : `Cannot discard Bear, Bull, or Tiger — pick all ${requiredNonMoney} non-Money card(s) first, then ${maxMoneyAllowed} Money card(s)`}
              </span>
              {buriedMoney > 0 && (
                <span className="font-ledger text-amber-300 font-semibold ml-1">
                  (+{formatShortMoney(buriedMoney)} Money banked)
                </span>
              )}
            </p>
            {selectedTrump === null && (
              <p className="text-[11px] font-semibold text-amber-300/95 mt-1">
                2. Select a Trump color to continue
              </p>
            )}
          </div>
        </div>

        {/* Step 2: Pick Trump Color (4 mandatory color suits only) */}
        <div className="flex flex-wrap items-center gap-1.5">
          {SUITS.map((suit) => {
            const meta = SUIT_META[suit];
            const active = selectedTrump === suit;
            return (
              <button
                key={suit}
                type="button"
                onClick={() => onSelectTrump(suit)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold border transition cursor-pointer ${
                  active
                    ? 'border-amber-300 bg-amber-300 text-emerald-950 shadow-md scale-105'
                    : 'border-amber-400/30 bg-emerald-950/85 text-amber-100 hover:bg-emerald-900'
                }`}
              >
                <span
                  className={`w-3 h-3 rounded-full ${meta.swatchClass} ring-1 ring-white/40`}
                />
                {meta.label}
              </button>
            );
          })}
        </div>

        {/* Step 3: Confirm Contract */}
        <button
          type="button"
          disabled={!canConfirm || isBusy}
          onClick={onConfirm}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-amber-300 bg-gradient-to-b from-amber-400 to-amber-500 px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-emerald-950 shadow-lg hover:brightness-105 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer shrink-0"
        >
          <CheckCircle2 className="w-4 h-4" />
          Confirm Contract
        </button>
      </div>
    </div>
  );
}
