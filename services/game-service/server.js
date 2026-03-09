/**
 * 🎮 GAME SERVICE - Microservicio de Juegos
 * Gestiona juegos publicados, servidores y matchmaking
 */

const express = require('express');
const mongoose = require('mongoose');
const Redis = require('ioredis');
const { v4: uuidv4 } = require('uuid');

const app = express();
app.use(express.json());

// ========================================
// CONFIGURACIÓN
// ========================================

const CONFIG = {
    PORT: process.env.GAME_SERVICE_PORT || 3002,
    MONGODB_URI: process.env.MONGODB_URI || 'mongodb://localhost:27017/roblox-clone',
    REDIS_URL: process.env.REDIS_URL || 'redis://localhost:6379',
    MAX_GAME_SERVERS: 100
};

// ========================================
// DATABASE SCHEMAS
// ========================================

// Game Schema
const GameSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true },
    name: { type: String, required: true, maxlength: 100 },
    description: { type: String, maxlength: 2000, default: '' },
    creator: { type: String, required: true }, // userId
    
    // Media
    thumbnail: { type: String, default: '🎮' },
    images: [{ type: String }],
    videoUrl: { type: String },
    
    // Categorization
    category: { 
        type: String, 
        enum: ['adventure', 'horror', 'racing', 'obby', 'tycoon', 'fps', 'rpg', 'simulation', 'other'],
        default: 'other'
    },
    tags: [{ type: String, maxlength: 30 }],
    
    // Settings
    maxPlayers: { type: Number, default: 20, min: 1, max: 100 },
    isPublic: { type: Boolean, default: true },
    allowFriends: { type: Boolean, default: true },
    ageRating: { type: String, enum: ['all', '9+', '13+', '17+'], default: 'all' },
    
    // Game Data
    data: {
        objects: [{ type: mongoose.Schema.Types.Mixed }],
        scripts: [{ type: mongoose.Schema.Types.Mixed }],
        spawnPoints: [{ type: mongoose.Schema.Types.Mixed }],
        settings: mongoose.Schema.Types.Mixed
    },
    
    // Stats
    plays: { type: Number, default: 0 },
    likes: { type: Number, default: 0 },
    dislikes: { type: Number, default: 0 },
    favorites: { type: Number, default: 0 },
    
    // Active players
    activePlayers: { type: Number, default: 0 },
    
    // Servers
    servers: [{
        id: String,
        url: String,
        players: Number,
        maxPlayers: Number,
        startedAt: Date,
        status: { type: String, enum: ['starting', 'active', 'shutting-down'] }
    }],
    
    // Moderation
    isApproved: { type: Boolean, default: true },
    isBanned: { type: Boolean, default: false },
    banReason: { type: String },
    
    // Timestamps
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
    publishedAt: { type: Date },
    
    // Version
    version: { type: Number, default: 1 }
});

const Game = mongoose.model('Game', GameSchema);

// Play Session Schema
const PlaySessionSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true },
    gameId: { type: String, required: true },
    userId: { type: String, required: true },
    serverId: { type: String },
    
    startedAt: { type: Date, default: Date.now },
    endedAt: { type: Date },
    duration: { type: Number }, // seconds
    
    // Stats
    stats: {
        deaths: { type: Number, default: 0 },
        kills: { type: Number, default: 0 },
        score: { type: Number, default: 0 },
        coinsEarned: { type: Number, default: 0 }
    }
});

const PlaySession = mongoose.model('PlaySession', PlaySessionSchema);

// ========================================
// REDIS
// ========================================

let redis;

async function initRedis() {
    try {
        redis = new Redis(CONFIG.REDIS_URL);
        console.log('✅ Redis conectado (Game Service)');
    } catch (err) {
        console.log('⚠️ Redis no disponible');
    }
}

// Cache helpers
async function cacheGame(game) {
    if (redis) {
        await redis.setex(`game:${game.id}`, 300, JSON.stringify(game));
    }
}

async function getCachedGame(gameId) {
    if (!redis) return null;
    const cached = await redis.get(`game:${gameId}`);
    return cached ? JSON.parse(cached) : null;
}

async function invalidateGameCache(gameId) {
    if (redis) {
        await redis.del(`game:${gameId}`);
    }
}

// Active games tracking
async function trackActiveGame(gameId, playerCount) {
    if (redis) {
        await redis.zadd('active_games', playerCount, gameId);
        await redis.hset(`game:${gameId}:active`, 'players', playerCount);
    }
}

async function getActiveGames(limit = 10) {
    if (!redis) return [];
    return await redis.zrevrange('active_games', 0, limit - 1, 'WITHSCORES');
}

// ========================================
// MIDDLEWARE
// ========================================

function authMiddleware(req, res, next) {
    const token = req.headers.authorization?.replace('Bearer ', '');
    
    if (!token) {
        return res.status(401).json({ error: 'Token requerido' });
    }

    try {
        // Verify with JWT (or call user service)
        const jwt = require('jsonwebtoken');
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'roblox-clone-secret-2024');
        req.userId = decoded.userId;
        next();
    } catch (err) {
        res.status(401).json({ error: 'Token inválido' });
    }
}

function optionalAuth(req, res, next) {
    const token = req.headers.authorization?.replace('Bearer ', '');
    
    if (token) {
        try {
            const jwt = require('jsonwebtoken');
            const decoded = jwt.verify(token, process.env.JWT_SECRET || 'roblox-clone-secret-2024');
            req.userId = decoded.userId;
        } catch (err) {
            // Continue without user
        }
    }
    next();
}

// ========================================
// ROUTES
// ========================================

app.get('/health', (req, res) => {
    res.json({ service: 'game', status: 'ok', timestamp: new Date().toISOString() });
});

// ========================================
// GAMES CRUD
// ========================================

// Create game
app.post('/games', authMiddleware, async (req, res) => {
    try {
        const { name, description, category, maxPlayers, thumbnail, data } = req.body;

        if (!name) {
            return res.status(400).json({ error: 'Nombre es requerido' });
        }

        const game = new Game({
            id: uuidv4(),
            name,
            description: description || '',
            category: category || 'other',
            maxPlayers: maxPlayers || 20,
            thumbnail: thumbnail || '🎮',
            creator: req.userId,
            data: data || {},
            createdAt: new Date(),
            updatedAt: new Date()
        });

        await game.save();
        await cacheGame(game);

        res.status(201).json({ game });
    } catch (err) {
        console.error('Error creating game:', err);
        res.status(500).json({ error: 'Error al crear juego' });
    }
});

// Get game
app.get('/games/:id', optionalAuth, async (req, res) => {
    try {
        let game = await getCachedGame(req.params.id);
        
        if (!game) {
            game = await Game.findOne({ id: req.params.id });
            if (!game) {
                return res.status(404).json({ error: 'Juego no encontrado' });
            }
            await cacheGame(game);
        }

        res.json({ game });
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener juego' });
    }
});

// Update game
app.patch('/games/:id', authMiddleware, async (req, res) => {
    try {
        const game = await Game.findOne({ id: req.params.id });
        
        if (!game) {
            return res.status(404).json({ error: 'Juego no encontrado' });
        }

        if (game.creator !== req.userId) {
            return res.status(403).json({ error: 'No autorizado' });
        }

        const allowedUpdates = ['name', 'description', 'category', 'maxPlayers', 'thumbnail', 'data', 'isPublic', 'tags'];
        const updates = {};
        
        Object.keys(req.body).forEach(key => {
            if (allowedUpdates.includes(key)) {
                updates[key] = req.body[key];
            }
        });
        updates.updatedAt = new Date();

        const updatedGame = await Game.findOneAndUpdate(
            { id: req.params.id },
            { $set: updates },
            { new: true }
        );

        await invalidateGameCache(game.id);
        await cacheGame(updatedGame);

        res.json({ game: updatedGame });
    } catch (err) {
        res.status(500).json({ error: 'Error al actualizar juego' });
    }
});

// Delete game
app.delete('/games/:id', authMiddleware, async (req, res) => {
    try {
        const game = await Game.findOne({ id: req.params.id });
        
        if (!game) {
            return res.status(404).json({ error: 'Juego no encontrado' });
        }

        if (game.creator !== req.userId) {
            return res.status(403).json({ error: 'No autorizado' });
        }

        await Game.deleteOne({ id: req.params.id });
        await invalidateGameCache(game.id);

        res.json({ message: 'Juego eliminado' });
    } catch (err) {
        res.status(500).json({ error: 'Error al eliminar juego' });
    }
});

// ========================================
// LIST GAMES
// ========================================

// Search games
app.get('/games', optionalAuth, async (req, res) => {
    try {
        const { 
            query, 
            category, 
            sort = 'plays', 
            limit = 20, 
            offset = 0 
        } = req.query;

        const filter = { isApproved: true, isBanned: false, isPublic: true };
        
        if (query) {
            filter.$or = [
                { name: { $regex: query, $options: 'i' } },
                { description: { $regex: query, $options: 'i' } }
            ];
        }
        
        if (category) {
            filter.category = category;
        }

        let sortOption = {};
        switch (sort) {
            case 'plays':
                sortOption = { plays: -1 };
                break;
            case 'likes':
                sortOption = { likes: -1 };
                break;
            case 'newest':
                sortOption = { createdAt: -1 };
                break;
            case 'active':
                sortOption = { activePlayers: -1 };
                break;
            default:
                sortOption = { plays: -1 };
        }

        const games = await Game.find(filter)
            .sort(sortOption)
            .limit(parseInt(limit))
            .skip(parseInt(offset));

        const total = await Game.countDocuments(filter);

        res.json({ games, total, limit: parseInt(limit), offset: parseInt(offset) });
    } catch (err) {
        console.error('Error listing games:', err);
        res.status(500).json({ error: 'Error al obtener juegos' });
    }
});

// Get popular games
app.get('/games/popular', async (req, res) => {
    try {
        const games = await Game.find({ isApproved: true, isBanned: false, isPublic: true })
            .sort({ activePlayers: -1, plays: -1 })
            .limit(10);

        res.json({ games });
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener juegos populares' });
    }
});

// Get games by user
app.get('/users/:userId/games', async (req, res) => {
    try {
        const games = await Game.find({
            creator: req.params.userId,
            isBanned: false
        }).sort({ createdAt: -1 });

        res.json({ games });
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener juegos del usuario' });
    }
});

// ========================================
// LIKES / FAVORITES
// ========================================

// Like game
app.post('/games/:id/like', authMiddleware, async (req, res) => {
    try {
        const game = await Game.findOne({ id: req.params.id });
        if (!game) {
            return res.status(404).json({ error: 'Juego no encontrado' });
        }

        await Game.updateOne({ id: req.params.id }, { $inc: { likes: 1 } });
        await invalidateGameCache(game.id);

        res.json({ likes: game.likes + 1 });
    } catch (err) {
        res.status(500).json({ error: 'Error al dar like' });
    }
});

// Dislike game
app.post('/games/:id/dislike', authMiddleware, async (req, res) => {
    try {
        const game = await Game.findOne({ id: req.params.id });
        if (!game) {
            return res.status(404).json({ error: 'Juego no encontrado' });
        }

        await Game.updateOne({ id: req.params.id }, { $inc: { dislikes: 1 } });

        res.json({ dislikes: game.dislikes + 1 });
    } catch (err) {
        res.status(500).json({ error: 'Error al dar dislike' });
    }
});

// Favorite game
app.post('/games/:id/favorite', authMiddleware, async (req, res) => {
    try {
        const game = await Game.findOne({ id: req.params.id });
        if (!game) {
            return res.status(404).json({ error: 'Juego no encontrado' });
        }

        await Game.updateOne({ id: req.params.id }, { $inc: { favorites: 1 } });

        res.json({ favorites: game.favorites + 1 });
    } catch (err) {
        res.status(500).json({ error: 'Error al añadir a favoritos' });
    }
});

// ========================================
// SERVERS & MATCHMAKING
// ========================================

// Get available servers
app.get('/games/:id/servers', async (req, res) => {
    try {
        const game = await Game.findOne({ id: req.params.id });
        if (!game) {
            return res.status(404).json({ error: 'Juego no encontrado' });
        }

        // Filter active servers with space
        const availableServers = game.servers.filter(s => 
            s.status === 'active' && s.players < s.maxPlayers
        );

        res.json({ servers: availableServers });
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener servidores' });
    }
});

// Join game server (matchmaking)
app.post('/games/:id/join', authMiddleware, async (req, res) => {
    try {
        const game = await Game.findOne({ id: req.params.id });
        if (!game) {
            return res.status(404).json({ error: 'Juego no encontrado' });
        }

        if (game.isBanned) {
            return res.status(403).json({ error: 'Este juego no está disponible' });
        }

        // Find available server
        let server = game.servers.find(s => 
            s.status === 'active' && s.players < s.maxPlayers
        );

        // Create new server if none available
        if (!server) {
            server = {
                id: uuidv4(),
                url: `ws://localhost:4000?game=${game.id}&server=${uuidv4()}`,
                players: 0,
                maxPlayers: game.maxPlayers,
                startedAt: new Date(),
                status: 'starting'
            };
            game.servers.push(server);
            await game.save();
        }

        // Create play session
        const session = new PlaySession({
            id: uuidv4(),
            gameId: game.id,
            userId: req.userId,
            serverId: server.id
        });
        await session.save();

        // Update stats
        await Game.updateOne(
            { id: game.id, 'servers.id': server.id },
            { 
                $inc: { 
                    plays: 1, 
                    activePlayers: 1,
                    'servers.$.players': 1 
                } 
            }
        );

        res.json({
            session: session.id,
            serverUrl: server.url,
            gameData: {
                id: game.id,
                name: game.name,
                maxPlayers: game.maxPlayers,
                data: game.data
            }
        });
    } catch (err) {
        console.error('Error joining game:', err);
        res.status(500).json({ error: 'Error al unirse al juego' });
    }
});

// Leave game server
app.post('/games/:id/leave', authMiddleware, async (req, res) => {
    try {
        const { sessionId } = req.body;
        
        const session = await PlaySession.findOne({ id: sessionId });
        if (!session || session.userId !== req.userId) {
            return res.status(404).json({ error: 'Sesión no encontrada' });
        }

        // End session
        const duration = Math.floor((Date.now() - session.startedAt.getTime()) / 1000);
        session.endedAt = new Date();
        session.duration = duration;
        await session.save();

        // Update game stats
        await Game.updateOne(
            { id: req.params.id },
            { $inc: { activePlayers: -1 } }
        );

        res.json({ duration });
    } catch (err) {
        res.status(500).json({ error: 'Error al salir del juego' });
    }
});

// Server heartbeat (game server -> this service)
app.post('/servers/:serverId/heartbeat', async (req, res) => {
    try {
        const { playerCount } = req.body;
        
        // Update server status
        const game = await Game.findOne({ 'servers.id': req.params.serverId });
        if (!game) {
            return res.status(404).json({ error: 'Servidor no encontrado' });
        }

        const server = game.servers.find(s => s.id === req.params.serverId);
        if (server) {
            server.players = playerCount;
            await game.save();
        }

        // Track in Redis
        await trackActiveGame(game.id, playerCount);

        res.json({ status: 'ok' });
    } catch (err) {
        res.status(500).json({ error: 'Error en heartbeat' });
    }
});

// ========================================
// STATS
// ========================================

// Game stats
app.get('/games/:id/stats', async (req, res) => {
    try {
        const game = await Game.findOne({ id: req.params.id });
        if (!game) {
            return res.status(404).json({ error: 'Juego no encontrado' });
        }

        const totalSessions = await PlaySession.countDocuments({ gameId: game.id });
        const avgDuration = await PlaySession.aggregate([
            { $match: { gameId: game.id, duration: { $exists: true } } },
            { $group: { _id: null, avg: { $avg: '$duration' } } }
        ]);

        res.json({
            plays: game.plays,
            activePlayers: game.activePlayers,
            likes: game.likes,
            dislikes: game.dislikes,
            favorites: game.favorites,
            totalSessions,
            avgDuration: avgDuration[0]?.avg || 0
        });
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener estadísticas' });
    }
});

// ========================================
// START SERVER
// ========================================

async function start() {
    try {
        await mongoose.connect(CONFIG.MONGODB_URI);
        console.log('✅ MongoDB conectado (Game Service)');

        await initRedis();

        app.listen(CONFIG.PORT, () => {
            console.log(`
╔══════════════════════════════════════════════╗
║      🎮 GAME SERVICE - Microservicio         ║
╠══════════════════════════════════════════════╣
║  Puerto: ${CONFIG.PORT}                               ║
║  MongoDB: ${CONFIG.MONGODB_URI.substring(0, 25)}...       ║
╚══════════════════════════════════════════════╝
            `);
        });
    } catch (err) {
        console.error('Error starting Game Service:', err);
        process.exit(1);
    }
}

start();

module.exports = app;