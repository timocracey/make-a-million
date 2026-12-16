import { useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { GameTable } from './components/GameTable.tsx';
import { HomeScreen } from './components/HomeScreen.tsx';
import { HowToPlayModal } from './components/HowToPlayModal.tsx';
import { LobbyScreen } from './components/LobbyScreen.tsx';
import { useMakeAMillion } from './hooks/useMakeAMillion.ts';

export function App() {
  const {
    connected,
    room,
    errorMessage,
    isBusy,
    initialUrlRoomCode,
    savedPlayerName,
    clearError,
    createSoloGame,
    createMultiplayerRoom,
    joinMultiplayerRoom,
    switchSeat,
    setSeatBot,
    startMatch,
    placeBid,
    passBid,
    confirmKittyAndTrump,
    playCard,
    dealNextHand,
    leaveRoom,
  } = useMakeAMillion();

  const [showRules, setShowRules] = useState(false);

  return (
    <>
      {/* Global floating error banner */}
      {errorMessage && (
        <div className="fixed bottom-4 right-4 z-[60] max-w-md rounded-2xl border border-rose-400/50 bg-rose-950/95 px-4 py-3 text-xs sm:text-sm text-rose-100 shadow-2xl backdrop-blur-md flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
          <p className="flex-1">{errorMessage}</p>
          <button
            type="button"
            onClick={clearError}
            aria-label="Dismiss error"
            className="text-rose-300 hover:text-white transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Route by room status */}
      {!room ? (
        <HomeScreen
          connected={connected}
          isBusy={isBusy}
          initialPlayerName={savedPlayerName}
          initialRoomCode={initialUrlRoomCode}
          onPlaySolo={createSoloGame}
          onCreateRoom={createMultiplayerRoom}
          onJoinRoom={joinMultiplayerRoom}
          onOpenRules={() => setShowRules(true)}
        />
      ) : room.status === 'lobby' || !room.game ? (
        <LobbyScreen
          room={room}
          isBusy={isBusy}
          onSwitchSeat={switchSeat}
          onSetSeatBot={setSeatBot}
          onStartMatch={startMatch}
          onLeaveRoom={leaveRoom}
          onOpenRules={() => setShowRules(true)}
        />
      ) : (
        <GameTable
          room={room}
          game={room.game}
          isBusy={isBusy}
          onBid={placeBid}
          onPass={passBid}
          onConfirmKittyAndTrump={confirmKittyAndTrump}
          onPlayCard={playCard}
          onDealNextHand={dealNextHand}
          onLeaveRoom={leaveRoom}
          onOpenRules={() => setShowRules(true)}
        />
      )}

      {showRules && <HowToPlayModal onClose={() => setShowRules(false)} />}
    </>
  );
}

export default App;
