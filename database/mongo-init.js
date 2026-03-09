// MongoDB Init Script
// Creates indexes and seeds initial data

db = db.getSiblingDB('roblox-clone');

// Create indexes for User Service
db.users.createIndex({ "id": 1 }, { unique: true });
db.users.createIndex({ "username": 1 }, { unique: true });
db.users.createIndex({ "email": 1 }, { unique: true });
db.users.createIndex({ "createdAt": 1 });

// Create indexes for Game Service
db.games.createIndex({ "id": 1 }, { unique: true });
db.games.createIndex({ "creator": 1 });
db.games.createIndex({ "category": 1 });
db.games.createIndex({ "isPublic": 1, "isApproved": 1 });
db.games.createIndex({ "activePlayers": -1 });
db.games.createIndex({ "plays": -1 });
db.games.createIndex({ "createdAt": -1 });

db.playsessions.createIndex({ "id": 1 }, { unique: true });
db.playsessions.createIndex({ "gameId": 1 });
db.playsessions.createIndex({ "userId": 1 });
db.playsessions.createIndex({ "startedAt": -1 });

// Create indexes for Economy Service
db.wallets.createIndex({ "userId": 1 }, { unique: true });

db.transactions.createIndex({ "id": 1 }, { unique: true });
db.transactions.createIndex({ "fromUserId": 1 });
db.transactions.createIndex({ "toUserId": 1 });
db.transactions.createIndex({ "createdAt": -1 });

db.shopitems.createIndex({ "id": 1 }, { unique: true });
db.shopitems.createIndex({ "category": 1 });
db.shopitems.createIndex({ "isAvailable": 1 });

db.useritems.createIndex({ "id": 1 }, { unique: true });
db.useritems.createIndex({ "userId": 1 });
db.useritems.createIndex({ "itemId": 1 });

// Create indexes for Chat Service
db.messages.createIndex({ "id": 1 }, { unique: true });
db.messages.createIndex({ "fromUserId": 1 });
db.messages.createIndex({ "toUserId": 1 });
db.messages.createIndex({ "roomId": 1 });
db.messages.createIndex({ "createdAt": -1 });

db.conversations.createIndex({ "id": 1 }, { unique: true });
db.conversations.createIndex({ "participants": 1 });

db.groupchats.createIndex({ "id": 1 }, { unique: true });
db.groupchats.createIndex({ "members": 1 });
db.groupchats.createIndex({ "gameId": 1 });

// Seed initial shop items
db.shopitems.insertMany([
    {
        id: "avatar_1",
        name: "Casco Espacial",
        description: "Un casco de astronauta para tu avatar",
        category: "avatar",
        coinsPrice: 500,
        rarity: "rare",
        thumbnail: "🪖",
        isAvailable: true,
        sales: 0,
        createdAt: new Date()
    },
    {
        id: "avatar_2",
        name: "Corona Dorada",
        description: "Muestra tu estatus real con esta corona",
        category: "avatar",
        robuxPrice: 100,
        rarity: "legendary",
        thumbnail: "👑",
        isAvailable: true,
        sales: 0,
        createdAt: new Date()
    },
    {
        id: "avatar_3",
        name: "Gafas de Sol",
        description: "Estilo cool para tu avatar",
        category: "avatar",
        coinsPrice: 200,
        rarity: "common",
        thumbnail: "🕶️",
        isAvailable: true,
        sales: 0,
        createdAt: new Date()
    },
    {
        id: "gear_1",
        name: "Espada Láser",
        description: "Un arma poderosa de luz",
        category: "gear",
        coinsPrice: 1000,
        rarity: "epic",
        thumbnail: "⚔️",
        isAvailable: true,
        sales: 0,
        createdAt: new Date()
    },
    {
        id: "gear_2",
        name: "Jetpack",
        description: "Vuela por los cielos",
        category: "gear",
        robuxPrice: 500,
        rarity: "legendary",
        thumbnail: "🚀",
        isAvailable: true,
        sales: 0,
        createdAt: new Date()
    },
    {
        id: "vehicle_1",
        name: "Monopatín Flotante",
        description: "Desplázate con estilo",
        category: "vehicle",
        coinsPrice: 800,
        rarity: "rare",
        thumbnail: "🛹",
        isAvailable: true,
        sales: 0,
        createdAt: new Date()
    },
    {
        id: "pet_1",
        name: "Dragón Bebé",
        description: "Tu compañero legendario",
        category: "pet",
        robuxPrice: 250,
        rarity: "legendary",
        thumbnail: "🐉",
        isAvailable: true,
        sales: 0,
        createdAt: new Date()
    },
    {
        id: "pet_2",
        name: "Perro Robótico",
        description: "Un fiel compañero mecánico",
        category: "pet",
        coinsPrice: 600,
        rarity: "epic",
        thumbnail: "🤖",
        isAvailable: true,
        sales: 0,
        createdAt: new Date()
    }
]);

// Seed sample games
db.games.insertMany([
    {
        id: "game_obby_1",
        name: "Obby Paradise",
        description: "¡El mejor obby con 100 niveles de desafío!",
        creator: "system",
        thumbnail: "🏃",
        category: "obby",
        tags: ["obby", "parkour", "challenge"],
        maxPlayers: 50,
        isPublic: true,
        isApproved: true,
        plays: 10000,
        likes: 8500,
        dislikes: 200,
        favorites: 3000,
        activePlayers: 150,
        createdAt: new Date()
    },
    {
        id: "game_tycoon_1",
        name: "Mining Tycoon",
        description: "Construye tu imperio minero",
        creator: "system",
        thumbnail: "⛏️",
        category: "tycoon",
        tags: ["tycoon", "mining", "building"],
        maxPlayers: 10,
        isPublic: true,
        isApproved: true,
        plays: 5000,
        likes: 4000,
        dislikes: 100,
        favorites: 1500,
        activePlayers: 50,
        createdAt: new Date()
    },
    {
        id: "game_racing_1",
        name: "Speed Racers",
        description: "Carreras de autos a máxima velocidad",
        creator: "system",
        thumbnail: "🏎️",
        category: "racing",
        tags: ["racing", "cars", "multiplayer"],
        maxPlayers: 20,
        isPublic: true,
        isApproved: true,
        plays: 8000,
        likes: 7000,
        dislikes: 150,
        favorites: 2500,
        activePlayers: 80,
        createdAt: new Date()
    }
]);

print("✅ MongoDB initialized successfully!");
print("📊 Created indexes for all collections");
print("🛒 Seeded shop items");
print("🎮 Seeded sample games");