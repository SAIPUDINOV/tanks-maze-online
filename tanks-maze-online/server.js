const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

const PORT = process.env.PORT || 3000;

// Статические файлы
app.use(express.static(path.join(__dirname, 'public')));

// API для проверки
app.get('/api/status', (req, res) => {
  res.json({ 
    status: 'online',
    game: 'Танки в Лабиринте',
    version: '1.0.0',
    players: Array.from(players).length
  });
});

// Игровая логика
const players = new Map();
const games = new Map();

io.on('connection', (socket) => {
  console.log('Игрок подключился:', socket.id);
  
  socket.on('create-game', (playerName) => {
    const gameId = generateGameId();
    const player = {
      id: socket.id,
      name: playerName || 'Игрок 1',
      color: getPlayerColor(0),
      gameId,
      isHost: true
    };
    
    const game = {
      id: gameId,
      players: [player],
      status: 'waiting',
      maze: generateMaze(15, 15)
    };
    
    players.set(socket.id, player);
    games.set(gameId, game);
    socket.join(gameId);
    
    socket.emit('game-created', {
      gameId,
      player,
      inviteUrl: `https://ваш-домен.render.com?join=${gameId}`
    });
    
    console.log(`Игра создана: ${gameId}`);
  });
  
  socket.on('join-game', ({ gameId, playerName }) => {
    const game = games.get(gameId);
    if (!game) {
      socket.emit('error', 'Игра не найдена');
      return;
    }
    
    if (game.players.length >= 4) {
      socket.emit('error', 'Игра заполнена');
      return;
    }
    
    const player = {
      id: socket.id,
      name: playerName || `Игрок ${game.players.length + 1}`,
      color: getPlayerColor(game.players.length),
      gameId,
      isHost: false
    };
    
    players.set(socket.id, player);
    game.players.push(player);
    socket.join(gameId);
    
    socket.emit('game-joined', { player, game });
    io.to(gameId).emit('player-joined', player);
    
    // Автозапуск при 2+ игроках
    if (game.players.length >= 2 && game.status === 'waiting') {
      game.status = 'playing';
      io.to(gameId).emit('game-started', game);
    }
  });
  
  socket.on('player-move', (data) => {
    const player = players.get(socket.id);
    if (player) {
      socket.to(player.gameId).emit('player-moved', {
        playerId: socket.id,
        ...data
      });
    }
  });
  
  socket.on('disconnect', () => {
    const player = players.get(socket.id);
    if (player) {
      const game = games.get(player.gameId);
      if (game) {
        game.players = game.players.filter(p => p.id !== socket.id);
        io.to(player.gameId).emit('player-left', socket.id);
        
        if (game.players.length === 0) {
          games.delete(player.gameId);
        }
      }
      players.delete(socket.id);
    }
  });
});

// Вспомогательные функции
function generateGameId() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

function getPlayerColor(index) {
  const colors = ['#FF5252', '#2196F3', '#4CAF50', '#FFC107'];
  return colors[index % colors.length];
}

function generateMaze(width, height) {
  const maze = [];
  for (let y = 0; y < height; y++) {
    maze[y] = [];
    for (let x = 0; x < width; x++) {
      maze[y][x] = {
        wall: x === 0 || y === 0 || x === width - 1 || y === height - 1 || Math.random() > 0.7,
        breakable: Math.random() > 0.5
      };
    }
  }
  return maze;
}

server.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════════════╗
║        ТАНКИ В ЛАБИРИНТЕ - ONLINE           ║
║          Сервер запущен на порту ${PORT}        ║
╚══════════════════════════════════════════════╝

🌐 Сервер готов к подключениям!
📱 Откройте в браузере: https://ваш-проект.onrender.com
`);
});