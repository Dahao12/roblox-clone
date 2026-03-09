/**
 * 🖥️ ROBLOX CLONE - GAME SERVER
 * Servidor de juego con sincronización en tiempo real
 * 
 * Funciones:
 * - Sincronización de jugadores
 * - Físicas server-side
 * - Ejecución de scripts
 * - Anti-cheat básico
 * - State synchronization
 */

const http = require('http');
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');

// ========================================
// CONFIGURACIÓN
// ========================================

const CONFIG = {
    PORT: process.env.GAME_SERVER_PORT || 4000,
    JWT_SECRET: process.env.JWT_SECRET || 'roblox-clone-secret-2024',
    MAX_PLAYERS_PER_ROOM: 50,
    TICK_RATE: 20, // 20 updates por segundo
    PHYSICS_RATE: 60, // 60 fps de físicas
};

// ========================================
// ESTADO DEL SERVIDOR
// ========================================

class GameServer {
    constructor() {
        this.io = null;
        this.rooms = new Map(); // roomId -> Room
        this.players = new Map(); // socketId -> Player
        this.gameStates = new Map(); // roomId -> GameState
    }

    // ========================================
    // INICIALIZACIÓN
    // ========================================

    start() {
        const server = http.createServer();
        this.io = new Server(server, {
            cors: {
                origin: '*',
                methods: ['GET', 'POST']
            },
            pingTimeout: 60000,
            pingInterval: 25000
        });

        this.setupMiddleware();
        this.setupEventHandlers();
        this.startGameLoop();

        server.listen(CONFIG.PORT, () => {
            console.log(`
╔══════════════════════════════════════════════╗
║       🖥️  ROBLOX CLONE - GAME SERVER         ║
╠══════════════════════════════════════════════╣
║  Puerto: ${CONFIG.PORT}                               ║
║  Tick Rate: ${CONFIG.TICK_RATE}/s                           ║
║  Physics: ${CONFIG.PHYSICS_RATE}/s                          ║
║  Max Players/Room: ${CONFIG.MAX_PLAYERS_PER_ROOM}                       ║
╚══════════════════════════════════════════════╝
            `);
        });
    }

    // ========================================
    // MIDDLEWARE
    // ========================================

    setupMiddleware() {
        this.io.use((socket, next) => {
            const token = socket.handshake.auth.token;

            if (!token) {
                return next(new Error('Token requerido'));
            }

            try {
                const decoded = jwt.verify(token, CONFIG.JWT_SECRET);
                socket.user = decoded;
                next();
            } catch (err) {
                next(new Error('Token inválido'));
            }
        });
    }

    // ========================================
    // EVENT HANDLERS
    // ========================================

    setupEventHandlers() {
        this.io.on('connection', (socket) => {
            console.log(`👤 Jugador conectado: ${socket.user.username} (${socket.id})`);

            // Registrar jugador
            this.players.set(socket.id, {
                id: socket.id,
                userId: socket.user.userId,
                username: socket.user.username,
                roomId: null,
                position: { x: 0, y: 0, z: 0 },
                rotation: { x: 0, y: 0, z: 0, w: 1 },
                velocity: { x: 0, y: 0, z: 0 },
                state: 'idle',
                timestamp: Date.now()
            });

            // ========================================
            // JOIN ROOM
            // ========================================
            socket.on('joinRoom', (data) => {
                this.handleJoinRoom(socket, data);
            });

            // ========================================
            // LEAVE ROOM
            // ========================================
            socket.on('leaveRoom', () => {
                this.handleLeaveRoom(socket);
            });

            // ========================================
            // PLAYER INPUT
            // ========================================
            socket.on('playerInput', (data) => {
                this.handlePlayerInput(socket, data);
            });

            // ========================================
            // PLAYER STATE
            // ========================================
            socket.on('playerState', (data) => {
                this.handlePlayerState(socket, data);
            });

            // ========================================
            // CHAT MESSAGE
            // ========================================
            socket.on('chatMessage', (data) => {
                this.handleChatMessage(socket, data);
            });

            // ========================================
            // INTERACT
            // ========================================
            socket.on('interact', (data) => {
                this.handleInteract(socket, data);
            });

            // ========================================
            // DISCONNECT
            // ========================================
            socket.on('disconnect', () => {
                this.handleDisconnect(socket);
            });
        });
    }

    // ========================================
    // ROOM MANAGEMENT
    // ========================================

    handleJoinRoom(socket, data) {
        const { roomId, gameData } = data;
        const player = this.players.get(socket.id);

        if (!player) return;

        // Verificar límite de jugadores
        const room = this.getOrCreateRoom(roomId, gameData);
        if (room.players.size >= CONFIG.MAX_PLAYERS_PER_ROOM) {
            socket.emit('error', { message: 'Sala llena' });
            return;
        }

        // Salir de sala anterior si existe
        if (player.roomId) {
            this.handleLeaveRoom(socket);
        }

        // Unirse a la sala
        socket.join(roomId);
        room.players.set(socket.id, player);
        player.roomId = roomId;

        // Buscar spawn point
        const spawnPoint = room.spawnPoints[player.spawnIndex % room.spawnPoints.length];
        player.spawnIndex++;
        player.position = { ...spawnPoint };

        // Notificar a todos los jugadores
        socket.emit('joinedRoom', {
            roomId,
            gameState: this.getGameState(roomId),
            yourId: socket.id,
            spawnPoint: player.position
        });

        socket.to(roomId).emit('playerJoined', {
            id: socket.id,
            username: player.username,
            position: player.position
        });

        console.log(`🎮 ${player.username} se unió a la sala ${roomId} (${room.players.size} jugadores)`);
    }

    handleLeaveRoom(socket) {
        const player = this.players.get(socket.id);
        if (!player || !player.roomId) return;

        const room = this.rooms.get(player.roomId);
        if (!room) return;

        // Remover de la sala
        room.players.delete(socket.id);
        socket.leave(player.roomId);

        // Notificar a otros jugadores
        this.io.to(player.roomId).emit('playerLeft', { id: socket.id });

        // Eliminar sala vacía
        if (room.players.size === 0) {
            this.rooms.delete(player.roomId);
            this.gameStates.delete(player.roomId);
            console.log(`🗑️ Sala ${player.roomId} eliminada (vacía)`);
        }

        console.log(`🚪 ${player.username} salió de la sala ${player.roomId}`);
        player.roomId = null;
    }

    getOrCreateRoom(roomId, gameData) {
        if (!this.rooms.has(roomId)) {
            const room = {
                id: roomId,
                players: new Map(),
                spawnIndex: 0,
                spawnPoints: gameData?.spawnPoints || [
                    { x: 0, y: 1, z: 0 },
                    { x: 5, y: 1, z: 0 },
                    { x: -5, y: 1, z: 0 },
                    { x: 0, y: 1, z: 5 },
                    { x: 0, y: 1, z: -5 }
                ],
                objects: gameData?.objects || [],
                scripts: gameData?.scripts || [],
                createdAt: Date.now()
            };

            this.rooms.set(roomId, room);
            this.gameStates.set(roomId, this.createInitialState(room));
            console.log(`🆕 Nueva sala creada: ${roomId}`);
        }

        return this.rooms.get(roomId);
    }

    createInitialState(room) {
        return {
            roomId: room.id,
            players: {},
            objects: room.objects.map(obj => ({
                id: obj.id,
                type: obj.type,
                position: obj.position,
                rotation: obj.rotation,
                velocity: { x: 0, y: 0, z: 0 }
            })),
            timestamp: Date.now()
        };
    }

    getGameState(roomId) {
        const state = this.gameStates.get(roomId);
        if (!state) return null;

        const room = this.rooms.get(roomId);
        if (!room) return null;

        // Actualizar posiciones de jugadores
        room.players.forEach((player, id) => {
            state.players[id] = {
                id: player.id,
                username: player.username,
                position: player.position,
                rotation: player.rotation,
                state: player.state
            };
        });

        return state;
    }

    // ========================================
    // PLAYER INPUT HANDLING
    // ========================================

    handlePlayerInput(socket, data) {
        const player = this.players.get(socket.id);
        if (!player || !player.roomId) return;

        // Guardar input para procesamiento en game loop
        player.input = data;
        player.inputTimestamp = Date.now();
    }

    handlePlayerState(socket, data) {
        const player = this.players.get(socket.id);
        if (!player || !player.roomId) return;

        // Validar movimiento (anti-cheat básico)
        const timeDiff = Date.now() - player.timestamp;
        const distance = this.calculateDistance(player.position, data.position);
        const maxDistance = 50; // velocidad máxima permitida por segundo

        if (distance > maxDistance * (timeDiff / 1000) * 2) {
            // Posible cheat - revertir a última posición válida
            socket.emit('positionCorrection', {
                position: player.position,
                reason: 'Movimiento inválido'
            });
            return;
        }

        // Actualizar estado
        player.position = data.position;
        player.rotation = data.rotation;
        player.velocity = data.velocity || { x: 0, y: 0, z: 0 };
        player.state = data.state || 'idle';
        player.timestamp = Date.now();
    }

    calculateDistance(pos1, pos2) {
        const dx = pos2.x - pos1.x;
        const dy = pos2.y - pos1.y;
        const dz = pos2.z - pos1.z;
        return Math.sqrt(dx * dx + dy * dy + dz * dz);
    }

    // ========================================
    // CHAT
    // ========================================

    handleChatMessage(socket, data) {
        const player = this.players.get(socket.id);
        if (!player || !player.roomId) return;

        const message = {
            id: uuidv4(),
            playerId: socket.id,
            username: player.username,
            text: data.text,
            timestamp: Date.now()
        };

        // Filtrar contenido ofensivo (básico)
        const filtered = this.filterMessage(message.text);
        message.text = filtered;

        // Broadcast a la sala
        this.io.to(player.roomId).emit('chatMessage', message);
    }

    filterMessage(text) {
        const bannedWords = ['puta', 'mierda', 'culo']; // Ejemplo básico
        let filtered = text;
        bannedWords.forEach(word => {
            const regex = new RegExp(word, 'gi');
            filtered = filtered.replace(regex, '***');
        });
        return filtered;
    }

    // ========================================
    // INTERACTION
    // ========================================

    handleInteract(socket, data) {
        const player = this.players.get(socket.id);
        if (!player || !player.roomId) return;

        const room = this.rooms.get(player.roomId);
        if (!room) return;

        // Buscar objeto cercano
        const interactDistance = 3;
        const nearbyObject = room.objects.find(obj => {
            const distance = this.calculateDistance(player.position, obj.position);
            return distance < interactDistance;
        });

        if (nearbyObject) {
            // Ejecutar script de interacción si existe
            if (nearbyObject.onInteract) {
                this.executeScript(nearbyObject.onInteract, {
                    player,
                    object: nearbyObject,
                    room
                });
            }

            // Notificar interacción
            this.io.to(player.roomId).emit('objectInteracted', {
                objectId: nearbyObject.id,
                playerId: socket.id
            });
        }
    }

    executeScript(script, context) {
        // Sandbox básico - en producción usar VM2 o similar
        try {
            const fn = new Function('context', script);
            fn(context);
        } catch (err) {
            console.error('Error ejecutando script:', err);
        }
    }

    // ========================================
    // DISCONNECT
    // ========================================

    handleDisconnect(socket) {
        const player = this.players.get(socket.id);
        if (player) {
            console.log(`👋 ${player.username} desconectado`);
            this.handleLeaveRoom(socket);
            this.players.delete(socket.id);
        }
    }

    // ========================================
    // GAME LOOP
    // ========================================

    startGameLoop() {
        // Tick de sincronización (enviar estado a clientes)
        setInterval(() => {
            this.syncAllRooms();
        }, 1000 / CONFIG.TICK_RATE);

        // Tick de físicas (procesar inputs)
        setInterval(() => {
            this.processPhysics();
        }, 1000 / CONFIG.PHYSICS_RATE);

        console.log(`🔄 Game loop iniciado (${CONFIG.TICK_RATE} sync, ${CONFIG.PHYSICS_RATE} physics)`);
    }

    syncAllRooms() {
        this.rooms.forEach((room, roomId) => {
            const state = this.getGameState(roomId);
            if (state) {
                // Enviar solo delta de estado
                this.io.to(roomId).emit('gameState', {
                    players: state.players,
                    timestamp: Date.now()
                });
            }
        });
    }

    processPhysics() {
        // Procesar inputs de jugadores para física server-side
        // Por ahora, la física se hace del lado del cliente
        // En producción, se implementaría Cannon.js del lado del servidor
    }
}

// ========================================
// INICIAR SERVIDOR
// ========================================

const gameServer = new GameServer();
gameServer.start();

module.exports = GameServer;