/* =====================================================
   Retro Cassette Player 3D · iTunes Search API
   ===================================================== */

// ---------- Referencias al DOM ----------
const $ = (id) => document.getElementById(id);
const container = $('canvas-container');
const tooltip = $('tooltip');
const hint = $('hint');
const nowPlaying = $('now-playing');
const nowArt = $('now-art');
const nowTitle = $('now-title');
const nowArtist = $('now-artist');
const vizCanvas = $('viz');
const resultsDiv = $('results');
const searchInput = $('search-input');
const searchBtn = $('search-btn');
const playBtn = $('play-pause-btn');
const prevBtn = $('prev-btn');
const nextBtn = $('next-btn');
const progress = $('progress');
const timeCurrent = $('time-current');
const timeTotal = $('time-total');
const volumeInput = $('volume');
const muteBtn = $('mute-btn');
const audio = $('audio-player');

// ---------- Iconos (SVG) ----------
const svgIcon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const ICON_SVG = {
    play: svgIcon('M8 5v14l11-7z'),
    pause: svgIcon('M6 5h4v14H6zM14 5h4v14h-4z'),
    note: svgIcon('M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6z'),
    volHigh: svgIcon('M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 7.97v8.05A4.5 4.5 0 0 0 16.5 12zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z'),
    volLow: svgIcon('M18.5 12A4.5 4.5 0 0 0 16 7.97v8.05c1.48-.73 2.5-2.25 2.5-4.02zM5 9v6h4l5 5V4L9 9H5z'),
    volMute: svgIcon('M16.5 12A4.5 4.5 0 0 0 14 7.97v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51A8.8 8.8 0 0 0 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06a8.99 8.99 0 0 0 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z'),
};

// ---------- Estado ----------
const state = {
    queue: [],
    index: -1,
    playing: false,
    bass: 0,            // 0..1 suavizado
    spin: 0,            // velocidad actual de giro
    progress: 0,        // 0..1
    analyserOk: false,
    lastVolume: 0.8,
};

/* =====================================================
   1. ESCENA THREE.JS
   ===================================================== */
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0f140d);
scene.fog = new THREE.FogExp2(0x0f140d, 0.045);

const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 100);
camera.position.set(0, 0.6, 4.2);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

// Controles de órbita
const controls = new THREE.OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.05, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 2.2;
controls.maxDistance = 7;
controls.maxPolarAngle = Math.PI * 0.55;
controls.enablePan = false;
controls.update();
controls.addEventListener('start', () => hint.classList.add('hide'));

// Iluminación
scene.add(new THREE.AmbientLight(0xdff0d8, 0.55));

const sunLight = new THREE.DirectionalLight(0xfff5e6, 1.4);
sunLight.position.set(5, 8, 4);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
sunLight.shadow.camera.left = -4;
sunLight.shadow.camera.right = 4;
sunLight.shadow.camera.top = 4;
sunLight.shadow.camera.bottom = -4;
scene.add(sunLight);

const ledLight = new THREE.PointLight(0xff3030, 0, 2.5);
ledLight.position.set(0.7, 0.55, 0.5);

/* ---------- Entorno: suelo, árboles y luciérnagas ---------- */
const ground = new THREE.Mesh(
    new THREE.CircleGeometry(30, 48),
    new THREE.MeshStandardMaterial({ color: 0x15200f, roughness: 1 })
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -1.25;
ground.receiveShadow = true;
scene.add(ground);

const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1a, roughness: 1 });
const leafMats = [0x1d4d22, 0x245c28, 0x1a421e].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, flatShading: true })
);
for (let i = 0; i < 46; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 6 + Math.random() * 14;
    const h = 2.5 + Math.random() * 3;
    const tree = new THREE.Group();

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, h * 0.4, 6), trunkMat);
    trunk.position.y = h * 0.2;
    tree.add(trunk);

    for (let j = 0; j < 3; j++) {
        const cone = new THREE.Mesh(
            new THREE.ConeGeometry(1.1 - j * 0.25, h * 0.5, 7),
            leafMats[(i + j) % 3]
        );
        cone.position.y = h * 0.4 + j * h * 0.22;
        tree.add(cone);
    }
    tree.position.set(Math.cos(angle) * dist, -1.25, Math.sin(angle) * dist);
    scene.add(tree);
}

const FIREFLY_COUNT = 70;
const fireGeo = new THREE.BufferGeometry();
const firePos = new Float32Array(FIREFLY_COUNT * 3);
const fireBase = [];
for (let i = 0; i < FIREFLY_COUNT; i++) {
    const x = (Math.random() - 0.5) * 12;
    const y = -0.8 + Math.random() * 3.5;
    const z = (Math.random() - 0.5) * 12 - 1;
    fireBase.push({ x, y, z, p: Math.random() * 6.28 });
    firePos.set([x, y, z], i * 3);
}
fireGeo.setAttribute('position', new THREE.BufferAttribute(firePos, 3));
const fireflies = new THREE.Points(
    fireGeo,
    new THREE.PointsMaterial({ color: 0xd8ff7a, size: 0.05, transparent: true, opacity: 0.8 })
);
scene.add(fireflies);

/* ---------- Mesa ---------- */
const table = new THREE.Mesh(
    new THREE.CylinderGeometry(2, 2.1, 0.6, 48),
    new THREE.MeshStandardMaterial({ color: 0x6e523b, roughness: 0.7 })
);
table.position.y = -0.95;
table.receiveShadow = true;
table.castShadow = true;
scene.add(table);

/* =====================================================
   2. MODELO DEL CASSETTE
   ===================================================== */
const STAND_H = 0.2;                       // altura de la peana
const player = new THREE.Group();
player.position.y = -0.092 + STAND_H;      // el cassette sube lo que mide la peana
player.rotation.x = -0.85;
scene.add(player);
player.add(ledLight);

/* ---------- Cassette modelado con código ---------- */
const CAS_W = 10, CAS_H = 6.4, CAS_D = 2.2, CAS_S = 0.19; // medidas y escala al mundo
const REEL_X = 2.2, REEL_Y = 0.35, REEL_Z = 0.4;
const R_MIN = 0.45, R_MAX = 0.72;
const TAPE_AREA = R_MAX ** 2 - R_MIN ** 2;   // cantidad total de cinta (constante)

function makeCanvasTexture(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 8;
    return { canvas: c, texture: tex };
}

function rrect(p, x, y, w, h, r) {
    p.moveTo(x + r, y);
    p.lineTo(x + w - r, y);      p.quadraticCurveTo(x + w, y, x + w, y + r);
    p.lineTo(x + w, y + h - r);  p.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    p.lineTo(x + r, y + h);      p.quadraticCurveTo(x, y + h, x, y + h - r);
    p.lineTo(x, y + r);          p.quadraticCurveTo(x, y, x + r, y);
}

function decal(color) {
    return new THREE.MeshStandardMaterial({
        color, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -1,
    });
}

// Mini estudio para que el plástico tenga reflejos (solo lo usa el cassette y la cinta)
const envTex = (() => {
    const envScene = new THREE.Scene();
    envScene.add(new THREE.Mesh(
        new THREE.BoxGeometry(20, 20, 20),
        new THREE.MeshBasicMaterial({ color: 0x20281c, side: THREE.BackSide })
    ));
    const panel = (w, h, x, y, z, k) => {
        const m = new THREE.Mesh(
            new THREE.PlaneGeometry(w, h),
            new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k), side: THREE.DoubleSide })
        );
        m.position.set(x, y, z);
        m.lookAt(0, 0, 0);
        envScene.add(m);
    };
    panel(8, 4, 0, 8, 4, 6);
    panel(4, 6, -8, 2, 3, 3);
    panel(4, 6, 8, 2, -2, 2);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const tex = pmrem.fromScene(envScene, 0.04).texture;
    pmrem.dispose();
    return tex;
})();

const cas = new THREE.Group();
cas.scale.setScalar(CAS_S);
player.add(cas);

// Carcasa: rectángulo redondeado con ventana hueca y bordes biselados
const bodyShape = new THREE.Shape();
rrect(bodyShape, -CAS_W / 2, -CAS_H / 2, CAS_W, CAS_H, 0.4);
const windowHole = new THREE.Path();
rrect(windowHole, -3.5, -0.6, 7, 1.9, 0.3);
bodyShape.holes.push(windowHole);
const BEVEL = 0.08, EXTRUDE_D = CAS_D - 2 * BEVEL;
const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: EXTRUDE_D, bevelEnabled: true, bevelSize: BEVEL, bevelThickness: BEVEL,
    bevelSegments: 4, curveSegments: 24,
});
bodyGeo.translate(0, 0, -EXTRUDE_D / 2);
const body = new THREE.Mesh(bodyGeo, new THREE.MeshPhysicalMaterial({
    color: 0xcc2a22, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.15,
    envMap: envTex, envMapIntensity: 0.8,
}));
body.castShadow = true;
body.receiveShadow = true;
cas.add(body);

// Fondo oscuro que se ve por la ventana
const backPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 3),
    new THREE.MeshStandardMaterial({ color: 0x120d0a, roughness: 0.9 })
);
backPlate.position.set(0, 0.35, REEL_Z - 0.25);
cas.add(backPlate);

// Cristal
const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(7.1, 1.95),
    new THREE.MeshPhysicalMaterial({
        color: 0xffffff, roughness: 0, clearcoat: 1,
        transparent: true, opacity: 0.12, depthWrite: false,
    })
);
glass.position.set(0, 0.35, CAS_D / 2 - 0.15);
glass.renderOrder = 2;
cas.add(glass);

// Etiqueta (se redibuja con cada canción)
const label = makeCanvasTexture(1280, 210, () => {});
const labelMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(8.8, 1.45),
    new THREE.MeshStandardMaterial({
        map: label.texture, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -1,
    })
);
labelMesh.position.set(0, 2.175, CAS_D / 2 + 0.01);
cas.add(labelMesh);

function drawLabel(track, artImg) {
    const ctx = label.canvas.getContext('2d');
    const w = 1280, h = 210;
    ctx.fillStyle = '#f2ead3';
    ctx.fillRect(0, 0, w, h);

    if (artImg) ctx.drawImage(artImg, 14, 14, 150, 150);
    else { ctx.fillStyle = '#c9bfa0'; ctx.fillRect(14, 14, 150, 150); }

    ctx.fillStyle = '#222';
    ctx.font = 'bold 66px "Segoe UI", sans-serif';
    ctx.fillText(fit(ctx, track ? track.trackName : 'Sin cinta', w - 220), 190, 78);
    ctx.fillStyle = '#555';
    ctx.font = '44px "Segoe UI", sans-serif';
    ctx.fillText(fit(ctx, track ? track.artistName : 'Busca una canción', w - 220), 190, 132);

    ctx.fillStyle = '#cc2a22';
    ctx.fillRect(0, h - 44, w, 44);
    ctx.fillStyle = '#ffd9d6';
    ctx.font = 'bold 26px "Segoe UI", sans-serif';
    ctx.fillText('CASSETE DE LOS GODS BY LIONELZZZ', 190, h - 14);
    label.texture.needsUpdate = true;
}

function fit(ctx, text, maxW) {
    if (ctx.measureText(text).width <= maxW) return text;
    while (text.length > 1 && ctx.measureText(text + '…').width > maxW) text = text.slice(0, -1);
    return text + '…';
}
drawLabel(null, null);

// Panel inferior (donde van los botones) y tornillos
const panelShape = new THREE.Shape();
panelShape.moveTo(-3.9, -3.0); panelShape.lineTo(3.9, -3.0);
panelShape.lineTo(3.4, -1.3);  panelShape.lineTo(-3.4, -1.3);
panelShape.closePath();
const panelMesh = new THREE.Mesh(new THREE.ShapeGeometry(panelShape), decal(0x2a2a2e));
panelMesh.position.z = CAS_D / 2 + 0.01;
cas.add(panelMesh);

const screwGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.05, 20);
screwGeo.rotateX(Math.PI / 2);
const screwMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.9, roughness: 0.3 });
[[-4.45, 2.75], [4.45, 2.75], [-4.45, -2.75], [4.45, -2.75]].forEach(([x, y]) => {
    const s = new THREE.Mesh(screwGeo, screwMat);
    s.position.set(x, y, CAS_D / 2 + 0.02);
    cas.add(s);
});

// Bobinas (con dientes), cinta enrollada y tira de cinta
function makeHub(mat) {
    const g = new THREE.Group();
    const s = new THREE.Shape();
    s.absarc(0, 0, 0.38, 0, Math.PI * 2, false);
    const hole = new THREE.Path();
    hole.absarc(0, 0, 0.25, 0, Math.PI * 2, true);
    s.holes.push(hole);
    const ring = new THREE.ExtrudeGeometry(s, { depth: 0.34, bevelEnabled: false, curveSegments: 40 });
    ring.translate(0, 0, -0.17);
    g.add(new THREE.Mesh(ring, mat));
    const toothGeo = new THREE.BoxGeometry(0.1, 0.07, 0.34);
    for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const t = new THREE.Mesh(toothGeo, mat);
        t.position.set(Math.cos(a) * 0.22, Math.sin(a) * 0.22, 0);
        t.rotation.z = a;
        g.add(t);
    }
    return g;
}
const hubMat = new THREE.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.4 });
const reelL = makeHub(hubMat), reelR = makeHub(hubMat);
reelL.position.set(-REEL_X, REEL_Y, REEL_Z);
reelR.position.set(REEL_X, REEL_Y, REEL_Z);

const tapeGeo = new THREE.CylinderGeometry(1, 1, 0.3, 48);
tapeGeo.rotateX(Math.PI / 2);
const tapeMat = new THREE.MeshStandardMaterial({ color: 0x2b1a12, roughness: 0.3, metalness: 0.2 });
const tapeL = new THREE.Mesh(tapeGeo, tapeMat);
const tapeR = new THREE.Mesh(tapeGeo, tapeMat);
tapeL.position.copy(reelL.position);
tapeR.position.copy(reelR.position);
const tapeStrip = new THREE.Mesh(new THREE.BoxGeometry(1, 0.03, 0.28), tapeMat);
cas.add(tapeL, tapeR, reelL, reelR, tapeStrip);

// La cinta pasa de una bobina a la otra (el total de cinta es constante)
function updateTape(p) {
    const rL = Math.sqrt(R_MIN ** 2 + TAPE_AREA * (1 - p));
    const rR = Math.sqrt(R_MIN ** 2 + TAPE_AREA * p);
    tapeL.scale.set(rL, rL, 1);
    tapeR.scale.set(rR, rR, 1);
    const ax = -REEL_X, ay = REEL_Y - rL, bx = REEL_X, by = REEL_Y - rR;
    tapeStrip.position.set((ax + bx) / 2, (ay + by) / 2, REEL_Z);
    tapeStrip.rotation.z = Math.atan2(by - ay, bx - ax);
    tapeStrip.scale.x = Math.hypot(bx - ax, by - ay);
    return { rL, rR };
}
updateTape(0);

// LED (a la derecha de la ventana)
const led = new THREE.Mesh(
    new THREE.SphereGeometry(0.035, 16, 16),
    new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff2020, emissiveIntensity: 0.1 })
);
led.position.set(0.81, 0.07, CAS_D * CAS_S / 2 + 0.01);
player.add(led);
ledLight.position.set(0.81, 0.07, 0.4);

/* ---------- Borde inferior: ranura y agujeros (por donde sale la cinta) ---------- */
(function bottomEdge() {
    const y = -(CAS_H / 2 + BEVEL) - 0.003;
    const dark = new THREE.MeshBasicMaterial({ color: 0x050505, polygonOffset: true, polygonOffsetFactor: -1 });
    const slotShape = new THREE.Shape();
    rrect(slotShape, -1.15, -0.4, 2.3, 0.8, 0.2);
    const slot = new THREE.Mesh(new THREE.ShapeGeometry(slotShape).rotateX(Math.PI / 2), dark);
    slot.position.y = y;
    cas.add(slot);
    [-3.6, -2.6, 2.6, 3.6].forEach((x) => {
        const h = new THREE.Mesh(new THREE.CircleGeometry(0.2, 24).rotateX(Math.PI / 2), dark);
        h.position.set(x, y, 0);
        cas.add(h);
    });
})();

/* ---------- Soporte: peana de madera con placa "MESSI" ---------- */
(function stand() {
    player.updateMatrixWorld(true);
    // arista inferior de la cara trasera del cassette (donde se apoya), en coordenadas del mundo
    const B0 = player.localToWorld(
        new THREE.Vector3(0, -(CAS_H / 2 + BEVEL) * CAS_S, -(CAS_D / 2) * CAS_S)
    );
    const up = new THREE.Vector3(0, 1, 0).transformDirection(player.matrixWorld);
    const T = B0.clone().addScaledVector(up, 0.55);

    const woodMat = new THREE.MeshStandardMaterial({
        color: 0x2a1c12, roughness: 0.5, envMap: envTex, envMapIntensity: 0.4,
    });

    // 1) Peana: rectángulo redondeado con bordes biselados
    const baseShape = new THREE.Shape();
    rrect(baseShape, -1.15, -0.40, 2.30, 0.90, 0.09);   // x = ancho, y = -z del mundo
    const baseGeo = new THREE.ExtrudeGeometry(baseShape, {
        depth: STAND_H - 0.04, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02,
        bevelSegments: 3, curveSegments: 12,
    });
    baseGeo.rotateX(-Math.PI / 2);
    const base = new THREE.Mesh(baseGeo, woodMat);
    base.position.y = -0.65 + 0.02;
    base.castShadow = true;
    base.receiveShadow = true;
    scene.add(base);

    // 2) Placa dorada con el nombre
    const plateTex = makeCanvasTexture(1024, 160, (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#f6dd8b');
        g.addColorStop(0.5, '#caa13a');
        g.addColorStop(1, '#8a6a1c');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(60,40,5,0.8)';
        ctx.lineWidth = 6;
        ctx.strokeRect(10, 10, w - 20, h - 20);
        ctx.font = 'bold 112px Georgia, "Times New Roman", serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if ('letterSpacing' in ctx) ctx.letterSpacing = '14px';
        ctx.fillStyle = 'rgba(255,240,190,0.7)';            // brillo del relieve
        ctx.fillText('MESSI', w / 2 + 10, h / 2 + 7);
        ctx.fillStyle = '#3a2708';                            // grabado
        ctx.fillText('MESSI', w / 2 + 7, h / 2 + 4);
    }).texture;
    const plate = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 0.14, 0.014),
        new THREE.MeshStandardMaterial({
            map: plateTex, roughness: 0.35, metalness: 0.4, envMap: envTex, envMapIntensity: 0.8,
        })
    );
    plate.position.set(0, -0.65 + STAND_H / 2, 0.42 + 0.007);
    scene.add(plate);

    // 3) Dos cuñas de respaldo, sobre la peana, que sostienen el cassette por detrás
    const prof = new THREE.Shape();      // perfil lateral (x = -z del mundo, y = altura)
    prof.moveTo(-B0.z, B0.y);
    prof.lineTo(-T.z, T.y);
    prof.lineTo(-T.z, B0.y);
    prof.closePath();
    [-0.62, 0.62].forEach((x) => {
        const geo = new THREE.ExtrudeGeometry(prof, {
            depth: 0.26, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2,
        });
        geo.rotateY(Math.PI / 2);
        geo.translate(x - 0.13, 0, 0);
        const m = new THREE.Mesh(geo, woodMat);
        m.castShadow = true;
        m.receiveShadow = true;
        scene.add(m);
    });

    // sombra suave de contacto sobre la mesa
    const shadowTex = makeCanvasTexture(128, 128, (ctx, w, h) => {
        const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
        g.addColorStop(0, 'rgba(0,0,0,0.5)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
    }).texture;
    const contact = new THREE.Mesh(
        new THREE.PlaneGeometry(3.4, 2.3),
        new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
    );
    contact.rotation.x = -Math.PI / 2;
    contact.position.set(0, -0.648, -0.05);
    scene.add(contact);
})();

/* ---------- Cinta suelta: lazo sobre la mesa ---------- */
const TABLE_Y = -0.646;       // superficie de la mesa
const RIBBON_W = 0.07;        // ancho de la cinta
const RIBBON_N = 140;         // segmentos de la cinta

const tapeTex = makeCanvasTexture(128, 32, (ctx, w, h) => {
    ctx.fillStyle = '#3a2417'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#4a3020'; ctx.fillRect(0, 0, w, 4); ctx.fillRect(0, h - 4, w, 4);
    ctx.fillStyle = '#7a5538'; ctx.fillRect(0, 0, 10, h);   // marca para que se note el avance
}).texture;
tapeTex.wrapS = THREE.RepeatWrapping;
tapeTex.repeat.set(14, 1);

const ribbonPts = Array.from({ length: 9 }, () => new THREE.Vector3());
const ribbonCurve = new THREE.CatmullRomCurve3(ribbonPts, false, 'catmullrom', 0.5);
const ribbonPos = new Float32Array(RIBBON_N * 2 * 3);
const ribbonUv = new Float32Array(RIBBON_N * 2 * 2);
const ribbonIdx = [];
for (let i = 0; i < RIBBON_N; i++) {
    const u = i / (RIBBON_N - 1);
    ribbonUv.set([u, 0, u, 1], i * 4);
    if (i < RIBBON_N - 1) {
        const a = i * 2;
        ribbonIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
}
const ribbonGeo = new THREE.BufferGeometry();
ribbonGeo.setAttribute('position', new THREE.BufferAttribute(ribbonPos, 3));
ribbonGeo.setAttribute('uv', new THREE.BufferAttribute(ribbonUv, 2));
ribbonGeo.setIndex(ribbonIdx);
const ribbon = new THREE.Mesh(ribbonGeo, new THREE.MeshStandardMaterial({
    map: tapeTex, roughness: 0.3, metalness: 0.25, side: THREE.DoubleSide,
    envMap: envTex, envMapIntensity: 0.6, polygonOffset: true, polygonOffsetFactor: -1,
}));
ribbon.frustumCulled = false;
ribbon.receiveShadow = true;
scene.add(ribbon);

const _v = new THREE.Vector3(), _t = new THREE.Vector3(), _s = new THREE.Vector3();
const _prev = new THREE.Vector3(-1, 0, 0), _up = new THREE.Vector3(0, 1, 0);
const _slotA = new THREE.Vector3(), _slotB = new THREE.Vector3();

function updateRibbon(t, dt) {
    // las dos puntas de la cinta siguen a la ranura del cassette (se mueve con el balanceo)
    player.updateMatrixWorld();
    const sx = 0.7 * CAS_S, sy = -(CAS_H / 2 + BEVEL) * CAS_S;
    player.localToWorld(_slotA.set(-sx, sy, 0));
    player.localToWorld(_slotB.set(sx, sy, 0));

    // el lazo "respira" con los graves
    const play = state.playing ? 1 : 0;
    const wob = Math.sin(t * 1.3) * 0.03 * play;
    const far = 1.15 + state.bass * 0.18;
    const lift = state.bass * 0.05;
    const z0 = _slotA.z, ty = TABLE_Y;
    const p = ribbonPts;
    p[0].copy(_slotA);
    p[1].set(_slotA.x, _slotA.y - 0.1, z0 + 0.12);
    p[2].set(-0.30, ty, z0 + 0.6);
    p[3].set(-0.22 + wob, ty + lift * 0.5, z0 + far * 0.9);
    p[4].set(wob * 1.5, ty + lift, z0 + far);
    p[5].set(0.22 + wob, ty + lift * 0.5, z0 + far * 0.9);
    p[6].set(0.30, ty, z0 + 0.6);
    p[7].set(_slotB.x, _slotB.y - 0.1, _slotB.z + 0.12);
    p[8].copy(_slotB);

    const hw = RIBBON_W / 2;
    for (let i = 0; i < RIBBON_N; i++) {
        const u = i / (RIBBON_N - 1);
        ribbonCurve.getPoint(u, _v);
        ribbonCurve.getTangent(u, _t);
        _v.y = Math.max(_v.y, ty);
        _s.crossVectors(_t, _up);
        if (_s.lengthSq() < 1e-6) _s.copy(_prev); else _s.normalize();
        _prev.copy(_s);
        const k = i * 6;
        ribbonPos[k]     = _v.x - _s.x * hw; ribbonPos[k + 1] = _v.y - _s.y * hw; ribbonPos[k + 2] = _v.z - _s.z * hw;
        ribbonPos[k + 3] = _v.x + _s.x * hw; ribbonPos[k + 4] = _v.y + _s.y * hw; ribbonPos[k + 5] = _v.z + _s.z * hw;
    }
    ribbonGeo.attributes.position.needsUpdate = true;
    ribbonGeo.computeVertexNormals();

    // la cinta avanza de la bobina izquierda a la derecha, al ritmo de los carretes
    tapeTex.offset.x -= state.spin * 0.55 * dt;
}

/* ---------- Botones 3D clicables ---------- */
function iconTexture(type, bg = '#2a2a2a') {
    return makeCanvasTexture(128, 128, (ctx, w, h) => {
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#f0f0f0';
        const bar = (x) => ctx.fillRect(x, 38, 12, 52);
        const tri = (x, dir) => {
            ctx.beginPath();
            if (dir > 0) { ctx.moveTo(x, 36); ctx.lineTo(x + 40, 64); ctx.lineTo(x, 92); }
            else { ctx.moveTo(x, 36); ctx.lineTo(x - 40, 64); ctx.lineTo(x, 92); }
            ctx.closePath(); ctx.fill();
        };
        switch (type) {
            case 'play': tri(46, 1); break;
            case 'pause': bar(42); bar(74); break;
            case 'stop': ctx.fillRect(40, 40, 48, 48); break;
            case 'prev': bar(30); tri(98, -1); break;
            case 'next': bar(86); tri(30, 1); break;
            case 'eject':
                ctx.beginPath(); ctx.moveTo(30, 70); ctx.lineTo(98, 70); ctx.lineTo(64, 34); ctx.closePath(); ctx.fill();
                ctx.fillRect(30, 80, 68, 12);
                break;
        }
    }).texture;
}
const ICONS = {
    play: iconTexture('play'), pause: iconTexture('pause'), stop: iconTexture('stop'),
    prev: iconTexture('prev'), next: iconTexture('next'), eject: iconTexture('eject'),
};

const buttons = [];
const BTN_Z = 0.209 + 0.05;
[
    { action: 'prev', icon: 'prev', label: 'Anterior' },
    { action: 'play', icon: 'play', label: 'Reproducir / Pausa' },
    { action: 'stop', icon: 'stop', label: 'Detener' },
    { action: 'next', icon: 'next', label: 'Siguiente' },
    { action: 'eject', icon: 'eject', label: 'Buscar música' },
].forEach((def, i) => {
    const mat = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.5, emissive: 0x000000 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.17, 0.1), mat);
    mesh.position.set(-0.54 + i * 0.27, -0.41, BTN_Z);
    mesh.castShadow = true;

    const face = new THREE.Mesh(
        new THREE.PlaneGeometry(0.19, 0.19),
        new THREE.MeshBasicMaterial({ map: ICONS[def.icon] })
    );
    face.scale.set(1, 0.85, 1);
    face.position.z = 0.0505;
    mesh.add(face);

    mesh.userData = { ...def, baseZ: BTN_Z, press: 0, face, hover: false };
    player.add(mesh);
    buttons.push(mesh);
});
const playButton3D = buttons.find((b) => b.userData.action === 'play');

/* =====================================================
   3. INTERACCIÓN 3D (Raycaster)
   ===================================================== */
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downPos = null;

function pickButton(ev) {
    const r = renderer.domElement.getBoundingClientRect();
    pointer.x = ((ev.clientX - r.left) / r.width) * 2 - 1;
    pointer.y = -((ev.clientY - r.top) / r.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(buttons, false)[0];
    return hit ? hit.object : null;
}

renderer.domElement.addEventListener('pointermove', (ev) => {
    const btn = pickButton(ev);
    buttons.forEach((b) => (b.userData.hover = b === btn));
    container.classList.toggle('pointer', !!btn);
    if (btn) {
        tooltip.textContent = btn.userData.label;
        tooltip.style.left = ev.clientX + 'px';
        tooltip.style.top = ev.clientY + 'px';
        tooltip.style.opacity = 1;
    } else {
        tooltip.style.opacity = 0;
    }
});

renderer.domElement.addEventListener('pointerdown', (ev) => {
    downPos = { x: ev.clientX, y: ev.clientY };
});
renderer.domElement.addEventListener('pointerup', (ev) => {
    if (!downPos) return;
    const moved = Math.hypot(ev.clientX - downPos.x, ev.clientY - downPos.y);
    downPos = null;
    if (moved > 5) return; // fue un arrastre, no un clic
    const btn = pickButton(ev);
    if (btn) handleAction(btn.userData.action);
});

function handleAction(action) {
    const b = buttons.find((x) => x.userData.action === action);
    if (b) b.userData.press = 1;

    switch (action) {
        case 'play': togglePlay(); break;
        case 'stop': stopPlayback(); break;
        case 'next': playIndex(state.index + 1); break;
        case 'prev': prevTrack(); break;
        case 'eject':
            searchInput.focus();
            searchInput.select();
            if (state.queue.length) resultsDiv.style.display = 'block';
            break;
    }
}

/* =====================================================
   4. ANIMACIÓN
   ===================================================== */
const clock = new THREE.Clock();
const freqData = new Uint8Array(64);
let analyser = null;

const lerp = (a, b, t) => a + (b - a) * t;

function updateAudioLevels(t) {
    if (state.analyserOk && analyser) {
        analyser.getByteFrequencyData(freqData);
    } else if (state.playing) {
        // Visualización simulada si no hay acceso al análisis de audio
        for (let i = 0; i < freqData.length; i++) {
            const base = 0.5 + 0.5 * Math.sin(t * 3 + i * 0.5) * Math.sin(t * 1.7 + i * 0.13);
            freqData[i] = Math.max(0, 40 + base * 150 * (1 - i / freqData.length * 0.6));
        }
    } else {
        for (let i = 0; i < freqData.length; i++) freqData[i] *= 0.9;
    }
    let sum = 0;
    for (let i = 0; i < 6; i++) sum += freqData[i];
    const target = sum / 6 / 255;
    state.bass = lerp(state.bass, state.playing ? target : 0, 0.25);
}

const vctx = vizCanvas.getContext('2d');
function drawViz() {
    const w = vizCanvas.width, h = vizCanvas.height;
    vctx.clearRect(0, 0, w, h);
    const bars = 24, bw = w / bars;
    for (let i = 0; i < bars; i++) {
        const v = freqData[Math.floor(i * 1.2)] / 255;
        const bh = Math.max(2, v * h);
        vctx.fillStyle = `hsl(${120 - v * 120}, 80%, 55%)`;
        vctx.fillRect(i * bw + 1, h - bh, bw - 2, bh);
    }
}

function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

    updateAudioLevels(t);
    drawViz();

    // Giro de bobinas: más rápido con los graves, y cada una según cuánta cinta tiene
    const { rL, rR } = updateTape(state.progress);
    const targetSpin = state.playing ? 2 + state.bass * 6 : 0;
    state.spin = lerp(state.spin, targetSpin, 0.05);
    reelL.rotation.z += state.spin * (0.58 / rL) * dt;
    reelR.rotation.z += state.spin * (0.58 / rR) * dt;

    // LED y luz al ritmo
    const pulse = state.playing ? 0.4 + state.bass * 2.2 : 0.1;
    led.material.emissiveIntensity = lerp(led.material.emissiveIntensity, pulse, 0.3);
    ledLight.intensity = state.playing ? state.bass * 1.8 : 0;

    // El cuerpo "late" levemente con los bajos
    const s = 1 + state.bass * 0.025;
    player.scale.set(s, s, s);

    // Botones: animación de pulsación y hover
    buttons.forEach((b) => {
        const u = b.userData;
        u.press = Math.max(0, u.press - dt * 5);
        const latched = u === playButton3D.userData && state.playing ? 0.35 : 0;
        const depth = Math.max(u.press, latched) * 0.045;
        b.position.z = lerp(b.position.z, u.baseZ - depth, 0.35);
        b.material.emissive.setHex(u.hover ? 0x551111 : 0x000000);
    });

    // Luciérnagas
    const pos = fireGeo.attributes.position;
    fireBase.forEach((f, i) => {
        pos.setXYZ(
            i,
            f.x + Math.sin(t * 0.4 + f.p) * 0.4,
            f.y + Math.sin(t * 0.7 + f.p * 2) * 0.25,
            f.z + Math.cos(t * 0.3 + f.p) * 0.4
        );
    });
    pos.needsUpdate = true;
    fireflies.material.opacity = 0.55 + Math.sin(t * 2) * 0.25 + state.bass * 0.4;

    // Balanceo suave
    player.rotation.y = Math.sin(t * 0.5) * 0.04;

    // Cinta suelta (sigue al cassette, se desliza y respira con la música)
    updateRibbon(t, dt);

    controls.update();
    renderer.render(scene, camera);
}
animate();

addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
});
setTimeout(() => hint.classList.add('hide'), 9000);

/* =====================================================
   5. BÚSQUEDA (a través de /api/search)
   ===================================================== */
let searchTimer = null;
let searchToken = 0;

// Palabras típicas de covers, karaokes y versiones "imitación"
const COVER_WORDS =
    /karaoke|tribute|tributo|cover|made famous|originally performed|in the style of|as made|instrumental|lullaby|8-bit|piano version|version original|versi[oó]n/;

// Normaliza: minúsculas, sin acentos ni símbolos
const norm = (s) =>
    (s || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9\s|]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

// El servidor (api/search.js) consulta las tiendas y devuelve los resultados juntos
async function fetchAll(term) {
    const res = await fetch(`/api/search?q=${encodeURIComponent(term)}`);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return (await res.json()).results || [];
}

// Fracción (0..1) de palabras de tu búsqueda presentes en título + artista + álbum
function matchRatio(t, query) {
    const q = norm(query).split(' ').filter(Boolean);
    if (!q.length) return 1;
    const words = new Set(norm(t.trackName + ' ' + t.artistName + ' ' + t.collectionName).split(' '));
    return q.filter((w) => words.has(w)).length / q.length;
}

// Puntaje de relevancia: cuántas palabras de tu búsqueda aparecen en título/artista
function scoreTrack(t, query) {
    const q = norm(query).split(' ').filter(Boolean);
    const title = norm(t.trackName).split(' ');
    const artist = norm(t.artistName).split(' ');
    const album = norm(t.collectionName).split(' ');
    const meta = norm(t.trackName + ' ' + t.artistName + ' ' + t.collectionName);

    let score = 0;
    q.forEach((w) => {
        if (title.includes(w)) score += 2;       // coincide con el título
        if (artist.includes(w)) score += 3;      // coincide con el artista (pesa más)
        else if (album.includes(w)) score += 0.5;
    });
    // Bonus si TODAS las palabras aparecen entre título + artista
    if (q.every((w) => title.includes(w) || artist.includes(w))) score += 5;

    // Penalizar covers / karaoke / tributos (salvo que los hayas buscado)
    if (COVER_WORDS.test(meta) && !COVER_WORDS.test(norm(query))) score -= 8;

    return score;
}

async function searchMusic() {
    const term = searchInput.value.trim();
    if (!term) {
        resultsDiv.style.display = 'none';
        return;
    }
    const token = ++searchToken;
    showMessage('Buscando…');

    try {
        const all = await fetchAll(term);
        if (token !== searchToken) return; // llegó una búsqueda más nueva

        // Solo canciones con preview y sin duplicados
        const seen = new Set();
        const unique = all.filter((t) => {
            if (!t.previewUrl) return false;
            const key = norm(t.trackName + '|' + t.artistName);
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });

        // Ordenar por relevancia (el sort es estable: a igual puntaje se respeta el orden de la API)
        const scored = unique
            .map((t) => ({ t, s: scoreTrack(t, term), m: matchRatio(t, term) }))
            .sort((a, b) => b.s - a.s);

        // Descartar coincidencias vagas: exigir que aparezcan casi todas tus palabras.
        // Si ninguna cumple, se relaja el filtro para no dejarte sin resultados.
        let kept = scored.filter((x) => x.m >= 0.75);
        if (!kept.length) kept = scored.filter((x) => x.m >= 0.5);
        if (!kept.length) kept = scored;

        const tracks = kept.slice(0, 40).map((x) => x.t);

        if (!tracks.length) return showMessage('No se encontraron resultados');
        state.queue = tracks;
        state.index = -1;
        renderResults();
    } catch (err) {
        console.error('Error al buscar:', err);
        showMessage('Error al buscar. Intenta de nuevo.', true);
    }
}

function showMessage(text, isError = false) {
    resultsDiv.style.display = 'block';
    resultsDiv.innerHTML = '';
    const d = document.createElement('div');
    d.className = 'results-msg' + (isError ? ' error' : '');
    d.textContent = text;
    resultsDiv.appendChild(d);
}

function renderResults() {
    resultsDiv.style.display = 'block';
    resultsDiv.innerHTML = '';
    state.queue.forEach((track, i) => {
        const item = document.createElement('div');
        item.className = 'track-item' + (i === state.index ? ' active' : '');

        const img = document.createElement('img');
        img.src = track.artworkUrl60;
        img.alt = '';

        const info = document.createElement('div');
        info.className = 'track-info';
        const title = document.createElement('div');
        title.className = 'track-title';
        title.textContent = track.trackName;
        const artist = document.createElement('div');
        artist.className = 'track-artist';
        artist.textContent = track.artistName;
        info.append(title, artist);

        item.append(img, info);
        if (i === state.index) {
            const eq = document.createElement('div');
            eq.className = 'track-bars';
            eq.innerHTML = ICON_SVG.note;
            item.append(eq);
        }
        item.addEventListener('click', () => playIndex(i));
        resultsDiv.appendChild(item);
    });
}

searchBtn.addEventListener('click', searchMusic);
searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { clearTimeout(searchTimer); searchMusic(); }
    if (e.key === 'Escape') { resultsDiv.style.display = 'none'; searchInput.blur(); }
    e.stopPropagation();
});
searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    // búsqueda en vivo: espera a que termines de escribir y pide mínimo 3 letras
    if (searchInput.value.trim().length < 3) return;
    searchTimer = setTimeout(searchMusic, 700);
});
searchInput.addEventListener('focus', () => {
    if (state.queue.length) resultsDiv.style.display = 'block';
});

// Cerrar resultados al hacer clic fuera del panel
document.addEventListener('pointerdown', (e) => {
    if (!$('dock').contains(e.target)) resultsDiv.style.display = 'none';
});

/* =====================================================
   6. REPRODUCCIÓN
   ===================================================== */
function playIndex(i) {
    if (!state.queue.length) return;
    // Circular
    state.index = (i + state.queue.length) % state.queue.length;
    const track = state.queue[state.index];

    nowTitle.textContent = track.trackName;
    nowArtist.textContent = track.artistName;
    const bigArt = track.artworkUrl100.replace('100x100', '600x600');
    nowArt.src = bigArt;
    updateCassetteLabel(track, bigArt);

    audio.crossOrigin = 'anonymous';
    audio.src = track.previewUrl;
    audio.play().catch((e) => console.warn('Reproducción bloqueada:', e));

    progress.disabled = false;
    renderResults();
}

function prevTrack() {
    // Si ya avanzó más de 3 s, reinicia; si no, canción anterior
    if (audio.currentTime > 3) audio.currentTime = 0;
    else playIndex(state.index - 1);
}

function togglePlay() {
    if (!audio.src) {
        searchInput.focus();
        return;
    }
    if (audio.paused) audio.play(); else audio.pause();
}

function stopPlayback() {
    audio.pause();
    audio.currentTime = 0;
}

function updateCassetteLabel(track, artUrl) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => drawLabel(track, img);
    img.onerror = () => drawLabel(track, null);
    img.src = artUrl;
}

function setPlayingUI(playing) {
    state.playing = playing;
    playBtn.innerHTML = playing ? ICON_SVG.pause : ICON_SVG.play;
    nowPlaying.classList.toggle('playing', playing);
    playButton3D.userData.face.material.map = playing ? ICONS.pause : ICONS.play;
    playButton3D.userData.face.material.needsUpdate = true;
}

// Eventos del <audio>
audio.addEventListener('play', () => { setPlayingUI(true); setupAnalyser(); });
audio.addEventListener('pause', () => setPlayingUI(false));
audio.addEventListener('ended', () => {
    if (state.index < state.queue.length - 1) playIndex(state.index + 1);
    else { setPlayingUI(false); state.progress = 0; }
});
audio.addEventListener('timeupdate', () => {
    if (!audio.duration) return;
    state.progress = audio.currentTime / audio.duration;
    if (!seeking) progress.value = state.progress * 1000;
    timeCurrent.textContent = fmt(audio.currentTime);
    timeTotal.textContent = fmt(audio.duration);
});
audio.addEventListener('error', () => {
    // Si falla por CORS, reintenta sin crossOrigin (sin análisis de audio)
    if (audio.crossOrigin && audio.src && !state.analyserOk) {
        console.warn('Reintentando sin CORS (sin visualizador real)…');
        const src = audio.src;
        audio.removeAttribute('crossorigin');
        audio.src = src;
        audio.play().catch(() => { });
    }
});

function fmt(s) {
    if (!isFinite(s)) return '0:00';
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60).toString().padStart(2, '0');
    return `${m}:${sec}`;
}

// Barra de progreso
let seeking = false;
progress.addEventListener('input', () => {
    seeking = true;
    if (audio.duration) timeCurrent.textContent = fmt((progress.value / 1000) * audio.duration);
});
progress.addEventListener('change', () => {
    if (audio.duration) audio.currentTime = (progress.value / 1000) * audio.duration;
    seeking = false;
});

// Botones del panel
playBtn.addEventListener('click', () => handleAction('play'));
prevBtn.addEventListener('click', () => handleAction('prev'));
nextBtn.addEventListener('click', () => handleAction('next'));

// Volumen
function setVolume(v) {
    audio.volume = v;
    volumeInput.value = v * 100;
    muteBtn.innerHTML = v === 0 ? ICON_SVG.volMute : v < 0.5 ? ICON_SVG.volLow : ICON_SVG.volHigh;
}
volumeInput.addEventListener('input', () => {
    state.lastVolume = volumeInput.value / 100 || state.lastVolume;
    setVolume(volumeInput.value / 100);
});
muteBtn.addEventListener('click', () => {
    setVolume(audio.volume === 0 ? state.lastVolume : 0);
});
setVolume(0.8);

/* =====================================================
   7. ANÁLISIS DE AUDIO (Web Audio API)
   ===================================================== */
let audioCtx = null;
function setupAnalyser() {
    if (analyser || audio.crossOrigin !== 'anonymous') {
        if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
        return;
    }
    try {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const source = audioCtx.createMediaElementSource(audio);
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 128;
        analyser.smoothingTimeConstant = 0.8;
        source.connect(analyser);
        analyser.connect(audioCtx.destination);
        state.analyserOk = true;
    } catch (err) {
        console.warn('No se pudo iniciar el analizador de audio:', err);
        state.analyserOk = false;
    }
}

/* =====================================================
   8. ATAJOS DE TECLADO
   ===================================================== */
document.addEventListener('keydown', (e) => {
    if (e.target === searchInput) return;
    switch (e.code) {
        case 'Space':
            e.preventDefault();
            handleAction('play');
            break;
        case 'ArrowRight':
            if (e.shiftKey) handleAction('next');
            else if (audio.duration) audio.currentTime = Math.min(audio.duration, audio.currentTime + 5);
            break;
        case 'ArrowLeft':
            if (e.shiftKey) handleAction('prev');
            else audio.currentTime = Math.max(0, audio.currentTime - 5);
            break;
        case 'ArrowUp':
            e.preventDefault();
            setVolume(Math.min(1, audio.volume + 0.05));
            break;
        case 'ArrowDown':
            e.preventDefault();
            setVolume(Math.max(0, audio.volume - 0.05));
            break;
        case 'KeyM':
            muteBtn.click();
            break;
        case 'Slash':
            e.preventDefault();
            handleAction('eject');
            break;
    }
});