/**
 * ROBLOX CLONE - SERVIDOR
 * Backend con Express, Socket.IO y MongoDB
 */

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*", methods: ["GET", "POST"] }
});

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, '../client')));

// JWT Secret
const JWT_SECRET = 'roblox-clone-secret-key-2024';

// ========================================
// BASE DE DATOS (MongoDB)
// ========================================

// Conectar a MongoDB (localhost por defecto)
mongoose.connect('mongodb://localhost:27017/roblox-clone', {
  useNewUrlParser: true,
  useUnifiedTopology: true
}).then(() => console.log('📦 MongoDB conectado'))
  .catch(err => console.log('⚠️ MongoDB no disponible, usando memoria:', err.message));

// Esquemas
const UserSchema = new mongoose.Schema({
  username: { type: String, unique: true, required: true },
  email: { type: String, unique: true, required: true },
  password: { type: String, required: true },
  avatar: { type: String, default: '🧑' },
  coins: { type: Number, default: 100 },
  createdAt: { type: Date, default: Date.now },
  friends: [{ type: String }],
  gamesPlayed: [{ type: String }],
  gamesCreated: [{ type: String }]
});

const GameSchema = new mongoose.Schema({
  id: { type: String, unique: true, required: true },
  name: { type: String, required: true },
  description: { type: String, default: '' },
  creator: { type: String, required: true },
  thumbnail: { type: String, default: '🎮' },
  category: { type: String, default: 'adventure' },
  maxPlayers: { type: Number, default: 20 },
  data: { type: Object, default: {} }, // Mapa, objetos, scripts
  plays: { type: Number, default: 0 },
  likes: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
  isPublic: { type: Boolean, default: true }
});

const User = mongoose.model('User', UserSchema);
const Game = mongoose.model('Game', GameSchema);

// Fallback en memoria si MongoDB no está disponible
const memoryDB = {
  users: new Map(),
  games: new Map(),
  rooms: new Map()
};

// ========================================
// API REST
// ========================================

// Registro
app.post('/api/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;
    
    // Validar
    if (!username || !email || !password) {
      return res.status(400).json({ error: 'Todos los campos son requeridos' });
    }

    if (username.length < 3) {
      return res.status(400).json({ error: 'El nombre debe tener al menos 3 caracteres' });
    }

    // Crear usuario
    if (mongoose.connection.readyState === 1) {
      // MongoDB disponible
      const existingUser = await User.findOne({ $or: [{ username }, { email }] });
      if (existingUser) {
        return res.status(400).json({ error: 'Usuario o email ya existe' });
      }

      const hashedPassword = await bcrypt.hash(password, 10);
      const user = new User({ username, email, password: hashedPassword });
      await user.save();

      const token = jwt.sign({ userId: user._id, username }, JWT_SECRET);
      res.json({ token, user: { username, email, avatar: user.avatar, coins: user.coins } });
    } else {
      // Fallback memoria
      if (memoryDB.users.has(username)) {
        return res.status(400).json({ error: 'Usuario ya existe' });
      }

      const hashedPassword = await bcrypt.hash(password, 10);
      memoryDB.users.set(username, {
        username, email, password: hashedPassword,
        avatar: '🧑', coins: 100, friends: [], gamesPlayed: [], gamesCreated: []
      });

      const token = jwt.sign({ username }, JWT_SECRET);
      res.json({ token, user: { username, email, avatar: '🧑', coins: 100 } });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Login
app.post('/api/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (mongoose.connection.readyState === 1) {
      const user = await User.findOne({ username });
      if (!user) return res.status(401).json({ error: 'Usuario no encontrado' });

      const valid = await bcrypt.compare(password, user.password);
      if (!valid) return res.status(401).json({ error: 'Contraseña incorrecta' });

      const token = jwt.sign({ userId: user._id, username }, JWT_SECRET);
      res.json({ token, user: { username, email: user.email, avatar: user.avatar, coins: user.coins } });
    } else {
      const user = memoryDB.users.get(username);
      if (!user) return res.status(401).json({ error: 'Usuario no encontrado' });

      const valid = await bcrypt.compare(password, user.password);
      if (!valid) return res.status(401).json({ error: 'Contraseña incorrecta' });

      const token = jwt.sign({ username }, JWT_SECRET);
      res.json({ token, user: { username, email: user.email, avatar: user.avatar, coins: user.coins } });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Obtener juegos
app.get('/api/games', async (req, res) => {
  try {
    if (mongoose.connection.readyState === 1) {
      const games = await Game.find({ isPublic: true }).sort({ plays: -1 }).limit(50);
      res.json(games);
    } else {
      const games = Array.from(memoryDB.games.values()).filter(g => g.isPublic);
      res.json(games);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Obtener juego específico
app.get('/api/games/:id', async (req, res) => {
  try {
    if (mongoose.connection.readyState === 1) {
      const game = await Game.findOne({ id: req.params.id });
      if (!game) return res.status(404).json({ error: 'Juego no encontrado' });
      res.json(game);
    } else {
      const game = memoryDB.games.get(req.params.id);
      if (!game) return res.status(404).json({ error: 'Juego no encontrado' });
      res.json(game);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Crear juego
app.post('/api/games', async (req, res) => {
  try {
    const { name, description, category, thumbnail, creator, data } = req.body;
    const id = uuidv4().substring(0, 8).toUpperCase();

    if (mongoose.connection.readyState === 1) {
      const game = new Game({ id, name, description, category, thumbnail, creator, data });
      await game.save();

      await User.updateOne({ username: creator }, { $push: { gamesCreated: id } });
      res.json(game);
    } else {
      const game = { id, name, description: description || '', category: category || 'adventure', thumbnail: thumbnail || '🎮', creator, data: data || {}, plays: 0, likes: 0, isPublic: true, createdAt: new Date() };
      memoryDB.games.set(id, game);

      const user = memoryDB.users.get(creator);
      if (user) user.gamesCreated.push(id);

      res.json(game);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Actualizar juego (guardar mapa)
app.put('/api/games/:id', async (req, res) => {
  try {
    const { data, name, description, isPublic } = req.body;

    if (mongoose.connection.readyState === 1) {
      const game = await Game.findOneAndUpdate(
        { id: req.params.id },
        { $set: { data, name, description, isPublic } },
        { new: true }
      );
      res.json(game);
    } else {
      const game = memoryDB.games.get(req.params.id);
      if (!game) return res.status(404).json({ error: 'Juego no encontrado' });

      Object.assign(game, { data, name, description, isPublic });
      res.json(game);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Incrementar jugadas
app.post('/api/games/:id/play', async (req, res) => {
  try {
    if (mongoose.connection.readyState === 1) {
      await Game.updateOne({ id: req.params.id }, { $inc: { plays: 1 } });
    } else {
      const game = memoryDB.games.get(req.params.id);
      if (game) game.plays++;
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ========================================
// WEBSOCKET - MULTIJUGADOR
// ========================================

const rooms = new Map(); // Sala -> { players: [], host: string }
const playerSockets = new Map(); // socketId -> { username, roomId, position, avatar }

io.on('connection', (socket) => {
  console.log('👤 Usuario conectado:', socket.id);

  // Unirse a una sala de juego
  socket.on('joinRoom', ({ roomId, username, avatar }) => {
    socket.join(roomId);
    
    // Crear sala si no existe
    if (!rooms.has(roomId)) {
      rooms.set(roomId, { players: [], host: username, objects: [] });
    }

    const room = rooms.get(roomId);
    
    // Agregar jugador
    const player = {
      id: socket.id,
      username,
      avatar: avatar || '🧑',
      position: { x: 0, y: 1, z: 0 },
      rotation: 0,
      isHost: room.players.length === 0
    };

    room.players.push(player);
    playerSockets.set(socket.id, { username, roomId, ...player });

    // Notificar a todos en la sala
    io.to(roomId).emit('playerJoined', player);
    io.to(roomId).emit('roomUpdate', room);

    // Enviar lista de jugadores actual
    socket.emit('playersList', room.players);

    console.log(`🎮 ${username} se unió a la sala ${roomId}`);
  });

  // Movimiento de jugador
  socket.on('playerMove', (data) => {
    const playerInfo = playerSockets.get(socket.id);
    if (!playerInfo) return;

    const room = rooms.get(playerInfo.roomId);
    if (!room) return;

    // Actualizar posición del jugador
    const player = room.players.find(p => p.id === socket.id);
    if (player) {
      player.position = data.position;
      player.rotation = data.rotation;
    }

    // Reenviar a todos los demás en la sala
    socket.to(playerInfo.roomId).emit('playerMoved', {
      id: socket.id,
      position: data.position,
      rotation: data.rotation
    });
  });

  // Chat en juego
  socket.on('chatMessage', ({ roomId, message }) => {
    const playerInfo = playerSockets.get(socket.id);
    if (!playerInfo) return;

    io.to(roomId).emit('chatMessage', {
      username: playerInfo.username,
      avatar: playerInfo.avatar,
      message,
      timestamp: Date.now()
    });
  });

  // Crear objeto en el mundo (editor)
  socket.on('createObject', ({ roomId, object }) => {
    const room = rooms.get(roomId);
    if (!room) return;

    room.objects.push(object);
    io.to(roomId).emit('objectCreated', object);
  });

  // Actualizar objeto (editor)
  socket.on('updateObject', ({ roomId, objectId, updates }) => {
    const room = rooms.get(roomId);
    if (!room) return;

    const obj = room.objects.find(o => o.id === objectId);
    if (obj) {
      Object.assign(obj, updates);
      io.to(roomId).emit('objectUpdated', { objectId, updates });
    }
  });

  // Eliminar objeto (editor)
  socket.on('deleteObject', ({ roomId, objectId }) => {
    const room = rooms.get(roomId);
    if (!room) return;

    room.objects = room.objects.filter(o => o.id !== objectId);
    io.to(roomId).emit('objectDeleted', objectId);
  });

  // Salir de sala
  socket.on('leaveRoom', () => {
    const playerInfo = playerSockets.get(socket.id);
    if (!playerInfo) return;

    const room = rooms.get(playerInfo.roomId);
    if (room) {
      room.players = room.players.filter(p => p.id !== socket.id);
      io.to(playerInfo.roomId).emit('playerLeft', socket.id);
      io.to(playerInfo.roomId).emit('roomUpdate', room);

      // Si la sala queda vacía, eliminarla
      if (room.players.length === 0) {
        rooms.delete(playerInfo.roomId);
      }
    }

    socket.leave(playerInfo.roomId);
    playerSockets.delete(socket.id);
    console.log(`👋 ${playerInfo.username} salió de la sala`);
  });

  // Desconexión
  socket.on('disconnect', () => {
    const playerInfo = playerSockets.get(socket.id);
    if (playerInfo) {
      const room = rooms.get(playerInfo.roomId);
      if (room) {
        room.players = room.players.filter(p => p.id !== socket.id);
        io.to(playerInfo.roomId).emit('playerLeft', socket.id);

        if (room.players.length === 0) {
          rooms.delete(playerInfo.roomId);
        }
      }
      playerSockets.delete(socket.id);
      console.log(`👋 ${playerInfo.username} desconectado`);
    }
  });
});

// ========================================
// INICIAR SERVIDOR
// ========================================

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════════════╗
║       🎮 ROBLOX CLONE - SERVIDOR             ║
╠══════════════════════════════════════════════╣
║  API:     http://localhost:${PORT}/api        ║
║  Cliente: http://localhost:3000              ║
║  Socket:  :${PORT} (WebSocket)               ║
╚══════════════════════════════════════════════╝
  `);
});

module.exports = { app, server, io };