/**
 * 💬 CHAT SERVICE - Microservicio de Chat
 * Gestiona chat en tiempo real, mensajes privados y grupos
 */

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const mongoose = require('mongoose');
const Redis = require('ioredis');
const { v4: uuidv4 } = require('uuid');

const app = express();
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: '*',
        methods: ['GET', 'POST']
    }
});

// ========================================
// CONFIGURACIÓN
// ========================================

const CONFIG = {
    PORT: process.env.CHAT_SERVICE_PORT || 3004,
    MONGODB_URI: process.env.MONGODB_URI || 'mongodb://localhost:27017/roblox-clone',
    REDIS_URL: process.env.REDIS_URL || 'redis://localhost:6379',
    
    // Chat settings
    MAX_MESSAGE_LENGTH: 500,
    MESSAGE_RATE_LIMIT: 10, // messages per second
    PROFANITY_FILTER: true
};

// ========================================
// DATABASE SCHEMAS
// ========================================

// Message Schema
const MessageSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true },
    
    // Chat type
    type: { 
        type: String, 
        enum: ['private', 'group', 'game'],
        required: true 
    },
    
    // Participants
    fromUserId: { type: String, required: true },
    toUserId: { type: String }, // For private
    roomId: { type: String },   // For group/game
    
    // Content
    content: { type: String, required: true, maxlength: CONFIG.MAX_MESSAGE_LENGTH },
    
    // Metadata
    metadata: { type: mongoose.Schema.Types.Mixed },
    
    // Moderation
    isFiltered: { type: Boolean, default: false },
    isDeleted: { type: Boolean, default: false },
    deletedBy: { type: String },
    deletedAt: { type: Date },
    
    // Timestamps
    createdAt: { type: Date, default: Date.now },
    readAt: { type: Date }
});

// Message index for faster queries
MessageSchema.index({ fromUserId: 1, toUserId: 1, createdAt: -1 });
MessageSchema.index({ roomId: 1, createdAt: -1 });

const Message = mongoose.model('Message', MessageSchema);

// Conversation Schema (for private chats)
const ConversationSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true },
    participants: [{ type: String }], // userIds sorted
    
    // Last message preview
    lastMessage: {
        content: String,
        fromUserId: String,
        timestamp: Date
    },
    
    // Unread counts per user
    unreadCounts: { type: Map, of: Number },
    
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now }
});

ConversationSchema.index({ participants: 1 });

const Conversation = mongoose.model('Conversation', ConversationSchema);

// Group Chat Schema
const GroupChatSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true },
    name: { type: String, required: true, maxlength: 50 },
    description: { type: String, maxlength: 200 },
    avatar: { type: String },
    
    // Members
    ownerId: { type: String, required: true },
    admins: [{ type: String }],
    members: [{ type: String }],
    
    // Settings
    isPublic: { type: Boolean, default: false },
    maxMembers: { type: Number, default: 100 },
    
    // Game chat
    gameId: { type: String },
    
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now }
});

const GroupChat = mongoose.model('GroupChat', GroupChatSchema);

// ========================================
// REDIS
// ========================================

let redis;
let redisPub;

async function initRedis() {
    try {
        redis = new Redis(CONFIG.REDIS_URL);
        redisPub = new Redis(CONFIG.REDIS_URL);
        console.log('✅ Redis conectado (Chat Service)');
    } catch (err) {
        console.log('⚠️ Redis no disponible');
    }
}

// Rate limiting
async function checkRateLimit(userId) {
    if (!redis) return true;
    
    const key = `chat:rate:${userId}`;
    const count = await redis.incr(key);
    
    if (count === 1) {
        await redis.expire(key, 1);
    }
    
    return count <= CONFIG.MESSAGE_RATE_LIMIT;
}

// User presence
async function setUserOnline(userId, socketId) {
    if (redis) {
        await redis.hset('chat:online', userId, socketId);
    }
}

async function setUserOffline(userId) {
    if (redis) {
        await redis.hdel('chat:online', userId);
    }
}

async function isUserOnline(userId) {
    if (!redis) return false;
    return await redis.hexists('chat:online', userId);
}

async function getOnlineUsers() {
    if (!redis) return [];
    return await redis.hkeys('chat:online');
}

// ========================================
// PROFANITY FILTER
// ========================================

const BANNED_WORDS = [
    'puta', 'mierda', 'culo', 'pene', 'vagina', 'sexo',
    'fuck', 'shit', 'ass', 'dick', 'pussy', 'bitch',
    'nigger', 'nigga', 'fag', 'gay'
];

function filterMessage(content) {
    let filtered = content;
    let isFiltered = false;
    
    BANNED_WORDS.forEach(word => {
        const regex = new RegExp(word, 'gi');
        if (regex.test(filtered)) {
            isFiltered = true;
            filtered = filtered.replace(regex, '***');
        }
    });
    
    return { filtered, isFiltered };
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
        const jwt = require('jsonwebtoken');
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'roblox-clone-secret-2024');
        req.userId = decoded.userId;
        req.username = decoded.username;
        next();
    } catch (err) {
        res.status(401).json({ error: 'Token inválido' });
    }
}

// ========================================
// HTTP ROUTES
// ========================================

app.get('/health', (req, res) => {
    res.json({ service: 'chat', status: 'ok', timestamp: new Date().toISOString() });
});

// ========================================
// CONVERSATIONS
// ========================================

// Get conversations list
app.get('/conversations', authMiddleware, async (req, res) => {
    try {
        const conversations = await Conversation.find({
            participants: req.userId
        })
        .sort({ updatedAt: -1 })
        .limit(50);

        // Get user info for each conversation
        const enrichedConversations = await Promise.all(
            conversations.map(async (conv) => {
                const otherUserId = conv.participants.find(p => p !== req.userId);
                const unread = conv.unreadCounts?.get(req.userId) || 0;
                
                return {
                    id: conv.id,
                    otherUserId,
                    lastMessage: conv.lastMessage,
                    unread,
                    updatedAt: conv.updatedAt
                };
            })
        );

        res.json({ conversations: enrichedConversations });
    } catch (err) {
        console.error('Error getting conversations:', err);
        res.status(500).json({ error: 'Error al obtener conversaciones' });
    }
});

// Get or create private conversation
app.post('/conversations', authMiddleware, async (req, res) => {
    try {
        const { userId: otherUserId } = req.body;
        
        if (!otherUserId) {
            return res.status(400).json({ error: 'userId requerido' });
        }

        // Sort participants for consistent conversation ID
        const participants = [req.userId, otherUserId].sort();
        const conversationId = `conv_${participants[0]}_${participants[1]}`;

        let conversation = await Conversation.findOne({ id: conversationId });
        
        if (!conversation) {
            conversation = new Conversation({
                id: conversationId,
                participants,
                unreadCounts: {}
            });
            await conversation.save();
        }

        res.json({ conversation: { id: conversation.id, otherUserId } });
    } catch (err) {
        res.status(500).json({ error: 'Error al crear conversación' });
    }
});

// Get messages in conversation
app.get('/conversations/:id/messages', authMiddleware, async (req, res) => {
    try {
        const { limit = 50, before } = req.query;
        
        // Verify user is participant
        const conversation = await Conversation.findOne({ id: req.params.id });
        if (!conversation || !conversation.participants.includes(req.userId)) {
            return res.status(403).json({ error: 'No tienes acceso a esta conversación' });
        }

        const filter = { 
            type: 'private', 
            roomId: req.params.id,
            isDeleted: false 
        };
        
        if (before) {
            filter.createdAt = { $lt: new Date(before) };
        }

        const messages = await Message.find(filter)
            .sort({ createdAt: -1 })
            .limit(parseInt(limit));

        // Mark as read
        await Message.updateMany(
            { type: 'private', roomId: req.params.id, readAt: null },
            { readAt: new Date() }
        );

        // Reset unread count
        conversation.unreadCounts.set(req.userId, 0);
        await conversation.save();

        res.json({ messages: messages.reverse() });
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener mensajes' });
    }
});

// Send private message (HTTP fallback)
app.post('/conversations/:id/messages', authMiddleware, async (req, res) => {
    try {
        const { content } = req.body;
        
        if (!content || content.length > CONFIG.MAX_MESSAGE_LENGTH) {
            return res.status(400).json({ error: 'Mensaje inválido' });
        }

        // Verify conversation
        const conversation = await Conversation.findOne({ id: req.params.id });
        if (!conversation || !conversation.participants.includes(req.userId)) {
            return res.status(403).json({ error: 'No tienes acceso' });
        }

        // Filter message
        const { filtered, isFiltered } = filterMessage(content);

        // Create message
        const message = new Message({
            id: uuidv4(),
            type: 'private',
            fromUserId: req.userId,
            roomId: req.params.id,
            content: filtered,
            isFiltered
        });

        await message.save();

        // Update conversation
        conversation.lastMessage = {
            content: filtered.substring(0, 50),
            fromUserId: req.userId,
            timestamp: new Date()
        };
        
        const otherUserId = conversation.participants.find(p => p !== req.userId);
        const currentUnread = conversation.unreadCounts.get(otherUserId) || 0;
        conversation.unreadCounts.set(otherUserId, currentUnread + 1);
        conversation.updatedAt = new Date();
        await conversation.save();

        // Emit to other user via socket
        io.to(`user:${otherUserId}`).emit('message', {
            id: message.id,
            type: 'private',
            conversationId: req.params.id,
            fromUserId: req.userId,
            content: filtered,
            timestamp: message.createdAt
        });

        res.json({ message });
    } catch (err) {
        console.error('Error sending message:', err);
        res.status(500).json({ error: 'Error al enviar mensaje' });
    }
});

// ========================================
// GROUP CHATS
// ========================================

// Create group
app.post('/groups', authMiddleware, async (req, res) => {
    try {
        const { name, description, members, isPublic, gameId } = req.body;
        
        if (!name) {
            return res.status(400).json({ error: 'Nombre requerido' });
        }

        const group = new GroupChat({
            id: uuidv4(),
            name,
            description,
            ownerId: req.userId,
            admins: [req.userId],
            members: [req.userId, ...(members || [])],
            isPublic: isPublic || false,
            gameId
        });

        await group.save();

        res.status(201).json({ group });
    } catch (err) {
        res.status(500).json({ error: 'Error al crear grupo' });
    }
});

// Get groups
app.get('/groups', authMiddleware, async (req, res) => {
    try {
        const groups = await GroupChat.find({
            $or: [
                { members: req.userId },
                { isPublic: true }
            ]
        }).sort({ updatedAt: -1 });

        res.json({ groups });
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener grupos' });
    }
});

// Get group messages
app.get('/groups/:id/messages', authMiddleware, async (req, res) => {
    try {
        const { limit = 50, before } = req.query;
        
        // Verify user is member
        const group = await GroupChat.findOne({ id: req.params.id });
        if (!group || !group.members.includes(req.userId)) {
            return res.status(403).json({ error: 'No eres miembro de este grupo' });
        }

        const filter = { 
            type: 'group', 
            roomId: req.params.id,
            isDeleted: false 
        };
        
        if (before) {
            filter.createdAt = { $lt: new Date(before) };
        }

        const messages = await Message.find(filter)
            .sort({ createdAt: -1 })
            .limit(parseInt(limit));

        res.json({ messages: messages.reverse() });
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener mensajes' });
    }
});

// Join group
app.post('/groups/:id/join', authMiddleware, async (req, res) => {
    try {
        const group = await GroupChat.findOne({ id: req.params.id });
        
        if (!group) {
            return res.status(404).json({ error: 'Grupo no encontrado' });
        }

        if (!group.isPublic && !group.members.includes(req.userId)) {
            return res.status(403).json({ error: 'Grupo privado' });
        }

        if (group.members.includes(req.userId)) {
            return res.status(400).json({ error: 'Ya eres miembro' });
        }

        if (group.members.length >= group.maxMembers) {
            return res.status(400).json({ error: 'Grupo lleno' });
        }

        group.members.push(req.userId);
        await group.save();

        res.json({ message: 'Unido al grupo' });
    } catch (err) {
        res.status(500).json({ error: 'Error al unirse al grupo' });
    }
});

// ========================================
// PRESENCE
// ========================================

app.get('/presence', authMiddleware, async (req, res) => {
    try {
        const onlineUsers = await getOnlineUsers();
        res.json({ online: onlineUsers.length, users: onlineUsers });
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener presencia' });
    }
});

app.get('/presence/:userId', authMiddleware, async (req, res) => {
    try {
        const online = await isUserOnline(req.params.userId);
        res.json({ online });
    } catch (err) {
        res.status(500).json({ error: 'Error al verificar presencia' });
    }
});

// ========================================
// WEBSOCKET HANDLERS
// ========================================

io.use((socket, next) => {
    const token = socket.handshake.auth.token;
    
    if (!token) {
        return next(new Error('Token requerido'));
    }

    try {
        const jwt = require('jsonwebtoken');
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'roblox-clone-secret-2024');
        socket.userId = decoded.userId;
        socket.username = decoded.username;
        next();
    } catch (err) {
        next(new Error('Token inválido'));
    }
});

io.on('connection', async (socket) => {
    console.log(`💬 Usuario conectado: ${socket.username} (${socket.userId})`);
    
    // Set online
    await setUserOnline(socket.userId, socket.id);
    
    // Join personal room
    socket.join(`user:${socket.userId}`);
    
    // Notify friends of online status
    io.emit('user:online', { userId: socket.userId, username: socket.username });

    // ========================================
    // PRIVATE MESSAGES
    // ========================================

    socket.on('message:private', async (data) => {
        try {
            const { toUserId, content } = data;
            
            // Rate limit
            if (!await checkRateLimit(socket.userId)) {
                return socket.emit('error', { message: 'Demasiados mensajes' });
            }

            // Filter
            const { filtered, isFiltered } = filterMessage(content);

            // Get/create conversation
            const participants = [socket.userId, toUserId].sort();
            const conversationId = `conv_${participants[0]}_${participants[1]}`;
            
            let conversation = await Conversation.findOne({ id: conversationId });
            if (!conversation) {
                conversation = new Conversation({
                    id: conversationId,
                    participants
                });
            }

            // Create message
            const message = new Message({
                id: uuidv4(),
                type: 'private',
                fromUserId: socket.userId,
                toUserId,
                roomId: conversationId,
                content: filtered,
                isFiltered
            });

            await message.save();

            // Update conversation
            conversation.lastMessage = {
                content: filtered.substring(0, 50),
                fromUserId: socket.userId,
                timestamp: new Date()
            };
            const currentUnread = conversation.unreadCounts?.get(toUserId) || 0;
            conversation.unreadCounts = conversation.unreadCounts || new Map();
            conversation.unreadCounts.set(toUserId, currentUnread + 1);
            conversation.updatedAt = new Date();
            await conversation.save();

            // Emit to sender
            socket.emit('message:sent', {
                id: message.id,
                conversationId,
                toUserId,
                content: filtered,
                timestamp: message.createdAt,
                isFiltered
            });

            // Emit to receiver
            io.to(`user:${toUserId}`).emit('message', {
                id: message.id,
                type: 'private',
                conversationId,
                fromUserId: socket.userId,
                fromUsername: socket.username,
                content: filtered,
                timestamp: message.createdAt
            });

        } catch (err) {
            console.error('Error sending private message:', err);
            socket.emit('error', { message: 'Error al enviar mensaje' });
        }
    });

    // ========================================
    // GROUP MESSAGES
    // ========================================

    socket.on('message:group', async (data) => {
        try {
            const { groupId, content } = data;
            
            // Verify membership
            const group = await GroupChat.findOne({ id: groupId });
            if (!group || !group.members.includes(socket.userId)) {
                return socket.emit('error', { message: 'No eres miembro de este grupo' });
            }

            // Rate limit
            if (!await checkRateLimit(socket.userId)) {
                return socket.emit('error', { message: 'Demasiados mensajes' });
            }

            // Filter
            const { filtered, isFiltered } = filterMessage(content);

            // Create message
            const message = new Message({
                id: uuidv4(),
                type: 'group',
                fromUserId: socket.userId,
                roomId: groupId,
                content: filtered,
                isFiltered
            });

            await message.save();

            // Broadcast to group
            io.to(`group:${groupId}`).emit('message', {
                id: message.id,
                type: 'group',
                groupId,
                fromUserId: socket.userId,
                fromUsername: socket.username,
                content: filtered,
                timestamp: message.createdAt
            });

        } catch (err) {
            console.error('Error sending group message:', err);
            socket.emit('error', { message: 'Error al enviar mensaje' });
        }
    });

    // ========================================
    // ROOM MANAGEMENT
    // ========================================

    socket.on('group:join', async (groupId) => {
        socket.join(`group:${groupId}`);
        console.log(`${socket.username} se unió al grupo ${groupId}`);
    });

    socket.on('group:leave', (groupId) => {
        socket.leave(`group:${groupId}`);
    });

    socket.on('game:join', async (gameId) => {
        socket.join(`game:${gameId}`);
        console.log(`${socket.username} se unió al juego ${gameId}`);
    });

    socket.on('game:leave', (gameId) => {
        socket.leave(`game:${gameId}`);
    });

    // ========================================
    // TYPING INDICATORS
    // ========================================

    socket.on('typing:start', (data) => {
        const { conversationId, type } = data;
        
        if (type === 'private') {
            const otherUserId = conversationId.split('_').find(id => id !== socket.userId);
            io.to(`user:${otherUserId}`).emit('typing', {
                userId: socket.userId,
                username: socket.username,
                conversationId
            });
        } else if (type === 'group') {
            io.to(`group:${conversationId}`).emit('typing', {
                userId: socket.userId,
                username: socket.username,
                group: conversationId
            });
        }
    });

    socket.on('typing:stop', (data) => {
        const { conversationId, type } = data;
        
        if (type === 'private') {
            const otherUserId = conversationId.split('_').find(id => id !== socket.userId);
            io.to(`user:${otherUserId}`).emit('stopped_typing', {
                userId: socket.userId,
                conversationId
            });
        } else if (type === 'group') {
            io.to(`group:${conversationId}`).emit('stopped_typing', {
                userId: socket.userId,
                group: conversationId
            });
        }
    });

    // ========================================
    // DISCONNECT
    // ========================================

    socket.on('disconnect', async () => {
        console.log(`💬 Usuario desconectado: ${socket.username}`);
        
        await setUserOffline(socket.userId);
        
        // Notify friends
        io.emit('user:offline', { userId: socket.userId });
    });
});

// ========================================
// START SERVER
// ========================================

async function start() {
    try {
        await mongoose.connect(CONFIG.MONGODB_URI);
        console.log('✅ MongoDB conectado (Chat Service)');

        await initRedis();

        server.listen(CONFIG.PORT, () => {
            console.log(`
╔══════════════════════════════════════════════╗
║      💬 CHAT SERVICE - Microservicio         ║
╠══════════════════════════════════════════════╣
║  Puerto: ${CONFIG.PORT}                               ║
║  MongoDB: ${CONFIG.MONGODB_URI.substring(0, 25)}...       ║
║  WebSocket:Enabled                             ║
╚══════════════════════════════════════════════╝
            `);
        });
    } catch (err) {
        console.error('Error starting Chat Service:', err);
        process.exit(1);
    }
}

start();

module.exports = { app, io };