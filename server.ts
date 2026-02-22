import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Import word list for game generation
const WORD_LIST = [
  "ELMA", "ARMUT", "KİTAP", "KALEM", "MASA", "SANDALYE", "BİLGİSAYAR", "TELEFON", "ARABA", "UÇAK",
  "GEMİ", "TREN", "EV", "OKUL", "HASTANE", "DOKTOR", "ÖĞRETMEN", "MÜHENDİS", "AVUKAT", "POLİS",
  "ASKER", "DENİZ", "GÖL", "NEHİR", "DAĞ", "ORMAN", "AĞAÇ", "ÇİÇEK", "GÜNEŞ", "AY",
  "YILDIZ", "BULUT", "YAĞMUR", "KAR", "RÜZGAR", "FIRTINA", "ŞİMŞEK", "TOPRAK", "TAŞ", "KUM",
  "ALTIN", "GÜMÜŞ", "DEMİR", "BAKIR", "ÇELİK", "PLASTİK", "CAM", "KAĞIT", "KUMAŞ", "DERİ",
  "EKMEK", "SU", "SÜT", "PEYNİR", "ZEYTİN", "YUMURTA", "ET", "BALIK", "TAVUK", "SEBZE",
  "MEYVE", "ŞEKER", "TUZ", "BİBER", "YAĞ", "BAL", "REÇEL", "ÇAY", "KAHVE", "MEYVE SUYU",
  "CEKET", "PANTOLON", "GÖMLEK", "ELBİSE", "ETEK", "AYAKKABI", "ÇORAP", "ŞAPKA", "ELDİVEN", "ATKI",
  "SAAT", "GÖZLÜK", "CÜZDAN", "ÇANTA", "ANAHTAR", "KAPI", "PENCERE", "DUVAR", "TAVAN", "TABAN",
  "MUTFAK", "BANYO", "SALON", "YATAK ODASI", "BAHÇE", "BALKON", "GARAJ", "ÇATI", "MERDİVEN", "ASANSÖR",
  "KEDİ", "KÖPEK", "KUŞ", "AT", "İNEK", "KOYUN", "KEÇİ", "TAVŞAN", "ASLAN", "KAPLAN",
  "FİL", "ZÜRAFA", "MAYMUN", "YILAN", "BALİNA", "YUNUS", "KÖPEKBALIĞI", "KARTAL", "BAYKUŞ", "PAPAĞAN",
  "TÜRKİYE", "İSTANBUL", "ANKARA", "İZMİR", "BURSA", "ANTALYA", "ADANA", "KONYA", "GAZİANTEP", "ŞANLIURFA",
  "AVRUPA", "ASYA", "AFRİKA", "AMERİKA", "AVUSTRALYA", "DÜNYA", "MARS", "JÜPİTER", "SATÜRN", "VENÜS",
  "FUTBOL", "BASKETBOL", "VOLEYBOL", "TENİS", "YÜZME", "KOŞU", "BİSİKLET", "SATRANÇ", "TAVLA", "OKEY",
  "PİYANO", "GİTAR", "KEMAN", "DAVUL", "FLÜT", "ŞARKI", "MÜZİK", "DANS", "TİYATRO", "SİNEMA",
  "RESİM", "HEYKEL", "MİMARİ", "EDEBİYAT", "TARİH", "COĞRAFYA", "MATEMATİK", "FİZİK", "KİMYA", "BİYOLOJİ",
  "SABAH", "ÖĞLE", "AKŞAM", "GECE", "DÜN", "BUGÜN", "YARIN", "HAFTA", "AY", "YIL",
  "KIRMIZI", "MAVİ", "YEŞİL", "SARI", "TURUNCU", "MOR", "PEMBE", "SİYAH", "BEYAZ", "GRİ"
];

type Team = 'RED' | 'BLUE';
type CardColor = 'RED' | 'BLUE' | 'NEUTRAL' | 'ASSASSIN';

interface Card {
  id: number;
  word: string;
  color: CardColor;
  isRevealed: boolean;
  votes: string[]; // Array of player IDs who voted for this card
  logoUrl?: string; // Custom logo to show when revealed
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
  timer: number; // Seconds remaining in current turn
  roundStartTime: number; // Timestamp when turn started
  neutralLogoUrl: string; // For neutral cards
  teamLogos: {
    RED?: string;
    BLUE?: string;
  };
}

const rooms: Record<string, GameState> = {};

function createNewGame(creatorId: string, existingPlayers: Record<string, Player> = {}): GameState {
  const shuffledWords = [...WORD_LIST].sort(() => Math.random() - 0.5).slice(0, 25);
  const startingTeam: Team = Math.random() > 0.5 ? 'RED' : 'BLUE';
  
  const colors: CardColor[] = [
    ...Array(startingTeam === 'RED' ? 9 : 8).fill('RED'),
    ...Array(startingTeam === 'BLUE' ? 9 : 8).fill('BLUE'),
    ...Array(7).fill('NEUTRAL'),
    'ASSASSIN'
  ].sort(() => Math.random() - 0.5);

  const newCards: Card[] = shuffledWords.map((word, index) => ({
    id: index,
    word,
    color: colors[index],
    isRevealed: false,
    votes: []
  }));

  return {
    cards: newCards,
    currentTurn: startingTeam,
    startingTeam,
    isGameOver: false,
    winner: null,
    redScore: startingTeam === 'RED' ? 9 : 8,
    blueScore: startingTeam === 'BLUE' ? 9 : 8,
    clue: '',
    clueCount: 0,
    guessesRemaining: 0,
    players: existingPlayers,
    roomType: 'TEMPORARY',
    creatorId,
    gameStarted: false,
    timer: 180,
    roundStartTime: Date.now(),
    neutralLogoUrl: `https://picsum.photos/seed/${creatorId.slice(0, 6)}/200`,
    teamLogos: {}
  };
}

async function startServer() {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"]
    }
  });

  const PORT = 3000;

  // Timer logic
  setInterval(() => {
    for (const roomId in rooms) {
      const game = rooms[roomId];
      if (game.gameStarted && !game.isGameOver) {
        const elapsed = Math.floor((Date.now() - game.roundStartTime) / 1000);
        const remaining = Math.max(0, 180 - elapsed);
        
        if (remaining !== game.timer) {
          game.timer = remaining;
          if (remaining === 0) {
            // Turn timeout
            game.currentTurn = game.currentTurn === 'RED' ? 'BLUE' : 'RED';
            game.clue = '';
            game.clueCount = 0;
            game.guessesRemaining = 0;
            game.roundStartTime = Date.now();
            game.timer = 180;
          }
          io.to(roomId).emit("game-updated", game);
        }
      }
    }
  }, 1000);

  io.on("connection", (socket) => {
    console.log("User connected:", socket.id);

    socket.on("create-room", ({ name, roomType }: { name: string, roomType?: 'TEMPORARY' | 'PERSISTENT' }) => {
      const roomId = Math.random().toString(36).substring(2, 8).toUpperCase();
      const players: Record<string, Player> = {
        [socket.id]: { id: socket.id, name, team: null, role: null }
      };
      rooms[roomId] = createNewGame(socket.id, players);
      rooms[roomId].roomType = roomType || 'TEMPORARY';
      socket.join(roomId);
      socket.emit("room-created", { roomId, gameState: rooms[roomId] });
    });

    socket.on("join-room", ({ roomId, name }: { roomId: string, name: string }) => {
      roomId = roomId.toUpperCase();
      if (rooms[roomId]) {
        rooms[roomId].players[socket.id] = { id: socket.id, name, team: null, role: null };
        socket.join(roomId);
        io.to(roomId).emit("room-joined", { roomId, gameState: rooms[roomId] });
      } else {
        socket.emit("error", "Oda bulunamadı.");
      }
    });

    socket.on("start-game", (roomId: string) => {
      const game = rooms[roomId];
      if (!game || game.gameStarted) return;
      if (game.creatorId !== socket.id) return;

      game.gameStarted = true;
      game.roundStartTime = Date.now();
      game.timer = 180;
      io.to(roomId).emit("game-updated", game);
    });

    socket.on("select-role", ({ roomId, team, role }: { roomId: string, team: Team, role: 'SPYMASTER' | 'GUESSER' }) => {
      const game = rooms[roomId];
      if (!game) return;

      // Check if spymaster already exists for this team
      if (role === 'SPYMASTER') {
        const existingSpymaster = Object.values(game.players).find(p => p.team === team && p.role === 'SPYMASTER');
        if (existingSpymaster && existingSpymaster.id !== socket.id) {
          socket.emit("error", "Bu takımın zaten bir Casus Başı var!");
          return;
        }
      }

      const player = game.players[socket.id];
      if (player) {
        player.team = team;
        player.role = role;
        io.to(roomId).emit("game-updated", game);
      }
    });

    socket.on("vote-card", ({ roomId, cardId }: { roomId: string, cardId: number }) => {
      const game = rooms[roomId];
      if (!game || game.isGameOver) return;

      const player = game.players[socket.id];
      if (!player || player.role !== 'GUESSER' || player.team !== game.currentTurn) return;

      const card = game.cards.find(c => c.id === cardId);
      if (!card || card.isRevealed) return;

      // Toggle vote
      const voteIndex = card.votes.indexOf(socket.id);
      if (voteIndex > -1) {
        card.votes.splice(voteIndex, 1);
      } else {
        // Clear other votes from this player first (optional, but usually you only vote for one)
        game.cards.forEach(c => {
          const idx = c.votes.indexOf(socket.id);
          if (idx > -1) c.votes.splice(idx, 1);
        });
        card.votes.push(socket.id);
      }

      io.to(roomId).emit("game-updated", game);
    });

    socket.on("update-team-logo", ({ roomId, team, logoUrl }: { roomId: string, team: Team, logoUrl: string }) => {
      const game = rooms[roomId];
      if (!game) return;

      // Only room creator can set logos
      if (game.creatorId !== socket.id) {
        socket.emit("error", "Sadece oda kurucusu logoları ayarlayabilir!");
        return;
      }

      game.teamLogos[team] = logoUrl;
      io.to(roomId).emit("game-updated", game);
    });

    socket.on("make-guess", ({ roomId, cardId }: { roomId: string, cardId: number }) => {
      const game = rooms[roomId];
      if (!game || game.isGameOver) return;

      const player = game.players[socket.id];
      if (!player || player.role !== 'GUESSER' || player.team !== game.currentTurn) {
        socket.emit("error", "Sadece sırası gelen takımın tahmincileri seçim yapabilir!");
        return;
      }

      if (!game.clue) {
        socket.emit("error", "Önce bir ipucu verilmesi gerekiyor!");
        return;
      }

      if (game.guessesRemaining <= 0 && game.clueCount !== "∞") {
        socket.emit("error", "Tahmin hakkınız bitti!");
        return;
      }

      const card = game.cards.find(c => c.id === cardId);
      if (!card || card.isRevealed) return;

      card.isRevealed = true;
      card.votes = []; // Clear votes after reveal

      // Assign logo based on the card's actual color, not the current team's turn
      if (card.color === 'RED') {
        card.logoUrl = game.teamLogos.RED;
      } else if (card.color === 'BLUE') {
        card.logoUrl = game.teamLogos.BLUE;
      } else if (card.color === 'NEUTRAL') {
        card.logoUrl = game.neutralLogoUrl;
      } else if (card.color === 'ASSASSIN') {
        card.logoUrl = 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/fd/8-ball_icon.svg/1200px-8-ball_icon.svg.png';
      }
      
      let turnShouldEnd = false;

      if (card.color === 'ASSASSIN') {
        game.isGameOver = true;
        game.winner = game.currentTurn === 'RED' ? 'BLUE' : 'RED';
      } else if (card.color === 'RED') {
        game.redScore--;
        if (game.currentTurn === 'BLUE') {
          turnShouldEnd = true;
        } else {
          if (game.clueCount !== "∞") game.guessesRemaining--;
        }
      } else if (card.color === 'BLUE') {
        game.blueScore--;
        if (game.currentTurn === 'RED') {
          turnShouldEnd = true;
        } else {
          if (game.clueCount !== "∞") game.guessesRemaining--;
        }
      } else {
        // NEUTRAL
        turnShouldEnd = true;
      }

      if (game.redScore === 0) {
        game.isGameOver = true;
        game.winner = 'RED';
      } else if (game.blueScore === 0) {
        game.isGameOver = true;
        game.winner = 'BLUE';
      }

      if (!game.isGameOver) {
        if (turnShouldEnd || (game.guessesRemaining === 0 && game.clueCount !== "∞")) {
          game.currentTurn = game.currentTurn === 'RED' ? 'BLUE' : 'RED';
          game.clue = '';
          game.clueCount = 0;
          game.guessesRemaining = 0;
          game.roundStartTime = Date.now(); // Reset timer on turn change
          game.timer = 180;
        }
      }

      io.to(roomId).emit("game-updated", game);
    });

    socket.on("submit-clue", ({ roomId, clue, count }: { roomId: string, clue: string, count: number | string }) => {
      const game = rooms[roomId];
      if (!game || game.isGameOver) return;

      const player = game.players[socket.id];
      if (!player || player.role !== 'SPYMASTER' || player.team !== game.currentTurn) {
        socket.emit("error", "Sadece sırası gelen takımın Casus Başı ipucu verebilir!");
        return;
      }

      game.clue = clue;
      game.clueCount = count;
      game.guessesRemaining = count === "∞" ? 99 : Number(count); // User requested no bonus guess
      game.roundStartTime = Date.now(); // Reset timer when clue submitted
      game.timer = 180;
      io.to(roomId).emit("game-updated", game);
    });

    socket.on("end-turn", (roomId: string) => {
      const game = rooms[roomId];
      if (!game || game.isGameOver) return;

      const player = game.players[socket.id];
      if (!player || player.team !== game.currentTurn) {
        socket.emit("error", "Sadece sırası gelen takım turu bitirebilir!");
        return;
      }

      game.currentTurn = game.currentTurn === 'RED' ? 'BLUE' : 'RED';
      game.clue = '';
      game.clueCount = 0;
      game.guessesRemaining = 0;
      game.roundStartTime = Date.now(); // Reset timer on manual end turn
      game.timer = 180;
      io.to(roomId).emit("game-updated", game);
    });

    socket.on("restart-game", (roomId: string) => {
      if (rooms[roomId]) {
        rooms[roomId] = createNewGame(rooms[roomId].creatorId, rooms[roomId].players);
        io.to(roomId).emit("game-updated", rooms[roomId]);
      }
    });

    socket.on("disconnect", () => {
      console.log("User disconnected:", socket.id);
      // Clean up players from rooms
      for (const roomId in rooms) {
        if (rooms[roomId].players[socket.id]) {
          delete rooms[roomId].players[socket.id];
          
          // Notify remaining players about the update
          const remainingPlayers = Object.keys(rooms[roomId].players).length;
          if (remainingPlayers > 0) {
            io.to(roomId).emit("game-updated", rooms[roomId]);
          }
          // Don't delete rooms - keep them alive for reconnection
          // This allows players to rejoin even if creator disconnects temporarily
        }
      }
    });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
