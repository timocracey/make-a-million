import bearArt from '../assets/cards/bear.png';
import bullArt from '../assets/cards/bull.png';
import pirateMedallionArt from '../assets/cards/pirate-medallion.png';
import tigerArt from '../assets/cards/tiger.png';
import {
  formatShortMoney,
  RANK_SHORT_LABEL,
  SUIT_META,
  type Card,
  type Suit,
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

const CARD_SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-[68px] h-[98px] rounded-[7px]',
  md: 'w-[84px] h-[124px] sm:w-[92px] sm:h-[136px] rounded-[9px]',
  lg: 'w-[100px] h-[146px] sm:w-[110px] sm:h-[160px] rounded-[11px]',
};

const RED_SQUARE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-[46px] h-[46px]',
  md: 'w-[58px] h-[58px] sm:w-[64px] sm:h-[64px]',
  lg: 'w-[70px] h-[70px] sm:w-[76px] sm:h-[76px]',
};

/** Crisp vintage line-art moneybag styled in the card suit's ink color via currentColor */
function MoneybagSvg({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Ruffled sack top */}
      <path
        d="M22 10C24 6.5 28 7 30 9.5C31.5 6.5 34.5 6.5 36 9.5C38 7 41.5 7 42.5 10.5L39 18H25L22 10Z"
        fill="#ffffff"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      <path
        d="M28 10L29.5 17.5M36 10L34.5 17.5M32 9.5V17.5"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      {/* Plump moneybag body */}
      <path
        d="M25 19.5C17 24.5 11.5 33.5 12 43.5C12.4 51.5 19 56.5 32 56.5C45 56.5 51.6 51.5 52 43.5C52.5 33.5 47 24.5 39 19.5H25Z"
        fill="#ffffff"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinejoin="round"
      />
      {/* Vintage etching shading lines */}
      <path
        d="M17.5 32C15.5 36.5 15.2 42 16.5 46.5M20 35C18.7 39 18.7 43.5 20 47M46.5 32C48.5 36.5 48.8 42 47.5 46.5M44 35C45.3 39 45.3 43.5 44 47"
        stroke="currentColor"
        strokeWidth="1.15"
        strokeLinecap="round"
        opacity="0.65"
      />
      <path
        d="M20 52C24 54 40 54 44 52"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.55"
      />
      {/* Cinched cord collar & bow */}
      <rect x="23.5" y="17" width="17" height="3.6" rx="1.8" fill="currentColor" />
      <path
        d="M39.5 19.5C43 18.5 46 21 44.5 24M39 20C41 22.5 42 25.5 40.5 27.5"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <text
        x="32"
        y="46.5"
        textAnchor="middle"
        fill="currentColor"
        fontFamily="Playfair Display, Georgia, serif"
        fontWeight="900"
        fontSize="24"
      >
        $
      </text>
    </svg>
  );
}

/* ============================================================================
 * Corner Index Renderers (Top-Left + Mirrored Bottom-Right)
 * ============================================================================ */

function NumberCornerIndex({
  rankLabel,
  suit,
  size,
}: {
  rankLabel: string;
  suit: Suit;
  size: 'sm' | 'md' | 'lg';
}) {
  const meta = SUIT_META[suit];
  const suitUpper = meta.label.toUpperCase();

  return (
    <div
      className={`inline-flex items-baseline gap-[2px] leading-none ${meta.textClass}`}
    >
      <span
        className={`font-banknote font-black tracking-tight leading-none ${
          size === 'sm'
            ? 'text-[11px]'
            : size === 'lg'
              ? 'text-[15px]'
              : 'text-[12px] sm:text-[13px]'
        }`}
      >
        {rankLabel}
      </span>
      <span
        className={`font-sans font-extrabold uppercase tracking-[0.02em] leading-none ${
          size === 'sm'
            ? 'text-[6px]'
            : size === 'lg'
              ? 'text-[8px]'
              : 'text-[6.5px] sm:text-[7px]'
        }`}
      >
        {suitUpper}
      </span>
    </div>
  );
}

function MoneyCornerIndex({
  moneyValue,
  suit,
  size,
}: {
  moneyValue: number;
  suit: Suit;
  size: 'sm' | 'md' | 'lg';
}) {
  const meta = SUIT_META[suit];
  const suitUpper = meta.label.toUpperCase();
  const thousands = String(Math.round(moneyValue / 1_000));

  return (
    <div className={`inline-flex items-end leading-none ${meta.textClass}`}>
      <span
        className={`self-start font-banknote font-extrabold leading-none mr-[0.5px] ${
          size === 'sm'
            ? 'text-[6.5px] mt-[0.5px]'
            : size === 'lg'
              ? 'text-[9px] mt-[1px]'
              : 'text-[7.5px] sm:text-[8px] mt-[0.5px]'
        }`}
      >
        $
      </span>
      <span
        className={`font-banknote font-black tracking-tight leading-[0.86] ${
          size === 'sm'
            ? 'text-[10.5px]'
            : size === 'lg'
              ? 'text-[14.5px]'
              : 'text-[12px] sm:text-[13px]'
        }`}
      >
        {thousands}
      </span>
      <div className="flex flex-col items-start leading-none ml-[0.5px]">
        <span
          className={`font-sans font-extrabold uppercase tracking-[0.01em] leading-[0.85] mb-[1px] ${
            size === 'sm'
              ? 'text-[4.5px]'
              : size === 'lg'
                ? 'text-[6.5px]'
                : 'text-[5px] sm:text-[5.5px]'
          }`}
        >
          {suitUpper}
        </span>
        <span
          className={`font-banknote font-black tracking-tight leading-[0.84] ${
            size === 'sm'
              ? 'text-[8.5px]'
              : size === 'lg'
                ? 'text-[11.5px]'
                : 'text-[9.5px] sm:text-[10.5px]'
          }`}
        >
          ,000
        </span>
      </div>
    </div>
  );
}

function SpecialCornerIndex({
  special,
  size,
}: {
  special: 'tiger' | 'bull' | 'bear';
  size: 'sm' | 'md' | 'lg';
}) {
  const iconCls =
    size === 'sm'
      ? 'w-[12px] h-[12px]'
      : size === 'lg'
        ? 'w-[16px] h-[16px]'
        : 'w-[13px] h-[13px] sm:w-[14px] sm:h-[14px]';
  const textCls =
    size === 'sm'
      ? 'text-[7px]'
      : size === 'lg'
        ? 'text-[9.5px]'
        : 'text-[8px] sm:text-[8.5px]';

  if (special === 'tiger') {
    return (
      <div className="inline-flex items-center gap-[2px] leading-none text-[#161616]">
        <img
          src={tigerArt}
          alt=""
          draggable={false}
          className={`${iconCls} object-contain shrink-0`}
        />
        <span
          className={`font-banknote font-black uppercase tracking-tight ${textCls}`}
        >
          TIGER
        </span>
      </div>
    );
  }
  if (special === 'bull') {
    return (
      <div className="inline-flex items-center gap-[2px] leading-none text-[#d9232e]">
        <img
          src={bullArt}
          alt=""
          draggable={false}
          className={`${iconCls} object-contain shrink-0`}
        />
        <span
          className={`font-banknote font-black uppercase tracking-tight ${textCls}`}
        >
          BULL
        </span>
      </div>
    );
  }
  return (
    <div className="inline-flex items-center gap-[2px] leading-none text-[#0f766e]">
      <img
        src={bearArt}
        alt=""
        draggable={false}
        className={`${iconCls} object-contain shrink-0`}
      />
      <span
        className={`font-banknote font-black uppercase tracking-tight ${textCls}`}
      >
        BEAR
      </span>
    </div>
  );
}

/* ============================================================================
 * Main Card Component — Packard Family Special Edition
 * ============================================================================ */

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
    CARD_SIZE_CLASSES[size],
    animatePlay ? 'animate-card-play' : '',
    winning
      ? 'ring-4 ring-amber-300 shadow-[0_0_28px_rgba(251,191,36,0.85)] scale-[1.06] z-20'
      : '',
    selected
      ? '-translate-y-4 ring-3 ring-amber-300 shadow-[0_14px_30px_rgba(251,191,36,0.45)] z-20'
      : '',
    fromWidow && !selected && !winning
      ? 'ring-2 ring-amber-400 shadow-[0_0_18px_rgba(251,191,36,0.55)] z-10'
      : '',
    playable && !selected
      ? 'cursor-pointer hover:-translate-y-4 hover:scale-[1.04] hover:shadow-[0_16px_32px_rgba(0,0,0,0.55)] hover:ring-2 hover:ring-amber-300/90 hover:z-30'
      : '',
    dimmed
      ? 'opacity-45 saturate-50 cursor-not-allowed brightness-75'
      : !winning && !fromWidow
        ? 'shadow-[0_6px_14px_rgba(0,0,0,0.42)]'
        : '',
    interactive && !playable ? 'cursor-pointer' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const ariaLabel =
    card.kind === 'special'
      ? card.special === 'tiger'
        ? 'Tiger — High Trump ($0)'
        : card.special === 'bull'
          ? 'Bull — Doubles value of trick (2x)'
          : 'Bear — Cancels value of trick ($0)'
      : `${SUIT_META[card.suit].label} ${RANK_SHORT_LABEL[card.rank]}${
          card.moneyValue > 0
            ? ` (Money card worth ${formatShortMoney(card.moneyValue)})`
            : ''
        }`;

  const renderCornerIndex = () => {
    if (card.kind === 'special') {
      return <SpecialCornerIndex special={card.special} size={size} />;
    }
    if (card.moneyValue > 0) {
      return (
        <MoneyCornerIndex
          moneyValue={card.moneyValue}
          suit={card.suit}
          size={size}
        />
      );
    }
    return (
      <NumberCornerIndex
        rankLabel={RANK_SHORT_LABEL[card.rank]}
        suit={card.suit}
        size={size}
      />
    );
  };

  const renderCenterSquareContent = () => {
    if (card.kind === 'special') {
      if (card.special === 'tiger') {
        return (
          <div className="flex flex-col items-center justify-between w-full h-full py-[2px] px-[2px]">
            <span
              className={`font-banknote italic font-bold text-[#161616] leading-none text-center shrink-0 ${
                size === 'sm'
                  ? 'text-[7px]'
                  : size === 'lg'
                    ? 'text-[10px]'
                    : 'text-[8px] sm:text-[9px]'
              }`}
            >
              High Trump
            </span>
            <img
              src={tigerArt}
              alt="Roaring Tiger"
              draggable={false}
              className="w-[92%] flex-1 min-h-0 object-contain"
            />
          </div>
        );
      }

      if (card.special === 'bull') {
        return (
          <div className="flex flex-col items-center justify-between w-full h-full py-[2px] px-[2px]">
            <span
              className={`font-banknote font-extrabold uppercase tracking-[0.04em] text-[#d9232e] leading-none shrink-0 ${
                size === 'sm'
                  ? 'text-[6.5px]'
                  : size === 'lg'
                    ? 'text-[9.5px]'
                    : 'text-[7.5px] sm:text-[8.5px]'
              }`}
            >
              DOUBLES
            </span>
            <img
              src={bullArt}
              alt="Charging Bull"
              draggable={false}
              className="w-[96%] flex-1 min-h-0 object-contain my-[1px]"
            />
            <span
              className={`font-banknote font-bold uppercase tracking-[0.03em] text-[#161616] leading-[0.95] text-center shrink-0 ${
                size === 'sm'
                  ? 'text-[5.2px]'
                  : size === 'lg'
                    ? 'text-[7.5px]'
                    : 'text-[6px] sm:text-[6.5px]'
              }`}
            >
              VALUE
              <br />
              OF TRICK
            </span>
          </div>
        );
      }

      // Bear
      return (
        <div className="flex flex-col items-center justify-between w-full h-full py-[2px] px-[2px]">
          <span
            className={`font-banknote font-extrabold uppercase tracking-[0.04em] text-[#0f766e] leading-none shrink-0 ${
              size === 'sm'
                ? 'text-[6.5px]'
                : size === 'lg'
                  ? 'text-[9.5px]'
                  : 'text-[7.5px] sm:text-[8.5px]'
            }`}
          >
            CANCELS
          </span>
          <img
            src={bearArt}
            alt="Standing Bear"
            draggable={false}
            className="w-[84%] flex-1 min-h-0 object-contain my-[1px]"
          />
          <span
            className={`font-banknote font-bold uppercase tracking-[0.03em] text-[#161616] leading-[0.95] text-center shrink-0 ${
              size === 'sm'
                ? 'text-[5.2px]'
                : size === 'lg'
                  ? 'text-[7.5px]'
                  : 'text-[6px] sm:text-[6.5px]'
            }`}
          >
            VALUE
            <br />
            OF TRICK
          </span>
        </div>
      );
    }

    // Money card -> vintage moneybag colored with the card suit's ink color
    if (card.moneyValue > 0) {
      const meta = SUIT_META[card.suit];
      return (
        <MoneybagSvg
          className={`${meta.textClass} ${
            size === 'sm'
              ? 'w-[36px] h-[36px]'
              : size === 'lg'
                ? 'w-[56px] h-[56px]'
                : 'w-[46px] h-[46px] sm:w-[52px] sm:h-[52px]'
          }`}
        />
      );
    }

    // Regular number card -> single large bold serif/slab numeral in suit ink color
    const meta = SUIT_META[card.suit];
    const numeral = RANK_SHORT_LABEL[card.rank];
    return (
      <span
        className={`font-banknote font-black leading-none tracking-tight select-none ${meta.textClass} ${
          size === 'sm'
            ? numeral.length > 1
              ? 'text-[22px]'
              : 'text-[26px]'
            : size === 'lg'
              ? numeral.length > 1
                ? 'text-[34px]'
                : 'text-[42px]'
              : numeral.length > 1
                ? 'text-[27px] sm:text-[31px]'
                : 'text-[33px] sm:text-[38px]'
        }`}
      >
        {numeral}
      </span>
    );
  };

  return (
    <button
      type="button"
      disabled={!interactive}
      onClick={interactive ? onClick : undefined}
      aria-label={ariaLabel}
      className={`relative select-none overflow-hidden border border-[#d6ccb8] packard-card-face transition-all duration-150 ${stateClasses}`}
    >
      {/* Top-Left Corner Index */}
      <div className="pointer-events-none absolute top-[4px] left-[5px] z-10">
        {renderCornerIndex()}
      </div>

      {/* Centered Thin Red Square Border (#e03c45) */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div
          className={`border-[1.5px] border-[#e03c45] flex items-center justify-center overflow-hidden ${RED_SQUARE_CLASSES[size]}`}
        >
          {renderCenterSquareContent()}
        </div>
      </div>

      {/* Mirrored Bottom-Right Corner Index (rotate-180) */}
      <div className="pointer-events-none absolute bottom-[4px] right-[5px] z-10 rotate-180">
        {renderCornerIndex()}
      </div>

      {/* Selected-to-Bury Badge (top-right so top-left index stays readable) */}
      {selected && (
        <div className="pointer-events-none absolute top-[3px] right-[3px] z-20">
          <span className="inline-block rounded-full bg-amber-400 border border-amber-700/30 px-1.5 py-[1px] text-[8px] font-black tracking-wider text-emerald-950 shadow">
            {selectedLabel}
          </span>
        </div>
      )}

      {/* Winning Card Badge (bottom-left so bottom-right mirrored index stays clear) */}
      {winning && !selected && (
        <div className="pointer-events-none absolute bottom-[3px] left-[3px] z-20">
          <span className="inline-block rounded-full bg-amber-400 border border-amber-700/30 px-1.5 py-[1px] text-[7.5px] font-black tracking-wider text-emerald-950 shadow">
            WINNER
          </span>
        </div>
      )}

      {/* Widow Origin Badge (bottom-left; stays visible even on dimmed Widow Money cards) */}
      {fromWidow && !winning && (
        <div className="pointer-events-none absolute bottom-[3px] left-[3px] z-20">
          <span className="inline-block rounded-full border border-amber-700/40 bg-amber-400 px-1.5 py-[1px] text-[7.5px] font-black tracking-wider text-emerald-950 shadow-md">
            WIDOW
          </span>
        </div>
      )}
    </button>
  );
}

/* ============================================================================
 * Card Back — Packard Family Special Edition (Red #e02838 + Pirate Chest)
 * ============================================================================ */

export function CardBack({
  size = 'sm',
  className = '',
}: {
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}) {
  if (size === 'xs') {
    return (
      <div
        className={`relative w-7 h-10 rounded-[4px] bg-white p-[2px] shadow-md overflow-hidden ${className}`}
        aria-hidden="true"
      >
        <div className="relative w-full h-full rounded-[2px] packard-card-back flex items-center justify-center">
          <span className="absolute top-[1px] left-[2px] font-banknote text-[5px] font-bold text-white leading-none">
            $
          </span>
          <span className="absolute top-[1px] right-[2px] font-banknote text-[5px] font-bold text-white leading-none">
            $
          </span>
          <span className="absolute bottom-[1px] left-[2px] font-banknote text-[5px] font-bold text-white leading-none">
            $
          </span>
          <span className="absolute bottom-[1px] right-[2px] font-banknote text-[5px] font-bold text-white leading-none">
            $
          </span>
          <div className="w-4 h-4 rounded-full bg-[#fcf9f2] overflow-hidden shadow-xs">
            <img
              src={pirateMedallionArt}
              alt=""
              draggable={false}
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>
    );
  }

  const dims =
    size === 'sm'
      ? 'w-[58px] h-[84px] rounded-[6px] p-[2.5px]'
      : 'w-[78px] h-[114px] sm:w-[86px] sm:h-[126px] rounded-[8px] p-[3.5px]';

  const cornerDollarCls =
    size === 'sm' ? 'text-[7px]' : 'text-[9px] sm:text-[10px]';

  const titleCls =
    size === 'sm'
      ? 'text-[5.5px] tracking-[0.06em]'
      : 'text-[7.5px] sm:text-[8px] tracking-[0.08em]';

  const circleCls =
    size === 'sm'
      ? 'w-[34px] h-[34px]'
      : 'w-[48px] h-[48px] sm:w-[54px] sm:h-[54px]';

  return (
    <div
      className={`relative bg-white shadow-[0_6px_16px_rgba(0,0,0,0.45)] overflow-hidden select-none ${dims} ${className}`}
      aria-hidden="true"
    >
      <div className="relative w-full h-full rounded-[4px] packard-card-back flex flex-col items-center justify-between py-[5px] px-[3px] text-white">
        {/* 4 White Serif $ Corner Symbols */}
        <span
          className={`absolute top-[3px] left-[4px] font-banknote font-bold leading-none ${cornerDollarCls}`}
        >
          $
        </span>
        <span
          className={`absolute top-[3px] right-[4px] font-banknote font-bold leading-none ${cornerDollarCls}`}
        >
          $
        </span>
        <span
          className={`absolute bottom-[3px] left-[4px] font-banknote font-bold leading-none ${cornerDollarCls}`}
        >
          $
        </span>
        <span
          className={`absolute bottom-[3px] right-[4px] font-banknote font-bold leading-none ${cornerDollarCls}`}
        >
          $
        </span>

        {/* Top Centered Text: PACKARD / FAMILY */}
        <div
          className={`relative z-10 font-banknote font-bold uppercase text-center leading-[1.08] ${titleCls}`}
        >
          <div>PACKARD</div>
          <div>FAMILY</div>
        </div>

        {/* Center Light Circular Medallion with Physical Pirate & Treasure Chest Illustration */}
        <div
          className={`relative z-10 rounded-full bg-[#fcf9f2] overflow-hidden shadow-inner ring-1 ring-white/70 ${circleCls}`}
        >
          <img
            src={pirateMedallionArt}
            alt=""
            draggable={false}
            className="w-full h-full object-cover"
          />
        </div>

        {/* Bottom Centered Text: SPECIAL / EDITION */}
        <div
          className={`relative z-10 font-banknote font-bold uppercase text-center leading-[1.08] ${titleCls}`}
        >
          <div>SPECIAL</div>
          <div>EDITION</div>
        </div>
      </div>
    </div>
  );
}
