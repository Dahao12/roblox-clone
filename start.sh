#!/bin/bash

echo "🎮 Iniciando Roblox Clone..."
echo ""

# Verificar si MongoDB está corriendo
if command -v mongod &> /dev/null; then
    echo "📊 Verificando MongoDB..."
    if ! pgrep -x "mongod" > /dev/null; then
        echo "⚠️  MongoDB no está corriendo. Iniciando..."
        mongod --dbpath /tmp/mongodb --fork --logpath /tmp/mongodb.log 2>/dev/null || echo "No se pudo iniciar MongoDB. Usando memoria."
    fi
fi

echo ""
echo "🚀 Iniciando servidor en http://localhost:3001"
echo "🎮 Iniciando cliente en http://localhost:3000"
echo ""
echo "Presiona Ctrl+C para detener"
echo ""

# Iniciar ambos
npx concurrently "cd server && node server.js" "cd client && npx http-server -p 3000 -c-1"