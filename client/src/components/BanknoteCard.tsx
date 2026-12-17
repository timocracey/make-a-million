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

/* ============================================================================
 * Vintage Line-Art & Special Edition SVG Illustrations
 * ============================================================================ */

/** Crisp black-and-white vintage line-art moneybag with bold $ on the front */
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
        stroke="#161616"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      {/* Top crease lines */}
      <path
        d="M28 10L29.5 17.5M36 10L34.5 17.5M32 9.5V17.5"
        stroke="#161616"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      {/* Plump moneybag body */}
      <path
        d="M25 19.5C17 24.5 11.5 33.5 12 43.5C12.4 51.5 19 56.5 32 56.5C45 56.5 51.6 51.5 52 43.5C52.5 33.5 47 24.5 39 19.5H25Z"
        fill="#ffffff"
        stroke="#161616"
        strokeWidth="2.3"
        strokeLinejoin="round"
      />
      {/* Vintage etching shading lines along flanks */}
      <path
        d="M17.5 32C15.5 36.5 15.2 42 16.5 46.5M20 35C18.7 39 18.7 43.5 20 47M46.5 32C48.5 36.5 48.8 42 47.5 46.5M44 35C45.3 39 45.3 43.5 44 47"
        stroke="#161616"
        strokeWidth="1.15"
        strokeLinecap="round"
        opacity="0.65"
      />
      {/* Bottom shadow curve */}
      <path
        d="M20 52C24 54 40 54 44 52"
        stroke="#161616"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.55"
      />
      {/* Cinched cord collar & bow */}
      <rect
        x="23.5"
        y="17"
        width="17"
        height="3.6"
        rx="1.8"
        fill="#161616"
      />
      <path
        d="M39.5 19.5C43 18.5 46 21 44.5 24M39 20C41 22.5 42 25.5 40.5 27.5"
        stroke="#161616"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      {/* Bold serif $ emblem on front of bag */}
      <text
        x="32"
        y="46.5"
        textAnchor="middle"
        fill="#161616"
        fontFamily="Playfair Display, Georgia, serif"
        fontWeight="900"
        fontSize="24"
      >
        $
      </text>
    </svg>
  );
}

/** Vintage yellow/black/white roaring tiger head illustration */
function TigerArtSvg({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 56"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Rounded ears */}
      <circle cx="14.5" cy="14" r="6.5" fill="#f3ae1c" stroke="#161616" strokeWidth="2" />
      <circle cx="14.5" cy="14" r="3" fill="#161616" />
      <circle cx="49.5" cy="14" r="6.5" fill="#f3ae1c" stroke="#161616" strokeWidth="2" />
      <circle cx="49.5" cy="14" r="3" fill="#161616" />

      {/* Main tiger head & cheek ruffs */}
      <path
        d="M12 25C10 17 19 9 32 9C45 9 54 17 52 25C54 29 53 35 48 39C45 45 39 51 32 51C25 51 19 45 16 39C11 35 10 29 12 25Z"
        fill="#f5b31a"
        stroke="#161616"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      {/* White cheek & chin ruffs */}
      <path
        d="M15 31C15 37 19.5 41 24.5 42L23 32L15 31ZM49 31C49 37 44.5 41 39.5 42L41 32L49 31Z"
        fill="#ffffff"
      />
      {/* Forehead & temple black tiger stripes */}
      <path
        d="M25 11.5L28 17.5M32 10V18M39 11.5L36 17.5M23 15.5H27M37 15.5H41M13 21.5L20 23.5M12.5 26.5L19.5 27.5M51 21.5L44 23.5M51.5 26.5L44.5 27.5"
        stroke="#161616"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      {/* Fierce eyes */}
      <path
        d="M19.5 23.5L27 25.5L21 28L19.5 23.5Z"
        fill="#ffffff"
        stroke="#161616"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="23.5" cy="25.8" r="1.4" fill="#161616" />
      <path
        d="M44.5 23.5L37 25.5L43 28L44.5 23.5Z"
        fill="#ffffff"
        stroke="#161616"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="40.5" cy="25.8" r="1.4" fill="#161616" />

      {/* White muzzle pads */}
      <ellipse cx="26.5" cy="35" rx="6" ry="4.3" fill="#ffffff" stroke="#161616" strokeWidth="1.4" />
      <ellipse cx="37.5" cy="35" rx="6" ry="4.3" fill="#ffffff" stroke="#161616" strokeWidth="1.4" />
      {/* Snout nose */}
      <path
        d="M28.5 31H35.5L32 35.5L28.5 31Z"
        fill="#d95b43"
        stroke="#161616"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      {/* Roaring open mouth */}
      <path
        d="M23.5 38.5C25 46.5 28.5 49 32 49C35.5 49 39 46.5 40.5 38.5C37 39.8 27 39.8 23.5 38.5Z"
        fill="#8c1515"
        stroke="#161616"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {/* Tongue */}
      <path
        d="M28 45.5C29.5 43 34.5 43 36 45.5C34.5 48 29.5 48 28 45.5Z"
        fill="#e04850"
      />
      {/* Sharp white fangs */}
      <path
        d="M25.5 39L27 43.2L28.5 39.3M35.5 39.3L37 43.2L38.5 39M27 47L28.2 44.3L29.4 47.2M34.6 47.2L35.8 44.3L37 47"
        fill="#ffffff"
        stroke="#161616"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      {/* Whiskers */}
      <path
        d="M15 35.5L9 34M15.5 38L9.5 39M49 35.5L55 34M48.5 38L54.5 39"
        stroke="#161616"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Corner mini tiger-head icon */
function TigerMiniIconSvg({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <circle cx="4.5" cy="5.5" r="2.3" fill="#f3ae1c" stroke="#161616" strokeWidth="1.2" />
      <circle cx="15.5" cy="5.5" r="2.3" fill="#f3ae1c" stroke="#161616" strokeWidth="1.2" />
      <path
        d="M4 9.5C4 6 6.8 4.2 10 4.2C13.2 4.2 16 6 16 9.5C16 13.5 13.5 16.5 10 16.5C6.5 16.5 4 13.5 4 9.5Z"
        fill="#f5b31a"
        stroke="#161616"
        strokeWidth="1.3"
      />
      <path d="M10 4.5V7.5M7.5 5.2L8.5 7.2M12.5 5.2L11.5 7.2" stroke="#161616" strokeWidth="1.1" strokeLinecap="round" />
      <circle cx="7.7" cy="9.7" r="1" fill="#161616" />
      <circle cx="12.3" cy="9.7" r="1" fill="#161616" />
      <path d="M8.3 12.8H11.7L10 14.8L8.3 12.8Z" fill="#ffffff" stroke="#161616" strokeWidth="0.9" />
    </svg>
  );
}

/** Vintage red charging bull illustration */
function BullArtSvg({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 72 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Sweeping tail */}
      <path
        d="M57 18C62 15 65 10 62 7C60 5.5 58 7.5 60 9"
        stroke="#b91c1c"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      {/* Muscular charging bull torso, shoulders, lowered head */}
      <path
        d="M15 24C14 19 18 14 25 12C31 10.5 36 12 41 14C46 15.5 52 15 56 17.5C60 20 60 26 57 30L61 40L56.5 41L52.5 32.5L47 39.5L43 38L47 30C41 31 34 31 28 29.5L24.5 39.5L20 38.5L22.5 29.5L15 35.5L12 32.5L18.5 26.5L12.5 25.5L15 24Z"
        fill="#d9232e"
        stroke="#7f1d1d"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      {/* Curved ivory/white charging horns */}
      <path
        d="M15.5 21.5C11 19 8.5 14.5 10.5 10.5C11.5 14 14 16.5 18 17.5"
        fill="#faf7f0"
        stroke="#7f1d1d"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M13.5 23C9 22 6 19 6.5 15.5C8 18 10.5 19.5 14.5 20"
        fill="#faf7f0"
        stroke="#7f1d1d"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      {/* Vintage woodcut shoulder shading & eye */}
      <path
        d="M25 16C28 17 30 20 29 24M33 17C36 18.5 37 22 36 25.5M45 20C48 21.5 49 24 48 26.5"
        stroke="#7f1d1d"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.7"
      />
      <circle cx="16.8" cy="22.8" r="1.2" fill="#faf7f0" />
      {/* Ground dust lines */}
      <path
        d="M11 42.5H28M42 42.5H62"
        stroke="#b91c1c"
        strokeWidth="1.1"
        strokeLinecap="round"
        opacity="0.55"
      />
    </svg>
  );
}

/** Corner mini red charging bull icon */
function BullMiniIconSvg({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 22 16" fill="none" className={className} aria-hidden="true">
      <path
        d="M4 8.5C4.5 6 7 4.2 10.5 4C13.5 3.8 16.5 5 18 6.8C19 8 18.5 10.5 17 11.5L18.5 14.5H16.2L14.5 11.8H9.5L7.8 14.5H5.5L7 11L4 9.5V8.5Z"
        fill="#d9232e"
      />
      <path
        d="M4.8 7.2C2.8 6 2 4.2 3 2.5"
        stroke="#d9232e"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Vintage grayscale/dark-brown standing bear illustration */
function BearArtSvg({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 56 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Round ears */}
      <circle cx="22.5" cy="9.5" r="3.2" fill="#3f332c" stroke="#1f1916" strokeWidth="1.5" />
      <circle cx="34.5" cy="9.5" r="3.2" fill="#3f332c" stroke="#1f1916" strokeWidth="1.5" />
      {/* Upright standing bear silhouette */}
      <path
        d="M21 15C21 10.5 24.5 8 28.5 8C32.5 8 36 10.5 36 15C36 17 35 18.5 34 19.5C38.5 21 43 24.5 45.5 29.5C46.5 31.5 44.5 33.5 42.5 32.5L38 28.5C39.5 33 40 39 38.5 44.5L40.5 56.5H33.5L31.5 47H25.5L23.5 56.5H16.5L18.5 44.5C17 39 17.5 33 19 28.5L14.5 32.5C12.5 33.5 10.5 31.5 11.5 29.5C14 24.5 18.5 21 23 19.5C22 18.5 21 17 21 15Z"
        fill="#4a3c34"
        stroke="#1f1916"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {/* Snout & facial detail */}
      <ellipse cx="28.5" cy="15.8" rx="4.2" ry="3.2" fill="#8b7b70" stroke="#1f1916" strokeWidth="1.1" />
      <path d="M27 14.5H30L28.5 16.5L27 14.5Z" fill="#1f1916" />
      <circle cx="25.5" cy="12.6" r="1" fill="#faf7f0" />
      <circle cx="31.5" cy="12.6" r="1" fill="#faf7f0" />
      {/* Vintage chest/fur etching strokes */}
      <path
        d="M24 25C25.5 26.5 31.5 26.5 33 25M22.5 31C25 32.5 32 32.5 34.5 31M23 37C25.5 38.5 31.5 38.5 34 37M24 42.5H33"
        stroke="#1f1916"
        strokeWidth="1.1"
        strokeLinecap="round"
        opacity="0.6"
      />
      {/* Ground line */}
      <path
        d="M14 58H43"
        stroke="#3f332c"
        strokeWidth="1.3"
        strokeLinecap="round"
        opacity="0.55"
      />
    </svg>
  );
}

/** Corner mini standing bear icon (in teal/green ink) */
function BearMiniIconSvg({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 18 20" fill="none" className={className} aria-hidden="true">
      <circle cx="6.5" cy="3.5" r="1.4" fill="#0f766e" />
      <circle cx="11.5" cy="3.5" r="1.4" fill="#0f766e" />
      <path
        d="M6.2 5.5C6.2 3.8 7.5 3 9 3C10.5 3 11.8 3.8 11.8 5.5C11.8 6.4 11.4 7 11 7.4C13 8 14.5 9.6 15 11.5L13.5 12.2L12 10.6C12.5 12.2 12.4 14 11.8 15.5L12.5 18.5H10.2L9.6 15.8H8.4L7.8 18.5H5.5L6.2 15.5C5.6 14 5.5 12.2 6 10.6L4.5 12.2L3 11.5C3.5 9.6 5 8 7 7.4C6.6 7 6.2 6.4 6.2 5.5Z"
        fill="#0f766e"
      />
    </svg>
  );
}

/** Vintage monochrome red-on-white illustration of a pirate kneeling beside an open treasure chest */
function PirateChestSvg({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Sparkle rays above treasure */}
      <path
        d="M44 16V12M49 18L52 15M39 18L36 15"
        stroke="#e02838"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      {/* Open treasure chest lid */}
      <path
        d="M36 29C36 22 41 19 48 19C53 19 56 22 56 28L36 29Z"
        fill="#e02838"
        fillOpacity="0.18"
        stroke="#e02838"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {/* Overflowing coins & jewels */}
      <circle cx="41" cy="30.5" r="2.2" fill="#e02838" />
      <circle cx="45.5" cy="29.5" r="2.4" fill="#e02838" />
      <circle cx="50" cy="30.5" r="2.1" fill="#e02838" />
      <circle cx="43.5" cy="27.2" r="1.8" fill="#e02838" />
      <circle cx="48" cy="27.2" r="1.7" fill="#e02838" />
      {/* Treasure chest wooden base */}
      <rect
        x="35.5"
        y="31"
        width="20.5"
        height="14.5"
        rx="1.5"
        fill="#ffffff"
        stroke="#e02838"
        strokeWidth="1.9"
      />
      {/* Chest straps & clasp */}
      <path
        d="M41.5 31V45.5M50 31V45.5M35.5 36.5H56"
        stroke="#e02838"
        strokeWidth="1.4"
      />
      <rect x="44" y="34.5" width="3.5" height="4" rx="0.6" fill="#e02838" />

      {/* Kneeling Pirate */}
      {/* Tricorn hat */}
      <path
        d="M11 20C14 14 23 13 28 18L26.5 21.5L12.5 21.5L11 20Z"
        fill="#e02838"
      />
      {/* Head & bandana */}
      <circle cx="20" cy="24.5" r="4" fill="#ffffff" stroke="#e02838" strokeWidth="1.8" />
      <path d="M16.5 23.5H23.5" stroke="#e02838" strokeWidth="1.4" />
      <circle cx="21.5" cy="24.5" r="0.8" fill="#e02838" />
      {/* Coat torso & outstretched arm toward chest */}
      <path
        d="M15.5 29.5C15.5 28.5 23.5 28.5 24.5 29.5L26 38.5L14.5 38.5L15.5 29.5Z"
        fill="#e02838"
      />
      <path
        d="M23.5 31L33.5 30.5"
        stroke="#e02838"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      {/* Kneeling legs & boots */}
      <path
        d="M16 38.5L13 45.5H22.5M23.5 38.5L29.5 41.5L28 46H32"
        stroke="#e02838"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Ground line */}
      <path
        d="M10 47.5H55"
        stroke="#e02838"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.7"
      />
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
      ? 'w-[10px] h-[10px]'
      : size === 'lg'
        ? 'w-[14px] h-[14px]'
        : 'w-[11px] h-[11px] sm:w-[12px] sm:h-[12px]';
  const textCls =
    size === 'sm'
      ? 'text-[7px]'
      : size === 'lg'
        ? 'text-[9.5px]'
        : 'text-[8px] sm:text-[8.5px]';

  if (special === 'tiger') {
    return (
      <div className="inline-flex items-center gap-[2px] leading-none text-[#161616]">
        <TigerMiniIconSvg className={iconCls} />
        <span className={`font-banknote font-black uppercase tracking-tight ${textCls}`}>
          TIGER
        </span>
      </div>
    );
  }
  if (special === 'bull') {
    return (
      <div className="inline-flex items-center gap-[2px] leading-none text-[#d9232e]">
        <BullMiniIconSvg className={iconCls} />
        <span className={`font-banknote font-black uppercase tracking-tight ${textCls}`}>
          BULL
        </span>
      </div>
    );
  }
  return (
    <div className="inline-flex items-center gap-[2px] leading-none text-[#0f766e]">
      <BearMiniIconSvg className={iconCls} />
      <span className={`font-banknote font-black uppercase tracking-tight ${textCls}`}>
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
              className={`font-banknote italic font-bold text-[#161616] leading-none text-center ${
                size === 'sm'
                  ? 'text-[7px]'
                  : size === 'lg'
                    ? 'text-[10px]'
                    : 'text-[8px] sm:text-[9px]'
              }`}
            >
              High Trump
            </span>
            <TigerArtSvg
              className={
                size === 'sm'
                  ? 'w-[34px] h-[30px]'
                  : size === 'lg'
                    ? 'w-[54px] h-[48px]'
                    : 'w-[44px] h-[39px] sm:w-[48px] sm:h-[42px]'
              }
            />
          </div>
        );
      }

      if (card.special === 'bull') {
        return (
          <div className="flex flex-col items-center justify-between w-full h-full py-[2px] px-[2px]">
            <span
              className={`font-banknote font-extrabold uppercase tracking-[0.04em] text-[#d9232e] leading-none ${
                size === 'sm'
                  ? 'text-[6.5px]'
                  : size === 'lg'
                    ? 'text-[9.5px]'
                    : 'text-[7.5px] sm:text-[8.5px]'
              }`}
            >
              DOUBLES
            </span>
            <BullArtSvg
              className={
                size === 'sm'
                  ? 'w-[38px] h-[25px]'
                  : size === 'lg'
                    ? 'w-[60px] h-[38px]'
                    : 'w-[48px] h-[31px] sm:w-[54px] sm:h-[34px]'
              }
            />
            <span
              className={`font-banknote font-bold uppercase tracking-[0.03em] text-[#161616] leading-[0.95] text-center ${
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
            className={`font-banknote font-extrabold uppercase tracking-[0.04em] text-[#0f766e] leading-none ${
              size === 'sm'
                ? 'text-[6.5px]'
                : size === 'lg'
                  ? 'text-[9.5px]'
                  : 'text-[7.5px] sm:text-[8.5px]'
            }`}
          >
            CANCELS
          </span>
          <BearArtSvg
            className={
              size === 'sm'
                ? 'w-[26px] h-[28px]'
                : size === 'lg'
                  ? 'w-[42px] h-[44px]'
                  : 'w-[33px] h-[35px] sm:w-[36px] sm:h-[38px]'
            }
          />
          <span
            className={`font-banknote font-bold uppercase tracking-[0.03em] text-[#161616] leading-[0.95] text-center ${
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

    // Money card -> crisp black-and-white vintage moneybag inside red square
    if (card.moneyValue > 0) {
      return (
        <MoneybagSvg
          className={
            size === 'sm'
              ? 'w-[36px] h-[36px]'
              : size === 'lg'
                ? 'w-[56px] h-[56px]'
                : 'w-[46px] h-[46px] sm:w-[52px] sm:h-[52px]'
          }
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
          <div className="w-3.5 h-3.5 rounded-full bg-white flex items-center justify-center shadow-xs">
            <PirateChestSvg className="w-3 h-3" />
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
    size === 'sm'
      ? 'text-[7px]'
      : 'text-[9px] sm:text-[10px]';

  const titleCls =
    size === 'sm'
      ? 'text-[5.5px] tracking-[0.06em]'
      : 'text-[7.5px] sm:text-[8px] tracking-[0.08em]';

  const circleCls =
    size === 'sm'
      ? 'w-[30px] h-[30px]'
      : 'w-[44px] h-[44px] sm:w-[48px] sm:h-[48px]';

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

        {/* Center White Circle with Monochrome Red-on-White Pirate & Treasure Chest */}
        <div
          className={`relative z-10 rounded-full bg-white flex items-center justify-center shadow-inner ring-1 ring-white/60 ${circleCls}`}
        >
          <PirateChestSvg className="w-[88%] h-[88%]" />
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
