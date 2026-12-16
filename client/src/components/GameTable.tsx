import { useEffect, useMemo, useState } from 'react';
import { Bot, Crown, Sparkles, User, WifiOff } from 'lucide-react';
import {
  formatSeatLabel,
  formatShortMoney,
  formatTrumpLabel,
  getRotatedSeats,
  getTeam,
  SUIT_META,
  type Card,
  type PlayedCard,
  type PublicSeatInfo,
  type RoomView,
  type SanitizedGameState,
  type Seat,
  type TrumpSuit,
} from '../types/game.ts';
import { BanknoteCard, CardBack } from './BanknoteCard.tsx';
import { BiddingBar } from './BiddingBar.tsx';
import { KittyTrumpBar } from './KittyTrumpBar.tsx';
import { RoundSummaryModal } from './RoundSummaryModal.tsx';
import { TopScoreboard } from './TopScoreboard.tsx';

interface GameTableProps {
  room: RoomView;
  game: SanitizedGameState;
  isBusy: boolean;
  onBid: (amount: number) => void;
  onPass: () => void;
  onConfirmNestAndTrump: (
    buryCardIds: [string, string, string],
    trumpSuit: TrumpSuit,
  ) => void;
  onPlayCard: (cardId: string) => void;
  onDealNextHand: () => void;
  onLeaveRoom: () => void;
  onOpenRules: () => void;
}

export function GameTable({
  room,
  game,
  isBusy,
  onBid,
  onPass,
  onConfirmNestAndTrump,
  onPlayCard,
  onDealNextHand,
  onLeaveRoom,
  onOpenRules,
}: GameTableProps) {
  const mySeat: Seat = room.mySeat ?? 'south';
  const layout = useMemo(() => getRotatedSeats(mySeat), [mySeat]);

  const [selectedBuryIds, setSelectedBuryIds] = useState<string[]>([]);
  const [selectedTrump, setSelectedTrump] = useState<TrumpSuit | null>(null);

  useEffect(() => {
    if (game.phase !== 'nest_and_trump') {
      setSelectedBuryIds([]);
      setSelectedTrump(null);
    }
  }, [game.phase, game.handNumber]);

  const isMyTurn = game.currentTurn === mySeat;
  const isMyNestPhase =
    game.phase === 'nest_and_trump' && game.contract?.declarer === mySeat;

  const legalSet = useMemo(
    () => new Set(game.legalCardIds),
    [game.legalCardIds],
  );

  const selectedBuryCards = useMemo(
    () =>
      selectedBuryIds
        .map((id) => game.myHand.find((c) => c.id === id))
        .filter((c): c is Card => Boolean(c)),
    [game.myHand, selectedBuryIds],
  );

  const handleToggleBuryCard = (cardId: string) => {
    if (!isMyNestPhase) return;
    setSelectedBuryIds((prev) => {
      if (prev.includes(cardId)) {
        return prev.filter((id) => id !== cardId);
      }
      if (prev.length < 3) {
        return [...prev, cardId];
      }
      // Replace oldest selection for smooth UX
      return [prev[1], prev[2], cardId];
    });
  };

  const handleConfirmContract = () => {
    if (selectedBuryIds.length !== 3 || !selectedTrump) return;
    onConfirmNestAndTrump(
      [selectedBuryIds[0], selectedBuryIds[1], selectedBuryIds[2]],
      selectedTrump,
    );
  };

  const latestBidBySeat = useMemo(() => {
    const map: Partial<Record<Seat, { type: 'bid' | 'pass'; amount?: number }>> =
      {};
    for (const entry of game.bidding.history) {
      map[entry.seat] = { type: entry.type, amount: entry.amount };
    }
    return map;
  }, [game.bidding.history]);

  const trickPlayBySeat = useMemo(() => {
    const map: Partial<Record<Seat, PlayedCard>> = {};
    if (game.currentTrick) {
      for (const play of game.currentTrick.plays) {
        map[play.seat] = play;
      }
    }
    return map;
  }, [game.currentTrick]);

  const lastCompletedTrick =
    game.completedTricks.length > 0
      ? game.completedTricks[game.completedTricks.length - 1]
      : null;

  const renderSeatBadge = (
    seat: Seat,
    position: 'top' | 'left' | 'right' | 'bottom',
  ) => {
    const info: PublicSeatInfo = room.seats[seat];
    const team = getTeam(seat);
    const isActive = game.currentTurn === seat;
    const isDealer = game.dealer === seat;
    const isDeclarer = game.contract?.declarer === seat;
    const cardCount = game.handCounts[seat];
    const bidInfo = game.phase === 'bidding' ? latestBidBySeat[seat] : undefined;
    const isPartner = position === 'top';
    const displayName = info.name || formatSeatLabel(seat);

    return (
      <div
        className={`flex flex-col items-center gap-1.5 ${
          position === 'left'
            ? 'sm:items-start'
            : position === 'right'
              ? 'sm:items-end'
              : 'items-center'
        }`}
      >
        {bidInfo && (
          <div
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold shadow-md border ${
              bidInfo.type === 'bid'
                ? 'bg-amber-400 text-emerald-950 border-amber-200'
                : 'bg-emerald-950/90 text-emerald-200/70 border-emerald-400/25'
            }`}
          >
            {bidInfo.type === 'bid' && bidInfo.amount
              ? `Bid ${formatShortMoney(bidInfo.amount)}`
              : 'Passed'}
          </div>
        )}

        <div
          className={`flex items-center gap-2 rounded-2xl border px-3 py-1.5 shadow-lg backdrop-blur-md transition-all ${
            isActive
              ? 'border-amber-300 bg-amber-400/20 ring-2 ring-amber-300/60 shadow-[0_0_24px_rgba(251,191,36,0.35)]'
              : 'border-amber-400/25 bg-[#062015]/90'
          }`}
        >
          <div
            className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 border ${
              info.kind === 'bot'
                ? 'bg-indigo-500/20 border-indigo-300/40 text-indigo-200'
                : 'bg-amber-400/20 border-amber-300/40 text-amber-200'
            }`}
          >
            {info.kind === 'bot' ? (
              <Bot className="w-3.5 h-3.5" />
            ) : (
              <User className="w-3.5 h-3.5" />
            )}
          </div>

          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="text-xs sm:text-sm font-bold text-amber-50 truncate max-w-[110px]">
                {displayName}
              </span>
              {isPartner && (
                <span className="rounded bg-emerald-500/25 border border-emerald-400/40 px-1 py-[1px] text-[9px] font-bold uppercase text-emerald-200">
                  Partner
                </span>
              )}
              {position === 'bottom' && (
                <span className="rounded bg-amber-400/25 border border-amber-300/40 px-1 py-[1px] text-[9px] font-bold uppercase text-amber-200">
                  You
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-[10px] text-emerald-200/75 mt-0.5">
              <span>{formatSeatLabel(seat)}</span>
              <span>•</span>
              <span
                className={
                  team === 'NS'
                    ? 'text-emerald-300 font-semibold'
                    : 'text-sky-300 font-semibold'
                }
              >
                {team}
              </span>
              {!info.connected && info.kind === 'human' && (
                <span className="inline-flex items-center gap-0.5 text-rose-300">
                  <WifiOff className="w-2.5 h-2.5" />
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1">
            {isDealer && (
              <span
                title="Dealer"
                className="w-5 h-5 rounded-full bg-amber-200 text-emerald-950 font-ledger text-[10px] font-black flex items-center justify-center shadow"
              >
                D
              </span>
            )}
            {isDeclarer && (
              <span
                title="Contract Declarer"
                className="w-5 h-5 rounded-full bg-amber-400 text-emerald-950 flex items-center justify-center shadow"
              >
                <Crown className="w-3 h-3" />
              </span>
            )}
          </div>
        </div>

        {position !== 'bottom' && (
          <div className="flex items-center justify-center pt-0.5">
            <div className="flex items-center -space-x-4">
              {Array.from({ length: Math.min(cardCount, 7) }).map((_, i) => (
                <CardBack key={i} size="xs" />
              ))}
            </div>
            <span className="ml-2 font-ledger text-[11px] font-semibold text-amber-200/80">
              {cardCount}
            </span>
          </div>
        )}
      </div>
    );
  };

  const renderTrickSlot = (seat: Seat, positionLabel: string) => {
    const played = trickPlayBySeat[seat];
    return (
      <div className="flex flex-col items-center justify-center">
        {played ? (
          <BanknoteCard card={played.card} size="md" animatePlay />
        ) : (
          <div className="w-[82px] h-[120px] sm:w-[90px] sm:h-[132px] rounded-xl border border-dashed border-amber-300/20 bg-emerald-950/25 flex items-center justify-center">
            <span className="text-[10px] uppercase tracking-widest text-amber-200/25 font-semibold">
              {positionLabel}
            </span>
          </div>
        )}
      </div>
    );
  };

  const declarerName = game.contract
    ? room.seats[game.contract.declarer]?.name ||
      formatSeatLabel(game.contract.declarer)
    : '';
  const trump = game.contract?.trumpSuit ?? null;

  return (
    <div className="min-h-screen felt-surface flex flex-col">
      <TopScoreboard
        room={room}
        game={game}
        onOpenRules={onOpenRules}
        onLeaveRoom={onLeaveRoom}
      />

      <main className="flex-1 flex flex-col justify-between max-w-7xl w-full mx-auto px-3 sm:px-6 py-4 gap-3">
        {/* TOP SEAT (Partner) */}
        <div className="flex justify-center">
          {renderSeatBadge(layout.top, 'top')}
        </div>

        {/* MIDDLE ROW: LEFT OPPONENT — CENTER TRICK FELT — RIGHT OPPONENT */}
        <div className="grid grid-cols-1 sm:grid-cols-[180px_1fr_180px] items-center gap-3 my-auto">
          <div className="flex justify-center sm:justify-start">
            {renderSeatBadge(layout.left, 'left')}
          </div>

          <div className="relative mx-auto w-full max-w-lg rounded-[36px] border-2 border-amber-400/25 bg-emerald-950/35 shadow-[inset_0_0_50px_rgba(0,0,0,0.4)] px-4 py-5 min-h-[290px] sm:min-h-[330px] flex flex-col items-center justify-center">
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center font-banknote text-3xl sm:text-4xl font-bold text-amber-200/[0.05] select-none tracking-widest uppercase">
              $1,000,000
            </span>

            {game.phase === 'bidding' && (
              <div className="relative z-10 flex flex-col items-center text-center gap-3">
                <div className="flex items-center -space-x-3">
                  {Array.from({ length: Math.max(game.nestCount, 3) }).map(
                    (_, idx) => (
                      <CardBack
                        key={idx}
                        size="md"
                        className={
                          idx === 0
                            ? '-rotate-8'
                            : idx === 2
                              ? 'rotate-8'
                              : '-translate-y-1 z-10'
                        }
                      />
                    ),
                  )}
                </div>
                <div className="rounded-2xl border border-amber-400/35 bg-[#062015]/90 px-4 py-2.5 shadow-lg">
                  <p className="text-[10px] uppercase tracking-[0.22em] text-amber-300/80 font-bold">
                    3-Card Nest (Widow)
                  </p>
                  {game.bidding.highestBid !== null &&
                  game.bidding.highestBidder ? (
                    <p className="font-ledger text-sm font-bold text-amber-200 mt-0.5">
                      High Bid: {formatShortMoney(game.bidding.highestBid)} (
                      {room.seats[game.bidding.highestBidder]?.name ||
                        formatSeatLabel(game.bidding.highestBidder)}
                      )
                    </p>
                  ) : (
                    <p className="text-xs text-emerald-100/80 mt-0.5">
                      Win the bid to claim the 3-card Nest &amp; name Trump
                    </p>
                  )}
                  {game.redealCount > 0 && (
                    <p className="text-[11px] text-amber-300/75 mt-1">
                      All 4 passed — Redeal #{game.redealCount}
                    </p>
                  )}
                </div>
              </div>
            )}

            {game.phase === 'nest_and_trump' && (
              <div className="relative z-10 flex flex-col items-center text-center gap-3">
                <div className="w-12 h-12 rounded-full bg-amber-400/20 border border-amber-300/50 flex items-center justify-center text-amber-300">
                  <Sparkles className="w-6 h-6" />
                </div>
                <div className="rounded-2xl border border-amber-400/40 bg-[#062015]/92 px-5 py-3 shadow-lg max-w-xs">
                  <p className="font-banknote text-lg font-bold text-amber-200">
                    Nest &amp; Trump Selection
                  </p>
                  <p className="text-xs text-emerald-100/80 mt-1">
                    {isMyNestPhase
                      ? 'Pick 3 cards from your 16-card hand below to discard face-down, choose the Trump color (or No Trump), and confirm.'
                      : `${declarerName} is discarding 3 cards to the Nest and naming the Trump color.`}
                  </p>
                </div>
              </div>
            )}

            {(game.phase === 'playing' ||
              game.phase === 'hand_over' ||
              game.phase === 'game_over') && (
              <div className="relative z-10 w-full flex flex-col items-center">
                <div className="grid grid-cols-3 grid-rows-3 items-center justify-items-center gap-1.5 sm:gap-2">
                  <div className="col-start-2 row-start-1">
                    {renderTrickSlot(layout.top, formatSeatLabel(layout.top))}
                  </div>
                  <div className="col-start-1 row-start-2">
                    {renderTrickSlot(layout.left, formatSeatLabel(layout.left))}
                  </div>
                  <div className="col-start-2 row-start-2 flex flex-col items-center justify-center text-center px-1">
                    {trump && (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/35 bg-[#062015]/90 px-2.5 py-1 text-[11px] font-bold text-amber-200 shadow">
                        {trump !== 'no_trump' && (
                          <span
                            className={`w-2.5 h-2.5 rounded-full ${SUIT_META[trump].swatchClass} ring-1 ring-white/40`}
                          />
                        )}
                        {formatTrumpLabel(trump)}
                      </span>
                    )}
                    {game.currentTrick && (
                      <span className="font-ledger text-[10px] text-emerald-200/70 mt-1">
                        Trick {game.currentTrick.trickNumber}/13
                      </span>
                    )}
                  </div>
                  <div className="col-start-3 row-start-2">
                    {renderTrickSlot(
                      layout.right,
                      formatSeatLabel(layout.right),
                    )}
                  </div>
                  <div className="col-start-2 row-start-3">
                    {renderTrickSlot(layout.bottom, 'You')}
                  </div>
                </div>

                {/* Last Trick Winner Pill (with Bull 2x / Bear $0 indicator!) */}
                {lastCompletedTrick && (
                  <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-amber-400/25 bg-[#062015]/85 px-3 py-1 text-[11px] text-emerald-100/80">
                    <span>
                      Last trick (#{lastCompletedTrick.trickNumber}) won by{' '}
                      <span className="font-semibold text-amber-200">
                        {room.seats[lastCompletedTrick.winner]?.name ||
                          formatSeatLabel(lastCompletedTrick.winner)}
                      </span>{' '}
                      ({lastCompletedTrick.winnerTeam})
                    </span>
                    {lastCompletedTrick.hadBear ? (
                      <span className="rounded-full bg-rose-500/85 px-2 py-0.5 font-ledger text-[10px] font-extrabold text-white">
                        BEAR $0!
                      </span>
                    ) : lastCompletedTrick.hadBull ? (
                      <span className="rounded-full bg-amber-400 px-2 py-0.5 font-ledger text-[10px] font-extrabold text-emerald-950">
                        2× BULL +{formatShortMoney(lastCompletedTrick.cardPoints)}
                      </span>
                    ) : lastCompletedTrick.cardPoints > 0 ? (
                      <span className="font-ledger font-bold text-amber-300">
                        +{formatShortMoney(lastCompletedTrick.cardPoints)}
                      </span>
                    ) : null}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex justify-center sm:justify-end">
            {renderSeatBadge(layout.right, 'right')}
          </div>
        </div>

        {/* BOTTOM SECTION: Interactive Phase Controls + Local Player Hand */}
        <section className="flex flex-col items-center gap-3 pb-2">
          {game.phase === 'bidding' && (
            <BiddingBar
              bidding={game.bidding}
              validBounds={game.validBidBounds}
              isMyTurn={isMyTurn}
              isBusy={isBusy}
              seats={room.seats}
              currentTurn={game.currentTurn}
              onBid={onBid}
              onPass={onPass}
            />
          )}

          {game.phase === 'nest_and_trump' && game.contract && (
            <KittyTrumpBar
              isDeclarer={isMyNestPhase}
              declarerName={declarerName}
              bidAmount={game.contract.bidAmount}
              selectedBuryCards={selectedBuryCards}
              selectedTrump={selectedTrump}
              isBusy={isBusy}
              onSelectTrump={setSelectedTrump}
              onConfirm={handleConfirmContract}
            />
          )}

          {game.phase === 'playing' && (
            <div className="flex flex-wrap items-center justify-center gap-3">
              {renderSeatBadge(layout.bottom, 'bottom')}
              <div
                className={`rounded-2xl border px-4 py-2 text-xs sm:text-sm font-semibold shadow-md ${
                  isMyTurn
                    ? 'border-amber-300 bg-amber-400/20 text-amber-100'
                    : 'border-amber-400/20 bg-[#062015]/85 text-emerald-100/80'
                }`}
              >
                {isMyTurn
                  ? game.currentTrick && game.currentTrick.plays.length === 0
                    ? 'Your Turn — Lead any legal card (Bull/Bear cannot lead unless forced)'
                    : 'Your Turn — Play a highlighted legal card'
                  : `Waiting for ${
                      game.currentTurn
                        ? room.seats[game.currentTurn]?.name ||
                          formatSeatLabel(game.currentTurn)
                        : '...'
                    }...`}
              </div>
            </div>
          )}

          {(game.phase === 'bidding' || game.phase === 'nest_and_trump') && (
            <div>{renderSeatBadge(layout.bottom, 'bottom')}</div>
          )}

          <div
            className={`w-full flex flex-wrap items-end justify-center pt-3 px-2 min-h-[144px] ${
              game.myHand.length >= 13
                ? '-space-x-3 sm:-space-x-2 gap-y-2'
                : 'gap-1.5 sm:gap-2'
            }`}
          >
            {game.myHand.map((card) => {
              const isSelectedForNest =
                isMyNestPhase && selectedBuryIds.includes(card.id);
              const isLegalPlay =
                game.phase === 'playing' && isMyTurn && legalSet.has(card.id);
              const isDimmed =
                game.phase === 'playing' && isMyTurn && !legalSet.has(card.id);

              const handleClick = isMyNestPhase
                ? () => handleToggleBuryCard(card.id)
                : isLegalPlay && !isBusy
                  ? () => onPlayCard(card.id)
                  : undefined;

              return (
                <BanknoteCard
                  key={card.id}
                  card={card}
                  size="md"
                  playable={isLegalPlay || isMyNestPhase}
                  dimmed={isDimmed}
                  selected={isSelectedForNest}
                  selectedLabel="NEST"
                  onClick={handleClick}
                />
              );
            })}
          </div>
        </section>
      </main>

      {(game.phase === 'hand_over' || game.phase === 'game_over') &&
        game.lastHandSummary && (
          <RoundSummaryModal
            summary={game.lastHandSummary}
            winner={game.winner}
            seats={room.seats}
            isBusy={isBusy}
            onDealNextHand={onDealNextHand}
            onReturnHome={onLeaveRoom}
          />
        )}
    </div>
  );
}
