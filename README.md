# 🎮 Roblox Clone

Una plataforma de juegos tipo Roblox completamente funcional en el navegador.

## ✨ Características

### 🛠️ Editor 3D
- Crear juegos arrastrando objetos
- Mover, rotar y escalar objetos
- Cambiar colores y propiedades
- Guardar juegos en la nube
- Vista previa en tiempo real

### 🎮 Motor de Juego
- Movimiento WASD + mouse
- Físicas básicas
- Cámara en tercera persona
- Controles táctiles para móvil

### 👥 Multijugador
- Salas de juego en tiempo real
- Chat de texto
- Ver otros jugadores
- Socket.IO para sincronización

### 📱 Plataforma Web
- Crear cuenta de usuario
- Explorar juegos
- Sistema de monedas
- Categorías de juegos

## 🚀 Inicio Rápido

### Opción 1: Solo Frontend (sin backend)

```bash
cd client
npx http-server -p 3000
```

Abre http://localhost:3000 en tu navegador.

### Opción 2: Completo con Backend

```bash
# Instalar dependencias
npm install

# Iniciar MongoDB (requiere instalación previa)
mongod

# En otra terminal, iniciar servidor
cd server
node server.js

# En otra terminal, iniciar cliente
cd client
npx http-server -p 3000
```

## 📁 Estructura

```
roblox-clone/
├── client/
│   ├── index.html    # Página principal
│   └── app.js        # Lógica del frontend
├── server/
│   └── server.js     # Backend Node.js
├── package.json
└── README.md
```

## 🎯 Controles

### Editor
- **Click**: Seleccionar objeto
- **Click + arrastrar**: Mover objeto
- **Click derecho + arrastrar**: Rotar cámara
- **Scroll**: Zoom
- **Herramientas**: Mover (↔️), Rotar (🔄), Escalar (📐)

### Juego
- **WASD / Flechas**: Mover
- **Shift**: Correr
- **Mouse**: Mirar alrededor
- **Móvil**: Joystick táctil

## 🔧 Tecnologías

- **Frontend**: Three.js, HTML5, CSS3
- **Backend**: Node.js, Express, Socket.IO
- **Base de datos**: MongoDB (opcional, funciona sin ella)

## 📝 Próximas Mejoras

- [ ] Sistema de scripts para lógica de juego
- [ ] Editor de terreno
- [ ] Más objetos y assets
- [ ] Físicas realistas (Cannon.js)
- [ ] Sistema de amistades
- [ ] Tabla de clasificación
- [ ] Soporte para VR

## 📄 Licencia

MIT

---

Creado con ❤️ como proyecto de demostración.