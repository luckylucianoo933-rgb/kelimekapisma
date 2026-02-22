/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Users, 
  Eye, 
  EyeOff, 
  RotateCcw, 
  Trophy, 
  Skull, 
  Info,
  ChevronRight,
  Send,
  Plus,
  LogIn,
  Copy,
  Check,
  Share2
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { io, Socket } from 'socket.io-client';
import { auth, db, rtdb, isFirebaseConfigured } from './lib/firebase';
import { signInAnonymously, onAuthStateChanged, User } from 'firebase/auth';

type Team = 'RED' | 'BLUE';
type CardColor = 'RED' | 'BLUE' | 'NEUTRAL' | 'ASSASSIN';

interface Card {
  id: number;
  word: string;
  color: CardColor;
  isRevealed: boolean;
  votes: string[];
  logoUrl?: string;
}

interface Player {
  id: string;
  name: string;
  team: Team | null;
  role: 'SPYMASTER' | 'GUESSER' | null;
  avatar?: string;
}

interface GameState {
  cards: Card[];
  currentTurn: Team;
  startingTeam: Team;
  isGameOver: boolean;
  winner: Team | null;
  redScore: number;
  blueScore: number;
  clue: string;
  clueCount: number | string;
  guessesRemaining: number;
  players: Record<string, Player>;
  roomType: 'TEMPORARY' | 'PERSISTENT';
  creatorId: string;
  gameStarted: boolean;
  timer: number;
  roundStartTime: number;
  neutralLogoUrl: string;
  teamLogos: {
    RED?: string;
    BLUE?: string;
  };
}

let socket: Socket;

export default function App() {
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [clueInput, setClueInput] = useState('');
  const [clueCountInput, setClueCountInput] = useState('1');
  const [joinRoomId, setJoinRoomId] = useState('');
  const [playerName, setPlayerName] = useState('');


  const [user, setUser] = useState<User | null>(null);
  const [copied, setCopied] = useState(false);
  const [redLogoInput, setRedLogoInput] = useState('');
  const [blueLogoInput, setBlueLogoInput] = useState('');

  useEffect(() => {
    if (gameState) {
      setRedLogoInput(gameState.teamLogos.RED || '');
      setBlueLogoInput(gameState.teamLogos.BLUE || '');
    }
  }, [gameState?.teamLogos.RED, gameState?.teamLogos.BLUE]);

  useEffect(() => {
    // Firebase Auth
    if (isFirebaseConfigured) {
      signInAnonymously(auth).catch(console.error);
      onAuthStateChanged(auth, (u) => setUser(u));
    }

    socket = io();

    socket.on("room-created", ({ roomId, gameState }) => {
      setRoomId(roomId);
      setGameState(gameState);
      window.history.pushState({}, '', `?room=${roomId}`);
    });

    socket.on("room-joined", ({ roomId, gameState }) => {
      setRoomId(roomId);
      setGameState(gameState);
    });

    socket.on("game-updated", (newGameState) => {
      setGameState(newGameState);
      if (newGameState.isGameOver && newGameState.winner) {
        confetti({
          particleCount: 150,
          spread: 70,
          origin: { y: 0.6 },
          colors: newGameState.winner === 'RED' ? ['#ef4444', '#f87171'] : ['#3b82f6', '#60a5fa']
        });
      }
    });

    socket.on("error", (msg) => {
      alert(msg);
    });

    // Handle initial room from URL
    const urlParams = new URLSearchParams(window.location.search);
    const roomFromUrl = urlParams.get('room');
    if (roomFromUrl) {
      setJoinRoomId(roomFromUrl.toUpperCase());
    }

    return () => {
      socket.disconnect();
    };
  }, []);

  const createRoom = () => {
    if (!playerName) return alert("Lütfen isminizi girin!");
    socket.emit("create-room", { name: playerName, roomType: 'TEMPORARY' });
  };

  const joinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!playerName) return alert("Lütfen isminizi girin!");
    if (joinRoomId) {
      socket.emit("join-room", { roomId: joinRoomId.toUpperCase(), name: playerName });
    }
  };

  const startGame = () => {
    if (roomId && isCreator) {
      socket.emit("start-game", roomId);
    }
  };

  const selectRole = (team: Team, role: 'SPYMASTER' | 'GUESSER') => {
    if (!roomId) return;
    socket.emit("select-role", { roomId, team, role });
  };

  const voteCard = (cardId: number) => {
    if (!gameState || gameState.isGameOver || !roomId) return;
    if (currentPlayer?.role !== 'GUESSER' || currentPlayer?.team !== gameState.currentTurn) return;
    socket.emit("vote-card", { roomId, cardId });
  };

  const confirmGuess = (cardId: number) => {
    if (!gameState || gameState.isGameOver || !roomId) return;
    if (currentPlayer?.role !== 'GUESSER' || currentPlayer?.team !== gameState.currentTurn) return;
    socket.emit("make-guess", { roomId, cardId });
  };

  const updateTeamLogo = (team: Team, logoUrl: string) => {
    if (!roomId) return;
    
    // Basic URL validation
    if (logoUrl && !logoUrl.startsWith('http')) {
      alert("Lütfen geçerli bir URL girin (http:// veya https:// ile başlayan)");
      return;
    }
    
    socket.emit("update-team-logo", { roomId, team, logoUrl });
  };

  const endTurn = () => {
    if (!gameState || gameState.isGameOver || !roomId) return;
    if (currentPlayer?.team !== gameState.currentTurn) return;
    socket.emit("end-turn", roomId);
  };

  const submitClue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!gameState || !clueInput || !roomId) return;
    if (currentPlayer?.role !== 'SPYMASTER' || currentPlayer?.team !== gameState.currentTurn) return;
    socket.emit("submit-clue", { roomId, clue: clueInput, count: clueCountInput });
    setClueInput('');
  };

  const restartGame = () => {
    if (roomId) {
      socket.emit("restart-game", roomId);
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const copyInviteLink = () => {
    if (!roomId) return;
    const url = `${window.location.origin}?room=${roomId}`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!roomId || !gameState) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 font-sans">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="max-w-md w-full gaming-card p-10"
        >
          <div className="flex flex-col items-center mb-10">
            <div className="w-16 h-16 bg-white text-black rounded-2xl flex items-center justify-center font-bold text-3xl mb-4 shadow-[0_0_30px_rgba(255,255,255,0.2)]">
              K
            </div>
            <h1 className="text-3xl font-black tracking-tighter text-white">KOD ADI</h1>
            <p className="text-sm font-medium text-white/40 uppercase tracking-widest mt-1">Dijital Versiyon</p>
          </div>

          <div className="space-y-6">
            <div className="space-y-2">
              <label className="text-[10px] font-black uppercase tracking-[0.2em] text-white/40 ml-2">İsminiz</label>
              <input 
                type="text" 
                placeholder="Örn: Ajan 007"
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                className="w-full px-6 py-4 rounded-2xl bg-white/5 border border-white/10 text-white focus:outline-none focus:border-white/30 font-bold"
              />
            </div>

            <div className="flex flex-col gap-2">
            </div>

            <button 
              onClick={createRoom}
              disabled={!playerName}
              className="w-full py-4 bg-white text-black rounded-2xl font-bold text-lg hover:bg-white/90 active:scale-[0.98] transition-all flex items-center justify-center gap-3 shadow-[0_0_20px_rgba(255,255,255,0.1)] disabled:opacity-30"
            >
              <Plus size={22} />
              Yeni Oda Oluştur
            </button>

            <div className="relative py-2">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-white/10"></div>
              </div>
              <div className="relative flex justify-center text-xs uppercase tracking-widest font-bold text-white/20">
                <span className="bg-[#0a0a0c] px-4">VEYA</span>
              </div>
            </div>

            <form onSubmit={joinRoom} className="space-y-3">
              <input 
                type="text" 
                placeholder="Oda Kodu (Örn: AB12CD)"
                value={joinRoomId}
                onChange={(e) => setJoinRoomId(e.target.value.toUpperCase())}
                className="w-full px-6 py-4 rounded-2xl bg-white/5 border border-white/10 text-white focus:outline-none focus:border-white/30 font-bold text-center tracking-widest placeholder:text-white/20"
              />
              <button 
                type="submit"
                disabled={!joinRoomId || !playerName}
                className="w-full py-4 bg-transparent border-2 border-white/20 text-white rounded-2xl font-bold text-lg hover:bg-white/10 transition-all flex items-center justify-center gap-3 disabled:opacity-30"
              >
                <LogIn size={22} />
                Odaya Katıl
              </button>
            </form>
          </div>

          <div className="mt-12 pt-8 border-t border-white/5 text-center">
            <p className="text-xs font-bold text-white/30 uppercase tracking-widest leading-relaxed">
              Arkadaşlarınla oynamak için bir oda oluştur ve linki paylaş!
            </p>
          </div>
        </motion.div>
      </div>
    );
  }


  const players = Object.values(gameState.players) as Player[];
  const redPlayers = players.filter(p => p.team === 'RED');
  const bluePlayers = players.filter(p => p.team === 'BLUE');

  const isCreator = socket.id === gameState.creatorId;
  const currentPlayer = gameState.players[socket.id];

  const isSpymaster = currentPlayer?.role === 'SPYMASTER';



  return (
    <div className="h-screen flex flex-col text-white font-sans selection:bg-white selection:text-black overflow-hidden">
      {/* Header */}
      <header className="flex-shrink-0 border-b border-white/10 bg-black/20 backdrop-blur-xl z-50">
        <div className="max-w-[1600px] mx-auto px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-white text-black rounded-lg flex items-center justify-center font-bold text-lg">
              K
            </div>
            <div className="hidden sm:block">
              <h1 className="font-bold text-base tracking-tight">KOD ADI</h1>
              <p className="text-[8px] uppercase tracking-widest opacity-40 font-semibold font-mono">ROOM: {roomId}</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden md:flex items-center gap-2 px-3 py-1 bg-white/5 rounded-lg border border-white/10">
              <span className="text-[9px] font-black text-white/30 uppercase tracking-widest">Siz:</span>
              <span className="text-xs font-bold">{playerName}</span>
              {currentPlayer?.team && (
                <span className={`text-[8px] font-black px-1.5 py-0.5 rounded uppercase ${currentPlayer.team === 'RED' ? 'bg-red-500' : 'bg-blue-500'}`}>
                  {currentPlayer.team === 'RED' ? 'Kırmızı' : 'Mavi'}
                </span>
              )}
            </div>

            <button 
              onClick={copyInviteLink}
              className="p-2 hover:bg-white/10 rounded-xl transition-colors relative group border border-white/5"
              title="Davet Linkini Kopyala"
            >
              {copied ? <Check size={16} className="text-green-400" /> : <Share2 size={16} />}
              <AnimatePresence>
                {copied && (
                  <motion.span 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="absolute top-full mt-2 left-1/2 -translate-x-1/2 bg-white text-black text-[10px] py-1 px-2 rounded font-bold whitespace-nowrap"
                  >
                    Kopyalandı!
                  </motion.span>
                )}
              </AnimatePresence>
            </button>

            <button 
              onClick={restartGame}
              className="p-2 hover:bg-white/10 rounded-xl transition-colors border border-white/5"
              title="Yeni Oyun"
            >
              <RotateCcw size={16} />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-grow flex flex-col lg:flex-row gap-4 p-4 max-w-[1600px] mx-auto w-full overflow-hidden">
        {/* Left Side: Blue Team */}
        <aside className="lg:w-64 flex-shrink-0 order-2 lg:order-1 flex flex-col">
          <div className={`p-4 rounded-[24px] border-2 transition-all flex-grow flex flex-col justify-center ${gameState.currentTurn === 'BLUE' ? 'border-blue-500 bg-blue-500/10 glow-blue' : 'border-white/5 bg-white/5 opacity-40'}`}>
            <div className="flex flex-col items-center text-center">
              <span className="text-[10px] font-black text-blue-400 uppercase tracking-[0.2em] mb-1">Mavi Takım</span>
              <span className="text-5xl font-black text-blue-500 leading-none mb-2 font-mono">{gameState.blueScore}</span>
              <div className="w-full h-px bg-blue-500/20 mb-3" />
              
              <div className="w-full space-y-3">
                <div className="flex flex-col gap-1.5">
                  <button 
                    onClick={() => selectRole('BLUE', 'SPYMASTER')}
                    disabled={currentPlayer?.team === 'BLUE' && currentPlayer?.role === 'SPYMASTER'}
                    className={`w-full py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all border ${
                      bluePlayers.some(p => p.role === 'SPYMASTER') 
                      ? 'bg-blue-500/20 border-blue-500/30 text-blue-400 cursor-default' 
                      : 'bg-white/5 border-white/10 hover:bg-blue-500 hover:border-blue-500 text-white'
                    }`}
                  >
                    {bluePlayers.find(p => p.role === 'SPYMASTER')?.name || 'Casus Başı Ol'}
                  </button>
                  <button 
                    onClick={() => selectRole('BLUE', 'GUESSER')}
                    className="w-full py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all border bg-white/5 border-white/10 hover:bg-blue-500 hover:border-blue-500 text-white"
                  >
                    Tahminci Ol
                  </button>
                </div>

                {isCreator && (
                  <div className="space-y-1">
                    <p className="text-[7px] font-black text-white/20 uppercase tracking-widest text-left">Mavi Takım Logosu (URL)</p>
                    <input 
                      type="text"
                      placeholder="https://..."
                      value={blueLogoInput}
                      onChange={(e) => setBlueLogoInput(e.target.value)}
                      onBlur={() => updateTeamLogo('BLUE', blueLogoInput)}
                      className="w-full px-2 py-1 bg-white/5 border border-white/10 rounded text-[9px] focus:outline-none focus:border-blue-500"
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <p className="text-[7px] font-black text-white/20 uppercase tracking-widest text-left">Oyuncular</p>
                  <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                    {bluePlayers.filter(p => p.role === 'GUESSER').map(p => (
                      <span key={p.id} className="px-1.5 py-0.5 bg-white/5 rounded-md text-[9px] font-bold border border-white/5">
                        {p.name}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {gameState.currentTurn === 'BLUE' && (
                <div className="mt-4 px-3 py-1 bg-blue-500 text-white text-[9px] font-black rounded-full animate-pulse uppercase tracking-widest">
                  SIRA SİZDE
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* Center: Game Board */}
        <div className="flex-grow flex flex-col order-1 lg:order-2 overflow-hidden">
          {/* Clue Area */}
          <div className="mb-4 flex flex-col md:flex-row gap-4 items-center justify-between gaming-card p-4 flex-shrink-0">
            <div className="flex items-center gap-3">
              <div className={`w-2.5 h-2.5 rounded-full animate-pulse ${gameState.currentTurn === 'RED' ? 'bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.5)]' : 'bg-blue-500 shadow-[0_0_10px_rgba(59,130,246,0.5)]'}`} />
              <div>
                <p className="text-[8px] font-bold uppercase tracking-widest opacity-40">Aktif Tur</p>
                <div className="flex items-center gap-3">
                  <p className={`text-lg font-black tracking-tight ${gameState.currentTurn === 'RED' ? 'text-red-500' : 'text-blue-500'}`}>
                    {gameState.currentTurn === 'RED' ? 'KIRMIZI' : 'MAVİ'} TAKIM
                  </p>
                  <div className={`px-2 py-0.5 rounded bg-white/5 border border-white/10 font-mono text-xs font-bold ${gameState.timer < 30 ? 'text-red-500 animate-pulse' : 'text-white/60'}`}>
                    {formatTime(gameState.timer)}
                  </div>
                </div>
              </div>
            </div>

            {gameState.clue ? (
              <motion.div 
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="flex items-center gap-6 bg-white/5 px-6 py-2 rounded-xl border border-white/10"
              >
                <div className="flex items-center gap-6">
                  <div className="text-center">
                    <p className="text-[8px] font-bold uppercase tracking-widest opacity-40 mb-0.5">İpucu</p>
                    <div className="flex items-baseline gap-2">
                      <span className="text-2xl font-black tracking-tighter text-white">{gameState.clue}</span>
                      <span className="text-lg font-bold text-white/30 font-mono">{gameState.clueCount}</span>
                    </div>
                  </div>
                  {gameState.clueCount !== "∞" && (
                    <div className="h-8 w-px bg-white/10" />
                  )}
                  {gameState.clueCount !== "∞" && (
                    <div className="text-center">
                      <p className="text-[8px] font-bold uppercase tracking-widest opacity-40 mb-0.5">Kalan Hak</p>
                      <span className="text-xl font-black text-white font-mono">{gameState.guessesRemaining}</span>
                    </div>
                  )}
                </div>
              </motion.div>
            ) : (
              currentPlayer?.role === 'SPYMASTER' && currentPlayer?.team === gameState.currentTurn && !gameState.isGameOver && (
                <form onSubmit={submitClue} className="flex items-center gap-2">
                  <input 
                    type="text" 
                    placeholder="İpucu..."
                    value={clueInput}
                    onChange={(e) => setClueInput(e.target.value.toUpperCase())}
                    className="px-3 py-2 rounded-lg bg-white/5 border border-white/10 focus:outline-none focus:border-white/30 w-28 sm:w-32 text-sm font-bold text-white placeholder:text-white/20"
                  />
                  <select 
                    value={clueCountInput}
                    onChange={(e) => setClueCountInput(e.target.value)}
                    className="px-2 py-2 rounded-lg bg-white/5 border border-white/10 focus:outline-none text-xs text-white font-bold"
                  >
                    {[1,2,3,4,5,6,7,8,9,0].map(n => <option key={n} value={n} className="bg-[#1a1a1a]">{n}</option>)}
                    <option value="∞" className="bg-[#1a1a1a]">∞</option>
                  </select>
                  <button 
                    type="submit"
                    className="bg-white text-black p-2 rounded-lg hover:scale-105 transition-transform disabled:opacity-30"
                    disabled={!clueInput}
                  >
                    <Send size={16} />
                  </button>
                </form>
              )
            )}

            {!gameState.isGameOver && currentPlayer?.team === gameState.currentTurn && (
              <button 
                onClick={endTurn}
                className="flex items-center gap-2 px-4 py-2 bg-white/5 border border-white/10 rounded-xl font-bold hover:bg-white hover:text-black transition-all group text-[10px] uppercase tracking-widest"
              >
                Sırayı Bitir
                <ChevronRight size={16} className="group-hover:translate-x-1 transition-transform" />
              </button>
            )}
          </div>

          {/* Grid */}
          <div className="flex-grow relative">
            {!gameState.gameStarted && (
              <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm rounded-3xl border border-white/10">
                <div className="text-center p-8 gaming-card max-w-sm">
                  <Users className="w-12 h-12 mx-auto mb-4 text-white/40" />
                  <h3 className="text-xl font-black mb-2 uppercase tracking-tight">Oyun Başlamadı</h3>
                  <p className="text-xs text-white/40 font-bold uppercase tracking-widest mb-8">
                    Tüm oyuncular takımlarını ve rollerini seçtikten sonra kurucunun başlatması bekleniyor.
                  </p>
                  {isCreator ? (
                    <button 
                      onClick={startGame}
                      className="w-full py-4 bg-white text-black rounded-2xl font-black text-lg hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center justify-center gap-3 uppercase tracking-widest shadow-xl"
                    >
                      <Plus size={22} />
                      Oyunu Başlat
                    </button>
                  ) : (
                    <div className="py-4 px-6 bg-white/5 border border-white/10 rounded-2xl text-[10px] font-black uppercase tracking-widest text-white/30">
                      Kurucunun Başlatması Bekleniyor...
                    </div>
                  )}
                </div>
              </div>
            )}
            
            <div className={`grid grid-cols-5 grid-rows-5 gap-2 sm:gap-3 h-full overflow-hidden ${!gameState.gameStarted ? 'opacity-20 blur-sm pointer-events-none' : ''}`}>
              {gameState.cards.map((card) => {
              const isRevealed = card.isRevealed;
              const shouldShowColor = isRevealed || isSpymaster;
              
              let bgColor = 'bg-white/5';
              let textColor = 'text-white/80';
              let borderColor = 'border-white/10';
              let opacity = 'opacity-100';
              let shadow = '';

              if (shouldShowColor) {
                if (card.color === 'RED') {
                  bgColor = 'bg-red-600';
                  textColor = 'text-white';
                  borderColor = 'border-red-400';
                  shadow = isRevealed ? 'shadow-[0_0_20px_rgba(220,38,38,0.4)]' : '';
                } else if (card.color === 'BLUE') {
                  bgColor = 'bg-blue-600';
                  textColor = 'text-white';
                  borderColor = 'border-blue-400';
                  shadow = isRevealed ? 'shadow-[0_0_20px_rgba(37,99,235,0.4)]' : '';
                } else if (card.color === 'NEUTRAL') {
                  bgColor = 'bg-[#4a4a4e]';
                  textColor = 'text-white/60';
                  borderColor = 'border-white/10';
                } else if (card.color === 'ASSASSIN') {
                  bgColor = 'bg-black';
                  textColor = 'text-white';
                  borderColor = 'border-white/20';
                  shadow = isRevealed ? 'shadow-[0_0_30px_rgba(255,255,255,0.1)]' : '';
                }

                if (!isRevealed) { // This is for the manual spymaster view
                  opacity = 'opacity-40';
                }
              }

              const canVote = !isRevealed && !gameState.isGameOver && 
                              currentPlayer?.role === 'GUESSER' && currentPlayer?.team === gameState.currentTurn;
              
              const isVotedByMe = card.votes.includes(socket.id);

              return (
                <motion.div
                  key={card.id}
                  whileHover={canVote ? { scale: 1.02, y: -2, backgroundColor: 'rgba(255,255,255,0.1)' } : {}}
                  className={`
                    relative rounded-xl border-2 p-1 sm:p-2 flex flex-col items-center justify-center text-center
                    transition-all duration-300 overflow-hidden h-full w-full
                    ${bgColor} ${textColor} ${borderColor} ${opacity} ${shadow}
                    ${canVote ? 'cursor-pointer' : 'cursor-default'}
                  `}
                  onClick={() => canVote && voteCard(card.id)}
                >
                  {/* Confirm Button (Top Right) */}
                  {canVote && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        confirmGuess(card.id);
                      }}
                      className="absolute top-1 right-1 p-1 bg-green-500 text-white rounded-md hover:scale-110 transition-transform z-10 shadow-lg"
                      title="Tahmini Onayla"
                    >
                      <Check size={12} strokeWidth={4} />
                    </button>
                  )}

                  {/* If it's a revealed neutral card with a full image, show only that image */}
                  {isRevealed && card.color === 'NEUTRAL' && card.logoUrl ? (
                      <motion.div 
                        initial={{ scale: 0, opacity: 0, zIndex: 50 }}
                        animate={{ scale: 1, opacity: 1, zIndex: 0 }}
                        transition={{ 
                          type: "spring", 
                          stiffness: 400, 
                          damping: 15,
                          opacity: { duration: 0.1 }
                        }}
                        className="absolute inset-0 flex items-center justify-center pointer-events-none bg-black/10"
                      >
                        <img 
                          src={card.logoUrl} 
                          alt="Logo" 
                          className="w-full h-full object-cover brightness-110 contrast-110" 
                          onError={(e) => (e.currentTarget.style.display = 'none')}
                        />
                      </motion.div>
                  ) : (
                    <>
                      {/* Otherwise, always show the word */}
                      <span className={`text-[8px] sm:text-[10px] md:text-xs font-black tracking-tight uppercase break-words ${isRevealed ? 'opacity-30' : ''}`}>
                        {card.word}
                      </span>

                      {/* And if it's a revealed team card, show the small logo on top */}
                      {isRevealed && (card.color === 'RED' || card.color === 'BLUE') && (
                        <div className="absolute inset-0 flex items-center justify-center">
                          {(card.color === 'RED' ? gameState.teamLogos.RED : gameState.teamLogos.BLUE) && (
                            <motion.img 
                              key={card.color === 'RED' ? gameState.teamLogos.RED : gameState.teamLogos.BLUE}
                              src={card.color === 'RED' ? gameState.teamLogos.RED : gameState.teamLogos.BLUE}
                              alt="Team Logo" 
                              className="w-full h-full object-cover object-center" 
                              initial={{ scale: 0.5, opacity: 0 }}
                              animate={{ scale: 1, opacity: 1 }}
                              transition={{ delay: 0.2, type: 'spring', stiffness: 400, damping: 15 }}
                              referrerPolicy="no-referrer"
                            />
                          )}
                        </div>
                      )}
                    </>
                  )}

                  {/* Vote Indicators (Bottom) */}
                  {!isRevealed && card.votes.length > 0 && (
                    <div className="absolute bottom-1 left-0 right-0 flex justify-center gap-0.5 px-1">
                      {card.votes.map((voterId) => {
                        const voter = gameState.players[voterId];
                        return (
                          <div 
                            key={voterId} 
                            className={`w-1.5 h-1.5 rounded-full ${voter?.team === 'RED' ? 'bg-red-400' : 'bg-blue-400'} border border-white/20`}
                            title={voter?.name}
                          />
                        );
                      })}
                    </div>
                  )}
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>

        {/* Right Side: Red Team */}
        <aside className="lg:w-72 flex-shrink-0 order-3 flex flex-col">
          <div className={`p-4 rounded-[24px] border-2 transition-all flex-grow flex flex-col justify-center ${gameState.currentTurn === 'RED' ? 'border-red-500 bg-red-500/10 glow-red' : 'border-white/5 bg-white/5 opacity-40'}`}>
            <div className="flex flex-col items-center text-center">
              <span className="text-[10px] font-black text-red-400 uppercase tracking-[0.2em] mb-1">Kırmızı Takım</span>
              <span className="text-5xl font-black text-red-500 leading-none mb-2 font-mono">{gameState.redScore}</span>
              <div className="w-full h-px bg-red-500/20 mb-3" />
              
              <div className="w-full space-y-3">
                <div className="flex flex-col gap-1.5">
                  <button 
                    onClick={() => selectRole('RED', 'SPYMASTER')}
                    disabled={currentPlayer?.team === 'RED' && currentPlayer?.role === 'SPYMASTER'}
                    className={`w-full py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all border ${
                      redPlayers.some(p => p.role === 'SPYMASTER') 
                      ? 'bg-red-500/20 border-red-500/30 text-red-400 cursor-default' 
                      : 'bg-white/5 border-white/10 hover:bg-red-500 hover:border-red-500 text-white'
                    }`}
                  >
                    {redPlayers.find(p => p.role === 'SPYMASTER')?.name || 'Casus Başı Ol'}
                  </button>
                  <button 
                    onClick={() => selectRole('RED', 'GUESSER')}
                    className="w-full py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all border bg-white/5 border-white/10 hover:bg-red-500 hover:border-red-500 text-white"
                  >
                    Tahminci Ol
                  </button>
                </div>

                {isCreator && (
                  <div className="space-y-1">
                    <p className="text-[7px] font-black text-white/20 uppercase tracking-widest text-left">Kırmızı Takım Logosu (URL)</p>
                    <input 
                      type="text"
                      placeholder="https://..."
                      value={redLogoInput}
                      onChange={(e) => setRedLogoInput(e.target.value)}
                      onBlur={() => updateTeamLogo('RED', redLogoInput)}
                      className="w-full px-2 py-1 bg-white/5 border border-white/10 rounded text-[9px] focus:outline-none focus:border-red-500"
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <p className="text-[7px] font-black text-white/20 uppercase tracking-widest text-left">Oyuncular</p>
                  <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                    {redPlayers.filter(p => p.role === 'GUESSER').map(p => (
                      <span key={p.id} className="px-1.5 py-0.5 bg-white/5 rounded-md text-[9px] font-bold border border-white/5">
                        {p.name}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {gameState.currentTurn === 'RED' && (
                <div className="mt-4 px-3 py-1 bg-red-500 text-white text-[9px] font-black rounded-full animate-pulse uppercase tracking-widest">
                  SIRA SİZDE
                </div>
              )}
            </div>
          </div>
        </aside>
      </main>

      {/* Game Over Modal */}
      <AnimatePresence>
        {gameState.isGameOver && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              className="bg-[#111114] rounded-[48px] p-12 max-w-md w-full text-center shadow-[0_0_50px_rgba(0,0,0,0.5)] border border-white/10"
            >
              <div className={`w-24 h-24 mx-auto mb-8 rounded-[32px] flex items-center justify-center ${gameState.winner === 'RED' ? 'bg-red-500 shadow-[0_0_30px_rgba(239,68,68,0.3)]' : 'bg-blue-500 shadow-[0_0_30px_rgba(59,130,246,0.3)]'} text-white`}>
                <Trophy size={48} />
              </div>
              <h2 className="text-4xl font-black tracking-tighter mb-4 uppercase">
                {gameState.winner === 'RED' ? 'Kırmızı' : 'Mavi'} Takım Kazandı!
              </h2>
              <p className="text-white/40 font-medium mb-10 text-sm uppercase tracking-widest">
                Zafer {gameState.winner === 'RED' ? 'Kırmızı' : 'Mavi'} ajanların oldu.
              </p>
              <button 
                onClick={restartGame}
                className="w-full py-5 bg-white text-black rounded-2xl font-black text-lg hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center justify-center gap-3 uppercase tracking-widest shadow-xl"
              >
                <RotateCcw size={22} />
                Yeniden Başlat
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
