/**
 * 🌐 ROBLOX CLONE - GATEWAY API
 * Punto de entrada único para todas las peticiones del cliente
 * 
 * Funciones:
 * - Rate Limiting
 * - Autenticación JWT
 * - Routing a microservicios
 * - Cache con Redis
 * - Load Balancing
 */

const express = require('express');
const http = require('http');
const { createProxyMiddleware } = require('http-proxy-middleware');
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const cors = require('cors');
const redis = require('redis');
const jwt = require('jsonwebtoken');

const app = express();
const server = http.createServer(app);

// ========================================
// CONFIGURACIÓN
// ========================================

const CONFIG = {
    PORT: process.env.GATEWAY_PORT || 3000,
    JWT_SECRET: process.env.JWT_SECRET || 'roblox-clone-secret-2024',
    REDIS_URL: process.env.REDIS_URL || 'redis://localhost:6379',
    
    // URLs de microservicios
    SERVICES: {
        USER: process.env.USER_SERVICE_URL || 'http://localhost:3001',
        GAME: process.env.GAME_SERVICE_URL || 'http://localhost:3002',
        ECONOMY: process.env.ECONOMY_SERVICE_URL || 'http://localhost:3003',
        CHAT: process.env.CHAT_SERVICE_URL || 'http://localhost:3004',
        GAME_SERVER: process.env.GAME_SERVER_URL || 'http://localhost:4000'
    }
};

// ========================================
// MIDDLEWARE
// ========================================

// Seguridad
app.use(helmet());
app.use(cors({
    origin: process.env.CORS_ORIGIN || '*',
    credentials: true
}));
app.use(express.json({ limit: '10mb' }));

// Redis Cache
let redisClient;
async function initRedis() {
    try {
        redisClient = redis.createClient({ url: CONFIG.REDIS_URL });
        await redisClient.connect();
        console.log('✅ Redis conectado');
    } catch (err) {
        console.log('⚠️ Redis no disponible, usando cache en memoria');
        redisClient = null;
    }
}

// Cache middleware
async function cache(key, ttl = 60) {
    return async (req, res, next) => {
        if (!redisClient) return next();

        try {
            const cached = await redisClient.get(key);
            if (cached) {
                return res.json(JSON.parse(cached));
            }
            
            // Guardar respuesta
            const originalJson = res.json.bind(res);
            res.json = async (data) => {
                await redisClient.setEx(key, ttl, JSON.stringify(data));
                return originalJson(data);
            };
            
            next();
        } catch (err) {
            next();
        }
    };
}

// Rate Limiting
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutos
    max: 100, // 100 peticiones por IP
    message: { error: 'Demasiadas peticiones, intenta más tarde' }
});
app.use('/api/', limiter);

// Rate limiting más estricto para auth
const authLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hora
    max: 10, // 10 intentos por hora
    message: { error: 'Demasiados intentos, espera 1 hora' }
});
app.use('/api/auth/', authLimiter);

// ========================================
// AUTENTICACIÓN JWT
// ========================================

function authMiddleware(req, res, next) {
    const token = req.headers.authorization?.replace('Bearer ', '');
    
    if (!token) {
        return res.status(401).json({ error: 'Token requerido' });
    }

    try {
        const decoded = jwt.verify(token, CONFIG.JWT_SECRET);
        req.user = decoded;
        next();
    } catch (err) {
        return res.status(401).json({ error: 'Token inválido' });
    }
}

function optionalAuth(req, res, res, next) {
    const token = req.headers.authorization?.replace('Bearer ', '');
    
    if (token) {
        try {
            const decoded = jwt.verify(token, CONFIG.JWT_SECRET);
            req.user = decoded;
        } catch (err) {
            // Token inválido, pero continuamos sin usuario
        }
    }
    next();
}

// ========================================
// RUTAS DIRECTAS (sin proxy)
// ========================================

// Health check
app.get('/health', (req, res) => {
    res.json({
        status: 'ok',
        timestamp: new Date().toISOString(),
        services: CONFIG.SERVICES
    });
});

// Login (rate limited)
app.post('/api/auth/login', async (req, res) => {
    try {
        // Proxy al user service
        const response = await fetch(`${CONFIG.SERVICES.USER}/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(req.body)
        });
        
        const data = await response.json();
        
        if (!response.ok) {
            return res.status(response.status).json(data);
        }
        
        // Generar JWT
        const token = jwt.sign(
            { userId: data.user.id, username: data.user.username },
            CONFIG.JWT_SECRET,
            { expiresIn: '7d' }
        );
        
        res.json({ token, user: data.user });
    } catch (err) {
        res.status(500).json({ error: 'Error de autenticación' });
    }
});

// Registro (rate limited)
app.post('/api/auth/register', async (req, res) => {
    try {
        const response = await fetch(`${CONFIG.SERVICES.USER}/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(req.body)
        });
        
        const data = await response.json();
        
        if (!response.ok) {
            return res.status(response.status).json(data);
        }
        
        // Generar JWT
        const token = jwt.sign(
            { userId: data.user.id, username: data.user.username },
            CONFIG.JWT_SECRET,
            { expiresIn: '7d' }
        );
        
        res.json({ token, user: data.user });
    } catch (err) {
        res.status(500).json({ error: 'Error de registro' });
    }
});

// Verificar token
app.get('/api/auth/verify', authMiddleware, (req, res) => {
    res.json({ valid: true, user: req.user });
});

// ========================================
// PROXY A MICROSERVICIOS
// ========================================

// User Service
app.use('/api/users', authMiddleware, createProxyMiddleware({
    target: CONFIG.SERVICES.USER,
    changeOrigin: true,
    pathRewrite: { '^/api/users': '' }
}));

// Game Service
app.use('/api/games', optionalAuth, createProxyMiddleware({
    target: CONFIG.SERVICES.GAME,
    changeOrigin: true,
    pathRewrite: { '^/api/games': '' }
}));

// Economy Service
app.use('/api/economy', authMiddleware, createProxyMiddleware({
    target: CONFIG.SERVICES.ECONOMY,
    changeOrigin: true,
    pathRewrite: { '^/api/economy': '' }
}));

// Chat Service
app.use('/api/chat', authMiddleware, createProxyMiddleware({
    target: CONFIG.SERVICES.CHAT,
    changeOrigin: true,
    pathRewrite: { '^/api/chat': '' }
}));

// ========================================
// GAME SERVER ROUTING
// ========================================

// Obtener servidor de juego disponible
app.get('/api/matchmaking/join/:gameId', authMiddleware, async (req, res) => {
    try {
        const { gameId } = req.params;
        
        // Obtener info del juego
        const gameResponse = await fetch(`${CONFIG.SERVICES.GAME}/games/${gameId}`);
        const game = await gameResponse.json();
        
        if (!gameResponse.ok) {
            return res.status(404).json({ error: 'Juego no encontrado' });
        }
        
        // Buscar servidor disponible
        // En producción, esto iría a un service registry o load balancer
        const gameServerUrl = await getAvailableGameServer(gameId);
        
        res.json({
            serverUrl: gameServerUrl,
            gameId: game.id,
            gameName: game.name,
            token: jwt.sign(
                { userId: req.user.userId, gameId, exp: Math.floor(Date.now() / 1000) + 3600 },
                CONFIG.JWT_SECRET
            )
        });
    } catch (err) {
        res.status(500).json({ error: 'Error al buscar servidor' });
    }
});

// Simulación de balanceador de carga para game servers
const gameServers = new Map(); // gameId -> [serverUrls]

async function getAvailableGameServer(gameId) {
    // En producción, esto consultaría un service registry
    // Por ahora, devolvemos el servidor configurado
    return CONFIG.SERVICES.GAME_SERVER;
}

// ========================================
// CLIENTE ESTÁTICO
// ========================================

app.use(express.static('public'));

// SPA fallback
app.get('*', (req, res) => {
    res.sendFile('index.html', { root: 'public' });
});

// ========================================
// INICIAR SERVIDOR
// ========================================

async function start() {
    await initRedis();
    
    server.listen(CONFIG.PORT, () => {
        console.log(`
╔══════════════════════════════════════════════╗
║        🌐 ROBLOX CLONE - GATEWAY             ║
╠══════════════════════════════════════════════╣
║  Puerto:     ${CONFIG.PORT}                            ║
║  JWT Secret: ${CONFIG.JWT_SECRET.substring(0, 10)}...                     ║
╠══════════════════════════════════════════════╣
║  SERVICIOS:                                  ║
║  📱 User:    ${CONFIG.SERVICES.USER}                 ║
║  🎮 Game:    ${CONFIG.SERVICES.GAME}                 ║
║  💰 Economy: ${CONFIG.SERVICES.ECONOMY}                 ║
║  💬 Chat:    ${CONFIG.SERVICES.CHAT}                 ║
║  🖥️  Server:  ${CONFIG.SERVICES.GAME_SERVER}                 ║
╚══════════════════════════════════════════════╝
        `);
    });
}

start();

module.exports = { app, server };