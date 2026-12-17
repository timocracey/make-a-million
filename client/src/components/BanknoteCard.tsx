import {
  formatShortMoney,
  RANK_SHORT_LABEL,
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
  fromWidow?: boolean;
  winning?: boolean;
  animatePlay?: boolean;
  onClick?: () => void;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-[66px] h-[96px] rounded-lg',
  md: 'w-[82px] h-[120px] sm:w-[90px] sm:h-[132px] rounded-xl',
  lg: 'w-[96px] h-[140px] sm:w-[106px] sm:h-[154px] rounded-xl',
};

function TigerEmblemSvg({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 52"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Ears */}
      <path
        d="M15 17L12 7L23 12M49 17L52 7L41 12"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Head shield */}
      <path
        d="M16 17L32 11L48 17L45 36L32 45L19 36L16 17Z"
        fill="currentColor"
        fillOpacity="0.22"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      {/* Crown stripes */}
      <path
        d="M27 14L32 20L37 14M21 24L26 26M43 24L38 26"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      {/* Eyes & nose */}
      <circle cx="26" cy="27" r="2" fill="currentColor" />
      <circle cx="38" cy="27" r="2" fill="currentColor" />
      <path d="M29 34H35L32 38L29 34Z" fill="currentColor" />
    </svg>
  );
}

function BullEmblemSvg({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M8 10C10 21 18 24 24 22M56 10C54 21 46 24 40 22"
        stroke="currentColor"
        strokeWidth="4.2"
        strokeLinecap="round"
      />
      <path
        d="M21 19L32 14L43 19L40 35L32 42L24 35L21 19Z"
        fill="currentColor"
        fillOpacity="0.22"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <circle cx="27" cy="25" r="1.8" fill="currentColor" />
      <circle cx="37" cy="25" r="1.8" fill="currentColor" />
      <circle cx="32" cy="39.5" r="3.2" stroke="#fbbf24" strokeWidth="2" />
    </svg>
  );
}

function BearEmblemSvg({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 52"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Round bear ears */}
      <circle cx="17" cy="14" r="6" stroke="currentColor" strokeWidth="2.8" fill="currentColor" fillOpacity="0.18" />
      <circle cx="47" cy="14" r="6" stroke="currentColor" strokeWidth="2.8" fill="currentColor" fillOpacity="0.18" />
      {/* Broad head */}
      <path
        d="M15 24C15 15 22 11 32 11C42 11 49 15 49 24C49 36 42 44 32 44C22 44 15 36 15 24Z"
        fill="currentColor"
        fillOpacity="0.2"
        stroke="currentColor"
        strokeWidth="2.5"
      />
      {/* Eyes & snout */}
      <circle cx="25" cy="24" r="2" fill="currentColor" />
      <circle cx="39" cy="24" r="2" fill="currentColor" />
      <ellipse cx="32" cy="33" rx="7" ry="5" stroke="currentColor" strokeWidth="2" />
      <path d="M29 31H35L32 34L29 31Z" fill="currentColor" />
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
  fromWidow = false,
  winning = false,
  animatePlay = false,
  onClick,
}: BanknoteCardProps) {
  const interactive = Boolean(onClick) && !dimmed;

  const stateClasses = [
    SIZE_CLASSES[size],
    animatePlay ? 'animate-card-play' : '',
    winning
      ? 'ring-4 ring-amber-300 shadow-[0_0_28px_rgba(251,191,36,0.85)] scale-[1.06] z-20'
      : '',
    selected
      ? '-translate-y-4 ring-3 ring-amber-300 shadow-[0_14px_30px_rgba(251,191,36,0.45)] z-20'
      : '',
    fromWidow && !selected && !winning
      ? 'ring-2 ring-amber-400/90 shadow-[0_0_18px_rgba(251,191,36,0.45)] z-10'
      : '',
    playable && !selected
      ? 'cursor-pointer hover:-translate-y-4 hover:scale-[1.04] hover:shadow-[0_16px_32px_rgba(0,0,0,0.55)] hover:ring-2 hover:ring-amber-300/90 hover:z-30'
      : '',
    dimmed
      ? 'opacity-45 saturate-50 cursor-not-allowed brightness-75'
      : !winning && !fromWidow
        ? 'shadow-[0_6px_16px_rgba(0,0,0,0.45)]'
        : '',
    interactive && !playable ? 'cursor-pointer' : '',
  ]
    .filter(Boolean)
    .join(' ');

  // 3 Special Cards: Tiger, Bull (2x), Bear ($0)
  if (card.kind === 'special') {
    const specialMeta = {
      tiger: {
        title: 'TIGER',
        badge: 'TRUMP #1',
        footer: 'Beats All',
        paperClass: 'tiger-paper border-amber-400 text-amber-200',
        frameClass: 'border-amber-400/50',
        badgeClass: 'bg-gradient-to-b from-amber-300 to-amber-500 text-amber-950',
        emblem: (
          <TigerEmblemSvg
            className={
              size === 'sm'
                ? 'w-9 h-8 text-amber-300'
                : 'w-12 h-10 text-amber-300 drop-shadow-[0_2px_6px_rgba(251,191,36,0.4)]'
            }
          />
        ),
        aria: 'Tiger — Highest Trump ($0)',
      },
      bull: {
        title: 'BULL',
        badge: '2× TRICK',
        footer: 'Doubles $',
        paperClass: 'bull-paper border-amber-400 text-amber-100',
        frameClass: 'border-amber-300/45',
        badgeClass: 'bg-gradient-to-b from-amber-300 to-amber-500 text-amber-950',
        emblem: (
          <BullEmblemSvg
            className={
              size === 'sm'
                ? 'w-9 h-7 text-amber-300'
                : 'w-12 h-9 text-amber-300 drop-shadow-[0_2px_6px_rgba(251,191,36,0.4)]'
            }
          />
        ),
        aria: 'Bull — Doubles trick Money value (2x, cannot win)',
      },
      bear: {
        title: 'BEAR',
        badge: '$0 CANCEL',
        footer: 'Wipes $0',
        paperClass: 'bear-paper border-slate-300/80 text-slate-100',
        frameClass: 'border-slate-300/35',
        badgeClass: 'bg-rose-500 text-white',
        emblem: (
          <BearEmblemSvg
            className={
              size === 'sm'
                ? 'w-9 h-8 text-slate-200'
                : 'w-12 h-10 text-slate-200 drop-shadow-[0_2px_6px_rgba(148,163,184,0.4)]'
            }
          />
        ),
        aria: 'Bear — Cancels trick Money value to $0 (if Bull & Bear both played, last played wins)',
      },
    }[card.special];

    return (
      <button
        type="button"
        disabled={!interactive}
        onClick={interactive ? onClick : undefined}
        className={`relative select-none overflow-hidden border-2 ${specialMeta.paperClass} transition-all duration-150 flex flex-col justify-between p-1.5 text-left ${stateClasses}`}
        aria-label={specialMeta.aria}
      >
        <div
          className={`pointer-events-none absolute inset-[3px] rounded-[7px] border ${specialMeta.frameClass}`}
        />

        {selected && (
          <div className="absolute top-1.5 inset-x-0 z-20 flex justify-center">
            <span className="rounded-full bg-amber-300 px-2 py-0.5 text-[9px] font-black tracking-widest text-emerald-950 shadow">
              {selectedLabel}
            </span>
          </div>
        )}

        {winning && !selected && (
          <div className="absolute bottom-1.5 inset-x-0 z-20 flex justify-center">
            <span className="rounded-full bg-amber-300 px-2 py-0.5 text-[8px] font-black tracking-widest text-emerald-950 shadow">
              WINNER
            </span>
          </div>
        )}

        {fromWidow && !winning && (
          <div className="absolute bottom-1.5 inset-x-0 z-20 flex justify-center pointer-events-none">
            <span className="rounded-full border border-amber-200/80 bg-amber-400 px-2 py-[1px] text-[8px] font-black tracking-widest text-emerald-950 shadow-md">
              WIDOW
            </span>
          </div>
        )}

        <div className="relative z-10 flex items-start justify-between leading-none gap-0.5">
          <span className="font-banknote text-[10px] sm:text-[11px] font-extrabold tracking-tight">
            {specialMeta.title}
          </span>
          <span
            className={`rounded-full px-1.5 py-[2px] font-ledger text-[7px] sm:text-[8px] font-extrabold shadow-sm shrink-0 ${specialMeta.badgeClass}`}
          >
            {specialMeta.badge}
          </span>
        </div>

        <div className="relative z-10 flex flex-col items-center justify-center my-auto">
          {specialMeta.emblem}
        </div>

        <div className="relative z-10 flex items-end justify-between leading-none">
          <span className="text-[7px] uppercase tracking-wider opacity-80 font-semibold">
            {specialMeta.footer}
          </span>
          <span className="font-banknote text-[9px] font-extrabold opacity-80 rotate-180">
            {specialMeta.title}
          </span>
        </div>
      </button>
    );
  }

  // Suited cards (Red, Yellow, Black, Green)
  const meta = SUIT_META[card.suit];
  const shortLabel = RANK_SHORT_LABEL[card.rank];
  const isMoneyCard = card.moneyValue > 0;

  return (
    <button
      type="button"
      disabled={!interactive}
      onClick={interactive ? onClick : undefined}
      className={`relative select-none overflow-hidden border-2 ${meta.borderClass} banknote-paper ${meta.textClass} transition-all duration-150 flex flex-col justify-between p-1.5 text-left ${stateClasses}`}
      aria-label={`${meta.label} ${shortLabel}${isMoneyCard ? ` (Money card worth ${formatShortMoney(card.moneyValue)})` : ''}`}
    >
      {/* Top color suit stripe */}
      <div
        className={`pointer-events-none absolute top-0 inset-x-0 h-[4px] ${meta.swatchClass}`}
      />
      {/* Inner engraved border */}
      <div
        className={`pointer-events-none absolute inset-[3px] rounded-[7px] border ${meta.borderClass} opacity-40`}
      />

      {selected && (
        <div className="absolute top-2 inset-x-0 z-20 flex justify-center">
          <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[9px] font-black tracking-widest text-emerald-950 shadow">
            {selectedLabel}
          </span>
        </div>
      )}

      {winning && !selected && (
        <div className="absolute bottom-1.5 inset-x-0 z-20 flex justify-center">
          <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[8px] font-black tracking-widest text-emerald-950 shadow">
            WINNER
          </span>
        </div>
      )}

      {fromWidow && !winning && (
        <div className="absolute bottom-1.5 inset-x-0 z-20 flex justify-center pointer-events-none">
          <span className="rounded-full border border-amber-700/40 bg-amber-400 px-2 py-[1px] text-[8px] font-black tracking-widest text-emerald-950 shadow-md">
            WIDOW
          </span>
        </div>
      )}

      {/* Top row: Rank + Money badge (if Money card) */}
      <div className="relative z-10 flex items-start justify-between leading-none gap-0.5 pt-0.5">
        <div className="flex flex-col items-start">
          <span
            className={`font-ledger font-extrabold tracking-tight ${
              size === 'sm' ? 'text-[10px]' : 'text-xs sm:text-[13px]'
            }`}
          >
            {shortLabel}
          </span>
          <span
            className={`mt-0.5 inline-block w-2.5 h-2.5 rounded-full ${meta.swatchClass} ring-1 ring-black/15`}
          />
        </div>

        {isMoneyCard && (
          <span
            title={`Money Card: ${formatShortMoney(card.moneyValue)}`}
            className="rounded-full border border-amber-700/40 bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 px-1.5 py-[2px] font-ledger text-[8px] font-extrabold text-amber-950 shadow-sm shrink-0"
          >
            MONEY
          </span>
        )}
      </div>

      {/* Center Medallion */}
      <div className="relative z-10 flex flex-col items-center justify-center my-auto">
        <div
          className={`flex flex-col items-center justify-center rounded-full border-2 ${meta.borderClass} ${meta.bgSoftClass} ${
            size === 'sm' ? 'w-10 h-10' : 'w-12 h-12 sm:w-[54px] sm:h-[54px]'
          }`}
        >
          <span
            className={`font-banknote font-extrabold leading-none ${
              isMoneyCard
                ? size === 'sm'
                  ? 'text-[11px]'
                  : 'text-sm sm:text-[15px]'
                : size === 'sm'
                  ? 'text-lg'
                  : 'text-2xl'
            }`}
          >
            {shortLabel}
          </span>
          <span className="text-[7px] uppercase tracking-wider font-bold opacity-75 mt-0.5">
            {meta.label}
          </span>
        </div>
      </div>

      {/* Bottom row */}
      <div className="relative z-10 flex items-end justify-between leading-none">
        <span className="font-ledger text-[7px] uppercase tracking-wider opacity-60 font-semibold">
          #{card.rankOrder}
        </span>
        <span
          className={`font-ledger font-extrabold tracking-tight rotate-180 ${
            size === 'sm' ? 'text-[10px]' : 'text-[11px] sm:text-xs'
          }`}
        >
          {shortLabel}
        </span>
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
