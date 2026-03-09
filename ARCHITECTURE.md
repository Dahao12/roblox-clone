# 🎮 Roblox Clone - Arquitectura Completa

```
┌─────────────────────────────────────────────────────────────────┐
│                         JUGADOR                                  │
│                    (Navegador / App)                            │
└───────────────────────────┬─────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│                      🎮 CLIENTE                                  │
│                    (Motor 3D WebGL)                             │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐           │
│  │Gráficos  │ │Físicas   │ │Animación │ │   UI     │           │
│  │Three.js  │ │Cannon.js │ │Mixamo    │ │  React   │           │
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘           │
│  ┌──────────────────────────────────────────────────┐           │
│  │              Script Runtime (Lua/JS)             │           │
│  └──────────────────────────────────────────────────┘           │
└───────────────────────────┬─────────────────────────────────────┘
                            │ WebSocket / HTTP
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│                      🌐 GATEWAY API                              │
│                    (Load Balancer + Auth)                       │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐           │
│  │  Rate    │ │   Auth   │ │ Routing  │ │  Cache   │           │
│  │ Limiting │ │  JWT     │ │          │ │  Redis   │           │
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘           │
└───────────────────────────┬─────────────────────────────────────┘
                            │
        ┌───────────────────┼───────────────────┐
        │                   │                   │
        ▼                   ▼                   ▼
┌───────────────┐   ┌───────────────┐   ┌───────────────┐
│ 👤 USER       │   │ 🎮 GAME       │   │ 💰 ECONOMY    │
│ SERVICE       │   │ SERVICE       │   │ SERVICE       │
│               │   │               │   │               │
│ • Cuentas     │   │ • Juegos      │   │ • Monedas     │
│ • Perfiles    │   │ • Salas       │   │ • Transacc.   │
│ • Amigos      │   │ • Matchmaking │   │ • Tienda      │
└───────┬───────┘   └───────┬───────┘   └───────┬───────┘
        │                   │                   │
        └───────────────────┼───────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│                      🗄️ BASES DE DATOS                          │
│                                                                  │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐           │
│  │ MongoDB  │ │  Redis   │ │  MySQL   │ │  S3/CDN  │           │
│  │Usuarios  │ │  Cache   │ │ Analytics│ │  Assets  │           │
│  │Juegos    │ │ Sessions │ │ Logs     │ │ Modelos  │           │
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘           │
└───────────────────────────┬─────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│                    🖥️ GAME SERVERS                               │
│                  (Múltiples instancias)                         │
│                                                                  │
│  ┌─────────────────────────────────────────────────┐            │
│  │  Game Server Instance #1                         │            │
│  │  ┌─────────┐ ┌─────────┐ ┌─────────┐            │            │
│  │  │ Físicas │ │ Scripts │ │Sync     │            │            │
│  │  │ Server  │ │ Runtime │ │Players  │            │            │
│  │  └─────────┘ └─────────┘ └─────────┘            │            │
│  │  Sala: "Survival Island" - 12/20 jugadores      │            │
│  └─────────────────────────────────────────────────┘            │
│                                                                  │
│  ┌─────────────────────────────────────────────────┐            │
│  │  Game Server Instance #2                         │            │
│  │  Sala: "Obby Challenge" - 45/50 jugadores       │            │
│  └─────────────────────────────────────────────────┘            │
│                                                                  │
│  ┌─────────────────────────────────────────────────┐            │
│  │  Game Server Instance #N...                      │            │
│  └─────────────────────────────────────────────────┘            │
└─────────────────────────────────────────────────────────────────┘
```

## 📁 Estructura del Proyecto

```
roblox-clone/
├── client/                    # 🎮 Cliente (Motor 3D)
│   ├── core/                  # Motor principal
│   │   ├── Engine.js          # Loop principal
│   │   ├── Renderer.js        # Three.js wrapper
│   │   ├── Physics.js         # Cannon.js wrapper
│   │   ├── Input.js           # Controles
│   │   └── Audio.js           # Sistema de audio
│   ├── entities/              # Entidades del juego
│   │   ├── Player.js          # Jugador
│   │   ├── NPC.js             # NPCs
│   │   └── Object.js          # Objetos
│   ├── ui/                    # Interfaz
│   │   ├── HUD.js             # Interfaz en juego
│   │   ├── Menu.js            # Menús
│   │   └── Chat.js            # Chat
│   ├── scripting/             # Sistema de scripts
│   │   ├── LuaEngine.js       # Motor Lua (fengari)
│   │   └── API.js             # API para scripts
│   └── index.html             # Punto de entrada
│
├── gateway/                   # 🌐 Gateway API
│   ├── server.js              # Servidor principal
│   ├── routes/                # Rutas
│   │   ├── auth.js            # Autenticación
│   │   ├── games.js           # Juegos
│   │   └── users.js           # Usuarios
│   └── middleware/            # Middleware
│       ├── rateLimit.js       # Rate limiting
│       └── auth.js            # Verificación JWT
│
├── services/                  # 🧠 Microservicios
│   ├── user-service/          # 👤 Usuarios
│   │   ├── server.js
│   │   └── models/
│   ├── game-service/          # 🎮 Juegos
│   │   ├── server.js
│   │   └── models/
│   ├── economy-service/       # 💰 Economía
│   │   ├── server.js
│   │   └── models/
│   └── chat-service/          # 💬 Chat
│       ├── server.js
│       └── models/
│
├── game-server/               # 🖥️ Game Servers
│   ├── server.js              # Servidor de juego
│   ├── physics/               # Físicas server-side
│   ├── scripting/             # Scripts del servidor
│   └── sync/                  # Sincronización
│
├── editor/                    # 🛠️ Editor de juegos
│   ├── index.html             # Interfaz del editor
│   ├── scenes/                # Panel de escenas
│   ├── hierarchy/             # Jerarquía de objetos
│   ├── inspector/             # Inspector de propiedades
│   └── scripting/             # Editor de scripts
│
├── platform/                  # 📱 Plataforma web
│   ├── index.html             # Página principal
│   ├── dashboard/             # Dashboard de usuario
│   ├── catalog/               # Catálogo de juegos
│   ├── profile/               # Perfil
│   └── shop/                  # Tienda
│
├── database/                  # 🗄️ Base de datos
│   ├── mongodb/               # Schemas MongoDB
│   ├── redis/                 # Cache Redis
│   └── migrations/            # Migraciones
│
├── cdn/                       # ☁️ CDN / Assets
│   ├── models/                # Modelos 3D
│   ├── textures/              # Texturas
│   ├── audio/                 # Audio
│   └── scripts/               # Scripts base
│
└── docker-compose.yml         # 🐳 Docker para todo
```

## 🔧 Tecnologías por Componente

| Componente | Tecnología | Propósito |
|------------|------------|-----------|
| **Cliente** | Three.js + Cannon.js | Motor 3D y físicas |
| **Gateway** | Express + http-proxy | API Gateway |
| **User Service** | Node.js + MongoDB | Gestión de usuarios |
| **Game Service** | Node.js + MongoDB | Gestión de juegos |
| **Economy Service** | Node.js + MySQL | Transacciones ACID |
| **Chat Service** | Node.js + Redis | Mensajería en tiempo real |
| **Game Server** | Node.js + Socket.IO | Servidores de juego |
| **Editor** | React + Three.js | Editor tipo Roblox Studio |
| **CDN** | Cloudflare / S3 | Assets estáticos |
| **Scripting** | Fengari (Lua in JS) | Sistema de scripts |

## 🔄 Flujo de Datos

```
Jugador hace clic en "Jugar"
         ↓
Cliente → Gateway: POST /api/games/join
         ↓
Gateway → Game Service: Buscar sala disponible
         ↓
Game Service → MongoDB: Obtener datos del juego
         ↓
Game Service → Gateway: URL del Game Server
         ↓
Gateway → Cliente: { serverUrl: "ws://game-1.cluster:3002" }
         ↓
Cliente → Game Server: WebSocket connect
         ↓
Game Server → Redis: Registrar jugador en sala
         ↓
Game Server → Cliente: Sincronizar estado inicial
         ↓
Cliente → Motor 3D: Renderizar mundo
```