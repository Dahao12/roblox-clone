# 🎮 Roblox Clone

Un clon completo de Roblox construido con tecnologías web modernas.

## 📋 Componentes

### 🎮 Cliente (Client)
Motor 3D basado en **Three.js** con física realista usando **Cannon.js**.

**Características:**
- Renderizado 3D WebGL
- Físicas en tiempo réel
- Sistema de animaciones
- Cámara en tercera persona
- Sistema de input (teclado/mouse)
- Scripting Lua (Fengari)

**Ubicación:** `/client`

### 🖥️ Game Server
Servidor de juego multiplayer con WebSocket.

**Características:**
- Sincronización de jugadores en tiempo real
- Físicas server-side
- Anti-cheat básico
- Salas (rooms) hasta 50 jugadores
- State synchronization

**Ubicación:** `/game-server`

### 🌐 Gateway API
Punto de entrada único para todas las peticiones.

**Características:**
- Rate limiting
- Autenticación JWT
- Routing a microservicios
- Cache con Redis
- WebSocket proxy

**Ubicación:** `/gateway`

### 👤 User Service
Microservicio de usuarios.

**APIs:**
- `POST /auth/register` - Registro
- `POST /auth/login` - Login
- `GET /auth/me` - Usuario actual
- `GET /users/:id` - Perfil público
- `GET/POST /users/:id/friends` - Amigos
- `GET/POST /users/:id/inventory` - Inventario

**Ubicación:** `/services/user-service`

### 🎮 Game Service
Microservicio de juegos.

**APIs:**
- `POST /games` - Crear juego
- `GET /games` - Lista de juegos
- `GET /games/:id` - Detalles
- `POST /games/:id/join` - Unirse a juego
- `POST /games/:id/like` - Like

**Ubicación:** `/services/game-service`

### 💰 Economy Service
Microservicio de economía.

**APIs:**
- `GET /wallet` - Wallet del usuario
- `POST /transactions/earn` - Ganar monedas
- `POST /transactions/spend` - Gastar monedas
- `POST /transactions/transfer` - Transferir
- `GET /shop` - Tienda
- `POST /shop/:id/purchase` - Comprar item

**Ubicación:** `/services/economy-service`

### 💬 Chat Service
Microservicio de chat.

**Características:**
- Chat privado
- Chat grupal
- Chat in-game
- Filtro de profanidad
- Rate limiting
- Presencia online

**Ubicación:** `/services/chat-service`

### 🛠️ Editor
Editor de juegos tipo Roblox Studio.

**Características:**
- Editor visual 3D
- Creación de objetos
- Transformaciones (mover, rotar, escalar)
- Editor de scripts Lua
- Publicar a la plataforma

**Ubicación:** `/editor`

## 🚀 Inicio Rápido

### Con Docker (Recomendado)

```bash
# Clonar y entrar al directorio
cd roblox-clone

# Levantar todos los servicios
docker-compose up -d

# Ver logs
docker-compose logs -f

# Servicios disponibles:
# - Cliente: http://localhost:8080
# - Editor: http://localhost:8081
# - Gateway: http://localhost:3000
# - User Service: http://localhost:3001
# - Game Service: http://localhost:3002
# - Economy Service: http://localhost:3003
# - Chat Service: http://localhost:3004
# - Game Server: ws://localhost:4000
# - MongoDB: localhost:27017
# - Redis: localhost:6379
# - MySQL: localhost:3306
```

### Sin Docker

```bash
# Instalar dependencias
npm install

# Iniciar MongoDB, Redis y MySQL localmente

# Iniciar servicios (en terminales separadas)
npm run dev:user     # User Service (3001)
npm run dev:game     # Game Service (3002)
npm run dev:economy  # Economy Service (3003)
npm run dev:chat     # Chat Service (3004)
npm run dev:gateway  # Gateway (3000)
npm run dev:game-server  # Game Server (4000)

# Cliente y Editor (servidores estáticos)
npm run dev:client   # Cliente (8080)
npm run dev:editor   # Editor (8081)
```

## 🗄️ Bases de Datos

### MongoDB
Usado para datos de usuarios, juegos, y sesiones.

**Colecciones:**
- `users` - Usuarios
- `games` - Juegos
- `playsessions` - Sesiones de juego
- `wallets` - Wallets
- `transactions` - Transacciones
- `shopitems` - Items de tienda
- `messages` - Mensajes de chat

### MySQL
Usado para analytics y transacciones ACID.

**Tablas:**
- `player_sessions` - Sesiones
- `game_events` - Eventos
- `daily_game_stats` - Estadísticas diarias
- `financial_transactions` - Transacciones financieras
- `admin_audit_log` - Log de auditoría

### Redis
Usado para cache y sesiones.

**Keys:**
- `user:{id}` - Cache de usuario
- `wallet:{id}` - Cache de wallet
- `chat:online` - Usuarios online
- `active_games` - Juegos activos

## 📁 Estructura del Proyecto

```
roblox-clone/
├── client/                 # Motor 3D del cliente
│   ├── index.html
│   ├── core/
│   │   └── Engine.js       # Motor principal
│   └── ...
├── editor/                 # Editor de juegos
│   ├── index.html
│   └── editor-script.js
├── gateway/                # API Gateway
│   └── server.js
├── game-server/            # Servidor de juego WebSocket
│   └── server.js
├── services/               # Microservicios
│   ├── user-service/
│   ├── game-service/
│   ├── economy-service/
│   └── chat-service/
├── database/               # Schemas de BD
│   ├── mongo-init.js
│   └── mysql-schema.sql
├── monitoring/             # Config de monitoreo
│   ├── prometheus.yml
│   └── grafana/
├── docker-compose.yml
├── Dockerfile.gateway
├── Dockerfile.service
├── Dockerfile.game-server
├── nginx.conf
├── package.json
└── ARCHITECTURE.md
```

## 🔧 Variables de Entorno

```bash
# Gateway
GATEWAY_PORT=3000
JWT_SECRET=tu-secreto-jwt
REDIS_URL=redis://localhost:6379

# Services
MONGODB_URI=mongodb://localhost:27017/roblox-clone
REDIS_URL=redis://localhost:6379

# Game Server
GAME_SERVER_PORT=4000
```

## 🧪 Testing

```bash
# Test rápido de APIs
curl http://localhost:3000/health
curl http://localhost:3001/health
curl http://localhost:3002/health
curl http://localhost:3003/health
curl http://localhost:3004/health

# Registrar usuario
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"username":"test","email":"test@test.com","password":"test123"}'

# Login
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"test","password":"test123"}'
```

## 📊 Monitoreo (Opcional)

```bash
# Iniciar con monitoreo
docker-compose --profile monitoring up -d

# Prometheus: http://localhost:9090
# Grafana: http://localhost:3001 (admin/admin123)
```

## 🔒 Seguridad

- Rate limiting en Gateway
- JWT para autenticación
- Filtro de profanidad en chat
- Validación de input
- Headers de seguridad (Helmet)
- Anti-cheat básico en Game Server

## 📝 Licencia

MIT