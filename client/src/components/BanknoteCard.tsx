import {
  formatShortMoney,
  getCardPointValue,
  SUIT_META,
  type Card,
} from '../types/game.ts';

interface BanknoteCardProps {
  card: Card;
  size?: 'sm' | 'md' | 'lg';
  playable?: boolean;
  dimmed?: boolean;
  selected?: boolean;
  selectedLabel?: string;
  animatePlay?: boolean;
  onClick?: () => void;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-[66px] h-[96px] rounded-lg',
  md: 'w-[84px] h-[122px] sm:w-[92px] sm:h-[134px] rounded-xl',
  lg: 'w-[96px] h-[140px] sm:w-[106px] sm:h-[154px] rounded-xl',
};

function BullEmblemSvg({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Sweeping horns */}
      <path
        d="M8 10C10 21 18 24 24 22M56 10C54 21 46 24 40 22"
        stroke="currentColor"
        strokeWidth="4.2"
        strokeLinecap="round"
      />
      {/* Bull head */}
      <path
        d="M21 19L32 14L43 19L40 35L32 42L24 35L21 19Z"
        fill="currentColor"
        fillOpacity="0.22"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      {/* Brow & eyes */}
      <circle cx="27" cy="25" r="1.8" fill="currentColor" />
      <circle cx="37" cy="25" r="1.8" fill="currentColor" />
      {/* Nose ring */}
      <circle
        cx="32"
        cy="39.5"
        r="3.2"
        stroke="#fbbf24"
        strokeWidth="2"
      />
    </svg>
  );
}

export function BanknoteCard({
  card,
  size = 'md',
  playable = false,
  dimmed = false,
  selected = false,
  selectedLabel = 'BURY',
  animatePlay = false,
  onClick,
}: BanknoteCardProps) {
  const points = getCardPointValue(card);
  const interactive = Boolean(onClick) && !dimmed;

  const stateClasses = [
    SIZE_CLASSES[size],
    animatePlay ? 'animate-card-play' : '',
    selected
      ? '-translate-y-4 ring-3 ring-amber-300 shadow-[0_14px_30px_rgba(251,191,36,0.45)] z-20'
      : '',
    playable && !selected
      ? 'cursor-pointer hover:-translate-y-4 hover:scale-[1.04] hover:shadow-[0_16px_32px_rgba(0,0,0,0.55)] hover:ring-2 hover:ring-amber-300/90 hover:z-30'
      : '',
    dimmed
      ? 'opacity-40 saturate-50 cursor-not-allowed brightness-75'
      : 'shadow-[0_6px_16px_rgba(0,0,0,0.45)]',
    interactive && !playable ? 'cursor-pointer' : '',
  ]
    .filter(Boolean)
    .join(' ');

  if (card.kind === 'bull') {
    const roman = card.bullIndex === 1 ? 'I' : 'II';
    return (
      <button
        type="button"
        disabled={!interactive}
        onClick={interactive ? onClick : undefined}
        className={`relative select-none overflow-hidden border-2 border-amber-400 bull-paper text-amber-200 transition-all duration-150 flex flex-col justify-between p-1.5 text-left ${stateClasses}`}
        aria-label={`Bull ${roman} (${formatShortMoney(points)} points)`}
      >
        {/* Inner engraved frame */}
        <div className="pointer-events-none absolute inset-[3px] rounded-[7px] border border-amber-400/50" />

        {/* Selected ribbon */}
        {selected && (
          <div className="absolute top-1.5 inset-x-0 z-20 flex justify-center">
            <span className="rounded-full bg-amber-300 px-2 py-0.5 text-[9px] font-black tracking-widest text-emerald-950 shadow">
              {selectedLabel}
            </span>
          </div>
        )}

        {/* Top-left corner */}
        <div className="relative z-10 flex items-start justify-between leading-none">
          <div className="flex flex-col items-center">
            <span className="font-banknote text-[11px] sm:text-xs font-extrabold tracking-tight text-amber-300">
              BULL
            </span>
            <span className="font-ledger text-[9px] font-bold text-amber-200/80">
              {roman}
            </span>
          </div>
          {points > 0 && (
            <span className="rounded-full bg-gradient-to-b from-amber-300 to-amber-500 px-1.5 py-0.5 font-ledger text-[8px] sm:text-[9px] font-extrabold text-amber-950 shadow-sm">
              +{formatShortMoney(points)}
            </span>
          )}
        </div>

        {/* Center Bull Crest */}
        <div className="relative z-10 flex flex-col items-center justify-center my-auto">
          <BullEmblemSvg
            className={
              size === 'sm'
                ? 'w-9 h-7 text-amber-300'
                : 'w-12 h-9 sm:w-14 sm:h-10 text-amber-300 drop-shadow-[0_2px_6px_rgba(251,191,36,0.35)]'
            }
          />
          <span className="mt-0.5 rounded bg-amber-400/15 border border-amber-400/40 px-1.5 py-[1px] text-[7px] sm:text-[8px] font-bold uppercase tracking-[0.14em] text-amber-200">
            High Trump
          </span>
        </div>

        {/* Bottom-right corner */}
        <div className="relative z-10 flex items-end justify-between leading-none">
          <span className="text-[7px] uppercase tracking-wider text-amber-300/70 font-semibold">
            2nd Wins
          </span>
          <span className="font-banknote text-[10px] font-extrabold text-amber-300 rotate-180">
            BULL {roman}
          </span>
        </div>
      </button>
    );
  }

  const meta = SUIT_META[card.suit];
  const denomShort = formatShortMoney(card.denomination);

  return (
    <button
      type="button"
      disabled={!interactive}
      onClick={interactive ? onClick : undefined}
      className={`relative select-none overflow-hidden border-2 ${meta.borderClass} banknote-paper ${meta.textClass} transition-all duration-150 flex flex-col justify-between p-1.5 text-left ${stateClasses}`}
      aria-label={`${denomShort} of ${meta.label}${points > 0 ? ` (${formatShortMoney(points)} points)` : ''}`}
    >
      {/* Inner banknote double hairline border */}
      <div
        className={`pointer-events-none absolute inset-[3px] rounded-[7px] border ${meta.borderClass} opacity-45`}
      />

      {/* Selected ribbon */}
      {selected && (
        <div className="absolute top-1.5 inset-x-0 z-20 flex justify-center">
          <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[9px] font-black tracking-widest text-emerald-950 shadow">
            {selectedLabel}
          </span>
        </div>
      )}

      {/* Top row: denomination + gold point badge */}
      <div className="relative z-10 flex items-start justify-between leading-none gap-0.5">
        <div className="flex flex-col items-start">
          <span
            className={`font-ledger font-extrabold tracking-tight ${
              size === 'sm' ? 'text-[10px]' : 'text-xs sm:text-[13px]'
            }`}
          >
            {denomShort}
          </span>
          <span
            className={
              size === 'sm' ? 'text-xs leading-none' : 'text-sm leading-none'
            }
          >
            {meta.symbol}
          </span>
        </div>

        {points > 0 && (
          <span
            title={`Worth ${formatShortMoney(points)} points`}
            className="rounded-full border border-amber-700/40 bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 px-1.5 py-[2px] font-ledger text-[8px] sm:text-[9px] font-extrabold text-amber-950 shadow-sm shrink-0"
          >
            +{formatShortMoney(points)}
          </span>
        )}
      </div>

      {/* Center engraved banknote medallion */}
      <div className="relative z-10 flex flex-col items-center justify-center my-auto">
        <div
          className={`flex flex-col items-center justify-center rounded-full border ${meta.borderClass} ${meta.bgSoftClass} ${
            size === 'sm' ? 'w-10 h-10' : 'w-12 h-12 sm:w-14 sm:h-14'
          }`}
        >
          <span
            className={`leading-none ${
              size === 'sm' ? 'text-lg' : 'text-2xl sm:text-[26px]'
            }`}
          >
            {meta.symbol}
          </span>
          <span className="font-banknote text-[8px] sm:text-[9px] font-bold tracking-tight opacity-85 -mt-0.5">
            {denomShort}
          </span>
        </div>
      </div>

      {/* Bottom row: inverted corner denomination */}
      <div className="relative z-10 flex items-end justify-between leading-none">
        <span className="font-banknote text-[7px] uppercase tracking-widest opacity-55 font-semibold">
          {meta.label.slice(0, 4)}
        </span>
        <div className="flex flex-col items-end rotate-180">
          <span
            className={`font-ledger font-extrabold tracking-tight ${
              size === 'sm' ? 'text-[10px]' : 'text-[11px] sm:text-xs'
            }`}
          >
            {denomShort}
          </span>
        </div>
      </div>
    </button>
  );
}

export function CardBack({
  size = 'sm',
  className = '',
}: {
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}) {
  const dims =
    size === 'xs'
      ? 'w-7 h-10 rounded'
      : size === 'sm'
        ? 'w-11 h-16 rounded-md'
        : 'w-16 h-24 rounded-lg';

  return (
    <div
      className={`relative overflow-hidden border border-amber-400/70 bg-gradient-to-br from-emerald-900 via-emerald-950 to-[#041d13] shadow-md flex items-center justify-center ${dims} ${className}`}
      aria-hidden="true"
    >
      <div className="absolute inset-[2px] rounded-[3px] border border-amber-300/35" />
      <span
        className={`font-banknote font-extrabold text-amber-300/80 ${
          size === 'xs' ? 'text-[10px]' : size === 'sm' ? 'text-sm' : 'text-xl'
        }`}
      >
        $
      </span>
    </div>
  );
}
