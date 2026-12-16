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
              Official Rules Reference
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
              1. Partnerships &amp; The 50-Card Deck
            </h3>
            <p>
              Four players compete in two partnerships:{' '}
              <strong className="text-emerald-200">North / South</strong> vs.{' '}
              <strong className="text-sky-200">East / West</strong>. The deck
              has 4 suits (♠ Spades, ♥ Hearts, ♦ Diamonds, ♣ Clubs) ranked{' '}
              <span className="font-ledger text-amber-200">$10K</span> to{' '}
              <span className="font-ledger text-amber-200">$120K</span> (48
              cards) plus <strong className="text-amber-300">2 Bull cards</strong>
              . Each player receives 12 cards and 2 cards go face-down into the{' '}
              <strong>Kitty</strong>.
            </p>
          </section>

          <section>
            <h3 className="font-banknote text-base font-bold text-amber-200 mb-1">
              2. Card Point Values ($1,000,000 per Hand)
            </h3>
            <p>
              Look for the gold{' '}
              <span className="inline-block rounded-full bg-amber-400 px-1.5 py-0.5 font-ledger text-[10px] font-bold text-amber-950">
                +$
              </span>{' '}
              badges on scoring bills:
            </p>
            <ul className="mt-1.5 grid grid-cols-2 gap-1.5 font-ledger text-xs text-amber-200 bg-emerald-950/70 rounded-xl p-3 border border-amber-400/20">
              <li>$100K bill = $100,000 (×4)</li>
              <li>$50K bill = $50,000 (×4)</li>
              <li>$40K bill = $40,000 (×4)</li>
              <li>$20K bill = $20,000 (×4)</li>
              <li>$10K bill = $10,000 (×4)</li>
              <li>Each Bull = $10,000 (×2)</li>
              <li className="col-span-2 text-emerald-300 pt-1 border-t border-amber-400/15">
                12th (Last) Trick Bonus = $100,000 → Total $1,000,000 / hand
              </li>
            </ul>
          </section>

          <section>
            <h3 className="font-banknote text-base font-bold text-amber-200 mb-1">
              3. Bidding &amp; The Kitty
            </h3>
            <p>
              Bidding starts left of the dealer in{' '}
              <span className="font-ledger text-amber-200">$10,000</span>{' '}
              increments from{' '}
              <span className="font-ledger text-amber-200">$550,000</span> to{' '}
              <span className="font-ledger text-amber-200">$1,000,000</span>.
              When 3 players pass, the high bidder takes the 2 Kitty cards (14
              total), buries any 2 cards face-down (their points count for the
              bidding team!), and names the <strong>Trump suit</strong> (or{' '}
              <strong>No Trump</strong>). If all 4 pass, the hand redeals.
            </p>
          </section>

          <section>
            <h3 className="font-banknote text-base font-bold text-amber-200 mb-1">
              4. Trick Play &amp; The Bull Cards
            </h3>
            <p>
              The high bidder leads Trick 1. You must follow the led suit if
              able. <strong className="text-amber-300">Bull cards</strong> count
              as the highest trumps (beating even the $120K trump). If{' '}
              <strong>both Bulls</strong> are played in the same trick,{' '}
              <strong className="text-amber-200">
                the second Bull played wins the trick!
              </strong>
            </p>
          </section>

          <section>
            <h3 className="font-banknote text-base font-bold text-amber-200 mb-1">
              5. Scoring &amp; Winning
            </h3>
            <p>
              After 12 tricks, each team tallies captured points + buried Kitty
              points (declarers) + $100,000 last-trick bonus. If the declaring
              team meets or exceeds its bid, both teams add their earned points.
              If the declaring team falls short, they{' '}
              <strong className="text-rose-300">subtract their bid amount</strong>{' '}
              while defenders keep their earned points. First partnership to{' '}
              <span className="font-ledger font-bold text-amber-300">
                $1,000,000
              </span>{' '}
              cumulative wins!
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
