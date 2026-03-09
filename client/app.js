/**
 * ROBLOX CLONE - CLIENT APP
 * Motor de juego + Editor + Multijugador
 */

// ========================================
// CONFIGURACIÓN GLOBAL
// ========================================

const API_BASE = 'http://localhost:3001/api';
const SOCKET_URL = 'http://localhost:3001';

let currentUser = null;
let socket = null;
let currentRoom = null;
let currentPage = 'login';

// ========================================
// UTILIDADES
// ========================================

function $(id) { return document.getElementById(id); }

function showToast(message, type = 'info') {
    const toast = $('toast');
    toast.textContent = message;
    toast.className = `toast show ${type}`;
    setTimeout(() => toast.classList.remove('show'), 3000);
}

// ========================================
// GESTIÓN DE PÁGINAS
// ========================================

function showPage(page) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    $(page + 'Page').classList.add('active');
    currentPage = page;

    // Mostrar/ocultar header
    $('mainHeader').style.display = (page === 'login' || page === 'register') ? 'none' : 'flex';

    // Inicializar páginas específicas
    if (page === 'home' || page === 'browse') {
        loadGames();
    } else if (page === 'editor') {
        initEditor();
    } else if (page === 'game') {
        // Se inicializa al unirse a un juego
    }
}

// ========================================
// AUTENTICACIÓN
// ========================================

async function handleLogin(e) {
    e.preventDefault();
    const username = $('loginUsername').value;
    const password = $('loginPassword').value;

    try {
        const res = await fetch(`${API_BASE}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });

        const data = await res.json();
        if (data.error) {
            showToast(data.error, 'error');
            return;
        }

        localStorage.setItem('token', data.token);
        currentUser = data.user;
        updateUserUI();
        showPage('home');
        showToast(`¡Bienvenido, ${username}!`, 'success');
    } catch (err) {
        // Fallback: modo offline
        currentUser = { username, avatar: '🧑', coins: 100 };
        localStorage.setItem('user', JSON.stringify(currentUser));
        updateUserUI();
        showPage('home');
        showToast('Modo offline activado', 'info');
    }
}

async function handleRegister(e) {
    e.preventDefault();
    const username = $('regUsername').value;
    const email = $('regEmail').value;
    const password = $('regPassword').value;

    try {
        const res = await fetch(`${API_BASE}/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, email, password })
        });

        const data = await res.json();
        if (data.error) {
            showToast(data.error, 'error');
            return;
        }

        localStorage.setItem('token', data.token);
        currentUser = data.user;
        updateUserUI();
        showPage('home');
        showToast(`¡Cuenta creada, ${username}!`, 'success');
    } catch (err) {
        // Fallback: modo offline
        currentUser = { username, email, avatar: '🧑', coins: 100 };
        localStorage.setItem('user', JSON.stringify(currentUser));
        updateUserUI();
        showPage('home');
        showToast('Cuenta creada (modo offline)', 'success');
    }
}

function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    currentUser = null;
    showPage('login');
}

function updateUserUI() {
    if (currentUser) {
        $('userAvatar').textContent = currentUser.avatar || '🧑';
        $('userName').textContent = currentUser.username;
        $('userCoins').textContent = currentUser.coins || 0;
    }
}

// ========================================
// JUEGOS - LISTA
// ========================================

const GAMES_DATA = [
    { id: 'DEMO1', name: 'Survival Island', description: 'Sobrevive en una isla llena de peligros', creator: 'Admin', category: 'adventure', thumbnail: '🏝️', plays: 15420, likes: 3421, maxPlayers: 20 },
    { id: 'DEMO2', name: 'Escape the Haunted House', description: 'Escapa de la casa embrujada', creator: 'Admin', category: 'horror', thumbnail: '🏚️', plays: 8932, likes: 2156, maxPlayers: 10 },
    { id: 'DEMO3', name: 'Speed Run 100', description: 'Completa 100 niveles en el menor tiempo', creator: 'Admin', category: 'obby', thumbnail: '🏃', plays: 45210, likes: 12034, maxPlayers: 50 },
    { id: 'DEMO4', name: 'City Tycoon', description: 'Construye tu imperio', creator: 'Admin', category: 'tycoon', thumbnail: '🏙️', plays: 23456, likes: 5678, maxPlayers: 30 },
    { id: 'DEMO5', name: 'Turbo Racing', description: 'Carreras de alta velocidad', creator: 'Admin', category: 'racing', thumbnail: '🏎️', plays: 31245, likes: 7890, maxPlayers: 16 },
    { id: 'DEMO6', name: 'Zombie Apocalypse', description: 'Sobrevive a las hordas de zombis', creator: 'Admin', category: 'horror', thumbnail: '🧟', plays: 18765, likes: 4321, maxPlayers: 20 }
];

async function loadGames() {
    const container = currentPage === 'home' ? $('gamesGrid') : $('browseGrid');

    try {
        const res = await fetch(`${API_BASE}/games`);
        let games = await res.json();

        if (games.length === 0) {
            games = GAMES_DATA;
        }

        renderGames(games, container);
    } catch (err) {
        // Fallback: juegos demo
        renderGames(GAMES_DATA, container);
    }
}

function renderGames(games, container) {
    container.innerHTML = games.map(game => `
        <div class="game-card" onclick="joinGame('${game.id}', '${game.name}')">
            <div class="game-thumb" style="background: linear-gradient(135deg, ${getCategoryColor(game.category)}, #1a1a2e);">
                <span style="font-size: 4rem;">${game.thumbnail || '🎮'}</span>
                ${game.plays > 10000 ? '<span class="game-badge">🔥 HOT</span>' : game.plays > 1000 ? '<span class="game-badge" style="background: #48dbfb;">⭐ Popular</span>' : ''}
            </div>
            <div class="game-info">
                <div class="game-title">${game.name}</div>
                <div class="game-creator">por ${game.creator}</div>
                <div class="game-stats">
                    <span>▶ ${formatNumber(game.plays)}</span>
                    <span>👍 ${formatNumber(game.likes)}</span>
                </div>
            </div>
        </div>
    `).join('');
}

function getCategoryColor(cat) {
    const colors = {
        adventure: '#27ae60',
        horror: '#8e44ad',
        racing: '#e74c3c',
        obby: '#3498db',
        tycoon: '#f39c12'
    };
    return colors[cat] || '#667eea';
}

function formatNumber(n) {
    if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
    if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
    return n;
}

function filterGames(cat) {
    document.querySelectorAll('.cat-btn').forEach(b => b.classList.remove('active'));
    event.target.classList.add('active');

    if (cat === 'all') {
        loadGames();
    } else {
        const filtered = GAMES_DATA.filter(g => g.category === cat);
        const container = currentPage === 'home' ? $('gamesGrid') : $('browseGrid');
        renderGames(filtered, container);
    }
}

// ========================================
// CREAR JUEGO
// ========================================

function openCreateModal() {
    $('createModal').classList.add('active');
}

function closeModal() {
    $('createModal').classList.remove('active');
}

async function createNewGame() {
    const name = $('newGameName').value || 'Mi Nuevo Juego';
    const description = $('newGameDesc').value || '';
    const category = $('newGameCat').value;
    const thumbnail = ['🎮', '🎯', '🎲', '🎪', '🏰', '🎢'][Math.floor(Math.random() * 6)];

    try {
        const res = await fetch(`${API_BASE}/games`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name, description, category, thumbnail,
                creator: currentUser?.username || 'Guest',
                data: { objects: [], spawnPoint: { x: 0, y: 1, z: 0 } }
            })
        });

        const game = await res.json();
        currentGameId = game.id;
        closeModal();
        showPage('editor');
        showToast('Juego creado', 'success');
    } catch (err) {
        // Fallback
        currentGameId = 'GAME' + Math.random().toString(36).substr(2, 6).toUpperCase();
        closeModal();
        showPage('editor');
        showToast('Juego creado (offline)', 'success');
    }
}

// ========================================
// EDITOR 3D
// ========================================

let editorScene, editorCamera, editorRenderer;
let editorObjects = [];
let selectedObject = null;
let currentTool = 'move';
let gridHelper, gridEnabled = true;
let undoStack = [];
let currentGameId = null;
let editorActive = false;

function initEditor() {
    if (editorActive) return;
    editorActive = true;

    const canvas = $('editorCanvas');

    // Scene
    editorScene = new THREE.Scene();
    editorScene.background = new THREE.Color(0x1a1a2e);

    // Camera
    editorCamera = new THREE.PerspectiveCamera(75, canvas.clientWidth / canvas.clientHeight, 0.1, 1000);
    editorCamera.position.set(10, 10, 10);
    editorCamera.lookAt(0, 0, 0);

    // Renderer
    editorRenderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    editorRenderer.setSize(canvas.clientWidth, canvas.clientHeight);
    editorRenderer.shadowMap.enabled = true;

    // Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    editorScene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
    dirLight.position.set(10, 20, 10);
    dirLight.castShadow = true;
    editorScene.add(dirLight);

    // Grid
    gridHelper = new THREE.GridHelper(100, 100, 0x444444, 0x222222);
    editorScene.add(gridHelper);

    // Floor
    const floorGeo = new THREE.PlaneGeometry(100, 100);
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x2a2a4e });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    floor.userData.isFloor = true;
    editorScene.add(floor);

    // Spawn point
    addObject('spawn');

    // Raycaster para selección
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    canvas.addEventListener('click', (e) => {
        const rect = canvas.getBoundingClientRect();
        mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(mouse, editorCamera);
        const intersects = raycaster.intersectObjects(editorObjects.map(o => o.mesh));

        if (intersects.length > 0) {
            selectObject(editorObjects.find(o => o.mesh === intersects[0].object));
        } else {
            selectObject(null);
        }
    });

    // Controls
    canvas.addEventListener('contextmenu', e => e.preventDefault());

    let isDragging = false;
    let previousMousePosition = { x: 0, y: 0 };

    canvas.addEventListener('mousedown', (e) => {
        if (e.button === 2 || e.button === 1) {
            isDragging = true;
            previousMousePosition = { x: e.clientX, y: e.clientY };
        }
    });

    canvas.addEventListener('mousemove', (e) => {
        if (isDragging && selectedObject && currentTool === 'move') {
            // Mover objeto seleccionado
            const deltaX = e.clientX - previousMousePosition.x;
            const deltaZ = e.clientY - previousMousePosition.y;
            selectedObject.mesh.position.x += deltaX * 0.05;
            selectedObject.mesh.position.z += deltaZ * 0.05;
            updatePropertiesPanel();
        } else if (isDragging) {
            // Rotar cámara
            const deltaX = e.clientX - previousMousePosition.x;
            const deltaY = e.clientY - previousMousePosition.y;

            const spherical = new THREE.Spherical();
            spherical.setFromVector3(editorCamera.position);
            spherical.theta -= deltaX * 0.01;
            spherical.phi -= deltaY * 0.01;
            spherical.phi = Math.max(0.1, Math.min(Math.PI - 0.1, spherical.phi));

            editorCamera.position.setFromSpherical(spherical);
            editorCamera.lookAt(0, 0, 0);
        }

        previousMousePosition = { x: e.clientX, y: e.clientY };
    });

    canvas.addEventListener('mouseup', () => { isDragging = false; });

    canvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        const factor = e.deltaY > 0 ? 1.1 : 0.9;
        editorCamera.position.multiplyScalar(factor);
    });

    // Window resize
    window.addEventListener('resize', () => {
        if (!editorActive) return;
        editorCamera.aspect = canvas.clientWidth / canvas.clientHeight;
        editorCamera.updateProjectionMatrix();
        editorRenderer.setSize(canvas.clientWidth, canvas.clientHeight);
    });

    // Animation loop
    editorLoop();
}

function editorLoop() {
    if (!editorActive) return;
    requestAnimationFrame(editorLoop);

    // Rotar objetos animados
    editorObjects.forEach(obj => {
        if (obj.animate) {
            obj.mesh.rotation.y += 0.01;
        }
    });

    editorRenderer.render(editorScene, editorCamera);
}

function addObject(type) {
    let geometry, material, mesh;
    const id = 'obj_' + Date.now();

    switch (type) {
        case 'cube':
            geometry = new THREE.BoxGeometry(1, 1, 1);
            material = new THREE.MeshStandardMaterial({ color: 0x48dbfb });
            mesh = new THREE.Mesh(geometry, material);
            break;

        case 'sphere':
            geometry = new THREE.SphereGeometry(0.5, 16, 16);
            material = new THREE.MeshStandardMaterial({ color: 0xe74c3c });
            mesh = new THREE.Mesh(geometry, material);
            break;

        case 'cylinder':
            geometry = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
            material = new THREE.MeshStandardMaterial({ color: 0x2ecc71 });
            mesh = new THREE.Mesh(geometry, material);
            break;

        case 'cone':
            geometry = new THREE.ConeGeometry(0.5, 1, 16);
            material = new THREE.MeshStandardMaterial({ color: 0xf1c40f });
            mesh = new THREE.Mesh(geometry, material);
            break;

        case 'plane':
            geometry = new THREE.PlaneGeometry(2, 2);
            material = new THREE.MeshStandardMaterial({ color: 0x95a5a6, side: THREE.DoubleSide });
            mesh = new THREE.Mesh(geometry, material);
            mesh.rotation.x = -Math.PI / 2;
            break;

        case 'tree':
            // Trunk
            const trunkGeo = new THREE.CylinderGeometry(0.2, 0.3, 1.5, 8);
            const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8B4513 });
            const trunk = new THREE.Mesh(trunkGeo, trunkMat);
            trunk.position.y = 0.75;

            // Leaves
            const leavesGeo = new THREE.SphereGeometry(1, 8, 8);
            const leavesMat = new THREE.MeshStandardMaterial({ color: 0x228B22 });
            const leaves = new THREE.Mesh(leavesGeo, leavesMat);
            leaves.position.y = 2;

            mesh = new THREE.Group();
            mesh.add(trunk);
            mesh.add(leaves);
            break;

        case 'house':
            // Base
            const baseGeo = new THREE.BoxGeometry(2, 1.5, 2);
            const baseMat = new THREE.MeshStandardMaterial({ color: 0xDEB887 });
            const base = new THREE.Mesh(baseGeo, baseMat);
            base.position.y = 0.75;

            // Roof
            const roofGeo = new THREE.ConeGeometry(1.5, 1, 4);
            const roofMat = new THREE.MeshStandardMaterial({ color: 0xB22222 });
            const roof = new THREE.Mesh(roofGeo, roofMat);
            roof.position.y = 2;
            roof.rotation.y = Math.PI / 4;

            mesh = new THREE.Group();
            mesh.add(base);
            mesh.add(roof);
            break;

        case 'spawn':
            geometry = new THREE.CylinderGeometry(0.5, 0.5, 0.1, 16);
            material = new THREE.MeshStandardMaterial({ color: 0x00ff00, transparent: true, opacity: 0.5 });
            mesh = new THREE.Mesh(geometry, material);
            mesh.position.y = 0.05;

            // Glow ring
            const ringGeo = new THREE.TorusGeometry(0.6, 0.05, 8, 32);
            const ringMat = new THREE.MeshBasicMaterial({ color: 0x00ff00 });
            const ring = new THREE.Mesh(ringGeo, ringMat);
            ring.rotation.x = Math.PI / 2;
            ring.position.y = 0.1;
            mesh.add(ring);
            break;

        case 'light':
            const pointLight = new THREE.PointLight(0xffffaa, 1, 10);
            pointLight.position.y = 3;

            // Helper sphere
            geometry = new THREE.SphereGeometry(0.2, 8, 8);
            material = new THREE.MeshBasicMaterial({ color: 0xffff00 });
            mesh = new THREE.Mesh(geometry, material);
            mesh.add(pointLight);
            break;

        default:
            geometry = new THREE.BoxGeometry(1, 1, 1);
            material = new THREE.MeshStandardMaterial({ color: 0x48dbfb });
            mesh = new THREE.Mesh(geometry, material);
    }

    mesh.position.set(0, 0.5, 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const obj = {
        id,
        type,
        mesh,
        name: type.charAt(0).toUpperCase() + type.slice(1),
        position: { x: 0, y: 0.5, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 },
        color: material?.color?.getHex?.() || 0xffffff,
        animate: type === 'spawn'
    };

    editorObjects.push(obj);
    editorScene.add(mesh);

    // Guardar para deshacer
    undoStack.push({ action: 'add', object: obj });

    selectObject(obj);
    showToast(`${obj.name} añadido`, 'success');
}

function selectObject(obj) {
    // Deseleccionar anterior
    if (selectedObject) {
        if (selectedObject.mesh.material) {
            selectedObject.mesh.material.emissive?.setHex(0x000000);
        }
    }

    selectedObject = obj;

    if (obj) {
        if (obj.mesh.material && obj.mesh.material.emissive) {
            obj.mesh.material.emissive.setHex(0x333333);
        }
    }

    updatePropertiesPanel();
}

function updatePropertiesPanel() {
    const panel = $('propertiesPanel');

    if (!selectedObject) {
        panel.innerHTML = '<p style="color: #666;">Selecciona un objeto para editar sus propiedades</p>';
        return;
    }

    const obj = selectedObject;
    panel.innerHTML = `
        <div class="prop-item">
            <label>Nombre</label>
            <input type="text" value="${obj.name}" onchange="updateObjectProp('name', this.value)">
        </div>
        <div class="prop-item">
            <label>Posición X</label>
            <input type="number" step="0.5" value="${obj.mesh.position.x.toFixed(2)}" onchange="updateObjectProp('x', this.value)">
        </div>
        <div class="prop-item">
            <label>Posición Y</label>
            <input type="number" step="0.5" value="${obj.mesh.position.y.toFixed(2)}" onchange="updateObjectProp('y', this.value)">
        </div>
        <div class="prop-item">
            <label>Posición Z</label>
            <input type="number" step="0.5" value="${obj.mesh.position.z.toFixed(2)}" onchange="updateObjectProp('z', this.value)">
        </div>
        <div class="prop-item">
            <label>Escala</label>
            <input type="number" step="0.1" min="0.1" value="${obj.mesh.scale.x.toFixed(2)}" onchange="updateObjectProp('scale', this.value)">
        </div>
        <div class="prop-item">
            <label>Color</label>
            <input type="color" value="#${obj.color.toString(16).padStart(6, '0')}" onchange="updateObjectProp('color', this.value)">
        </div>
    `;
}

function updateObjectProp(prop, value) {
    if (!selectedObject) return;

    switch (prop) {
        case 'name':
            selectedObject.name = value;
            break;
        case 'x':
            selectedObject.mesh.position.x = parseFloat(value);
            break;
        case 'y':
            selectedObject.mesh.position.y = parseFloat(value);
            break;
        case 'z':
            selectedObject.mesh.position.z = parseFloat(value);
            break;
        case 'scale':
            const s = parseFloat(value);
            selectedObject.mesh.scale.set(s, s, s);
            break;
        case 'color':
            const color = parseInt(value.replace('#', ''), 16);
            selectedObject.color = color;
            if (selectedObject.mesh.material) {
                selectedObject.mesh.material.color.setHex(color);
            }
            break;
    }

    undoStack.push({ action: 'modify', object: selectedObject });
}

function setTool(tool) {
    currentTool = tool;
    document.querySelectorAll('.editor-tools .tool-btn').forEach(b => b.classList.remove('active'));
    $('tool-' + tool)?.classList.add('active');
}

function deleteSelected() {
    if (!selectedObject) {
        showToast('Selecciona un objeto primero', 'error');
        return;
    }

    editorScene.remove(selectedObject.mesh);
    editorObjects = editorObjects.filter(o => o.id !== selectedObject.id);
    undoStack.push({ action: 'delete', object: selectedObject });
    selectObject(null);
    showToast('Objeto eliminado', 'success');
}

function editorUndo() {
    const lastAction = undoStack.pop();
    if (!lastAction) {
        showToast('Nada que deshacer', 'info');
        return;
    }

    if (lastAction.action === 'add') {
        editorScene.remove(lastAction.object.mesh);
        editorObjects = editorObjects.filter(o => o.id !== lastAction.object.id);
    }

    showToast('Deshacer', 'success');
}

function toggleGrid() {
    gridEnabled = !gridEnabled;
    gridHelper.visible = gridEnabled;
    showToast(gridEnabled ? 'Grilla activada' : 'Grilla desactivada', 'info');
}

function toggleSnap() {
    showToast('Snap activado (simulado)', 'info');
}

async function saveGame() {
    const data = {
        objects: editorObjects.map(o => ({
            id: o.id,
            type: o.type,
            name: o.name,
            position: { x: o.mesh.position.x, y: o.mesh.position.y, z: o.mesh.position.z },
            rotation: { x: o.mesh.rotation.x, y: o.mesh.rotation.y, z: o.mesh.rotation.z },
            scale: { x: o.mesh.scale.x, y: o.mesh.scale.y, z: o.mesh.scale.z },
            color: o.color
        })),
        spawnPoint: editorObjects.find(o => o.type === 'spawn')?.mesh?.position || { x: 0, y: 1, z: 0 }
    };

    try {
        if (currentGameId) {
            await fetch(`${API_BASE}/games/${currentGameId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ data })
            });
        }
        showToast('Juego guardado', 'success');
    } catch (err) {
        // Guardar en localStorage como fallback
        localStorage.setItem('savedGame_' + (currentGameId || 'draft'), JSON.stringify(data));
        showToast('Juego guardado localmente', 'success');
    }
}

function testGame() {
    saveGame();
    currentGameData = {
        objects: editorObjects.map(o => ({
            id: o.id,
            type: o.type,
            position: { x: o.mesh.position.x, y: o.mesh.position.y, z: o.mesh.position.z },
            rotation: { x: o.mesh.rotation.x, y: o.mesh.rotation.y, z: o.mesh.rotation.z },
            scale: { x: o.mesh.scale.x, y: o.mesh.scale.y, z: o.mesh.scale.z },
            color: o.color
        }))
    };
    joinGame(currentGameId || 'test', 'Test');
}

// ========================================
// MOTOR DE JUEGO
// ========================================

let gameScene, gameCamera, gameRenderer;
let gamePlayer, gameObjects = [], otherPlayers = {};
let gameActive = false;
let currentGameData = null;
let gameHealth = 100, gameScore = 0;
let keys = {};

function joinGame(gameId, gameName) {
    currentRoom = gameId;

    // Incrementar jugadas
    fetch(`${API_BASE}/games/${gameId}/play`, { method: 'POST' }).catch(() => {});

    showPage('game');
    initGameEngine();
    connectToRoom(gameId);

    showToast(`Uniéndose a "${gameName}"...`, 'info');
}

function initGameEngine() {
    if (gameActive) return;
    gameActive = true;

    const canvas = $('gameCanvas');

    // Scene
    gameScene = new THREE.Scene();
    gameScene.background = new THREE.Color(0x87CEEB);
    gameScene.fog = new THREE.Fog(0x87CEEB, 50, 200);

    // Camera
    gameCamera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    gameCamera.position.set(0, 5, 10);

    // Renderer
    gameRenderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    gameRenderer.setSize(window.innerWidth, window.innerHeight);
    gameRenderer.shadowMap.enabled = true;

    // Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    gameScene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
    dirLight.position.set(50, 100, 50);
    dirLight.castShadow = true;
    gameScene.add(dirLight);

    // Floor
    const floorGeo = new THREE.PlaneGeometry(200, 200);
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x3d9140 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    gameScene.add(floor);

    // Player
    createPlayer();

    // Load game objects
    loadGameObjects();

    // Controls
    document.addEventListener('keydown', e => keys[e.code] = true);
    document.addEventListener('keyup', e => keys[e.code] = false);

    // Mobile controls
    setupMobileControls();

    // Window resize
    window.addEventListener('resize', () => {
        if (!gameActive) return;
        gameCamera.aspect = window.innerWidth / window.innerHeight;
        gameCamera.updateProjectionMatrix();
        gameRenderer.setSize(window.innerWidth, window.innerHeight);
    });

    // Game loop
    gameLoop();
}

function createPlayer() {
    const skinColor = 0x3498db; // TODO: usar skin del usuario

    gamePlayer = new THREE.Group();

    // Body
    const bodyGeo = new THREE.CylinderGeometry(0.4, 0.5, 1.2, 8);
    const bodyMat = new THREE.MeshStandardMaterial({ color: skinColor });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.6;
    body.castShadow = true;
    gamePlayer.add(body);

    // Head
    const headGeo = new THREE.SphereGeometry(0.35, 8, 8);
    const headMat = new THREE.MeshStandardMaterial({ color: 0xf5d0a9 });
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.y = 1.5;
    head.castShadow = true;
    gamePlayer.add(head);

    gamePlayer.position.set(0, 0, 0);
    gameScene.add(gamePlayer);
}

function loadGameObjects() {
    // Si hay datos del editor, cargarlos
    if (currentGameData?.objects) {
        currentGameData.objects.forEach(obj => {
            createGameWorldObject(obj);
        });
    } else {
        // Crear mundo demo
        createDemoWorld();
    }
}

function createGameWorldObject(data) {
    let geometry, material, mesh;

    switch (data.type) {
        case 'cube':
            geometry = new THREE.BoxGeometry(1, 1, 1);
            material = new THREE.MeshStandardMaterial({ color: data.color || 0x48dbfb });
            break;
        case 'sphere':
            geometry = new THREE.SphereGeometry(0.5, 16, 16);
            material = new THREE.MeshStandardMaterial({ color: data.color || 0xe74c3c });
            break;
        case 'cylinder':
            geometry = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
            material = new THREE.MeshStandardMaterial({ color: data.color || 0x2ecc71 });
            break;
        case 'cone':
            geometry = new THREE.ConeGeometry(0.5, 1, 16);
            material = new THREE.MeshStandardMaterial({ color: data.color || 0xf1c40f });
            break;
        default:
            geometry = new THREE.BoxGeometry(1, 1, 1);
            material = new THREE.MeshStandardMaterial({ color: data.color || 0x888888 });
    }

    mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(data.position.x, data.position.y, data.position.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    gameScene.add(mesh);
    gameObjects.push(mesh);
}

function createDemoWorld() {
    // Árboles
    for (let i = 0; i < 20; i++) {
        const x = (Math.random() - 0.5) * 100;
        const z = (Math.random() - 0.5) * 100;

        const trunk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.2, 0.3, 2),
            new THREE.MeshStandardMaterial({ color: 0x8B4513 })
        );
        trunk.position.set(x, 1, z);

        const leaves = new THREE.Mesh(
            new THREE.SphereGeometry(1),
            new THREE.MeshStandardMaterial({ color: 0x228B22 })
        );
        leaves.position.set(x, 2.5, z);

        gameScene.add(trunk);
        gameScene.add(leaves);
    }

    // Rocas
    for (let i = 0; i < 10; i++) {
        const rock = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.5 + Math.random()),
            new THREE.MeshStandardMaterial({ color: 0x888888 })
        );
        rock.position.set(
            (Math.random() - 0.5) * 80,
            0.5,
            (Math.random() - 0.5) * 80
        );
        rock.rotation.set(Math.random(), Math.random(), Math.random());
        rock.castShadow = true;
        gameScene.add(rock);
    }
}

function gameLoop() {
    if (!gameActive) return;
    requestAnimationFrame(gameLoop);

    // Input
    const speed = keys['ShiftLeft'] || keys['ShiftRight'] ? 0.2 : 0.1;
    let dx = 0, dz = 0;

    if (keys['KeyW'] || keys['ArrowUp']) dz = -speed;
    if (keys['KeyS'] || keys['ArrowDown']) dz = speed;
    if (keys['KeyA'] || keys['ArrowLeft']) dx = -speed;
    if (keys['KeyD'] || keys['ArrowRight']) dx = speed;

    // Normalizar
    if (dx !== 0 && dz !== 0) {
        dx *= 0.707;
        dz *= 0.707;
    }

    // Mover jugador
    gamePlayer.position.x += dx;
    gamePlayer.position.z += dz;

    // Rotar hacia dirección
    if (dx !== 0 || dz !== 0) {
        gamePlayer.rotation.y = Math.atan2(dx, dz);
    }

    // Límites
    gamePlayer.position.x = Math.max(-95, Math.min(95, gamePlayer.position.x));
    gamePlayer.position.z = Math.max(-95, Math.min(95, gamePlayer.position.z));

    // Enviar posición a otros jugadores
    if (socket && currentRoom) {
        socket.emit('playerMove', {
            roomId: currentRoom,
            position: {
                x: gamePlayer.position.x,
                y: gamePlayer.position.y,
                z: gamePlayer.position.z
            },
            rotation: gamePlayer.rotation.y
        });
    }

    // Cámara sigue al jugador
    gameCamera.position.x = gamePlayer.position.x;
    gameCamera.position.z = gamePlayer.position.z + 10;
    gameCamera.lookAt(gamePlayer.position);

    gameRenderer.render(gameScene, gameCamera);
}

function setupMobileControls() {
    const joystick = $('joystick');
    const knob = $('joystickKnob');
    if (!joystick) return;

    let joystickActive = false;

    joystick.addEventListener('touchstart', e => {
        e.preventDefault();
        joystickActive = true;
    });

    joystick.addEventListener('touchmove', e => {
        e.preventDefault();
        const touch = e.touches[0];
        const rect = joystick.getBoundingClientRect();
        const x = (touch.clientX - rect.left - rect.width / 2) / (rect.width / 2);
        const y = (touch.clientY - rect.top - rect.height / 2) / (rect.height / 2);

        knob.style.transform = `translate(calc(-50% + ${x * 30}px), calc(-50% + ${y * 30}px))`;

        keys['KeyW'] = y < -0.3;
        keys['KeyS'] = y > 0.3;
        keys['KeyA'] = x < -0.3;
        keys['KeyD'] = x > 0.3;
    });

    joystick.addEventListener('touchend', e => {
        e.preventDefault();
        joystickActive = false;
        knob.style.transform = 'translate(-50%, -50%)';
        keys['KeyW'] = false;
        keys['KeyS'] = false;
        keys['KeyA'] = false;
        keys['KeyD'] = false;
    });
}

function leaveGame() {
    gameActive = false;
    if (socket && currentRoom) {
        socket.emit('leaveRoom');
    }
    currentRoom = null;
    showPage('home');
}

// ========================================
// MULTIJUGADOR (Socket.IO)
// ========================================

function connectToRoom(roomId) {
    if (!socket) {
        socket = io(SOCKET_URL);
        setupSocketListeners();
    }

    socket.emit('joinRoom', {
        roomId,
        username: currentUser?.username || 'Guest',
        avatar: currentUser?.avatar || '🧑'
    });
}

function setupSocketListeners() {
    socket.on('playerJoined', player => {
        console.log('👤 Jugador unido:', player.username);

        // Crear modelo del otro jugador
        const otherPlayer = createOtherPlayer(player);
        otherPlayers[player.id] = otherPlayer;
        gameScene.add(otherPlayer.mesh);

        updatePlayersList();
    });

    socket.on('playerMoved', data => {
        const other = otherPlayers[data.id];
        if (other && other.mesh) {
            other.mesh.position.set(data.position.x, data.position.y, data.position.z);
            other.mesh.rotation.y = data.rotation;
        }
    });

    socket.on('playerLeft', playerId => {
        if (otherPlayers[playerId]) {
            gameScene.remove(otherPlayers[playerId].mesh);
            delete otherPlayers[playerId];
            updatePlayersList();
        }
    });

    socket.on('playersList', players => {
        // Limpiar jugadores existentes
        Object.values(otherPlayers).forEach(p => gameScene.remove(p.mesh));
        otherPlayers = {};

        // Crear nuevos jugadores
        players.forEach(p => {
            if (p.id !== socket.id) {
                const other = createOtherPlayer(p);
                otherPlayers[p.id] = other;
                gameScene.add(other.mesh);
            }
        });

        updatePlayersList();
    });

    socket.on('chatMessage', msg => {
        addChatMessage(msg.username, msg.avatar, msg.message);
    });

    socket.on('roomUpdate', room => {
        console.log('🎮 Sala actualizada:', room);
    });
}

function createOtherPlayer(data) {
    const group = new THREE.Group();

    const bodyGeo = new THREE.CylinderGeometry(0.4, 0.5, 1.2, 8);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xe74c3c });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.6;
    group.add(body);

    const headGeo = new THREE.SphereGeometry(0.35, 8, 8);
    const headMat = new THREE.MeshStandardMaterial({ color: 0xf5d0a9 });
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.y = 1.5;
    group.add(head);

    // Nombre sobre la cabeza
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = '#fff';
    ctx.font = '24px Arial';
    ctx.textAlign = 'center';
    ctx.fillText(data.username, 128, 40);

    const texture = new THREE.CanvasTexture(canvas);
    const spriteMat = new THREE.SpriteMaterial({ map: texture });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.position.y = 2.5;
    sprite.scale.set(2, 0.5, 1);
    group.add(sprite);

    group.position.set(data.position?.x || 0, data.position?.y || 0, data.position?.z || 0);

    return { mesh: group, username: data.username };
}

function updatePlayersList() {
    const list = $('playersList');
    const players = Object.values(otherPlayers);

    list.innerHTML = `
        <div class="player-item host">${currentUser?.avatar || '🧑'} ${currentUser?.username || 'Guest'} (tú)</div>
        ${players.map(p => `<div class="player-item">🧑 ${p.username}</div>`).join('')}
    `;
}

function sendChat() {
    const input = $('chatInput');
    const message = input.value.trim();
    if (!message) return;

    socket.emit('chatMessage', {
        roomId: currentRoom,
        message
    });

    addChatMessage(currentUser?.username || 'Guest', currentUser?.avatar || '🧑', message);
    input.value = '';
}

function addChatMessage(username, avatar, message) {
    const container = $('chatMessages');
    const div = document.createElement('div');
    div.className = 'chat-msg';
    div.innerHTML = `<strong>${avatar} ${username}:</strong> ${message}`;
    container.appendChild(div);
    container.scrollTop = container.scrollHeight;
}

// ========================================
// INICIALIZACIÓN
// ========================================

document.addEventListener('DOMContentLoaded', () => {
    // Verificar si hay sesión guardada
    const token = localStorage.getItem('token');
    const savedUser = localStorage.getItem('user');

    if (token || savedUser) {
        currentUser = JSON.parse(savedUser || '{}');
        updateUserUI();
        showPage('home');
    } else {
        showPage('login');
    }

    // Header home click
    $('mainHeader').querySelector('.logo').addEventListener('click', () => showPage('home'));
});