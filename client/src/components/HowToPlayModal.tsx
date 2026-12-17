import { X } from 'lucide-react';

interface HowToPlayModalProps {
  onClose: () => void;
}

export function HowToPlayModal({ onClose }: HowToPlayModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-3xl border-2 border-amber-400/45 bg-[#072418] text-amber-50 shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-amber-400/25 bg-emerald-950/70">
          <div>
            <p className="text-[10px] uppercase tracking-[0.22em] text-amber-300 font-bold">
              Official 55-Card Parker Brothers Rules
            </p>
            <h2 className="font-banknote text-2xl font-bold text-amber-100">
              How to Play Make a Million
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rules"
            className="rounded-xl border border-amber-400/30 bg-emerald-900/70 p-2 text-amber-200 hover:bg-emerald-800 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-sm text-emerald-100/85 max-h-[75vh] overflow-y-auto leading-relaxed">
          <section>
            <h3 className="font-banknote text-base font-bold text-amber-200 mb-1">
              1. The 55-Card Deck &amp; Exact Rank Order
            </h3>
            <p>
              Four players compete in two partnerships:{' '}
              <strong className="text-emerald-200">North / South</strong> vs.{' '}
              <strong className="text-sky-200">East / West</strong>. There are{' '}
              <strong>4 Color Suits</strong> (
              <span className="text-red-400 font-semibold">Red</span>,{' '}
              <span className="text-amber-300 font-semibold">Yellow</span>,{' '}
              <span className="text-zinc-300 font-semibold">Black</span>,{' '}
              <span className="text-emerald-400 font-semibold">Green</span>)
              with 13 ranks per suit (52 cards) plus{' '}
              <strong>3 Special Cards</strong> (Tiger, Bull, Bear).
            </p>
            <div className="mt-2 rounded-xl bg-emerald-950/75 border border-amber-400/20 p-3 font-ledger text-xs">
              <p className="text-amber-300 font-bold mb-1">
                Rank Order (Highest → Lowest — No 6 card!):
              </p>
              <p className="text-amber-100">
                <span className="text-amber-300 font-bold">$40K</span> &gt;{' '}
                <span className="text-amber-300 font-bold">$30K</span> &gt;{' '}
                <span className="text-amber-300 font-bold">$15K</span> &gt; 11
                &gt; <span className="text-amber-300 font-bold">$10K</span> &gt;
                9 &gt; 8 &gt; 7 &gt;{' '}
                <span className="text-amber-300 font-bold">$5K</span> &gt; 4
                &gt; 3 &gt; 2 &gt; 1
              </p>
              <p className="text-emerald-200/80 mt-1.5 font-sans">
                Each suit holds <strong>$100,000</strong> in Money cards ($40k,
                $30k, $15k, $10k, $5k), totaling <strong>$400,000</strong>{' '}
                across the deck. All numbered cards (11, 9, 8, 7, 4, 3, 2, 1)
                are worth $0.
              </p>
            </div>
          </section>

          <section>
            <h3 className="font-banknote text-base font-bold text-amber-200 mb-1">
              2. The 3 Special Cards (Worth $0 Each)
            </h3>
            <ul className="space-y-1.5 text-xs sm:text-sm">
              <li>
                <strong className="text-amber-300">TIGER (Trump #1):</strong>{' '}
                Always acts as the single highest Trump card in the game,
                beating every card of the declared Trump color. Belongs to the
                Trump suit for following suit.
              </li>
              <li>
                <strong className="text-amber-300">BULL (2× Trick):</strong>{' '}
                Doubles the total dollar value of all Money cards in the trick
                it is played on. Has no color suit, cannot win a trick, and can
                only be played when void (or led only if no other cards remain).
              </li>
              <li>
                <strong className="text-rose-300">BEAR ($0 Cancel):</strong>{' '}
                Reduces the Money value of the trick it is played on to{' '}
                <strong>$0</strong>. Has no color suit, cannot win a trick, and
                follows the same void/lead rule as the Bull.
              </li>
              <li className="rounded-xl border border-amber-400/25 bg-emerald-950/75 px-3 py-2 text-amber-100">
                <strong className="text-amber-300">
                  Bull &amp; Bear Order-Matters Rule:
                </strong>{' '}
                If <strong>both</strong> Bull and Bear are played on the same
                trick, <strong>whichever is played last</strong> determines the
                trick&apos;s effect — <strong>Bull → Bear</strong> cancels to{' '}
                <strong className="text-rose-300">$0</strong>, while{' '}
                <strong>Bear → Bull</strong> overrides Bear and doubles the
                trick (<strong className="text-amber-300">2×</strong>)!
              </li>
            </ul>
          </section>

          <section>
            <h3 className="font-banknote text-base font-bold text-amber-200 mb-1">
              3. Deal, Bidding &amp; The 3-Card Widow
            </h3>
            <p>
              Each player is dealt <strong>13 cards</strong> and{' '}
              <strong>3 cards</strong> go face-down into the{' '}
              <strong>Widow</strong>.{' '}
              <strong>Automatic misdeal protection:</strong> if any player is
              dealt $15,000 or less in Money cards, the deck automatically
              reshuffles and redeals. Bidding starts at{' '}
              <span className="font-ledger text-amber-200">$175,000</span> and
              increases by at least{' '}
              <span className="font-ledger text-amber-200">$10,000</span> (all
              bids divisible by $5,000). The high bidder takes the 3-card Widow
              (16 cards), returns <strong>3 cards</strong> face-down to the
              Widow, and <strong>must declare one of the 4 color suits</strong>{' '}
              (Red, Yellow, Black, or Green) as <strong>Trump</strong> on every
              hand (No Trump is not allowed).{' '}
              <strong>Widow discard restrictions:</strong>{' '}
              <strong>Bear, Bull, and Tiger can never be placed in the Widow</strong>,
              and you cannot discard Money cards into the Widow unless forced
              (holding fewer than 3 non-Money numbered cards; any forced Money
              cards still count for the declaring team).
            </p>
          </section>

          <section>
            <h3 className="font-banknote text-base font-bold text-amber-200 mb-1">
              4. Trick Play (13 Tricks) &amp; Scoring to $1,000,000
            </h3>
            <p>
              The high bidder leads Trick 1. Players must follow the led color
              if able. After all 13 tricks, sum each team&apos;s captured trick
              values (after Bull 2× / Bear $0 modifiers) plus any Money cards in
              the Widow for the declaring team. If the declaring team meets or
              exceeds their bid, they add their full captured total; if they
              fall short, they{' '}
              <strong className="text-rose-300">subtract their full bid</strong>
              . Defenders always keep every dollar they capture. First
              partnership to{' '}
              <span className="font-ledger font-bold text-amber-300">
                $1,000,000
              </span>{' '}
              wins!
            </p>
          </section>
        </div>

        <div className="px-6 py-3.5 border-t border-amber-400/20 bg-emerald-950/70 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-amber-400 px-5 py-2 text-xs font-extrabold uppercase tracking-wider text-emerald-950 hover:brightness-105 transition cursor-pointer"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
}
