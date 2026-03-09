/**
 * 💰 ECONOMY SERVICE - Microservicio de Economía
 * Gestiona moneda virtual, transacciones y tienda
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
    PORT: process.env.ECONOMY_SERVICE_PORT || 3003,
    MONGODB_URI: process.env.MONGODB_URI || 'mongodb://localhost:27017/roblox-clone',
    REDIS_URL: process.env.REDIS_URL || 'redis://localhost:6379',
    
    // Monedas
    CURRENCIES: {
        ROBUX: 'robux',     // Premium (comprada)
        COINS: 'coins'      // Gratuita (ganada jugando)
    }
};

// ========================================
// DATABASE SCHEMAS
// ========================================

// Wallet Schema (un documento por usuario)
const WalletSchema = new mongoose.Schema({
    userId: { type: String, required: true, unique: true },
    robux: { type: Number, default: 0, min: 0 },
    coins: { type: Number, default: 100, min: 0 }, // Empieza con 100
    
    // Historial transacciones (últimas 100)
    recentTransactions: [{
        id: String,
        type: { type: String, enum: ['earn', 'spend', 'transfer', 'purchase', 'gift', 'admin'] },
        currency: { type: String, enum: ['robux', 'coins'] },
        amount: Number,
        description: String,
        fromUser: String,
        toUser: String,
        timestamp: { type: Date, default: Date.now }
    }],
    
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now }
});

const Wallet = mongoose.model('Wallet', WalletSchema);

// Transaction Schema (histórico completo)
const TransactionSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true },
    
    // Users
    fromUserId: { type: String },
    toUserId: { type: String },
    
    // Transaction
    type: { 
        type: String, 
        enum: ['earn', 'spend', 'transfer', 'purchase', 'gift', 'admin', 'refund'],
        required: true 
    },
    currency: { type: String, enum: ['robux', 'coins'], required: true },
    amount: { type: Number, required: true, min: 0 },
    
    // Details
    description: { type: String },
    metadata: { type: mongoose.Schema.Types.Mixed },
    
    // Status
    status: { 
        type: String, 
        enum: ['pending', 'completed', 'failed', 'refunded'],
        default: 'completed'
    },
    
    // Timestamps
    createdAt: { type: Date, default: Date.now }
});

const Transaction = mongoose.model('Transaction', TransactionSchema);

// Shop Item Schema
const ShopItemSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    description: { type: String },
    
    // Pricing
    robuxPrice: { type: Number },
    coinsPrice: { type: Number },
    
    // Item details
    category: { 
        type: String, 
        enum: ['avatar', 'gear', 'vehicle', 'pet', 'gamepass', 'premium'],
        required: true 
    },
    rarity: {
        type: String,
        enum: ['common', 'uncommon', 'rare', 'epic', 'legendary'],
        default: 'common'
    },
    
    // Media
    thumbnail: { type: String },
    model3d: { type: String }, // URL to model
    
    // Metadata
    metadata: { type: mongoose.Schema.Types.Mixed },
    
    // Stats
    sales: { type: Number, default: 0 },
    
    // Availability
    isAvailable: { type: Boolean, default: true },
    limited: { type: Boolean, default: false },
    stock: { type: Number },
    
    // Timestamps
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now }
});

const ShopItem = mongoose.model('ShopItem', ShopItemSchema);

// User Inventory Item
const UserItemSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true },
    userId: { type: String, required: true },
    itemId: { type: String, required: true },
    
    // Item data (snapshot at purchase)
    itemName: { type: String },
    itemData: { type: mongoose.Schema.Types.Mixed },
    
    // Quantity for stackable items
    quantity: { type: Number, default: 1 },
    
    // Trading
    isTradeable: { type: Boolean, default: true },
    
    // Original purchase
    purchasePrice: { type: Number },
    purchaseCurrency: { type: String },
    
    createdAt: { type: Date, default: Date.now }
});

const UserItem = mongoose.model('UserItem', UserItemSchema);

// ========================================
// REDIS
// ========================================

let redis;

async function initRedis() {
    try {
        redis = new Redis(CONFIG.REDIS_URL);
        console.log('✅ Redis conectado (Economy Service)');
    } catch (err) {
        console.log('⚠️ Redis no disponible');
    }
}

// Cache wallet
async function cacheWallet(wallet) {
    if (redis) {
        await redis.setex(`wallet:${wallet.userId}`, 300, JSON.stringify({
            robux: wallet.robux,
            coins: wallet.coins
        }));
    }
}

async function getCachedWallet(userId) {
    if (!redis) return null;
    const cached = await redis.get(`wallet:${userId}`);
    return cached ? JSON.parse(cached) : null;
}

async function invalidateWalletCache(userId) {
    if (redis) {
        await redis.del(`wallet:${userId}`);
    }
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
        next();
    } catch (err) {
        res.status(401).json({ error: 'Token inválido' });
    }
}

// ========================================
// ROUTES
// ========================================

app.get('/health', (req, res) => {
    res.json({ service: 'economy', status: 'ok', timestamp: new Date().toISOString() });
});

// ========================================
// WALLET
// ========================================

// Get wallet
app.get('/wallet', authMiddleware, async (req, res) => {
    try {
        let wallet = await getCachedWallet(req.userId);
        
        if (!wallet) {
            wallet = await Wallet.findOne({ userId: req.userId });
            if (!wallet) {
                // Create wallet for new users
                wallet = new Wallet({ userId: req.userId });
                await wallet.save();
            }
            await cacheWallet(wallet);
        }

        res.json({ 
            robux: wallet.robux || 0,
            coins: wallet.coins || 0,
            recentTransactions: wallet.recentTransactions?.slice(-10) || []
        });
    } catch (err) {
        console.error('Error getting wallet:', err);
        res.status(500).json({ error: 'Error al obtener wallet' });
    }
});

// Get balance
app.get('/wallet/balance', authMiddleware, async (req, res) => {
    try {
        const wallet = await getCachedWallet(req.userId);
        
        res.json({
            robux: wallet?.robux || 0,
            coins: wallet?.coins || 0
        });
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener balance' });
    }
});

// ========================================
// TRANSACTIONS
// ========================================

// Earn currency (from gameplay, etc.)
app.post('/transactions/earn', authMiddleware, async (req, res) => {
    try {
        const { currency, amount, description, metadata } = req.body;
        
        if (!['robux', 'coins'].includes(currency)) {
            return res.status(400).json({ error: 'Moneda inválida' });
        }
        
        if (!amount || amount <= 0) {
            return res.status(400).json({ error: 'Cantidad inválida' });
        }

        // Get or create wallet
        let wallet = await Wallet.findOne({ userId: req.userId });
        if (!wallet) {
            wallet = new Wallet({ userId: req.userId });
        }

        // Update balance
        wallet[currency] += amount;

        // Add transaction
        const transactionId = uuidv4();
        wallet.recentTransactions.push({
            id: transactionId,
            type: 'earn',
            currency,
            amount,
            description: description || 'Ganancia',
            metadata,
            timestamp: new Date()
        });

        // Keep only last 100 transactions
        if (wallet.recentTransactions.length > 100) {
            wallet.recentTransactions = wallet.recentTransactions.slice(-100);
        }

        wallet.updatedAt = new Date();
        await wallet.save();

        // Record full transaction
        await Transaction.create({
            id: transactionId,
            toUserId: req.userId,
            type: 'earn',
            currency,
            amount,
            description,
            metadata
        });

        await cacheWallet(wallet);

        res.json({
            transactionId,
            newBalance: {
                robux: wallet.robux,
                coins: wallet.coins
            }
        });
    } catch (err) {
        console.error('Error earning currency:', err);
        res.status(500).json({ error: 'Error al ganar moneda' });
    }
});

// Spend currency
app.post('/transactions/spend', authMiddleware, async (req, res) => {
    try {
        const { currency, amount, description, itemId } = req.body;
        
        if (!['robux', 'coins'].includes(currency)) {
            return res.status(400).json({ error: 'Moneda inválida' });
        }
        
        if (!amount || amount <= 0) {
            return res.status(400).json({ error: 'Cantidad inválida' });
        }

        // Get wallet
        let wallet = await Wallet.findOne({ userId: req.userId });
        if (!wallet) {
            return res.status(404).json({ error: 'Wallet no encontrada' });
        }

        // Check balance
        if (wallet[currency] < amount) {
            return res.status(400).json({ error: 'Saldo insuficiente' });
        }

        // Update balance
        wallet[currency] -= amount;

        // Add transaction
        const transactionId = uuidv4();
        wallet.recentTransactions.push({
            id: transactionId,
            type: 'spend',
            currency,
            amount,
            description: description || 'Gasto',
            timestamp: new Date()
        });

        if (wallet.recentTransactions.length > 100) {
            wallet.recentTransactions = wallet.recentTransactions.slice(-100);
        }

        wallet.updatedAt = new Date();
        await wallet.save();

        // Record full transaction
        await Transaction.create({
            id: transactionId,
            fromUserId: req.userId,
            type: 'spend',
            currency,
            amount,
            description,
            metadata: { itemId }
        });

        await cacheWallet(wallet);

        res.json({
            transactionId,
            newBalance: {
                robux: wallet.robux,
                coins: wallet.coins
            }
        });
    } catch (err) {
        console.error('Error spending currency:', err);
        res.status(500).json({ error: 'Error al gastar moneda' });
    }
});

// Transfer between users
app.post('/transactions/transfer', authMiddleware, async (req, res) => {
    try {
        const { toUserId, currency, amount, description } = req.body;
        
        if (!toUserId) {
            return res.status(400).json({ error: 'Destinatario requerido' });
        }
        
        if (!['robux', 'coins'].includes(currency)) {
            return res.status(400).json({ error: 'Moneda inválida' });
        }
        
        if (!amount || amount <= 0) {
            return res.status(400).json({ error: 'Cantidad inválida' });
        }

        // Get sender wallet
        let senderWallet = await Wallet.findOne({ userId: req.userId });
        if (!senderWallet || senderWallet[currency] < amount) {
            return res.status(400).json({ error: 'Saldo insuficiente' });
        }

        // Get receiver wallet
        let receiverWallet = await Wallet.findOne({ userId: toUserId });
        if (!receiverWallet) {
            receiverWallet = new Wallet({ userId: toUserId });
        }

        // Transfer
        senderWallet[currency] -= amount;
        receiverWallet[currency] += amount;

        // Record transactions
        const transactionId = uuidv4();
        const timestamp = new Date();

        senderWallet.recentTransactions.push({
            id: transactionId,
            type: 'transfer',
            currency,
            amount: -amount,
            description: description || 'Transferencia enviada',
            toUser: toUserId,
            timestamp
        });

        receiverWallet.recentTransactions.push({
            id: transactionId + '_receive',
            type: 'transfer',
            currency,
            amount,
            description: description || 'Transferencia recibida',
            fromUser: req.userId,
            timestamp
        });

        await senderWallet.save();
        await receiverWallet.save();

        // Full transaction
        await Transaction.create({
            id: transactionId,
            fromUserId: req.userId,
            toUserId,
            type: 'transfer',
            currency,
            amount,
            description
        });

        await cacheWallet(senderWallet);
        await cacheWallet(receiverWallet);

        res.json({
            transactionId,
            newBalance: {
                robux: senderWallet.robux,
                coins: senderWallet.coins
            }
        });
    } catch (err) {
        console.error('Error transferring:', err);
        res.status(500).json({ error: 'Error al transferir' });
    }
});

// Transaction history
app.get('/transactions', authMiddleware, async (req, res) => {
    try {
        const { limit = 50, offset = 0 } = req.query;
        
        const transactions = await Transaction.find({
            $or: [{ fromUserId: req.userId }, { toUserId: req.userId }]
        })
        .sort({ createdAt: -1 })
        .limit(parseInt(limit))
        .skip(parseInt(offset));

        const total = await Transaction.countDocuments({
            $or: [{ fromUserId: req.userId }, { toUserId: req.userId }]
        });

        res.json({ transactions, total });
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener transacciones' });
    }
});

// ========================================
// SHOP
// ========================================

// List shop items
app.get('/shop', async (req, res) => {
    try {
        const { category, sort = 'name', limit = 20, offset = 0 } = req.query;
        
        const filter = { isAvailable: true };
        if (category) filter.category = category;

        let sortOption = {};
        switch (sort) {
            case 'price-low':
                sortOption = { coinsPrice: 1 };
                break;
            case 'price-high':
                sortOption = { coinsPrice: -1 };
                break;
            case 'popular':
                sortOption = { sales: -1 };
                break;
            case 'newest':
                sortOption = { createdAt: -1 };
                break;
            default:
                sortOption = { name: 1 };
        }

        const items = await ShopItem.find(filter)
            .sort(sortOption)
            .limit(parseInt(limit))
            .skip(parseInt(offset));

        const total = await ShopItem.countDocuments(filter);

        res.json({ items, total });
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener tienda' });
    }
});

// Get shop item
app.get('/shop/:id', async (req, res) => {
    try {
        const item = await ShopItem.findOne({ id: req.params.id });
        if (!item) {
            return res.status(404).json({ error: 'Item no encontrado' });
        }

        res.json({ item });
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener item' });
    }
});

// Purchase item
app.post('/shop/:id/purchase', authMiddleware, async (req, res) => {
    try {
        const { currency = 'coins' } = req.body;
        
        const item = await ShopItem.findOne({ id: req.params.id });
        if (!item) {
            return res.status(404).json({ error: 'Item no encontrado' });
        }

        if (!item.isAvailable) {
            return res.status(400).json({ error: 'Item no disponible' });
        }

        if (item.limited && item.stock <= 0) {
            return res.status(400).json({ error: 'Item agotado' });
        }

        const price = currency === 'robux' ? item.robuxPrice : item.coinsPrice;
        if (!price) {
            return res.status(400).json({ error: 'Item no disponible con esta moneda' });
        }

        // Check balance
        let wallet = await Wallet.findOne({ userId: req.userId });
        if (!wallet || wallet[currency] < price) {
            return res.status(400).json({ error: 'Saldo insuficiente' });
        }

        // Deduct currency
        wallet[currency] -= price;
        
        const transactionId = uuidv4();
        wallet.recentTransactions.push({
            id: transactionId,
            type: 'purchase',
            currency,
            amount: price,
            description: `Compra: ${item.name}`,
            timestamp: new Date()
        });
        
        await wallet.save();

        // Give item to user
        const userItem = new UserItem({
            id: uuidv4(),
            userId: req.userId,
            itemId: item.id,
            itemName: item.name,
            itemData: item.metadata,
            purchasePrice: price,
            purchaseCurrency: currency
        });
        await userItem.save();

        // Update item stats
        await ShopItem.updateOne(
            { id: item.id },
            { 
                $inc: { sales: 1 },
                $set: { updatedAt: new Date() }
            }
        );

        if (item.limited) {
            await ShopItem.updateOne({ id: item.id }, { $inc: { stock: -1 } });
        }

        // Record transaction
        await Transaction.create({
            id: transactionId,
            fromUserId: req.userId,
            type: 'purchase',
            currency,
            amount: price,
            description: `Compra: ${item.name}`,
            metadata: { itemId: item.id }
        });

        await cacheWallet(wallet);

        res.json({
            transactionId,
            item: {
                id: userItem.id,
                name: item.name,
                category: item.category
            },
            newBalance: {
                robux: wallet.robux,
                coins: wallet.coins
            }
        });
    } catch (err) {
        console.error('Error purchasing item:', err);
        res.status(500).json({ error: 'Error al comprar item' });
    }
});

// ========================================
// INVENTORY
// ========================================

// Get user inventory
app.get('/inventory', authMiddleware, async (req, res) => {
    try {
        const items = await UserItem.find({ userId: req.userId })
            .sort({ createdAt: -1 });

        res.json({ items });
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener inventario' });
    }
});

// ========================================
// ADMIN
// ========================================

// Create shop item (admin)
app.post('/admin/shop', authMiddleware, async (req, res) => {
    try {
        const { name, description, category, robuxPrice, coinsPrice, metadata, thumbnail } = req.body;

        if (!name || !category) {
            return res.status(400).json({ error: 'Nombre y categoría requeridos' });
        }

        const item = new ShopItem({
            id: uuidv4(),
            name,
            description,
            category,
            robuxPrice,
            coinsPrice,
            thumbnail,
            metadata,
            createdAt: new Date()
        });

        await item.save();

        res.status(201).json({ item });
    } catch (err) {
        res.status(500).json({ error: 'Error al crear item' });
    }
});

// Grant currency (admin)
app.post('/admin/grant', authMiddleware, async (req, res) => {
    try {
        const { userId, currency, amount, description } = req.body;

        if (!userId || !currency || !amount) {
            return res.status(400).json({ error: 'userId, currency y amount requeridos' });
        }

        let wallet = await Wallet.findOne({ userId });
        if (!wallet) {
            wallet = new Wallet({ userId });
        }

        wallet[currency] += amount;

        const transactionId = uuidv4();
        wallet.recentTransactions.push({
            id: transactionId,
            type: 'admin',
            currency,
            amount,
            description: description || 'Crédito administrativo',
            timestamp: new Date()
        });

        await wallet.save();
        await cacheWallet(wallet);

        await Transaction.create({
            id: transactionId,
            toUserId: userId,
            type: 'admin',
            currency,
            amount,
            description
        });

        res.json({
            transactionId,
            newBalance: {
                robux: wallet.robux,
                coins: wallet.coins
            }
        });
    } catch (err) {
        res.status(500).json({ error: 'Error al otorgar moneda' });
    }
});

// ========================================
// START SERVER
// ========================================

async function start() {
    try {
        await mongoose.connect(CONFIG.MONGODB_URI);
        console.log('✅ MongoDB conectado (Economy Service)');

        await initRedis();

        // Create default shop items if empty
        const itemCount = await ShopItem.countDocuments();
        if (itemCount === 0) {
            await seedShopItems();
        }

        app.listen(CONFIG.PORT, () => {
            console.log(`
╔══════════════════════════════════════════════╗
║     💰 ECONOMY SERVICE - Microservicio       ║
╠══════════════════════════════════════════════╣
║  Puerto: ${CONFIG.PORT}                               ║
║  MongoDB: ${CONFIG.MONGODB_URI.substring(0, 25)}...       ║
╚══════════════════════════════════════════════╝
            `);
        });
    } catch (err) {
        console.error('Error starting Economy Service:', err);
        process.exit(1);
    }
}

// Seed shop with default items
async function seedShopItems() {
    const defaultItems = [
        { id: 'avatar_1', name: 'Casco Espacial', category: 'avatar', coinsPrice: 500, rarity: 'rare', thumbnail: '🪖' },
        { id: 'avatar_2', name: 'Corona Dorada', category: 'avatar', robuxPrice: 100, rarity: 'legendary', thumbnail: '👑' },
        { id: 'avatar_3', name: 'Gafas de Sol', category: 'avatar', coinsPrice: 200, rarity: 'common', thumbnail: '🕶️' },
        { id: 'gear_1', name: 'Espada Láser', category: 'gear', coinsPrice: 1000, rarity: 'epic', thumbnail: '⚔️' },
        { id: 'gear_2', name: 'Jetpack', category: 'gear', robuxPrice: 500, rarity: 'legendary', thumbnail: '🚀' },
        { id: 'vehicle_1', name: 'Monopatín Flotante', category: 'vehicle', coinsPrice: 800, rarity: 'rare', thumbnail: '🛹' },
        { id: 'pet_1', name: 'Dragón Bebé', category: 'pet', robuxPrice: 250, rarity: 'legendary', thumbnail: '🐉' },
        { id: 'pet_2', name: 'Perro Robótico', category: 'pet', coinsPrice: 600, rarity: 'epic', thumbnail: '🤖' }
    ];

    await ShopItem.insertMany(defaultItems);
    console.log('✅ Shop items seedeados');
}

start();

module.exports = app;