/**
 * 🛠️ ROBLOX STUDIO CLONE - EDITOR SCRIPT
 * Editor de juegos completo estilo Roblox Studio
 */

// ========================================
// ESTADO DEL EDITOR
// ========================================

const EditorState = {
    objects: [],
    selectedObject: null,
    currentTool: 'select',
    gridEnabled: true,
    snapEnabled: true,
    snapValue: 1,
    undoStack: [],
    redoStack: [],
    scripts: [],
    clipboard: null,
    gameInfo: {
        name: 'Mi Juego',
        description: '',
        maxPlayers: 20
    }
};

// ========================================
// THREE.JS SETUP
// ========================================

let scene, camera, renderer, controls, transformControls;
let raycaster, mouse;
let gridHelper, axesHelper;

function initEditor() {
    const canvas = document.getElementById('editorCanvas');
    
    // Scene
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a1a2e);

    // Camera
    camera = new THREE.PerspectiveCamera(75, canvas.clientWidth / canvas.clientHeight, 0.1, 1000);
    camera.position.set(10, 10, 10);

    // Renderer
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setSize(canvas.clientWidth, canvas.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // Controls
    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;

    // Transform Controls
    transformControls = new THREE.TransformControls(camera, renderer.domElement);
    transformControls.addEventListener('dragging-changed', (event) => {
        controls.enabled = !event.value;
    });
    transformControls.addEventListener('objectChange', () => {
        updatePropertiesPanel();
        updateHierarchySelection();
    });
    scene.add(transformControls);

    // Raycaster
    raycaster = new THREE.Raycaster();
    mouse = new THREE.Vector2();

    // Grid
    gridHelper = new THREE.GridHelper(100, 100, 0x444444, 0x222222);
    scene.add(gridHelper);

    // Axes
    axesHelper = new THREE.AxesHelper(5);
    scene.add(axesHelper);

    // Lights
    setupLights();

    // Floor
    createFloor();

    // Skybox
    createSkybox();

    // Events
    setupEvents();

    // Start
    animate();

    // Add default objects
    insertObject('spawn');

    console.log('🛠️ Editor inicializado');
}

function setupLights() {
    // Ambient
    const ambient = new THREE.AmbientLight(0xffffff, 0.4);
    scene.add(ambient);

    // Directional (sun)
    const directional = new THREE.DirectionalLight(0xffffff, 0.8);
    directional.position.set(50, 100, 50);
    directional.castShadow = true;
    directional.shadow.mapSize.width = 2048;
    directional.shadow.mapSize.height = 2048;
    directional.shadow.camera.near = 0.5;
    directional.shadow.camera.far = 500;
    directional.shadow.camera.left = -50;
    directional.shadow.camera.right = 50;
    directional.shadow.camera.top = 50;
    directional.shadow.camera.bottom = -50;
    scene.add(directional);

    // Hemisphere
    const hemisphere = new THREE.HemisphereLight(0x87CEEB, 0x3d9140, 0.3);
    scene.add(hemisphere);
}

function createFloor() {
    const floorGeo = new THREE.PlaneGeometry(100, 100);
    const floorMat = new THREE.MeshStandardMaterial({ 
        color: 0x2a2a4e,
        roughness: 0.8,
        metalness: 0.2
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    floor.userData.isFloor = true;
    floor.userData.name = 'Floor';
    scene.add(floor);
}

function createSkybox() {
    // Gradient sky
    const skyGeo = new THREE.SphereGeometry(500, 32, 32);
    const skyMat = new THREE.ShaderMaterial({
        uniforms: {
            topColor: { value: new THREE.Color(0x0077ff) },
            bottomColor: { value: new THREE.Color(0xffffff) },
            offset: { value: 33 },
            exponent: { value: 0.6 }
        },
        vertexShader: `
            varying vec3 vWorldPosition;
            void main() {
                vec4 worldPosition = modelMatrix * vec4(position, 1.0);
                vWorldPosition = worldPosition.xyz;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: `
            uniform vec3 topColor;
            uniform vec3 bottomColor;
            uniform float offset;
            uniform float exponent;
            varying vec3 vWorldPosition;
            void main() {
                float h = normalize(vWorldPosition + offset).y;
                gl_FragColor = vec4(mix(bottomColor, topColor, max(pow(max(h, 0.0), exponent), 0.0)), 1.0);
            }
        `,
        side: THREE.BackSide
    });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    scene.add(sky);
}

// ========================================
// OBJECTS
// ========================================

function insertObject(type) {
    let mesh, objectData;
    const id = 'obj_' + Date.now();

    switch (type) {
        case 'part':
            mesh = createPart();
            objectData = { id, name: 'Part', type: 'part', position: { x: 0, y: 0.5, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 }, color: 0x48dbfb };
            break;

        case 'sphere':
            mesh = createSphere();
            objectData = { id, name: 'Sphere', type: 'sphere', position: { x: 0, y: 0.5, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 }, color: 0xe74c3c };
            break;

        case 'cylinder':
            mesh = createCylinder();
            objectData = { id, name: 'Cylinder', type: 'cylinder', position: { x: 0, y: 0.5, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 }, color: 0x2ecc71 };
            break;

        case 'spawn':
            mesh = createSpawn();
            objectData = { id, name: 'SpawnLocation', type: 'spawn', position: { x: 0, y: 0.05, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 }, color: 0x00ff00, isSpawn: true };
            break;

        case 'light':
            mesh = createLight();
            objectData = { id, name: 'PointLight', type: 'light', position: { x: 0, y: 3, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 }, color: 0xffff00, intensity: 1 };
            break;

        case 'tree':
            mesh = createTree();
            objectData = { id, name: 'Tree', type: 'tree', position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 }, color: 0x228B22 };
            break;

        case 'house':
            mesh = createHouse();
            objectData = { id, name: 'House', type: 'house', position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 }, color: 0xDEB887 };
            break;

        case 'trigger':
            mesh = createTrigger();
            objectData = { id, name: 'Trigger', type: 'trigger', position: { x: 0, y: 0.5, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 }, color: 0xff00ff, isTrigger: true };
            break;

        case 'script':
            openScriptEditor();
            return;
    }

    mesh.userData = objectData;
    scene.add(mesh);
    EditorState.objects.push({ mesh, data: objectData });

    selectObject(mesh);
    updateHierarchy();
    updateObjectCount();

    // Add to undo stack
    addToUndoStack({ action: 'add', object: objectData });

    showToast(`${objectData.name} añadido`, 'success');
}

function createPart() {
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const material = new THREE.MeshStandardMaterial({ color: 0x48dbfb });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(0, 0.5, 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
}

function createSphere() {
    const geometry = new THREE.SphereGeometry(0.5, 16, 16);
    const material = new THREE.MeshStandardMaterial({ color: 0xe74c3c });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(0, 0.5, 0);
    mesh.castShadow = true;
    return mesh;
}

function createCylinder() {
    const geometry = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
    const material = new THREE.MeshStandardMaterial({ color: 0x2ecc71 });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(0, 0.5, 0);
    mesh.castShadow = true;
    return mesh;
}

function createSpawn() {
    const group = new THREE.Group();

    // Base
    const baseGeo = new THREE.CylinderGeometry(1, 1, 0.1, 16);
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x00ff00, transparent: true, opacity: 0.5 });
    const base = new THREE.Mesh(baseGeo, baseMat);
    group.add(base);

    // Ring
    const ringGeo = new THREE.TorusGeometry(1.2, 0.05, 8, 32);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x00ff00 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.1;
    group.add(ring);

    // Pillar
    const pillarGeo = new THREE.CylinderGeometry(0.05, 0.05, 3, 8);
    const pillarMat = new THREE.MeshBasicMaterial({ color: 0x00ff00, transparent: true, opacity: 0.3 });
    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    pillar.position.y = 1.5;
    group.add(pillar);

    group.position.set(0, 0.05, 0);
    return group;
}

function createLight() {
    const group = new THREE.Group();

    // Light bulb
    const bulbGeo = new THREE.SphereGeometry(0.2, 8, 8);
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffff00 });
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    group.add(bulb);

    // Point light
    const light = new THREE.PointLight(0xffff00, 1, 10);
    group.add(light);

    // Helper
    const helper = new THREE.PointLightHelper(light, 0.3);
    group.add(helper);

    group.position.set(0, 3, 0);
    return group;
}

function createTree() {
    const group = new THREE.Group();

    // Trunk
    const trunkGeo = new THREE.CylinderGeometry(0.3, 0.4, 2, 8);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8B4513 });
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 1;
    trunk.castShadow = true;
    group.add(trunk);

    // Leaves
    const leavesGeo = new THREE.SphereGeometry(1.5, 8, 8);
    const leavesMat = new THREE.MeshStandardMaterial({ color: 0x228B22 });
    const leaves = new THREE.Mesh(leavesGeo, leavesMat);
    leaves.position.y = 3;
    leaves.castShadow = true;
    group.add(leaves);

    return group;
}

function createHouse() {
    const group = new THREE.Group();

    // Base
    const baseGeo = new THREE.BoxGeometry(3, 2, 3);
    const baseMat = new THREE.MeshStandardMaterial({ color: 0xDEB887 });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = 1;
    base.castShadow = true;
    group.add(base);

    // Roof
    const roofGeo = new THREE.ConeGeometry(2.5, 1.5, 4);
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xB22222 });
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.y = 2.75;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    group.add(roof);

    // Door
    const doorGeo = new THREE.BoxGeometry(0.6, 1.2, 0.1);
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x8B4513 });
    const door = new THREE.Mesh(doorGeo, doorMat);
    door.position.set(0, 0.6, 1.55);
    group.add(door);

    // Windows
    const windowMat = new THREE.MeshStandardMaterial({ color: 0x87CEEB });
    [-0.8, 0.8].forEach(x => {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.1), windowMat);
        win.position.set(x, 1.2, 1.55);
        group.add(win);
    });

    return group;
}

function createTrigger() {
    const geometry = new THREE.BoxGeometry(2, 1, 2);
    const material = new THREE.MeshStandardMaterial({ 
        color: 0xff00ff, 
        transparent: true, 
        opacity: 0.3 
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(0, 0.5, 0);
    return mesh;
}

// ========================================
// SELECTION
// ========================================

function selectObject(mesh) {
    // Deselect previous
    if (EditorState.selectedObject) {
        transformControls.detach();
    }

    EditorState.selectedObject = mesh;

    if (mesh) {
        transformControls.attach(mesh);
        updatePropertiesPanel();
        updateHierarchySelection();
    } else {
        clearPropertiesPanel();
    }
}

function deselectAll() {
    if (EditorState.selectedObject) {
        transformControls.detach();
        EditorState.selectedObject = null;
        clearPropertiesPanel();
        updateHierarchySelection();
    }
}

// ========================================
// PROPERTIES PANEL
// ========================================

function updatePropertiesPanel() {
    const panel = document.getElementById('propertiesPanel');
    const obj = EditorState.selectedObject;

    if (!obj) {
        clearPropertiesPanel();
        return;
    }

    const data = obj.userData;

    panel.innerHTML = `
        <div class="property-row">
            <span class="property-label">Nombre</span>
            <input type="text" class="property-input" value="${data.name}" onchange="updateObjectName(this.value)">
        </div>
        <div class="property-row">
            <span class="property-label">Posición</span>
            <div class="property-vector">
                <span class="vector-label">X</span>
                <input type="number" class="property-input property-vector" step="0.5" value="${obj.position.x.toFixed(2)}" onchange="updatePosition('x', this.value)">
                <span class="vector-label">Y</span>
                <input type="number" class="property-input property-vector" step="0.5" value="${obj.position.y.toFixed(2)}" onchange="updatePosition('y', this.value)">
                <span class="vector-label">Z</span>
                <input type="number" class="property-input property-vector" step="0.5" value="${obj.position.z.toFixed(2)}" onchange="updatePosition('z', this.value)">
            </div>
        </div>
        <div class="property-row">
            <span class="property-label">Rotación</span>
            <div class="property-vector">
                <span class="vector-label">X</span>
                <input type="number" class="property-input property-vector" step="15" value="${THREE.MathUtils.radToDeg(obj.rotation.x).toFixed(0)}" onchange="updateRotation('x', this.value)">
                <span class="vector-label">Y</span>
                <input type="number" class="property-input property-vector" step="15" value="${THREE.MathUtils.radToDeg(obj.rotation.y).toFixed(0)}" onchange="updateRotation('y', this.value)">
                <span class="vector-label">Z</span>
                <input type="number" class="property-input property-vector" step="15" value="${THREE.MathUtils.radToDeg(obj.rotation.z).toFixed(0)}" onchange="updateRotation('z', this.value)">
            </div>
        </div>
        <div class="property-row">
            <span class="property-label">Escala</span>
            <div class="property-vector">
                <span class="vector-label">X</span>
                <input type="number" class="property-input property-vector" step="0.1" min="0.1" value="${obj.scale.x.toFixed(2)}" onchange="updateScale('x', this.value)">
                <span class="vector-label">Y</span>
                <input type="number" class="property-input property-vector" step="0.1" min="0.1" value="${obj.scale.y.toFixed(2)}" onchange="updateScale('y', this.value)">
                <span class="vector-label">Z</span>
                <input type="number" class="property-input property-vector" step="0.1" min="0.1" value="${obj.scale.z.toFixed(2)}" onchange="updateScale('z', this.value)">
            </div>
        </div>
        <div style="margin-top: 10px;">
            <button class="top-btn secondary" style="width: 100%;" onclick="duplicateSelected()">📋 Duplicar</button>
        </div>
        <div style="margin-top: 5px;">
            <button class="top-btn secondary" style="width: 100%; background: #e74c3c;" onclick="deleteSelected()">🗑️ Eliminar</button>
        </div>
    `;

    // Update color picker
    document.getElementById('objectColor').value = '#' + data.color.toString(16).padStart(6, '0');

    // Update selected info
    document.getElementById('selectedInfo').textContent = data.name;
}

function clearPropertiesPanel() {
    document.getElementById('propertiesPanel').innerHTML = '<p style="color: #666; font-size: 0.85rem;">Selecciona un objeto para ver sus propiedades</p>';
    document.getElementById('selectedInfo').textContent = 'Nada seleccionado';
}

function updateObjectName(value) {
    if (EditorState.selectedObject) {
        EditorState.selectedObject.userData.name = value;
        updateHierarchy();
    }
}

function updatePosition(axis, value) {
    if (EditorState.selectedObject) {
        let val = parseFloat(value);
        if (EditorState.snapEnabled) {
            val = Math.round(val / EditorState.snapValue) * EditorState.snapValue;
        }
        EditorState.selectedObject.position[axis] = val;
    }
}

function updateRotation(axis, value) {
    if (EditorState.selectedObject) {
        EditorState.selectedObject.rotation[axis] = THREE.MathUtils.degToRad(parseFloat(value));
    }
}

function updateScale(axis, value) {
    if (EditorState.selectedObject) {
        EditorState.selectedObject.scale[axis] = Math.max(0.1, parseFloat(value));
    }
}

function updateSelectedColor() {
    if (EditorState.selectedObject) {
        const color = document.getElementById('objectColor').value;
        EditorState.selectedObject.userData.color = parseInt(color.replace('#', ''), 16);
        
        // Update mesh color
        EditorState.selectedObject.traverse(child => {
            if (child.material && child.material.color) {
                child.material.color.set(color);
            }
        });
    }
}

// ========================================
// HIERARCHY
// ========================================

function updateHierarchy() {
    const container = document.getElementById('workspaceChildren');
    container.innerHTML = EditorState.objects.map(obj => `
        <div class="hierarchy-item ${EditorState.selectedObject === obj.mesh ? 'selected' : ''}" onclick="selectObjectById('${obj.data.id}')" ondblclick="focusObjectById('${obj.data.id}')">
            <span class="hierarchy-icon">${getObjectIcon(obj.data.type)}</span>
            <span>${obj.data.name}</span>
        </div>
    `).join('');
}

function updateHierarchySelection() {
    document.querySelectorAll('.hierarchy-item').forEach(item => {
        item.classList.remove('selected');
    });
    if (EditorState.selectedObject) {
        const id = EditorState.selectedObject.userData.id;
        const item = document.querySelector(`[onclick="selectObjectById('${id}')"]`);
        if (item) item.classList.add('selected');
    }
}

function getObjectIcon(type) {
    const icons = {
        part: '🟦',
        sphere: '🔴',
        cylinder: '🥫',
        spawn: '📍',
        light: '💡',
        tree: '🌲',
        house: '🏠',
        trigger: '⚡'
    };
    return icons[type] || '📦';
}

function selectObjectById(id) {
    const obj = EditorState.objects.find(o => o.data.id === id);
    if (obj) {
        selectObject(obj.mesh);
    }
}

function focusObjectById(id) {
    const obj = EditorState.objects.find(o => o.data.id === id);
    if (obj) {
        controls.target.copy(obj.mesh.position);
        controls.update();
    }
}

// ========================================
// TOOLS
// ========================================

function setTool(tool) {
    EditorState.currentTool = tool;
    document.querySelectorAll('.viewport-controls .tool-btn').forEach(btn => btn.classList.remove('active'));
    event.target.classList.add('active');

    if (EditorState.selectedObject) {
        switch (tool) {
            case 'move':
                transformControls.setMode('translate');
                break;
            case 'rotate':
                transformControls.setMode('rotate');
                break;
            case 'scale':
                transformControls.setMode('scale');
                break;
            case 'select':
            default:
                transformControls.setMode('translate');
                break;
        }
    }
}

function duplicateSelected() {
    if (!EditorState.selectedObject) return;

    const original = EditorState.selectedObject;
    const clone = original.clone();
    clone.position.x += 1;
    clone.userData = { ...original.userData, id: 'obj_' + Date.now() };

    scene.add(clone);
    EditorState.objects.push({ mesh: clone, data: clone.userData });
    selectObject(clone);
    updateHierarchy();
    updateObjectCount();

    showToast('Objeto duplicado', 'success');
}

function deleteSelected() {
    if (!EditorState.selectedObject) return;

    const id = EditorState.selectedObject.userData.id;
    scene.remove(EditorState.selectedObject);
    EditorState.objects = EditorState.objects.filter(o => o.data.id !== id);
    deselectAll();
    updateHierarchy();
    updateObjectCount();

    showToast('Objeto eliminado', 'success');
}

// ========================================
// EVENTS
// ========================================

function setupEvents() {
    const canvas = document.getElementById('editorCanvas');

    // Click to select
    canvas.addEventListener('click', (e) => {
        if (e.target !== canvas) return;

        const rect = canvas.getBoundingClientRect();
        mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(mouse, camera);

        const meshes = EditorState.objects.map(o => o.mesh);
        const intersects = raycaster.intersectObjects(meshes, true);

        if (intersects.length > 0) {
            let obj = intersects[0].object;
            while (obj.parent && !obj.userData.id) {
                obj = obj.parent;
            }
            if (obj.userData.id) {
                selectObject(obj);
            }
        } else {
            deselectAll();
        }
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

        switch (e.code) {
            case 'Delete':
            case 'Backspace':
                deleteSelected();
                break;
            case 'KeyV':
                setTool('select');
                break;
            case 'KeyW':
                setTool('move');
                break;
            case 'KeyE':
                setTool('rotate');
                break;
            case 'KeyR':
                setTool('scale');
                break;
            case 'KeyD':
                if (e.ctrlKey || e.metaKey) {
                    e.preventDefault();
                    duplicateSelected();
                }
                break;
            case 'KeyS':
                if (e.ctrlKey || e.metaKey) {
                    e.preventDefault();
                    saveGame();
                }
                break;
            case 'KeyZ':
                if (e.ctrlKey || e.metaKey) {
                    e.preventDefault();
                    undo();
                }
                break;
            case 'KeyY':
                if (e.ctrlKey || e.metaKey) {
                    e.preventDefault();
                    redo();
                }
                break;
            case 'Escape':
                deselectAll();
                break;
        }
    });

    // Resize
    window.addEventListener('resize', () => {
        const canvas = document.getElementById('editorCanvas');
        camera.aspect = canvas.clientWidth / canvas.clientHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(canvas.clientWidth, canvas.clientHeight);
    });

    // Drag and drop
    canvas.addEventListener('dragover', (e) => e.preventDefault());
    canvas.addEventListener('drop', (e) => {
        e.preventDefault();
        // Handle dropped files
    });
}

// ========================================
// ANIMATION LOOP
// ========================================

let lastTime = 0;
let frameCount = 0;
let fps = 60;

function animate(time = 0) {
    requestAnimationFrame(animate);

    // FPS counter
    frameCount++;
    if (time - lastTime >= 1000) {
        fps = frameCount;
        frameCount = 0;
        lastTime = time;
        document.getElementById('fpsCounter').textContent = fps + ' FPS';
    }

    controls.update();
    renderer.render(scene, camera);
}

function updateObjectCount() {
    document.getElementById('objectCount').textContent = EditorState.objects.length + ' objetos';
}

// ========================================
// UNDO/REDO
// ========================================

function addToUndoStack(action) {
    EditorState.undoStack.push(action);
    EditorState.redoStack = [];
}

function undo() {
    const action = EditorState.undoStack.pop();
    if (!action) return;

    // TODO: Implement undo logic
    EditorState.redoStack.push(action);
    showToast('Deshacer', 'info');
}

function redo() {
    const action = EditorState.redoStack.pop();
    if (!action) return;

    // TODO: Implement redo logic
    EditorState.undoStack.push(action);
    showToast('Rehacer', 'info');
}

// ========================================
// SAVE/LOAD
// ========================================

function saveGame() {
    const gameData = {
        name: EditorState.gameInfo.name,
        description: EditorState.gameInfo.description,
        maxPlayers: EditorState.gameInfo.maxPlayers,
        objects: EditorState.objects.map(o => ({
            id: o.data.id,
            name: o.data.name,
            type: o.data.type,
            position: { x: o.mesh.position.x, y: o.mesh.position.y, z: o.mesh.position.z },
            rotation: { x: o.mesh.rotation.x, y: o.mesh.rotation.y, z: o.mesh.rotation.z },
            scale: { x: o.mesh.scale.x, y: o.mesh.scale.y, z: o.mesh.scale.z },
            color: o.data.color
        })),
        scripts: EditorState.scripts
    };

    localStorage.setItem('roblox_clone_game', JSON.stringify(gameData));
    showToast('Juego guardado', 'success');
}

function loadGame() {
    const saved = localStorage.getItem('roblox_clone_game');
    if (!saved) return;

    try {
        const gameData = JSON.parse(saved);
        EditorState.gameInfo = {
            name: gameData.name,
            description: gameData.description,
            maxPlayers: gameData.maxPlayers
        };
        EditorState.scripts = gameData.scripts || [];

        // Clear existing objects
        EditorState.objects.forEach(o => scene.remove(o.mesh));
        EditorState.objects = [];

        // Load objects
        gameData.objects.forEach(objData => {
            let mesh;
            switch (objData.type) {
                case 'part': mesh = createPart(); break;
                case 'sphere': mesh = createSphere(); break;
                case 'cylinder': mesh = createCylinder(); break;
                case 'spawn': mesh = createSpawn(); break;
                case 'light': mesh = createLight(); break;
                case 'tree': mesh = createTree(); break;
                case 'house': mesh = createHouse(); break;
                case 'trigger': mesh = createTrigger(); break;
                default: return;
            }

            mesh.position.set(objData.position.x, objData.position.y, objData.position.z);
            mesh.rotation.set(objData.rotation.x, objData.rotation.y, objData.rotation.z);
            mesh.scale.set(objData.scale.x, objData.scale.y, objData.scale.z);
            mesh.userData = objData;

            // Apply color
            const color = objData.color;
            if (color && mesh.material) {
                mesh.material.color.setHex(color);
            } else if (color) {
                mesh.traverse(child => {
                    if (child.material && child.material.color) {
                        child.material.color.setHex(color);
                    }
                });
            }

            scene.add(mesh);
            EditorState.objects.push({ mesh, data: objData });
        });

        updateHierarchy();
        updateObjectCount();
        showToast('Juego cargado', 'success');
    } catch (err) {
        console.error('Error loading game:', err);
        showToast('Error al cargar', 'error');
    }
}

// ========================================
// SCRIPTS
// ========================================

let currentEditingScript = null;

function openScriptEditor(script = null) {
    document.getElementById('scriptEditor').classList.add('active');
    
    if (script) {
        document.getElementById('scriptCode').value = script.code;
        currentEditingScript = script;
    } else {
        document.getElementById('scriptCode').value = `-- Script de ${EditorState.selectedObject?.userData?.name || 'objeto'}

function onStart()
    print('Script iniciado!')
end

function onUpdate(deltaTime)
    -- Lógica de actualización
end

function onTouch(other)
    if other.isPlayer then
        print('Jugador tocó el objeto')
    end
end`;
        currentEditingScript = null;
    }
}

function closeScriptEditor() {
    document.getElementById('scriptEditor').classList.remove('active');
    currentEditingScript = null;
}

function saveScript() {
    const code = document.getElementById('scriptCode').value;
    
    if (currentEditingScript) {
        currentEditingScript.code = code;
    } else {
        const script = {
            id: 'script_' + Date.now(),
            name: 'Script',
            code: code,
            objectId: EditorState.selectedObject?.userData?.id || null
        };
        EditorState.scripts.push(script);
    }

    closeScriptEditor();
    updateScriptsList();
    showToast('Script guardado', 'success');
}

function updateScriptsList() {
    const container = document.getElementById('scriptsList');
    container.innerHTML = EditorState.scripts.map(script => `
        <div style="background: #1a1a2e; padding: 8px; border-radius: 5px; margin-top: 5px; cursor: pointer;" onclick="editScript('${script.id}')">
            📜 ${script.name}
        </div>
    `).join('');
}

function editScript(id) {
    const script = EditorState.scripts.find(s => s.id === id);
    if (script) {
        openScriptEditor(script);
    }
}

// ========================================
// PUBLISH
// ========================================

function openPublishModal() {
    document.getElementById('publishModal').classList.add('active');
    document.getElementById('publishName').value = EditorState.gameInfo.name;
    document.getElementById('publishDesc').value = EditorState.gameInfo.description;
    document.getElementById('publishMaxPlayers').value = EditorState.gameInfo.maxPlayers;
}

function closePublishModal() {
    document.getElementById('publishModal').classList.remove('active');
}

async function publishGame() {
    const name = document.getElementById('publishName').value || 'Mi Juego';
    const description = document.getElementById('publishDesc').value || '';
    const category = document.getElementById('publishCategory').value;
    const maxPlayers = parseInt(document.getElementById('publishMaxPlayers').value) || 20;

    EditorState.gameInfo = { name, description, maxPlayers };

    // Save first
    saveGame();

    try {
        const res = await fetch('http://localhost:3001/api/games', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name,
                description,
                category,
                maxPlayers,
                thumbnail: '🎮',
                creator: 'User', // TODO: Get from auth
                data: {
                    objects: EditorState.objects.map(o => o.data),
                    scripts: EditorState.scripts,
                    spawnPoints: EditorState.objects.filter(o => o.data.type === 'spawn').map(o => o.mesh.position)
                }
            })
        });

        const data = await res.json();
        closePublishModal();
        showToast('Juego publicado! ID: ' + data.id, 'success');
    } catch (err) {
        showToast('Error al publicar (servidor offline)', 'error');
        closePublishModal();
    }
}

// ========================================
// TEST GAME
// ========================================

function testGame() {
    saveGame();
    window.open('../client/index.html?mode=test', '_blank');
}

// ========================================
// UTILITIES
// ========================================

function showToast(message, type = 'info') {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.className = 'toast show ' + type;
    setTimeout(() => toast.classList.remove('show'), 3000);
}

function toggleSection(id) {
    const content = document.getElementById(id + 'Panel');
    content.style.display = content.style.display === 'none' ? 'block' : 'none';
}

// ========================================
// INIT
// ========================================

window.addEventListener('load', () => {
    initEditor();
    loadGame();
});