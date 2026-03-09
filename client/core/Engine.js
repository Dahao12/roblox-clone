/**
 * 🎮 ROBLOX CLONE - MOTOR GRÁFICO
 * Motor 3D basado en Three.js con Cannon.js para físicas
 */

class Engine {
    constructor(canvas) {
        this.canvas = canvas;
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.physics = null;
        this.entities = new Map();
        this.isRunning = false;
        this.deltaTime = 0;
        this.lastTime = 0;
        this.callbacks = {
            update: [],
            render: []
        };
    }

    // ========================================
    // INICIALIZACIÓN
    // ========================================

    async init() {
        console.log('🎮 Inicializando motor...');

        // Crear escena
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x87CEEB);
        this.scene.fog = new THREE.Fog(0x87CEEB, 50, 500);

        // Crear cámara
        this.camera = new THREE.PerspectiveCamera(
            75,
            this.canvas.clientWidth / this.canvas.clientHeight,
            0.1,
            1000
        );
        this.camera.position.set(0, 10, 20);

        // Crear renderer
        this.renderer = new THREE.WebGLRenderer({
            canvas: this.canvas,
            antialias: true,
            alpha: true
        });
        this.renderer.setSize(this.canvas.clientWidth, this.canvas.clientHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.outputEncoding = THREE.sRGBEncoding;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.0;

        // Inicializar físicas
        this.physics = new PhysicsWorld();
        await this.physics.init();

        // Luces por defecto
        this.setupDefaultLights();

        // Resize handler
        window.addEventListener('resize', () => this.onResize());

        console.log('✅ Motor inicializado');
        return this;
    }

    setupDefaultLights() {
        // Ambient
        const ambient = new THREE.AmbientLight(0xffffff, 0.4);
        this.scene.add(ambient);

        // Direccional (sol)
        const directional = new THREE.DirectionalLight(0xffffff, 0.8);
        directional.position.set(50, 100, 50);
        directional.castShadow = true;
        directional.shadow.mapSize.width = 2048;
        directional.shadow.mapSize.height = 2048;
        directional.shadow.camera.near = 0.5;
        directional.shadow.camera.far = 500;
        directional.shadow.camera.left = -100;
        directional.shadow.camera.right = 100;
        directional.shadow.camera.top = 100;
        directional.shadow.camera.bottom = -100;
        this.scene.add(directional);

        // Hemisphere (cielo/suelo)
        const hemisphere = new THREE.HemisphereLight(0x87CEEB, 0x3d9140, 0.3);
        this.scene.add(hemisphere);
    }

    // ========================================
    // GAME LOOP
    // ========================================

    start() {
        if (this.isRunning) return;
        this.isRunning = true;
        this.lastTime = performance.now();
        this.loop();
        console.log('▶️ Motor iniciado');
    }

    stop() {
        this.isRunning = false;
        console.log('⏹️ Motor detenido');
    }

    loop() {
        if (!this.isRunning) return;

        requestAnimationFrame(() => this.loop());

        // Calcular delta time
        const currentTime = performance.now();
        this.deltaTime = (currentTime - this.lastTime) / 1000;
        this.lastTime = currentTime;

        // Actualizar físicas
        this.physics.update(this.deltaTime);

        // Actualizar entidades
        this.entities.forEach(entity => {
            if (entity.update) {
                entity.update(this.deltaTime);
            }
        });

        // Callbacks de actualización
        this.callbacks.update.forEach(cb => cb(this.deltaTime));

        // Renderizar
        this.renderer.render(this.scene, this.camera);

        // Callbacks de render
        this.callbacks.render.forEach(cb => cb());
    }

    // ========================================
    // ENTIDADES
    // ========================================

    addEntity(entity) {
        if (entity.mesh) {
            this.scene.add(entity.mesh);
        }
        if (entity.body) {
            this.physics.addBody(entity.body);
        }
        this.entities.set(entity.id, entity);
        return entity;
    }

    removeEntity(entityId) {
        const entity = this.entities.get(entityId);
        if (entity) {
            if (entity.mesh) {
                this.scene.remove(entity.mesh);
            }
            if (entity.body) {
                this.physics.removeBody(entity.body);
            }
            this.entities.delete(entityId);
        }
    }

    getEntity(entityId) {
        return this.entities.get(entityId);
    }

    // ========================================
    // UTILIDADES
    // ========================================

    onUpdate(callback) {
        this.callbacks.update.push(callback);
    }

    onRender(callback) {
        this.callbacks.render.push(callback);
    }

    onResize() {
        const width = this.canvas.clientWidth;
        const height = this.canvas.clientHeight;

        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(width, height);
    }

    // ========================================
    // CARGA DE ASSETS
    // ========================================

    async loadModel(url) {
        const loader = new THREE.GLTFLoader();
        return new Promise((resolve, reject) => {
            loader.load(url, gltf => resolve(gltf), undefined, reject);
        });
    }

    async loadTexture(url) {
        const loader = new THREE.TextureLoader();
        return new Promise((resolve, reject) => {
            loader.load(url, texture => resolve(texture), undefined, reject);
        });
    }
}

// ========================================
// FÍSICAS (CANNON.JS WRAPPER)
// ========================================

class PhysicsWorld {
    constructor() {
        this.world = null;
        this.bodies = new Map();
    }

    async init() {
        // Crear mundo de físicas
        this.world = new CANNON.World();
        this.world.gravity.set(0, -9.82, 0);
        this.world.broadphase = new CANNON.SAPBroadphase(this.world);
        this.world.solver.iterations = 10;

        // Material por defecto
        this.defaultMaterial = new CANNON.Material('default');
        const contactMaterial = new CANNON.ContactMaterial(
            this.defaultMaterial,
            this.defaultMaterial,
            { friction: 0.3, restitution: 0.3 }
        );
        this.world.addContactMaterial(contactMaterial);

        console.log('⚡ Físicas inicializadas');
    }

    update(deltaTime) {
        if (!this.world) return;
        this.world.step(1 / 60, deltaTime, 3);

        // Sincronizar meshes con bodies
        this.bodies.forEach((mesh, body) => {
            if (mesh && body) {
                mesh.position.copy(body.position);
                mesh.quaternion.copy(body.quaternion);
            }
        });
    }

    addBody(body, mesh = null) {
        this.world.addBody(body);
        if (mesh) {
            this.bodies.set(body, mesh);
        }
    }

    removeBody(body) {
        this.world.removeBody(body);
        this.bodies.delete(body);
    }

    createBox(size, mass = 0, position = { x: 0, y: 0, z: 0 }) {
        const shape = new CANNON.Box(new CANNON.Vec3(size.x / 2, size.y / 2, size.z / 2));
        const body = new CANNON.Body({ mass, shape, material: this.defaultMaterial });
        body.position.set(position.x, position.y, position.z);
        return body;
    }

    createSphere(radius, mass = 0, position = { x: 0, y: 0, z: 0 }) {
        const shape = new CANNON.Sphere(radius);
        const body = new CANNON.Body({ mass, shape, material: this.defaultMaterial });
        body.position.set(position.x, position.y, position.z);
        return body;
    }

    createPlane(mass = 0) {
        const shape = new CANNON.Plane();
        const body = new CANNON.Body({ mass, shape, material: this.defaultMaterial });
        body.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
        return body;
    }
}

// ========================================
// ENTIDADES BASE
// ========================================

class Entity {
    static nextId = 0;

    constructor(options = {}) {
        this.id = options.id || `entity_${Entity.nextId++}`;
        this.name = options.name || 'Entity';
        this.mesh = null;
        this.body = null;
        this.engine = null;
        this.components = [];
    }

    setMesh(mesh) {
        this.mesh = mesh;
        return this;
    }

    setBody(body) {
        this.body = body;
        return this;
    }

    addComponent(component) {
        this.components.push(component);
        if (component.init) {
            component.init(this);
        }
        return this;
    }

    update(deltaTime) {
        this.components.forEach(comp => {
            if (comp.update) {
                comp.update(this, deltaTime);
            }
        });
    }

    setPosition(x, y, z) {
        if (this.mesh) {
            this.mesh.position.set(x, y, z);
        }
        if (this.body) {
            this.body.position.set(x, y, z);
        }
        return this;
    }

    setRotation(x, y, z) {
        if (this.mesh) {
            this.mesh.rotation.set(x, y, z);
        }
        if (this.body) {
            this.body.quaternion.setFromEuler(x, y, z);
        }
        return this;
    }

    destroy() {
        if (this.engine) {
            this.engine.removeEntity(this.id);
        }
    }
}

// ========================================
// JUGADOR
// ========================================

class Player extends Entity {
    constructor(options = {}) {
        super(options);
        this.name = options.name || 'Player';
        this.speed = options.speed || 5;
        this.jumpForce = options.jumpForce || 7;
        this.isGrounded = false;
        this.input = { forward: 0, right: 0, jump: false };

        this.createMesh(options.color || 0x3498db);
        this.createBody();
    }

    createMesh(color) {
        // Grupo
        this.mesh = new THREE.Group();

        // Cuerpo
        const bodyGeo = new THREE.CylinderGeometry(0.4, 0.5, 1.2, 8);
        const bodyMat = new THREE.MeshStandardMaterial({ color });
        const body = new THREE.Mesh(bodyGeo, bodyMat);
        body.position.y = 0.6;
        body.castShadow = true;
        this.mesh.add(body);

        // Cabeza
        const headGeo = new THREE.SphereGeometry(0.35, 8, 8);
        const headMat = new THREE.MeshStandardMaterial({ color: 0xf5d0a9 });
        const head = new THREE.Mesh(headGeo, headMat);
        head.position.y = 1.5;
        head.castShadow = true;
        this.mesh.add(head);

        // Nombre
        this.createNameTag();
    }

    createNameTag() {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 64;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = 'rgba(0,0,0,0.7)';
        ctx.roundRect(0, 0, 256, 64, 10);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 24px Arial';
        ctx.textAlign = 'center';
        ctx.fillText(this.name, 128, 40);

        const texture = new THREE.CanvasTexture(canvas);
        const spriteMat = new THREE.SpriteMaterial({ map: texture });
        const sprite = new THREE.Sprite(spriteMat);
        sprite.position.y = 2.5;
        sprite.scale.set(2, 0.5, 1);
        this.mesh.add(sprite);
    }

    createBody() {
        // Capsula aproximada con cilindro
        const shape = new CANNON.Cylinder(0.4, 0.5, 1.2, 8);
        this.body = new CANNON.Body({
            mass: 70,
            shape,
            fixedRotation: true,
            linearDamping: 0.9
        });
        this.body.position.set(0, 1, 0);
    }

    update(deltaTime) {
        super.update(deltaTime);

        // Sincronizar mesh con body
        if (this.mesh && this.body) {
            this.mesh.position.copy(this.body.position);
            this.mesh.quaternion.copy(this.body.quaternion);
        }

        // Movimiento
        if (this.input.forward !== 0 || this.input.right !== 0) {
            const force = new CANNON.Vec3(
                this.input.right * this.speed * 50,
                0,
                this.input.forward * this.speed * 50
            );
            this.body.applyForce(force);
        }

        // Saltar
        if (this.input.jump && this.isGrounded) {
            this.body.velocity.y = this.jumpForce;
            this.isGrounded = false;
        }

        // Chequear suelo
        this.checkGround();
    }

    checkGround() {
        // Raycast hacia abajo
        const start = new CANNON.Vec3(
            this.body.position.x,
            this.body.position.y,
            this.body.position.z
        );
        const end = new CANNON.Vec3(
            this.body.position.x,
            this.body.position.y - 1.5,
            this.body.position.z
        );

        const result = new CANNON.RayResultTest();
        this.body.world.raycastClosest(start, end, {}, result);

        this.isGrounded = result.hasHit;
    }

    setInput(forward, right, jump) {
        this.input.forward = forward;
        this.input.right = right;
        this.input.jump = jump;
    }
}

// ========================================
// CÁMARA
// ========================================

class ThirdPersonCamera {
    constructor(camera, target, options = {}) {
        this.camera = camera;
        this.target = target;
        this.distance = options.distance || 10;
        this.height = options.height || 5;
        this.smoothness = options.smoothness || 0.1;
        this.offset = new THREE.Vector3(0, this.height, this.distance);
    }

    update() {
        if (!this.target || !this.target.mesh) return;

        const targetPos = this.target.mesh.position;
        const desiredPos = new THREE.Vector3(
            targetPos.x,
            targetPos.y + this.height,
            targetPos.z + this.distance
        );

        // Smooth follow
        this.camera.position.lerp(desiredPos, this.smoothness);
        this.camera.lookAt(targetPos.x, targetPos.y + 1, targetPos.z);
    }
}

// ========================================
// INPUT MANAGER
// ========================================

class InputManager {
    constructor(player) {
        this.player = player;
        this.keys = {};
        this.mouse = { x: 0, y: 0, buttons: {} };
        this.sensitivity = 0.002;

        this.setupKeyboard();
        this.setupMouse();
    }

    setupKeyboard() {
        document.addEventListener('keydown', e => {
            this.keys[e.code] = true;
            this.updatePlayerInput();
        });

        document.addEventListener('keyup', e => {
            this.keys[e.code] = false;
            this.updatePlayerInput();
        });
    }

    setupMouse() {
        document.addEventListener('mousemove', e => {
            this.mouse.x = e.movementX || 0;
            this.mouse.y = e.movementY || 0;
        });

        document.addEventListener('mousedown', e => {
            this.mouse.buttons[e.button] = true;
        });

        document.addEventListener('mouseup', e => {
            this.mouse.buttons[e.button] = false;
        });
    }

    updatePlayerInput() {
        if (!this.player) return;

        let forward = 0;
        let right = 0;

        if (this.keys['KeyW'] || this.keys['ArrowUp']) forward = -1;
        if (this.keys['KeyS'] || this.keys['ArrowDown']) forward = 1;
        if (this.keys['KeyA'] || this.keys['ArrowLeft']) right = -1;
        if (this.keys['KeyD'] || this.keys['ArrowRight']) right = 1;

        const jump = this.keys['Space'];

        this.player.setInput(forward, right, jump);
    }

    isKeyPressed(code) {
        return this.keys[code] || false;
    }

    isMouseButtonPressed(button) {
        return this.mouse.buttons[button] || false;
    }
}

// Exportar
window.Engine = Engine;
window.Entity = Entity;
window.Player = Player;
window.ThirdPersonCamera = ThirdPersonCamera;
window.InputManager = InputManager;