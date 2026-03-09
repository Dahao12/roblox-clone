/**
 * 👤 USER SERVICE - Microservicio de Usuarios
 * Gestiona cuentas, perfiles y autenticación
 */

const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const mongoose = require('mongoose');
const Redis = require('ioredis');

const app = express();
app.use(express.json());

// ========================================
// CONFIGURACIÓN
// ========================================

const CONFIG = {
    PORT: process.env.USER_SERVICE_PORT || 3001,
    JWT_SECRET: process.env.JWT_SECRET || 'roblox-clone-secret-2024',
    JWT_EXPIRES: '7d',
    SALT_ROUNDS: 12,
    MONGODB_URI: process.env.MONGODB_URI || 'mongodb://localhost:27017/roblox-clone',
    REDIS_URL: process.env.REDIS_URL || 'redis://localhost:6379'
};

// ========================================
// DATABASE
// ========================================

// User Schema
const UserSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true },
    username: { type: String, required: true, unique: true, minlength: 3, maxlength: 20 },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    
    // Profile
    displayName: { type: String, default: '' },
    avatar: { type: String, default: '🧑' },
    bio: { type: String, maxlength: 500, default: '' },
    
    // Stats
    robux: { type: Number, default: 100 }, // Moneda virtual
    level: { type: Number, default: 1 },
    xp: { type: Number, default: 0 },
    
    // Social
    friends: [{ type: String }],
    followers: [{ type: String }],
    following: [{ type: String }],
    
    // Game stats
    gamesPlayed: [{ type: String }],
    gamesCreated: [{ type: String }],
    
    // Settings
    settings: {
        language: { type: String, default: 'en' },
        theme: { type: String, default: 'dark' },
        notifications: { type: Boolean, default: true },
        privacy: {
            profile: { type: String, enum: ['public', 'friends', 'private'], default: 'public' },
            inventory: { type: String, enum: ['public', 'friends', 'private'], default: 'friends' }
        }
    },
    
    // Inventory
    inventory: [{
        itemId: String,
        quantity: Number,
        acquiredAt: Date
    }],
    
    // Timestamps
    createdAt: { type: Date, default: Date.now },
    lastLogin: { type: Date, default: Date.now },
    
    // Verification
    emailVerified: { type: Boolean, default: false },
    isBanned: { type: Boolean, default: false },
    banReason: { type: String },
    roles: [{ type: String, enum: ['user', 'premium', 'developer', 'moderator', 'admin'], default: 'user' }]
});

const User = mongoose.model('User', UserSchema);

// ========================================
// REDIS CACHE
// ========================================

let redis;
async function initRedis() {
    try {
        redis = new Redis(CONFIG.REDIS_URL);
        console.log('✅ Redis conectado (User Service)');
    } catch (err) {
        console.log('⚠️ Redis no disponible');
    }
}

// Cache helpers
async function cacheUser(userId, user) {
    if (redis) {
        await redis.setex(`user:${userId}`, 3600, JSON.stringify(user));
    }
}

async function getCachedUser(userId) {
    if (!redis) return null;
    const cached = await redis.get(`user:${userId}`);
    return cached ? JSON.parse(cached) : null;
}

async function invalidateUserCache(userId) {
    if (redis) {
        await redis.del(`user:${userId}`);
    }
}

// ========================================
// MIDDLEWARE
// ========================================

// Auth middleware
function authMiddleware(req, res, next) {
    const token = req.headers.authorization?.replace('Bearer ', '');
    
    if (!token) {
        return res.status(401).json({ error: 'Token requerido' });
    }

    try {
        const decoded = jwt.verify(token, CONFIG.JWT_SECRET);
        req.userId = decoded.userId;
        next();
    } catch (err) {
        res.status(401).json({ error: 'Token inválido' });
    }
}

// Admin middleware
function adminMiddleware(req, res, next) {
    // TODO: Check if user is admin
    next();
}

// ========================================
// ROUTES
// ========================================

// Health check
app.get('/health', (req, res) => {
    res.json({ service: 'user', status: 'ok', timestamp: new Date().toISOString() });
});

// ========================================
// AUTH
// ========================================

// Register
app.post('/auth/register', async (req, res) => {
    try {
        const { username, email, password } = req.body;

        // Validation
        if (!username || !email || !password) {
            return res.status(400).json({ error: 'Todos los campos son requeridos' });
        }

        if (username.length < 3 || username.length > 20) {
            return res.status(400).json({ error: 'Username debe tener entre 3 y 20 caracteres' });
        }

        if (!/^[a-zA-Z0-9_]+$/.test(username)) {
            return res.status(400).json({ error: 'Username solo puede contener letras, números y _' });
        }

        // Check if exists
        const existingUser = await User.findOne({ $or: [{ username }, { email }] });
        if (existingUser) {
            return res.status(400).json({ error: 'Username o email ya registrado' });
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(password, CONFIG.SALT_ROUNDS);

        // Create user
        const user = new User({
            id: uuidv4(),
            username,
            email,
            password: hashedPassword,
            displayName: username,
            createdAt: new Date()
        });

        await user.save();

        // Generate token
        const token = jwt.sign(
            { userId: user.id, username: user.username },
            CONFIG.JWT_SECRET,
            { expiresIn: CONFIG.JWT_EXPIRES }
        );

        // Return user without password
        const userResponse = user.toObject();
        delete userResponse.password;

        res.status(201).json({ token, user: userResponse });
    } catch (err) {
        console.error('Register error:', err);
        res.status(500).json({ error: 'Error al registrar usuario' });
    }
});

// Login
app.post('/auth/login', async (req, res) => {
    try {
        const { username, password } = req.body;

        if (!username || !password) {
            return res.status(400).json({ error: 'Username y password requeridos' });
        }

        // Find user
        const user = await User.findOne({
            $or: [{ username }, { email: username }]
        });

        if (!user) {
            return res.status(401).json({ error: 'Credenciales inválidas' });
        }

        // Check ban
        if (user.isBanned) {
            return res.status(403).json({ error: 'Cuenta suspendida', reason: user.banReason });
        }

        // Verify password
        const validPassword = await bcrypt.compare(password, user.password);
        if (!validPassword) {
            return res.status(401).json({ error: 'Credenciales inválidas' });
        }

        // Update last login
        user.lastLogin = new Date();
        await user.save();

        // Generate token
        const token = jwt.sign(
            { userId: user.id, username: user.username },
            CONFIG.JWT_SECRET,
            { expiresIn: CONFIG.JWT_EXPIRES }
        );

        // Cache user
        await cacheUser(user.id, user);

        // Return user without password
        const userResponse = user.toObject();
        delete userResponse.password;

        res.json({ token, user: userResponse });
    } catch (err) {
        console.error('Login error:', err);
        res.status(500).json({ error: 'Error al iniciar sesión' });
    }
});

// Get current user
app.get('/auth/me', authMiddleware, async (req, res) => {
    try {
        // Try cache first
        let user = await getCachedUser(req.userId);
        
        if (!user) {
            user = await User.findOne({ id: req.userId });
            if (!user) {
                return res.status(404).json({ error: 'Usuario no encontrado' });
            }
            await cacheUser(user.id, user);
        }

        const userResponse = user.toObject ? user.toObject() : user;
        delete userResponse.password;

        res.json({ user: userResponse });
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener usuario' });
    }
});

// ========================================
// USERS
// ========================================

// Get user by ID
app.get('/users/:id', async (req, res) => {
    try {
        let user = await getCachedUser(req.params.id);
        
        if (!user) {
            user = await User.findOne({ id: req.params.id });
            if (!user) {
                return res.status(404).json({ error: 'Usuario no encontrado' });
            }
        }

        // Public profile (no sensitive data)
        const publicProfile = {
            id: user.id,
            username: user.username,
            displayName: user.displayName,
            avatar: user.avatar,
            bio: user.bio,
            level: user.level,
            friends: user.friends.length,
            followers: user.followers.length,
            following: user.following.length,
            gamesCreated: user.gamesCreated.length,
            createdAt: user.createdAt
        };

        res.json({ user: publicProfile });
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener usuario' });
    }
});

// Update user
app.patch('/users/:id', authMiddleware, async (req, res) => {
    try {
        if (req.params.id !== req.userId) {
            return res.status(403).json({ error: 'No autorizado' });
        }

        const allowedUpdates = ['displayName', 'avatar', 'bio', 'settings'];
        const updates = {};
        
        Object.keys(req.body).forEach(key => {
            if (allowedUpdates.includes(key)) {
                updates[key] = req.body[key];
            }
        });

        const user = await User.findOneAndUpdate(
            { id: req.params.id },
            { $set: updates },
            { new: true }
        );

        if (!user) {
            return res.status(404).json({ error: 'Usuario no encontrado' });
        }

        await invalidateUserCache(user.id);

        const userResponse = user.toObject();
        delete userResponse.password;

        res.json({ user: userResponse });
    } catch (err) {
        res.status(500).json({ error: 'Error al actualizar usuario' });
    }
});

// ========================================
// FRIENDS
// ========================================

// Get friends
app.get('/users/:id/friends', async (req, res) => {
    try {
        const user = await User.findOne({ id: req.params.id });
        if (!user) {
            return res.status(404).json({ error: 'Usuario no encontrado' });
        }

        const friends = await User.find({ id: { $in: user.friends } })
            .select('id username avatar level');

        res.json({ friends });
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener amigos' });
    }
});

// Add friend
app.post('/users/:id/friends', authMiddleware, async (req, res) => {
    try {
        const friendId = req.body.friendId;
        
        if (!friendId) {
            return res.status(400).json({ error: 'friendId requerido' });
        }

        const user = await User.findOne({ id: req.userId });
        const friend = await User.findOne({ id: friendId });

        if (!friend) {
            return res.status(404).json({ error: 'Usuario no encontrado' });
        }

        if (user.friends.includes(friendId)) {
            return res.status(400).json({ error: 'Ya son amigos' });
        }

        user.friends.push(friendId);
        friend.friends.push(req.userId);

        await user.save();
        await friend.save();

        res.json({ message: 'Amigo añadido', friend: { id: friend.id, username: friend.username } });
    } catch (err) {
        res.status(500).json({ error: 'Error al añadir amigo' });
    }
});

// Remove friend
app.delete('/users/:id/friends/:friendId', authMiddleware, async (req, res) => {
    try {
        const user = await User.findOne({ id: req.userId });
        const friend = await User.findOne({ id: req.params.friendId });

        if (!friend) {
            return res.status(404).json({ error: 'Usuario no encontrado' });
        }

        user.friends = user.friends.filter(f => f !== req.params.friendId);
        friend.friends = friend.friends.filter(f => f !== req.userId);

        await user.save();
        await friend.save();

        res.json({ message: 'Amigo eliminado' });
    } catch (err) {
        res.status(500).json({ error: 'Error al eliminar amigo' });
    }
});

// ========================================
// INVENTORY
// ========================================

// Get inventory
app.get('/users/:id/inventory', authMiddleware, async (req, res) => {
    try {
        if (req.params.id !== req.userId) {
            // Check privacy settings
            const user = await User.findOne({ id: req.params.id });
            if (user?.settings?.privacy?.inventory === 'private') {
                return res.status(403).json({ error: 'Inventario privado' });
            }
        }

        const user = await User.findOne({ id: req.params.id });
        if (!user) {
            return res.status(404).json({ error: 'Usuario no encontrado' });
        }

        res.json({ inventory: user.inventory });
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener inventario' });
    }
});

// Add item to inventory
app.post('/users/:id/inventory', authMiddleware, async (req, res) => {
    try {
        if (req.params.id !== req.userId) {
            return res.status(403).json({ error: 'No autorizado' });
        }

        const { itemId, quantity = 1 } = req.body;

        if (!itemId) {
            return res.status(400).json({ error: 'itemId requerido' });
        }

        const user = await User.findOne({ id: req.userId });
        
        const existingItem = user.inventory.find(i => i.itemId === itemId);
        if (existingItem) {
            existingItem.quantity += quantity;
        } else {
            user.inventory.push({
                itemId,
                quantity,
                acquiredAt: new Date()
            });
        }

        await user.save();
        await invalidateUserCache(user.id);

        res.json({ inventory: user.inventory });
    } catch (err) {
        res.status(500).json({ error: 'Error al añadir item' });
    }
});

// ========================================
// XP & LEVELS
// ========================================

// Add XP
app.post('/users/:id/xp', authMiddleware, async (req, res) => {
    try {
        const { amount } = req.body;
        
        if (!amount || amount < 0) {
            return res.status(400).json({ error: 'Cantidad inválida' });
        }

        const user = await User.findOne({ id: req.userId });
        if (!user) {
            return res.status(404).json({ error: 'Usuario no encontrado' });
        }

        user.xp += amount;

        // Level up check (each level requires level * 100 XP)
        const xpRequired = user.level * 100;
        while (user.xp >= xpRequired) {
            user.xp -= xpRequired;
            user.level++;
        }

        await user.save();
        await invalidateUserCache(user.id);

        res.json({ level: user.level, xp: user.xp });
    } catch (err) {
        res.status(500).json({ error: 'Error al añadir XP' });
    }
});

// ========================================
// ADMIN
// ========================================

// Ban user
app.post('/admin/users/:id/ban', authMiddleware, adminMiddleware, async (req, res) => {
    try {
        const { reason } = req.body;
        
        const user = await User.findOneAndUpdate(
            { id: req.params.id },
            { isBanned: true, banReason: reason || 'No especificado' },
            { new: true }
        );

        if (!user) {
            return res.status(404).json({ error: 'Usuario no encontrado' });
        }

        await invalidateUserCache(user.id);

        res.json({ message: 'Usuario baneado', user: { id: user.id, username: user.username } });
    } catch (err) {
        res.status(500).json({ error: 'Error al banear usuario' });
    }
});

// Search users
app.get('/admin/users', authMiddleware, adminMiddleware, async (req, res) => {
    try {
        const { query, limit = 20, offset = 0 } = req.query;
        
        const filter = query ? {
            $or: [
                { username: { $regex: query, $options: 'i' } },
                { email: { $regex: query, $options: 'i' } }
            ]
        } : {};

        const users = await User.find(filter)
            .select('-password')
            .limit(parseInt(limit))
            .skip(parseInt(offset));

        const total = await User.countDocuments(filter);

        res.json({ users, total, limit, offset });
    } catch (err) {
        res.status(500).json({ error: 'Error al buscar usuarios' });
    }
});

// ========================================
// START SERVER
// ========================================

async function start() {
    try {
        // Connect to MongoDB
        await mongoose.connect(CONFIG.MONGODB_URI);
        console.log('✅ MongoDB conectado (User Service)');

        // Connect to Redis
        await initRedis();

        // Start server
        app.listen(CONFIG.PORT, () => {
            console.log(`
╔══════════════════════════════════════════════╗
║     👤 USER SERVICE - Microservicio          ║
╠══════════════════════════════════════════════╣
║  Puerto: ${CONFIG.PORT}                               ║
║  MongoDB: ${CONFIG.MONGODB_URI.substring(0, 25)}...       ║
╚══════════════════════════════════════════════╝
            `);
        });
    } catch (err) {
        console.error('Error starting User Service:', err);
        process.exit(1);
    }
}

start();

module.exports = app;