import * as THREE from 'https://unpkg.com/three@0.161.0/build/three.module.js';

const app = document.getElementById('app');
const timeEl = document.getElementById('time');
const autoEl = document.getElementById('auto');
const speedEl = document.getElementById('speed');
const lapEl = document.getElementById('lap');
const progressEl = document.getElementById('progress');
const minimapCanvas = document.getElementById('minimap');
const minimapCtx = minimapCanvas.getContext('2d');
const tachoNeedleEl = document.getElementById('tachoNeedle');
const speedNeedleEl = document.getElementById('speedNeedle');
const tachoValEl = document.getElementById('tachoVal');
const speedValEl = document.getElementById('speedVal');
const gearValEl = document.getElementById('gearVal');
const raceOverlayEl = document.getElementById('raceOverlay');
const raceMessageEl = document.getElementById('raceMessage');
const flashEl = document.getElementById('flash');

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fdcff);
scene.fog = new THREE.FogExp2(0x87c5ff, 0.0075);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 1500);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
app.appendChild(renderer.domElement);

const hemiLight = new THREE.HemisphereLight(0xd7eeff, 0x7f6a48, 1.05);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xffffff, 1.05);
sunLight.position.set(-35, 60, 20);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
sunLight.shadow.camera.near = 1;
sunLight.shadow.camera.far = 220;
sunLight.shadow.camera.left = -120;
sunLight.shadow.camera.right = 120;
sunLight.shadow.camera.top = 120;
sunLight.shadow.camera.bottom = -120;
scene.add(sunLight);

const groundGeo = new THREE.PlaneGeometry(2200, 2200, 1, 1);
const groundMat = new THREE.MeshLambertMaterial({ color: 0x4f9b4a });
const ground = new THREE.Mesh(groundGeo, groundMat);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.3;
ground.receiveShadow = true;
scene.add(ground);

function createCloudTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const blobs = [
    [62, 70, 34],
    [98, 56, 40],
    [136, 68, 36],
    [176, 58, 28],
  ];
  for (const [x, y, r] of blobs) {
    const g = ctx.createRadialGradient(x, y, r * 0.2, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const cloudTexture = createCloudTexture();
const cloudMat = new THREE.SpriteMaterial({
  map: cloudTexture,
  transparent: true,
  opacity: 0.78,
  depthWrite: false,
});
const clouds = [];
for (let i = 0; i < 14; i += 1) {
  const cloud = new THREE.Sprite(cloudMat.clone());
  cloud.position.set(-520 + i * 82, 112 + (i % 3) * 10, -280 + (i % 5) * 120);
  cloud.scale.set(78 + (i % 4) * 10, 36 + (i % 3) * 6, 1);
  scene.add(cloud);
  clouds.push(cloud);
}

const TRACK_POINTS = 320;
const TIME_LIMIT = 120;
const START_COUNTDOWN = 3;
const ROAD_WIDTH = 14;
const HALF_ROAD = ROAD_WIDTH / 2;
const START_PROGRESS = 16;
const PIT_START_PROGRESS = START_PROGRESS - 8;
const PIT_LANE_OFFSET = -HALF_ROAD * 0.55;
const FENCE_OFFSET = HALF_ROAD + 1.8;
const FENCE_HEIGHT = 1.6;
const FENCE_THICKNESS = 0.34;
const BARRIER_LIMIT = HALF_ROAD + 1.0;
const TRACK_BASE_Y = 6.2;
const CAR_RIDE_HEIGHT = 0.24;
const MAX_BANK_HEIGHT = 0.62;
const BANK_SCALE = 18;

const centerline = [];
const tangents = [];
const controlPoints = [
  new THREE.Vector3(-780, TRACK_BASE_Y, -60),
  new THREE.Vector3(-420, TRACK_BASE_Y, -58),
  new THREE.Vector3(-20, TRACK_BASE_Y, -56),
  new THREE.Vector3(380, TRACK_BASE_Y, -54),
  new THREE.Vector3(720, TRACK_BASE_Y, -40),
  new THREE.Vector3(860, TRACK_BASE_Y, 28),
  new THREE.Vector3(900, TRACK_BASE_Y, 164),
  new THREE.Vector3(840, TRACK_BASE_Y, 308),
  new THREE.Vector3(716, TRACK_BASE_Y, 424),
  new THREE.Vector3(532, TRACK_BASE_Y, 506),
  new THREE.Vector3(300, TRACK_BASE_Y, 548),
  new THREE.Vector3(54, TRACK_BASE_Y, 524),
  new THREE.Vector3(-174, TRACK_BASE_Y, 468),
  new THREE.Vector3(-370, TRACK_BASE_Y, 388),
  new THREE.Vector3(-536, TRACK_BASE_Y, 284),
  new THREE.Vector3(-662, TRACK_BASE_Y, 160),
  new THREE.Vector3(-742, TRACK_BASE_Y, 30),
];
const trackCurve = new THREE.CatmullRomCurve3(controlPoints, true, 'centripetal', 0.07);

for (let i = 0; i < TRACK_POINTS; i += 1) {
  centerline.push(trackCurve.getPointAt(i / TRACK_POINTS));
}

for (let i = 0; i < TRACK_POINTS; i += 1) {
  const prev = centerline[(i - 1 + TRACK_POINTS) % TRACK_POINTS];
  const next = centerline[(i + 1) % TRACK_POINTS];
  tangents.push(new THREE.Vector3().subVectors(next, prev).normalize());
}

const segmentLengths = [];
for (let i = 0; i < TRACK_POINTS; i += 1) {
  const j = (i + 1) % TRACK_POINTS;
  segmentLengths.push(centerline[i].distanceTo(centerline[j]));
}

const rawBanks = [];
for (let i = 0; i < TRACK_POINTS; i += 1) {
  const prevT = tangents[(i - 1 + TRACK_POINTS) % TRACK_POINTS];
  const nextT = tangents[(i + 1) % TRACK_POINTS];
  const dot = THREE.MathUtils.clamp(prevT.dot(nextT), -1, 1);
  const angle = Math.acos(dot);
  const turnSign = Math.sign(prevT.x * nextT.z - prevT.z * nextT.x);
  rawBanks.push(THREE.MathUtils.clamp(turnSign * angle * BANK_SCALE, -MAX_BANK_HEIGHT, MAX_BANK_HEIGHT));
}

const bankHeights = [];
const bankSmoothWindow = 7;
for (let i = 0; i < TRACK_POINTS; i += 1) {
  let sum = 0;
  for (let j = -bankSmoothWindow; j <= bankSmoothWindow; j += 1) {
    sum += rawBanks[(i + j + TRACK_POINTS) % TRACK_POINTS];
  }
  bankHeights.push(sum / (bankSmoothWindow * 2 + 1));
}

let minX = Infinity;
let maxX = -Infinity;
let minZ = Infinity;
let maxZ = -Infinity;
for (const p of centerline) {
  if (p.x < minX) minX = p.x;
  if (p.x > maxX) maxX = p.x;
  if (p.z < minZ) minZ = p.z;
  if (p.z > maxZ) maxZ = p.z;
}
const mapPad = 14;
const mapW = minimapCanvas.width;
const mapH = minimapCanvas.height;
const spanX = Math.max(1, maxX - minX);
const spanZ = Math.max(1, maxZ - minZ);
const mapScale = Math.min((mapW - mapPad * 2) / spanX, (mapH - mapPad * 2) / spanZ);

function worldToMap(x, z) {
  return {
    x: (x - minX) * mapScale + mapPad,
    y: (z - minZ) * mapScale + mapPad,
  };
}

const positions = [];
const colors = [];
const indices = [];

for (let i = 0; i < TRACK_POINTS; i += 1) {
  const p = centerline[i];
  const tangent = tangents[i];
  const bank = bankHeights[i];

  const right = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
  const leftEdge = p.clone().addScaledVector(right, -HALF_ROAD);
  const rightEdge = p.clone().addScaledVector(right, HALF_ROAD);
  leftEdge.y -= bank;
  rightEdge.y += bank;

  positions.push(leftEdge.x, leftEdge.y + 0.03, leftEdge.z);
  positions.push(rightEdge.x, rightEdge.y + 0.03, rightEdge.z);

  const stripe = Math.floor(i / 4) % 2;
  const base = stripe ? new THREE.Color(0x565a60) : new THREE.Color(0x666c73);
  colors.push(base.r, base.g, base.b, base.r, base.g, base.b);
}

for (let i = 0; i < TRACK_POINTS; i += 1) {
  const i0 = i * 2;
  const i1 = i * 2 + 1;
  const j = (i + 1) % TRACK_POINTS;
  const j0 = j * 2;
  const j1 = j * 2 + 1;

  indices.push(i0, i1, j1);
  indices.push(i0, j1, j0);
}

const roadGeo = new THREE.BufferGeometry();
roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
roadGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
roadGeo.setIndex(indices);
roadGeo.computeVertexNormals();

const roadMat = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.9,
  metalness: 0.08,
});

const roadMesh = new THREE.Mesh(roadGeo, roadMat);
roadMesh.receiveShadow = true;
scene.add(roadMesh);

const detailGroup = new THREE.Group();
scene.add(detailGroup);
const dashGeo = new THREE.BoxGeometry(0.24, 0.03, 2.7);
const dashMat = new THREE.MeshStandardMaterial({ color: 0xf2f3f6, roughness: 0.62, metalness: 0.05 });
const curbGeo = new THREE.BoxGeometry(0.95, 0.12, 2.2);
const curbRedMat = new THREE.MeshStandardMaterial({ color: 0xd93b3b, roughness: 0.74, metalness: 0.03 });
const curbWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf6f7fb, roughness: 0.72, metalness: 0.03 });

for (let i = 0; i < TRACK_POINTS; i += 2) {
  const j = (i + 1) % TRACK_POINTS;
  const p0 = centerline[i];
  const p1 = centerline[j];
  const forward = new THREE.Vector3().subVectors(p1, p0).normalize();
  const right = new THREE.Vector3(-forward.z, 0, forward.x);
  const mid = p0.clone().add(p1).multiplyScalar(0.5);

  if (i % 8 === 0) {
    const dash = new THREE.Mesh(dashGeo, dashMat);
    dash.position.copy(mid);
    dash.position.y = TRACK_BASE_Y + 0.05;
    dash.rotation.y = Math.atan2(forward.x, forward.z);
    dash.castShadow = true;
    dash.receiveShadow = true;
    detailGroup.add(dash);
  }

  const curbColorMat = (Math.floor(i / 2) % 2 === 0) ? curbRedMat : curbWhiteMat;
  const leftCurb = new THREE.Mesh(curbGeo, curbColorMat);
  leftCurb.position.copy(mid).addScaledVector(right, -HALF_ROAD - 0.48);
  leftCurb.position.y = TRACK_BASE_Y + 0.03;
  leftCurb.rotation.y = Math.atan2(forward.x, forward.z);
  detailGroup.add(leftCurb);

  const rightCurb = new THREE.Mesh(curbGeo, curbColorMat);
  rightCurb.position.copy(mid).addScaledVector(right, HALF_ROAD + 0.48);
  rightCurb.position.y = TRACK_BASE_Y + 0.03;
  rightCurb.rotation.y = Math.atan2(forward.x, forward.z);
  detailGroup.add(rightCurb);
}

const startIndex = Math.floor(START_PROGRESS);
const startForward = tangents[startIndex].clone().normalize();
const startYaw = Math.atan2(startForward.x, startForward.z);
const checkerCanvas = document.createElement('canvas');
checkerCanvas.width = 256;
checkerCanvas.height = 64;
const checkerCtx = checkerCanvas.getContext('2d');
const tile = 16;
for (let y = 0; y < checkerCanvas.height; y += tile) {
  for (let x = 0; x < checkerCanvas.width; x += tile) {
    const alt = ((x / tile) + (y / tile)) % 2 === 0;
    checkerCtx.fillStyle = alt ? '#f2f3f6' : '#11161f';
    checkerCtx.fillRect(x, y, tile, tile);
  }
}
const checkerTex = new THREE.CanvasTexture(checkerCanvas);
checkerTex.wrapS = THREE.RepeatWrapping;
checkerTex.wrapT = THREE.RepeatWrapping;
checkerTex.repeat.set(1, 1);
const checkerMesh = new THREE.Mesh(
  new THREE.BoxGeometry(ROAD_WIDTH * 1.18, 0.08, 7.8),
  new THREE.MeshBasicMaterial({ map: checkerTex }),
);
checkerMesh.position.copy(centerline[startIndex]).addScaledVector(startForward, 0.6);
checkerMesh.position.y = TRACK_BASE_Y + 0.08;
checkerMesh.rotation.y = startYaw;
scene.add(checkerMesh);

const startBand = new THREE.Mesh(
  new THREE.BoxGeometry(ROAD_WIDTH * 1.24, 0.06, 1.4),
  new THREE.MeshBasicMaterial({ color: 0xffdf57 }),
);
startBand.position.copy(centerline[startIndex]).addScaledVector(startForward, -3.2);
startBand.position.y = TRACK_BASE_Y + 0.07;
startBand.rotation.y = startYaw;
scene.add(startBand);

const gantryGroup = new THREE.Group();
gantryGroup.position.copy(centerline[startIndex]).addScaledVector(startForward, -0.8);
gantryGroup.rotation.y = startYaw;
const gantryPostGeo = new THREE.BoxGeometry(0.34, 4.8, 0.34);
const gantryBeamGeo = new THREE.BoxGeometry(ROAD_WIDTH + 3.8, 0.42, 0.52);
const gantryMat = new THREE.MeshStandardMaterial({ color: 0xf2f4f7, roughness: 0.42, metalness: 0.18 });
const gantryAccentMat = new THREE.MeshStandardMaterial({
  color: 0xff4f3a,
  emissive: 0xff3b20,
  emissiveIntensity: 0.45,
  roughness: 0.28,
  metalness: 0.08,
});
for (const side of [-1, 1]) {
  const post = new THREE.Mesh(gantryPostGeo, gantryMat);
  post.position.set(side * (HALF_ROAD + 1.45), 2.4, 0);
  post.castShadow = true;
  post.receiveShadow = true;
  gantryGroup.add(post);
}
const gantryBeam = new THREE.Mesh(gantryBeamGeo, gantryMat);
gantryBeam.position.set(0, 4.65, 0);
gantryBeam.castShadow = true;
gantryBeam.receiveShadow = true;
gantryGroup.add(gantryBeam);

const gantryLightBar = new THREE.Mesh(
  new THREE.BoxGeometry(ROAD_WIDTH + 2.2, 0.18, 0.2),
  gantryAccentMat,
);
gantryLightBar.position.set(0, 4.1, 0.2);
gantryGroup.add(gantryLightBar);

const signCanvas = document.createElement('canvas');
signCanvas.width = 512;
signCanvas.height = 128;
const signCtx = signCanvas.getContext('2d');
signCtx.fillStyle = '#ff4f3a';
signCtx.fillRect(0, 0, signCanvas.width, signCanvas.height);
signCtx.fillStyle = '#f1f4f8';
signCtx.font = 'bold 54px sans-serif';
signCtx.textAlign = 'center';
signCtx.textBaseline = 'middle';
signCtx.fillText('START / GOAL', signCanvas.width / 2, signCanvas.height / 2);
const signTex = new THREE.CanvasTexture(signCanvas);
signTex.colorSpace = THREE.SRGBColorSpace;
const signBoard = new THREE.Mesh(
  new THREE.PlaneGeometry(7.6, 1.9),
  new THREE.MeshBasicMaterial({ map: signTex, transparent: true, side: THREE.DoubleSide }),
);
signBoard.position.set(0, 4.65, 0.32);
gantryGroup.add(signBoard);
scene.add(gantryGroup);

const grandstandGroup = new THREE.Group();
scene.add(grandstandGroup);
const standStepMat = new THREE.MeshStandardMaterial({ color: 0x707985, roughness: 0.72, metalness: 0.08 });
const standSeatColors = [0xf25f5c, 0xffd166, 0x70c1b3, 0x247ba0, 0xf4f7fb];
for (const side of [-1, 1]) {
  const stand = new THREE.Group();
  const standBase = centerline[startIndex]
    .clone()
    .addScaledVector(startForward, -14)
    .addScaledVector(new THREE.Vector3(-startForward.z, 0, startForward.x), side * (HALF_ROAD + 12.5));
  stand.position.copy(standBase);
  stand.rotation.y = startYaw + (side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);

  for (let row = 0; row < 6; row += 1) {
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(13.6 - row * 1.35, 0.46, 2.2),
      standStepMat,
    );
    deck.position.set(0, row * 0.56, -row * 1.3);
    deck.castShadow = true;
    deck.receiveShadow = true;
    stand.add(deck);

    for (let seat = 0; seat < 13 - row * 2; seat += 1) {
      const spectator = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.56, 0.36),
        new THREE.MeshStandardMaterial({
          color: standSeatColors[(seat + row * 2 + (side > 0 ? 1 : 0)) % standSeatColors.length],
          roughness: 0.55,
          metalness: 0.04,
        }),
      );
      spectator.position.set(-5.6 + seat * 0.95 + row * 0.28, row * 0.56 + 0.54, -row * 1.3);
      spectator.castShadow = true;
      stand.add(spectator);
    }
  }

  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(14.2, 0.28, 4.2),
    new THREE.MeshStandardMaterial({ color: 0x1d232b, roughness: 0.44, metalness: 0.14 }),
  );
  roof.position.set(0, 3.7, -3.25);
  roof.castShadow = true;
  roof.receiveShadow = true;
  stand.add(roof);
  grandstandGroup.add(stand);
}

const fenceGroup = new THREE.Group();
scene.add(fenceGroup);
const fencePostGeo = new THREE.CylinderGeometry(0.08, 0.08, FENCE_HEIGHT, 8);
const fenceRailGeo = new THREE.CylinderGeometry(0.045, 0.045, 1, 8);
const fenceMat = new THREE.MeshStandardMaterial({
  color: 0xe6ecef,
  roughness: 0.45,
  metalness: 0.15,
});

for (const side of [-1, 1]) {
  const fencePoints = [];
  for (let i = 0; i < TRACK_POINTS; i += 1) {
    const p = centerline[i];
    const t = tangents[i];
    const right = new THREE.Vector3(-t.z, 0, t.x).normalize();
    const base = p.clone().addScaledVector(right, side * FENCE_OFFSET);
    base.y = TRACK_BASE_Y + bankHeights[i] * side;
    fencePoints.push(base);

    if (i % 3 === 0) {
      const post = new THREE.Mesh(fencePostGeo, fenceMat);
      post.position.set(base.x, base.y + FENCE_HEIGHT * 0.5, base.z);
      post.castShadow = true;
      post.receiveShadow = true;
      fenceGroup.add(post);
    }
  }

  for (let i = 0; i < TRACK_POINTS; i += 1) {
    const a = fencePoints[i];
    const b = fencePoints[(i + 1) % TRACK_POINTS];
    const span = new THREE.Vector3().subVectors(b, a);
    const length = span.length();
    if (length < 0.01) continue;
    const dir = span.clone().normalize();
    const mid = a.clone().add(b).multiplyScalar(0.5);

    for (const railY of [FENCE_HEIGHT * 0.35, FENCE_HEIGHT * 0.7]) {
      const rail = new THREE.Mesh(fenceRailGeo, fenceMat);
      rail.scale.y = length;
      rail.position.set(mid.x, mid.y + railY, mid.z);
      rail.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      rail.castShadow = true;
      rail.receiveShadow = true;
      fenceGroup.add(rail);
    }
  }
}

const markerGroup = new THREE.Group();
scene.add(markerGroup);
for (let i = 0; i < TRACK_POINTS; i += 12) {
  const pole = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 2, 0.4),
    new THREE.MeshLambertMaterial({ color: 0xfff1c9 }),
  );
  const p = centerline[i];
  const t = tangents[i];
  const bank = bankHeights[i];
  const side = new THREE.Vector3(-t.z, 0, t.x).normalize();
  pole.position.copy(p.clone().addScaledVector(side, HALF_ROAD + 1.7).add(new THREE.Vector3(0, bank, 0)));
  pole.position.y += 1;
  pole.castShadow = true;
  markerGroup.add(pole);
}

const treeGroup = new THREE.Group();
scene.add(treeGroup);
const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6a4a2f });
const leafMat = new THREE.MeshLambertMaterial({ color: 0x2e7d32 });
for (let i = 0; i < TRACK_POINTS; i += 10) {
  const p = centerline[i];
  const t = tangents[i];
  const right = new THREE.Vector3(-t.z, 0, t.x).normalize();
  for (const side of [-1, 1]) {
    const dist = FENCE_OFFSET + 6 + ((i + (side > 0 ? 3 : 0)) % 5);
    const base = p.clone().addScaledVector(right, side * dist);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 2.8, 6), trunkMat);
    trunk.position.set(base.x, TRACK_BASE_Y + 1.4, base.z);
    trunk.castShadow = true;
    const crown = new THREE.Mesh(new THREE.SphereGeometry(1.4, 7, 6), leafMat);
    crown.position.set(base.x, TRACK_BASE_Y + 3.2, base.z);
    crown.castShadow = true;
    treeGroup.add(trunk);
    treeGroup.add(crown);
  }
}

function createCarPaintTexture(baseHex, accentHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, `#${baseHex.toString(16).padStart(6, '0')}`);
  grad.addColorStop(1, '#10161d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = `#${accentHex.toString(16).padStart(6, '0')}`;
  ctx.fillRect(84, 0, 88, 256);

  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, 228, 228);

  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(0, 28, 256, 18);
  ctx.fillRect(0, 210, 256, 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGlassTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 128, 128);
  grad.addColorStop(0, '#c7ecff');
  grad.addColorStop(0.45, '#335f86');
  grad.addColorStop(1, '#0b1e34');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = 'rgba(255,255,255,0.26)';
  ctx.fillRect(12, 16, 104, 18);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const playerPaintTex = createCarPaintTexture(0xd21f30, 0xf4f7fb);
const playerGlassTex = createGlassTexture();
const playerBodyMat = new THREE.MeshStandardMaterial({
  map: playerPaintTex,
  metalness: 0.28,
  roughness: 0.34,
  envMapIntensity: 0.6,
});
const carbonMat = new THREE.MeshStandardMaterial({ color: 0x161c22, metalness: 0.22, roughness: 0.58 });
const frontWheelGeo = new THREE.CylinderGeometry(0.31, 0.31, 0.24, 16);
const rearWheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.4, 16);
const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.82 });

function addBoxPart(target, dimensions, material, position, options = {}) {
  const part = new THREE.Mesh(new THREE.BoxGeometry(...dimensions), material);
  part.position.set(...position);
  if (options.rotation) {
    part.rotation.set(...options.rotation);
  }
  if (options.castShadow !== false) {
    part.castShadow = true;
  }
  if (options.receiveShadow) {
    part.receiveShadow = true;
  }
  target.add(part);
  return part;
}

function addWheelPart(target, geometry, position) {
  const wheel = new THREE.Mesh(geometry, wheelMat);
  wheel.rotation.z = Math.PI / 2;
  wheel.position.set(...position);
  wheel.castShadow = true;
  target.add(wheel);
  return wheel;
}

function buildF1Car(target, config) {
  const glassMaterial = new THREE.MeshStandardMaterial({
    map: playerGlassTex,
    color: config.glassColor,
    metalness: 0.12,
    roughness: 0.18,
    transparent: true,
    opacity: config.cockpitOpacity ?? 0.9,
  });

  addBoxPart(target, config.floorSize, config.bodyMaterial, [0, config.floorY, 0]);
  addBoxPart(target, config.noseSize, config.bodyMaterial, [0, config.noseY, config.noseZ]);
  addBoxPart(target, config.noseTipSize, config.bodyMaterial, [0, config.noseTipY, config.noseTipZ]);

  for (const x of [-config.sidepodX, config.sidepodX]) {
    addBoxPart(target, config.sidepodSize, config.bodyMaterial, [x, config.sidepodY, config.sidepodZ]);
  }

  addBoxPart(target, config.engineSize, config.bodyMaterial, [0, config.engineY, config.engineZ]);
  addBoxPart(target, config.cockpitSize, glassMaterial, [0, config.cockpitY, config.cockpitZ]);

  if (config.includeHelmet) {
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 14, 12),
      new THREE.MeshStandardMaterial({ color: 0xf7f8fb, metalness: 0.12, roughness: 0.24 }),
    );
    helmet.position.set(0, 0.84, 0.14);
    helmet.scale.set(1, 0.9, 1.05);
    helmet.castShadow = true;
    target.add(helmet);
  }

  if (config.includeHalo) {
    addBoxPart(target, [0.08, 0.26, 0.08], carbonMat, [0, 0.9, 0.08]);
    for (const x of [-0.2, 0.2]) {
      addBoxPart(target, [0.08, 0.14, 0.56], carbonMat, [x, 0.98, -0.04]);
    }
  }

  addBoxPart(target, config.frontWingSize, carbonMat, [0, config.frontWingY, config.frontWingZ]);
  addBoxPart(target, config.frontFlapSize, carbonMat, [0, config.frontFlapY, config.frontFlapZ]);
  for (const x of [-config.frontEndplateX, config.frontEndplateX]) {
    addBoxPart(target, config.frontEndplateSize, carbonMat, [x, config.frontEndplateY, config.frontEndplateZ]);
  }

  addBoxPart(target, config.rearWingMainSize, carbonMat, [0, config.rearWingMainY, config.rearWingMainZ]);
  addBoxPart(target, config.rearWingFlapSize, carbonMat, [0, config.rearWingFlapY, config.rearWingFlapZ]);
  for (const x of [-config.rearEndplateX, config.rearEndplateX]) {
    addBoxPart(target, config.rearEndplateSize, carbonMat, [x, config.rearEndplateY, config.rearEndplateZ]);
  }
  addBoxPart(target, config.beamWingSize, carbonMat, [0, config.beamWingY, config.beamWingZ]);

  const rainLight = new THREE.Mesh(
    new THREE.BoxGeometry(...config.rainLightSize),
    new THREE.MeshStandardMaterial({
      color: config.rainLightColor,
      emissive: config.rainLightEmissive,
      emissiveIntensity: config.rainLightIntensity,
      roughness: 0.18,
    }),
  );
  rainLight.position.set(0, config.rainLightY, config.rainLightZ);
  target.add(rainLight);

  const steerWheels = [];
  for (const wheel of config.wheels) {
    const mesh = addWheelPart(target, wheel.front ? frontWheelGeo : rearWheelGeo, [wheel.x, wheel.y, wheel.z]);
    if (wheel.front) {
      steerWheels.push(mesh);
    }
  }

  return { frontWheels: steerWheels, rainLight };
}

const car = new THREE.Group();
scene.add(car);

const { frontWheels } = buildF1Car(car, {
  bodyMaterial: playerBodyMat,
  glassColor: 0xb9dbf4,
  cockpitOpacity: 0.9,
  floorSize: [1.02, 0.16, 3.35],
  floorY: 0.28,
  noseSize: [0.34, 0.18, 1.46],
  noseY: 0.44,
  noseZ: 1.02,
  noseTipSize: [0.24, 0.12, 0.68],
  noseTipY: 0.34,
  noseTipZ: 1.96,
  sidepodSize: [0.42, 0.34, 1.28],
  sidepodX: 0.56,
  sidepodY: 0.46,
  sidepodZ: -0.08,
  engineSize: [0.52, 0.42, 1.58],
  engineY: 0.76,
  engineZ: -0.42,
  cockpitSize: [0.38, 0.16, 0.42],
  cockpitY: 0.78,
  cockpitZ: 0.16,
  includeHelmet: true,
  includeHalo: true,
  frontWingSize: [1.74, 0.08, 0.34],
  frontWingY: 0.18,
  frontWingZ: 2.28,
  frontFlapSize: [1.56, 0.05, 0.22],
  frontFlapY: 0.26,
  frontFlapZ: 2.08,
  frontEndplateSize: [0.06, 0.34, 0.34],
  frontEndplateX: 0.84,
  frontEndplateY: 0.28,
  frontEndplateZ: 2.22,
  rearWingMainSize: [1.52, 0.1, 0.36],
  rearWingMainY: 1.02,
  rearWingMainZ: -1.92,
  rearWingFlapSize: [1.26, 0.06, 0.24],
  rearWingFlapY: 1.16,
  rearWingFlapZ: -1.84,
  rearEndplateSize: [0.06, 0.48, 0.34],
  rearEndplateX: 0.76,
  rearEndplateY: 0.94,
  rearEndplateZ: -1.9,
  beamWingSize: [1.1, 0.06, 0.2],
  beamWingY: 0.56,
  beamWingZ: -1.56,
  rainLightSize: [0.14, 0.08, 0.08],
  rainLightY: 0.5,
  rainLightZ: -2.08,
  rainLightColor: 0xff5d5d,
  rainLightEmissive: 0xff3434,
  rainLightIntensity: 1,
  wheels: [
    { x: -0.94, y: 0.32, z: 1.2, front: true },
    { x: 0.94, y: 0.32, z: 1.2, front: true },
    { x: -1.02, y: 0.36, z: -1.28, front: false },
    { x: 1.02, y: 0.36, z: -1.28, front: false },
  ],
});

const plankGlow = new THREE.Mesh(
  new THREE.CircleGeometry(0.16, 14),
  new THREE.MeshBasicMaterial({
    color: 0xffc26a,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }),
);
plankGlow.position.set(0, 0.015, -0.48);
plankGlow.rotation.x = -Math.PI / 2;
car.add(plankGlow);

const underbodySparks = [];
for (let i = 0; i < 40; i += 1) {
  const spark = new THREE.Mesh(
    new THREE.BoxGeometry(0.02 + (i % 3) * 0.008, 0.02 + (i % 2) * 0.008, 0.16 + (i % 4) * 0.06),
    new THREE.MeshBasicMaterial({
      color: 0xfff4d2,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  spark.position.set(0, 0.02, -0.48);
  car.add(spark);
  underbodySparks.push({
    mesh: spark,
    spread: 0,
    height: 0,
    streak: 1,
  });
}

function createAICar(color) {
  const aiCar = new THREE.Group();
  const aiPaintTex = createCarPaintTexture(color, 0xf3f6fb);
  const aiBodyMat = new THREE.MeshStandardMaterial({ map: aiPaintTex, metalness: 0.24, roughness: 0.4 });

  buildF1Car(aiCar, {
    bodyMaterial: aiBodyMat,
    glassColor: 0xa8cde9,
    floorSize: [0.98, 0.15, 3.05],
    floorY: 0.26,
    noseSize: [0.28, 0.14, 1.18],
    noseY: 0.4,
    noseZ: 0.98,
    noseTipSize: [0.2, 0.1, 0.48],
    noseTipY: 0.32,
    noseTipZ: 1.72,
    sidepodSize: [0.34, 0.28, 1.02],
    sidepodX: 0.5,
    sidepodY: 0.42,
    sidepodZ: -0.06,
    engineSize: [0.42, 0.34, 1.26],
    engineY: 0.64,
    engineZ: -0.36,
    cockpitSize: [0.32, 0.14, 0.36],
    cockpitY: 0.66,
    cockpitZ: 0.14,
    includeHelmet: false,
    includeHalo: false,
    frontWingSize: [1.38, 0.06, 0.26],
    frontWingY: 0.16,
    frontWingZ: 1.98,
    frontFlapSize: [1.12, 0.04, 0.16],
    frontFlapY: 0.22,
    frontFlapZ: 1.82,
    frontEndplateSize: [0.05, 0.26, 0.26],
    frontEndplateX: 0.66,
    frontEndplateY: 0.21,
    frontEndplateZ: 1.93,
    rearWingMainSize: [1.18, 0.08, 0.28],
    rearWingMainY: 0.9,
    rearWingMainZ: -1.74,
    rearWingFlapSize: [0.98, 0.05, 0.18],
    rearWingFlapY: 1.0,
    rearWingFlapZ: -1.66,
    rearEndplateSize: [0.05, 0.38, 0.28],
    rearEndplateX: 0.6,
    rearEndplateY: 0.82,
    rearEndplateZ: -1.71,
    beamWingSize: [0.86, 0.05, 0.16],
    beamWingY: 0.5,
    beamWingZ: -1.46,
    rainLightSize: [0.1, 0.06, 0.06],
    rainLightY: 0.44,
    rainLightZ: -1.92,
    rainLightColor: 0xff6d5b,
    rainLightEmissive: 0xff4634,
    rainLightIntensity: 0.8,
    wheels: [
      { x: -0.88, y: 0.31, z: 1.02, front: true },
      { x: 0.88, y: 0.31, z: 1.02, front: true },
      { x: -0.96, y: 0.35, z: -1.12, front: false },
      { x: 0.96, y: 0.35, z: -1.12, front: false },
    ],
  });

  scene.add(aiCar);
  return aiCar;
}

const aiCars = [
  { mesh: createAICar(0x2ec4b6), spawnProgress: 34, progress: 34, lane: -1.4, spawnSpeed: 34, speed: 34, targetSpeed: 40 },
  { mesh: createAICar(0xff9f1c), spawnProgress: 118, progress: 118, lane: 1.0, spawnSpeed: 32, speed: 32, targetSpeed: 38 },
  { mesh: createAICar(0x6c8cff), spawnProgress: 221, progress: 221, lane: -0.2, spawnSpeed: 33, speed: 33, targetSpeed: 41 },
];

function getPitStartPose() {
  const pitIndex = Math.floor(PIT_START_PROGRESS);
  const pitBase = centerline[pitIndex].clone();
  const pitForward = tangents[pitIndex].clone().normalize();
  const pitRight = new THREE.Vector3(-pitForward.z, 0, pitForward.x);
  return {
    position: pitBase.addScaledVector(pitRight, PIT_LANE_OFFSET),
    yaw: Math.atan2(pitForward.x, pitForward.z),
  };
}

function placePlayerAtPitStart() {
  const pose = getPitStartPose();
  state.pos.copy(pose.position);
  state.yaw = pose.yaw;
}

function resetAICars() {
  for (const ai of aiCars) {
    ai.progress = ai.spawnProgress;
    ai.speed = ai.spawnSpeed;
  }
  updateAICars(0);
}

const input = {
  accel: false,
  brake: false,
  left: false,
  right: false,
  autoPilot: false,
};

const state = {
  pos: centerline[startIndex].clone(),
  yaw: startYaw,
  vLong: 0,
  vLat: 0,
  yawRate: 0,
  steer: 0,
  recoverTimer: 0,
  recoverDir: 0,
  lap: 0,
  progress: 0,
  lastProgress: 0,
  timeLeft: TIME_LIMIT,
  raceOver: false,
  startCountdown: START_COUNTDOWN,
  startFlashTimer: 0,
  goalFxTimer: 0,
  messageTimer: 0,
  throttleCmd: 0,
  shiftFxTimer: 0,
  currentGear: 1,
  finishReason: '',
  startScreen: true,
};

const engineAudio = {
  ctx: null,
  master: null,
  subOsc: null,
  subGain: null,
  idleOsc: null,
  intakeOsc: null,
  intakeGain: null,
  mainOsc: null,
  filter: null,
  aiOsc: null,
  aiGain: null,
  skidOscA: null,
  skidOscB: null,
  skidGain: null,
  skidFilter: null,
  sample: null,
  sampleSource: null,
  sampleReady: false,
  sampleFailed: false,
  sampleFilter: null,
  sampleGain: null,
  initialized: false,
};

function enableSynthEngine(ctx, master) {
  if (engineAudio.idleOsc || engineAudio.mainOsc) return;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 980;
  filter.Q.value = 1.1;
  filter.connect(master);

  const subOsc = ctx.createOscillator();
  subOsc.type = 'sine';
  subOsc.frequency.value = 42;
  const subGain = ctx.createGain();
  subGain.gain.value = 0.035;
  subOsc.connect(subGain).connect(filter);
  subOsc.start();

  const idleOsc = ctx.createOscillator();
  idleOsc.type = 'sawtooth';
  idleOsc.frequency.value = 68;
  const idleGain = ctx.createGain();
  idleGain.gain.value = 0.05;
  idleOsc.connect(idleGain).connect(filter);
  idleOsc.start();

  const intakeOsc = ctx.createOscillator();
  intakeOsc.type = 'square';
  intakeOsc.frequency.value = 150;
  const intakeGain = ctx.createGain();
  intakeGain.gain.value = 0.012;
  intakeOsc.connect(intakeGain).connect(filter);
  intakeOsc.start();

  const mainOsc = ctx.createOscillator();
  mainOsc.type = 'triangle';
  mainOsc.frequency.value = 118;
  const mainGain = ctx.createGain();
  mainGain.gain.value = 0.045;
  mainOsc.connect(mainGain).connect(filter);
  mainOsc.start();

  engineAudio.subOsc = subOsc;
  engineAudio.subGain = subGain;
  engineAudio.filter = filter;
  engineAudio.idleOsc = idleOsc;
  engineAudio.mainOsc = mainOsc;
  engineAudio.idleGain = idleGain;
  engineAudio.intakeOsc = intakeOsc;
  engineAudio.intakeGain = intakeGain;
  engineAudio.mainGain = mainGain;

  const aiOsc = ctx.createOscillator();
  aiOsc.type = 'sawtooth';
  aiOsc.frequency.value = 90;
  const aiGain = ctx.createGain();
  aiGain.gain.value = 0.0001;
  aiOsc.connect(aiGain).connect(master);
  aiOsc.start();
  engineAudio.aiOsc = aiOsc;
  engineAudio.aiGain = aiGain;
}

function enableSampleEngine(ctx, master) {
  if (engineAudio.sample || engineAudio.sampleFailed) return;
  const sample = new Audio('assets/engine-loop.mp3');
  sample.loop = true;
  sample.preload = 'auto';
  sample.crossOrigin = 'anonymous';

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 1800;
  filter.Q.value = 0.9;

  const sampleGain = ctx.createGain();
  sampleGain.gain.value = 0.0001;

  let source;
  try {
    source = ctx.createMediaElementSource(sample);
  } catch {
    engineAudio.sampleFailed = true;
    enableSynthEngine(ctx, master);
    return;
  }

  source.connect(filter).connect(sampleGain).connect(master);

  sample.addEventListener(
    'canplaythrough',
    () => {
      engineAudio.sampleReady = true;
      sample.play().catch(() => {});
    },
    { once: true },
  );

  sample.addEventListener(
    'error',
    () => {
      engineAudio.sampleFailed = true;
      try {
        source.disconnect();
      } catch {}
      try {
        filter.disconnect();
      } catch {}
      enableSynthEngine(ctx, master);
    },
    { once: true },
  );

  engineAudio.sample = sample;
  engineAudio.sampleSource = source;
  engineAudio.sampleFilter = filter;
  engineAudio.sampleGain = sampleGain;
  sample.load();
}

function enableSkidAudio(ctx, master) {
  if (engineAudio.skidOscA || engineAudio.skidOscB) return;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1450;
  filter.Q.value = 1.35;

  const gain = ctx.createGain();
  gain.gain.value = 0.0001;

  const oscA = ctx.createOscillator();
  oscA.type = 'triangle';
  oscA.frequency.value = 760;
  const oscAGain = ctx.createGain();
  oscAGain.gain.value = 0.42;
  oscA.connect(oscAGain).connect(filter);
  oscA.start();

  const oscB = ctx.createOscillator();
  oscB.type = 'square';
  oscB.frequency.value = 1120;
  const oscBGain = ctx.createGain();
  oscBGain.gain.value = 0.12;
  oscB.connect(oscBGain).connect(filter);
  oscB.start();

  filter.connect(gain).connect(master);

  engineAudio.skidOscA = oscA;
  engineAudio.skidOscB = oscB;
  engineAudio.skidFilter = filter;
  engineAudio.skidGain = gain;
}

function initEngineAudio() {
  if (engineAudio.initialized) return;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  const ctx = new Ctx();
  const master = ctx.createGain();
  master.gain.value = 0.0001;
  master.connect(ctx.destination);

  engineAudio.ctx = ctx;
  engineAudio.master = master;
  enableSkidAudio(ctx, master);
  enableSampleEngine(ctx, master);
  engineAudio.initialized = true;
}

function updateEngineAudio(speedKmh, throttle, aiBlend = 0, aiPitch = 0, skidAmount = 0) {
  if (!engineAudio.initialized) return;
  const ctx = engineAudio.ctx;
  if (ctx.state === 'suspended') {
    ctx.resume();
  }
  const t = ctx.currentTime;
  const rpm = 950 + speedKmh * 34 + throttle * 2100;
  const presenceMix = Math.max(aiBlend * 0.9, skidAmount);
  enableSynthEngine(ctx, engineAudio.master);
  const synthRpm = THREE.MathUtils.clamp(rpm, 900, 9800);
  engineAudio.subOsc.frequency.setTargetAtTime(32 + synthRpm * 0.014, t, 0.035);
  engineAudio.idleOsc.frequency.setTargetAtTime(54 + synthRpm * 0.026, t, 0.03);
  engineAudio.intakeOsc.frequency.setTargetAtTime(110 + synthRpm * 0.055, t, 0.03);
  engineAudio.mainOsc.frequency.setTargetAtTime(78 + synthRpm * 0.068, t, 0.025);
  engineAudio.filter.frequency.setTargetAtTime(620 + throttle * 420 + synthRpm * 0.12, t, 0.04);
  engineAudio.aiOsc.frequency.setTargetAtTime(155 + aiPitch * 0.9, t, 0.05);
  engineAudio.aiGain.gain.setTargetAtTime(state.raceOver ? 0.0001 : 0.015 + aiBlend * 0.095, t, 0.06);
  if (engineAudio.skidOscA && engineAudio.skidOscB && engineAudio.skidFilter && engineAudio.skidGain) {
    engineAudio.skidOscA.frequency.setTargetAtTime(680 + skidAmount * 420, t, 0.02);
    engineAudio.skidOscB.frequency.setTargetAtTime(980 + skidAmount * 620, t, 0.02);
    engineAudio.skidFilter.frequency.setTargetAtTime(1350 + skidAmount * 1550, t, 0.025);
    engineAudio.skidGain.gain.setTargetAtTime(state.raceOver ? 0.0001 : 0.0001 + skidAmount * 0.12, t, 0.02);
  }
  if (engineAudio.sampleReady && engineAudio.sample && engineAudio.sampleGain) {
    if (engineAudio.sample.paused) {
      engineAudio.sample.play().catch(() => {});
    }
    if (engineAudio.sampleFilter) {
      engineAudio.sampleFilter.frequency.setTargetAtTime(1200 + throttle * 850 + speedKmh * 8, t, 0.04);
    }
    if (engineAudio.subGain && engineAudio.idleGain && engineAudio.intakeGain && engineAudio.mainGain) {
      engineAudio.subGain.gain.setTargetAtTime(0.012, t, 0.03);
      engineAudio.idleGain.gain.setTargetAtTime(0.008, t, 0.03);
      engineAudio.intakeGain.gain.setTargetAtTime(0.006 + throttle * 0.01, t, 0.03);
      engineAudio.mainGain.gain.setTargetAtTime(0.005 + (speedKmh / 300) * 0.008, t, 0.03);
    }
    engineAudio.sample.playbackRate = THREE.MathUtils.clamp(0.72 + rpm / 7200, 0.72, 2.3);
    const sampleLevel = state.raceOver ? 0.012 : THREE.MathUtils.clamp(0.11 - presenceMix * 0.045, 0.055, 0.11);
    engineAudio.sampleGain.gain.setTargetAtTime(sampleLevel, t, 0.04);
    engineAudio.master.gain.setTargetAtTime(state.raceOver ? 0.035 : 0.15, t, 0.05);
    return;
  }
  if (!engineAudio.sampleFailed && !engineAudio.sampleReady) {
    engineAudio.master.gain.setTargetAtTime(state.raceOver ? 0.03 : 0.09, t, 0.04);
    return;
  }
  engineAudio.subGain.gain.setTargetAtTime(0.028 + throttle * 0.012, t, 0.04);
  engineAudio.idleGain.gain.setTargetAtTime(0.018 + throttle * 0.018, t, 0.04);
  engineAudio.intakeGain.gain.setTargetAtTime(0.009 + throttle * 0.028 + (speedKmh / 300) * 0.01, t, 0.04);
  engineAudio.mainGain.gain.setTargetAtTime(0.015 + throttle * 0.05 + (speedKmh / 300) * 0.03, t, 0.04);
  engineAudio.master.gain.setTargetAtTime(state.raceOver ? 0.02 : 0.12, t, 0.07);
}

function triggerFlash(intensity = 1) {
  flashEl.style.opacity = String(Math.min(1, intensity));
  setTimeout(() => {
    flashEl.style.opacity = '0';
  }, 140);
}

function playTimeBonusSound() {
  if (!engineAudio.initialized || !engineAudio.ctx) return;
  const ctx = engineAudio.ctx;
  if (ctx.state === 'suspended') {
    ctx.resume();
  }
  const t = ctx.currentTime;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.18, t + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
  gain.connect(ctx.destination);

  const oscA = ctx.createOscillator();
  oscA.type = 'triangle';
  oscA.frequency.setValueAtTime(1040, t);
  oscA.frequency.exponentialRampToValueAtTime(1540, t + 0.24);
  oscA.connect(gain);
  oscA.start(t);
  oscA.stop(t + 0.48);

  const oscB = ctx.createOscillator();
  oscB.type = 'triangle';
  oscB.frequency.setValueAtTime(1560, t + 0.06);
  oscB.frequency.exponentialRampToValueAtTime(2140, t + 0.26);
  oscB.connect(gain);
  oscB.start(t + 0.08);
  oscB.stop(t + 0.5);
}

function playCountdownBeep(isGo = false) {
  if (!engineAudio.initialized || !engineAudio.ctx) return;
  const ctx = engineAudio.ctx;
  if (ctx.state === 'suspended') {
    ctx.resume();
  }
  const t = ctx.currentTime;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(isGo ? 0.22 : 0.16, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + (isGo ? 0.38 : 0.24));
  gain.connect(ctx.destination);

  const osc = ctx.createOscillator();
  osc.type = isGo ? 'triangle' : 'square';
  osc.frequency.setValueAtTime(isGo ? 1420 : 980, t);
  osc.frequency.exponentialRampToValueAtTime(isGo ? 1980 : 1180, t + (isGo ? 0.2 : 0.12));
  osc.connect(gain);
  osc.start(t);
  osc.stop(t + (isGo ? 0.4 : 0.26));
}

function resetRace() {
  placePlayerAtPitStart();
  state.vLong = 0;
  state.vLat = 0;
  state.yawRate = 0;
  state.steer = 0;
  state.recoverTimer = 0;
  state.recoverDir = 0;
  state.lap = 0;
  state.progress = START_PROGRESS;
  state.lastProgress = START_PROGRESS;
  state.timeLeft = TIME_LIMIT;
  state.raceOver = false;
  state.startCountdown = START_COUNTDOWN;
  state.startFlashTimer = 0;
  state.goalFxTimer = 0;
  state.messageTimer = 0;
  raceMessageEl.textContent = String(START_COUNTDOWN);
  raceOverlayEl.classList.add('show');
  flashEl.style.opacity = '0';
  state.finishReason = '';
  state.startScreen = false;
  state.throttleCmd = 0;
  state.shiftFxTimer = 0;
  state.currentGear = 1;
  resetAICars();
}

function showStartScreen() {
  placePlayerAtPitStart();
  state.startScreen = true;
  state.raceOver = false;
  state.startCountdown = START_COUNTDOWN;
  state.startFlashTimer = 0;
  state.goalFxTimer = 0;
  state.messageTimer = 0;
  state.finishReason = '';
  state.throttleCmd = 0;
  state.shiftFxTimer = 0;
  state.currentGear = 1;
  state.progress = START_PROGRESS;
  state.lastProgress = START_PROGRESS;
  state.lap = 0;
  raceMessageEl.textContent = 'PRESS SPACE TO START';
  raceOverlayEl.classList.add('show');
}

function beginRace() {
  resetRace();
  playCountdownBeep(false);
}

window.addEventListener('keydown', (e) => {
  initEngineAudio();
  const k = e.key.toLowerCase();
  if (state.startScreen) {
    if (k === ' ' || k === 'space' || k === 'enter') {
      beginRace();
    }
    return;
  }
  if (k.startsWith('arrow')) e.preventDefault();
  if (k === 'arrowup' || k === 'w') input.accel = true;
  if (k === 'arrowdown' || k === 's') input.brake = true;
  if (k === 'arrowleft' || k === 'a') input.left = true;
  if (k === 'arrowright' || k === 'd') input.right = true;
  if (k === 'p') input.autoPilot = !input.autoPilot;
  if (k === 'r') {
    resetRace();
  }
});

window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  if (k.startsWith('arrow')) e.preventDefault();
  if (k === 'arrowup' || k === 'w') input.accel = false;
  if (k === 'arrowdown' || k === 's') input.brake = false;
  if (k === 'arrowleft' || k === 'a') input.left = false;
  if (k === 'arrowright' || k === 'd') input.right = false;
});

const MAX_SPEED = 75.0; // 270 km/h
const MAX_SPEED_KMH = MAX_SPEED * 3.6;
const MAX_STEER_ANGLE = THREE.MathUtils.degToRad(24);
const STEER_RATE_MIN = 0.75; // rad/s
const STEER_RATE_MAX = 2.6; // rad/s
const STEER_RETURN_MIN = 0.55; // rad/s
const STEER_RETURN_MAX = 3.0; // rad/s

const MASS = 780;
const INERTIA_Z = 1150;
const LF = 1.06;
const LR = 1.39;
const CF = 70000;
const CR = 84000;
const MAX_LATERAL_TIRE_FORCE = 8800;

const MAX_DRIVE_FORCE = 6400;
const MAX_BRAKE_FORCE = 12000;
const ROLLING_RESIST = 66;
const AERO_DRAG = 0.56;
const LAP_TIME_BONUS = 90;
const MAX_TIME_LIMIT = 240;
const GOAL_LAPS = 3;

const OFFROAD_DRAG = 30;
const OFFROAD_GRIP = 0.42;
const OFFROAD_RETURN_FORCE = 12;
const BARRIER_RESTITUTION = 0.22;
const BARRIER_SPEED_LOSS = 0.93;
const BARRIER_RECOVER_TIME = 0.6;
const BARRIER_RECOVER_FORCE = 9;

function clampAbs(v, limit) {
  return THREE.MathUtils.clamp(v, -limit, limit);
}

function wrapSegment(i) {
  return (i + TRACK_POINTS) % TRACK_POINTS;
}

function findTrackFrame(position, hintProgress = null) {
  let bestI = 0;
  let bestDist = Infinity;
  if (hintProgress === null) {
    for (let i = 0; i < TRACK_POINTS; i += 1) {
      const dx = position.x - centerline[i].x;
      const dz = position.z - centerline[i].z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDist) {
        bestDist = d2;
        bestI = i;
      }
    }
  } else {
    const base = Math.floor(((hintProgress % TRACK_POINTS) + TRACK_POINTS) % TRACK_POINTS);
    const radius = 42;
    for (let o = -radius; o <= radius; o += 1) {
      const i = wrapSegment(base + o);
      const dx = position.x - centerline[i].x;
      const dz = position.z - centerline[i].z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDist) {
        bestDist = d2;
        bestI = i;
      }
    }
  }

  const nextI = wrapSegment(bestI + 1);
  const a = centerline[bestI];
  const b = centerline[nextI];
  const sx = b.x - a.x;
  const sz = b.z - a.z;
  const segLen2 = sx * sx + sz * sz;

  let u = 0;
  if (segLen2 > 1e-6) {
    u = THREE.MathUtils.clamp(((position.x - a.x) * sx + (position.z - a.z) * sz) / segLen2, 0, 1);
  }

  const center = new THREE.Vector3(
    a.x + sx * u,
    TRACK_BASE_Y,
    a.z + sz * u,
  );

  const forward = new THREE.Vector3(sx, 0, sz).normalize();
  const right = new THREE.Vector3(-forward.z, 0, forward.x);
  const lateral = (position.x - center.x) * right.x + (position.z - center.z) * right.z;
  const bank = THREE.MathUtils.lerp(bankHeights[bestI], bankHeights[nextI], u);

  return {
    index: bestI,
    u,
    progress: bestI + u,
    center,
    forward,
    right,
    lateral,
    bank,
  };
}

function sampleTrack(progress, laneOffset = 0) {
  const p = ((progress % TRACK_POINTS) + TRACK_POINTS) % TRACK_POINTS;
  const i = Math.floor(p);
  const u = p - i;
  const j = wrapSegment(i + 1);
  const c0 = centerline[i];
  const c1 = centerline[j];
  const center = new THREE.Vector3().lerpVectors(c0, c1, u);
  const forward = new THREE.Vector3().subVectors(c1, c0).normalize();
  const right = new THREE.Vector3(-forward.z, 0, forward.x);
  const bank = THREE.MathUtils.lerp(bankHeights[i], bankHeights[j], u);
  const pos = center.clone().addScaledVector(right, laneOffset);
  return { pos, forward, bank };
}

function advanceProgress(progress, distance) {
  let p = ((progress % TRACK_POINTS) + TRACK_POINTS) % TRACK_POINTS;
  let remain = Math.max(0, distance);
  while (remain > 0.0001) {
    const i = Math.floor(p);
    const u = p - i;
    const segLen = segmentLengths[i];
    const left = segLen * (1 - u);
    const move = Math.min(left, remain);
    p += move / segLen;
    if (p >= TRACK_POINTS) p -= TRACK_POINTS;
    remain -= move;
  }
  return p;
}

function crossedStartGate(prevProgress, nextProgress, gateProgress = START_PROGRESS) {
  const prev = ((prevProgress % TRACK_POINTS) + TRACK_POINTS) % TRACK_POINTS;
  const next = ((nextProgress % TRACK_POINTS) + TRACK_POINTS) % TRACK_POINTS;
  const delta = (next - prev + TRACK_POINTS) % TRACK_POINTS;
  if (delta < 0.0001 || delta > TRACK_POINTS * 0.5) return false;
  const gateDelta = (gateProgress - prev + TRACK_POINTS) % TRACK_POINTS;
  return gateDelta > 0.0001 && gateDelta <= delta;
}

function updateAICars(dt) {
  for (const ai of aiCars) {
    const frame = sampleTrack(ai.progress, ai.lane);
    const nextFrame = sampleTrack(ai.progress + 2.2, ai.lane);
    const turnAmount = frame.forward.angleTo(nextFrame.forward);
    const target = ai.targetSpeed - THREE.MathUtils.clamp(turnAmount * 110, 0, 16);
    ai.speed = THREE.MathUtils.lerp(ai.speed, target, 1 - Math.exp(-1.8 * dt));
    ai.progress = advanceProgress(ai.progress, ai.speed * dt);

    const draw = sampleTrack(ai.progress, ai.lane);
    draw.pos.y = TRACK_BASE_Y + (draw.bank * ai.lane) / HALF_ROAD + CAR_RIDE_HEIGHT;
    ai.mesh.position.copy(draw.pos);
    ai.mesh.rotation.set(0, Math.atan2(draw.forward.x, draw.forward.z), -Math.atan2(draw.bank * 2, ROAD_WIDTH) * 0.5);
  }
}

function drawMinimap(position) {
  minimapCtx.clearRect(0, 0, mapW, mapH);
  minimapCtx.lineWidth = 9;
  minimapCtx.strokeStyle = '#2f3947';
  minimapCtx.beginPath();
  for (let i = 0; i <= TRACK_POINTS; i += 1) {
    const p = centerline[i % TRACK_POINTS];
    const m = worldToMap(p.x, p.z);
    if (i === 0) minimapCtx.moveTo(m.x, m.y);
    else minimapCtx.lineTo(m.x, m.y);
  }
  minimapCtx.stroke();

  minimapCtx.lineWidth = 2;
  minimapCtx.strokeStyle = '#a9b8c7';
  minimapCtx.stroke();

  const carMap = worldToMap(position.x, position.z);
  minimapCtx.fillStyle = '#ff5b4d';
  minimapCtx.beginPath();
  minimapCtx.arc(carMap.x, carMap.y, 4.2, 0, Math.PI * 2);
  minimapCtx.fill();

  minimapCtx.fillStyle = '#ffd166';
  for (const ai of aiCars) {
    const aiMap = worldToMap(ai.mesh.position.x, ai.mesh.position.z);
    minimapCtx.beginPath();
    minimapCtx.arc(aiMap.x, aiMap.y, 3.2, 0, Math.PI * 2);
    minimapCtx.fill();
  }
}

function updateCluster(speedKmh) {
  const speedRatio = THREE.MathUtils.clamp(speedKmh / MAX_SPEED_KMH, 0, 1);
  const speedDeg = -100 + speedRatio * 200;
  speedNeedleEl.style.transform = `translateX(-50%) rotate(${speedDeg}deg)`;
  speedValEl.textContent = String(Math.round(speedKmh));

  const gearBand = MAX_SPEED_KMH / 6;
  const gear = Math.max(1, Math.min(6, Math.floor(speedKmh / gearBand) + 1));
  if (gear > state.currentGear && speedKmh > 20) {
    state.shiftFxTimer = 0.28;
  }
  state.currentGear = gear;
  const gearBase = ((speedKmh % gearBand) / gearBand) * 5400;
  const rpm = THREE.MathUtils.clamp(1200 + gearBase + gear * 260, 900, 9800);
  const rpmRatio = THREE.MathUtils.clamp(rpm / 10000, 0, 1);
  const tachoDeg = -100 + rpmRatio * 200;
  tachoNeedleEl.style.transform = `translateX(-50%) rotate(${tachoDeg}deg)`;
  tachoValEl.textContent = (rpm / 1000).toFixed(1);
  gearValEl.textContent = String(gear);
}

function wrapAngle(rad) {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function estimateTrackCurvature(progress, a, b, c) {
  const p0 = sampleTrack(progress + a, 0).pos;
  const p1 = sampleTrack(progress + b, 0).pos;
  const p2 = sampleTrack(progress + c, 0).pos;
  const v0 = new THREE.Vector3().subVectors(p1, p0);
  const v1 = new THREE.Vector3().subVectors(p2, p1);
  const len0 = Math.max(v0.length(), 0.001);
  const len1 = Math.max(v1.length(), 0.001);
  const angle = Math.abs(v0.normalize().angleTo(v1.normalize()));
  return angle / Math.max((len0 + len1) * 0.5, 1);
}

function computeAutoControl(trackFrame) {
  const speedRatio = THREE.MathUtils.clamp(state.vLong / MAX_SPEED, 0, 1);
  const lookAheadDist = THREE.MathUtils.lerp(20, 52, speedRatio);
  const desiredLane = THREE.MathUtils.clamp(-trackFrame.lateral * 0.18, -HALF_ROAD * 0.18, HALF_ROAD * 0.18);
  const aim = sampleTrack(advanceProgress(trackFrame.progress, lookAheadDist), desiredLane);
  const carForward = new THREE.Vector3(Math.sin(state.yaw), 0, Math.cos(state.yaw));
  const carRight = new THREE.Vector3(-carForward.z, 0, carForward.x);
  const aimVec = aim.pos.clone().sub(state.pos);
  const headingTarget = Math.atan2(aimVec.x, aimVec.z);
  const headingErr = wrapAngle(headingTarget - state.yaw);
  const crosstrackGain = THREE.MathUtils.lerp(0.85, 0.35, speedRatio);
  const crosstrackTerm = Math.atan2(trackFrame.lateral * crosstrackGain, Math.max(10, state.vLong * 1.5 + 8));
  const wallBias = Math.abs(trackFrame.lateral) > HALF_ROAD * 0.76 ? -Math.sign(trackFrame.lateral) * 0.05 : 0;
  const steer = THREE.MathUtils.clamp(
    headingErr * 0.92 + crosstrackTerm * 0.7 + wallBias - state.vLat * 0.008 - state.yawRate * 0.035,
    -0.42,
    0.42,
  );

  const curvatureNear = estimateTrackCurvature(trackFrame.progress, 12, 30, 50);
  const curvatureFar = estimateTrackCurvature(trackFrame.progress, 32, 60, 92);
  const roadCurvature = Math.max(curvatureNear * 1.2, curvatureFar);
  let targetSpeed = Math.sqrt(20 / Math.max(roadCurvature, 0.0022));
  targetSpeed = THREE.MathUtils.clamp(targetSpeed, 30, 74);

  if (roadCurvature < 0.0075) {
    targetSpeed = Math.max(targetSpeed, 66);
  }

  const safeMargin = HALF_ROAD - Math.abs(trackFrame.lateral);
  if (safeMargin < 1.2) {
    targetSpeed = Math.min(targetSpeed, 24 + safeMargin * 9);
  } else if (safeMargin < 2.3) {
    targetSpeed = Math.min(targetSpeed, 50 + safeMargin * 5);
  }

  for (const ai of aiCars) {
    const toAI = ai.mesh.position.clone().sub(state.pos);
    const ahead = toAI.dot(carForward);
    if (ahead > 0 && ahead < 14) {
      const side = Math.abs(toAI.dot(carRight));
      if (side < 2.0) {
        targetSpeed = Math.min(targetSpeed, Math.max(22, ai.speed + ahead * 0.18));
      }
    }
  }

  const speedErr = targetSpeed - state.vLong;
  const throttle = speedErr > 0.5 ? THREE.MathUtils.clamp(speedErr / 9, 0, 1) : 0;
  const brake = speedErr < -0.8 ? THREE.MathUtils.clamp((-speedErr) / 5.2, 0, 1) : 0;
  return { steer, throttle, brake };
}

function physicsStep(dt) {
  const trackFrame = findTrackFrame(state.pos, state.progress);
  const autoCtrl = input.autoPilot ? computeAutoControl(trackFrame) : null;
  let steerInput = autoCtrl ? autoCtrl.steer : 0;
  if (!autoCtrl) {
    if (input.left) steerInput += 1;
    if (input.right) steerInput -= 1;
  }

  const speedRatio = THREE.MathUtils.clamp(Math.abs(state.vLong) / MAX_SPEED, 0, 1);
  const lowSpeedSteerWeight = THREE.MathUtils.lerp(0.42, 0.82, speedRatio);
  const steerLimit = MAX_STEER_ANGLE * lowSpeedSteerWeight;
  const steerRate = THREE.MathUtils.lerp(STEER_RATE_MIN, STEER_RATE_MAX, speedRatio);
  const steerReturn = THREE.MathUtils.lerp(STEER_RETURN_MIN, STEER_RETURN_MAX, speedRatio);

  if (steerInput !== 0) {
    const targetSteer = steerInput * steerLimit;
    const steerDelta = THREE.MathUtils.clamp(targetSteer - state.steer, -steerRate * dt, steerRate * dt);
    state.steer += steerDelta;
  } else {
    const returnDelta = THREE.MathUtils.clamp(-state.steer, -steerReturn * dt, steerReturn * dt);
    state.steer += returnDelta;
  }
  state.steer = THREE.MathUtils.clamp(state.steer, -steerLimit, steerLimit);

  for (const frontWheel of frontWheels) {
    frontWheel.rotation.y = state.steer;
  }

  const offroadDepth = Math.max(0, Math.abs(trackFrame.lateral) - HALF_ROAD);
  const gripScale = offroadDepth > 0 ? THREE.MathUtils.clamp(1 - offroadDepth * OFFROAD_GRIP, 0.2, 1) : 1;

  const vLong = state.vLong;
  const vLat = state.vLat;
  const safeLong = Math.max(Math.abs(vLong), 2.0);

  const alphaF = state.steer - Math.atan2(vLat + LF * state.yawRate, safeLong);
  const alphaR = -Math.atan2(vLat - LR * state.yawRate, safeLong);

  const fyF = clampAbs(CF * alphaF, MAX_LATERAL_TIRE_FORCE * gripScale);
  const fyR = clampAbs(CR * alphaR, MAX_LATERAL_TIRE_FORCE * gripScale);

  const canDrive = !state.raceOver && state.startCountdown <= 0;
  const throttle = canDrive
    ? autoCtrl
      ? autoCtrl.throttle
      : input.accel
        ? 1
        : 0
    : 0;
  const brake = !canDrive ? 1 : autoCtrl ? autoCtrl.brake : input.brake ? 1 : 0;
  state.throttleCmd = throttle;

  const driveForce = throttle * MAX_DRIVE_FORCE;
  const brakeForce = brake * MAX_BRAKE_FORCE * Math.sign(Math.max(vLong, 0));
  const resist = ROLLING_RESIST * vLong + AERO_DRAG * vLong * Math.abs(vLong);
  const offroadLongDrag = offroadDepth > 0 ? OFFROAD_DRAG * offroadDepth * Math.max(vLong, 0) : 0;
  const fx = driveForce - brakeForce - resist - offroadLongDrag;

  const longAcc = (fx - fyF * Math.sin(state.steer)) / MASS + vLat * state.yawRate;
  const latAcc = (fyR + fyF * Math.cos(state.steer)) / MASS - vLong * state.yawRate;
  const lowSpeedYawDamping = THREE.MathUtils.lerp(3.4, 0.9, speedRatio);
  const yawAcc = (LF * fyF * Math.cos(state.steer) - LR * fyR) / INERTIA_Z - state.yawRate * lowSpeedYawDamping;

  state.vLong += longAcc * dt;
  state.vLat += latAcc * dt;
  state.yawRate += yawAcc * dt;

  if (state.vLong < 0) state.vLong = 0;

  if (state.vLong < 4) {
    state.vLat *= Math.exp(-9 * dt);
    state.yawRate *= Math.exp(-9 * dt);
  } else {
    state.vLat *= Math.exp(-1.4 * dt);
  }

  if (offroadDepth > 0) {
    const recenter = -Math.sign(trackFrame.lateral) * OFFROAD_RETURN_FORCE * offroadDepth;
    state.vLat += recenter * dt;
  }

  if (state.recoverTimer > 0) {
    const recoverGain = state.recoverTimer / BARRIER_RECOVER_TIME;
    state.vLat += state.recoverDir * BARRIER_RECOVER_FORCE * recoverGain * dt;
    state.yawRate *= Math.exp(-4.5 * dt);
    state.recoverTimer = Math.max(0, state.recoverTimer - dt);
  }

  state.vLong = THREE.MathUtils.clamp(state.vLong, 0, MAX_SPEED);
  state.yaw += state.yawRate * dt;

  const worldVX = state.vLat * Math.cos(state.yaw) + state.vLong * Math.sin(state.yaw);
  const worldVZ = -state.vLat * Math.sin(state.yaw) + state.vLong * Math.cos(state.yaw);

  state.pos.x += worldVX * dt;
  state.pos.z += worldVZ * dt;

  // Hard barriers: keep the car within fence limits and dissipate energy on impact.
  const afterFrame = findTrackFrame(state.pos, state.progress);
  if (Math.abs(afterFrame.lateral) > BARRIER_LIMIT) {
    const side = Math.sign(afterFrame.lateral);
    const penetration = Math.abs(afterFrame.lateral) - BARRIER_LIMIT;
    // 十分な余裕を持って押し出し、次フレームの再衝突を防ぐ
    state.pos.addScaledVector(afterFrame.right, -side * (penetration + 0.5));

    const outwardNormal = afterFrame.right.clone().multiplyScalar(side);
    const worldVel = new THREE.Vector3(
      state.vLat * Math.cos(state.yaw) + state.vLong * Math.sin(state.yaw),
      0,
      -state.vLat * Math.sin(state.yaw) + state.vLong * Math.cos(state.yaw),
    );
    const outwardSpeed = worldVel.dot(outwardNormal);
    // 壁に向かっている成分のみ処理（壁から離れる場合は位置補正のみで十分）
    if (outwardSpeed < 0) {
      // 壁向きの速度成分を反射して吸収
      worldVel.addScaledVector(outwardNormal, -(1 + BARRIER_RESTITUTION) * outwardSpeed);
      const carForward = new THREE.Vector3(Math.sin(state.yaw), 0, Math.cos(state.yaw));
      const carRight = new THREE.Vector3(-carForward.z, 0, carForward.x);
      // 最低速度保証なし：保証すると再衝突ループになる
      state.vLong = Math.max(0, worldVel.dot(carForward)) * BARRIER_SPEED_LOSS;
      // vLat を大きく殺して壁沿いスライドを抑制
      state.vLat = worldVel.dot(carRight) * 0.12;
      state.yawRate *= 0.25;
      // recoverTimer は使わない：offroadReturnForce が自然な復帰を担う
    }
    // else不要：位置補正のみで十分。余分な力を加えると振動の原因になる
  }
}

function update(dt) {
  for (const cloud of clouds) {
    cloud.position.x += dt * (4.5 + cloud.scale.x * 0.015);
    if (cloud.position.x > 620) {
      cloud.position.x = -620;
    }
  }

  if (state.startScreen) {
    timeEl.textContent = TIME_LIMIT.toFixed(1);
    autoEl.textContent = input.autoPilot ? 'ON' : 'OFF';
    speedEl.textContent = '0';
    lapEl.textContent = '0';
    progressEl.textContent = '0';
    drawMinimap(state.pos);
    updateCluster(0);
    plankGlow.material.opacity = 0;
    for (const spark of underbodySparks) {
      spark.mesh.material.opacity = 0;
    }
    updateEngineAudio(0, 0, 0, 0, 0);
    return;
  }

  if (state.startCountdown > 0) {
    const prev = state.startCountdown;
    state.startCountdown = Math.max(0, state.startCountdown - dt);
    const prevInt = Math.ceil(prev);
    const nextInt = Math.ceil(state.startCountdown);
    if (nextInt < prevInt && nextInt > 0) {
      raceMessageEl.textContent = String(nextInt);
      raceOverlayEl.classList.add('show');
      playCountdownBeep(false);
      triggerFlash(0.75);
    }
    if (prev > 0 && state.startCountdown === 0) {
      raceMessageEl.textContent = 'GO!';
      raceOverlayEl.classList.add('show');
      state.startFlashTimer = 0.85;
      playCountdownBeep(true);
      triggerFlash(1);
    }
  } else if (state.startFlashTimer > 0) {
    state.startFlashTimer = Math.max(0, state.startFlashTimer - dt);
    if (state.startFlashTimer === 0 && !state.raceOver) {
      raceOverlayEl.classList.remove('show');
    }
  }

  if (!state.raceOver && state.startCountdown <= 0 && state.lap >= 1) {
    state.timeLeft = Math.max(0, state.timeLeft - dt);
    if (state.timeLeft <= 0) {
      state.raceOver = true;
      state.finishReason = 'TIME UP';
      state.goalFxTimer = 2.2;
      raceMessageEl.textContent = state.finishReason;
      raceOverlayEl.classList.add('show');
      triggerFlash(0.9);
    }
  }

  let remaining = dt;
  while (remaining > 0) {
    const h = Math.min(remaining, 1 / 120);
    physicsStep(h);
    remaining -= h;
  }

  if (state.startCountdown <= 0) {
    updateAICars(dt);
  }

  for (const ai of aiCars) {
    const dx = state.pos.x - ai.mesh.position.x;
    const dz = state.pos.z - ai.mesh.position.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < 5.2) {
      const d = Math.sqrt(Math.max(d2, 0.0001));
      const nx = dx / d;
      const nz = dz / d;
      const push = 2.28 - d;
      if (push > 0) {
        state.pos.x += nx * push * 0.55;
        state.pos.z += nz * push * 0.55;
        state.vLong *= 0.985;
        state.vLat += (nx * Math.cos(state.yaw) - nz * Math.sin(state.yaw)) * 0.5;
      }
    }
  }

  const frame = findTrackFrame(state.pos, state.progress);
  state.progress = frame.progress;

  if (state.vLong > 3 && crossedStartGate(state.lastProgress, state.progress, START_PROGRESS)) {
    if (state.lap === 0) {
      state.lap = 1;
      state.messageTimer = 0.85;
      raceMessageEl.textContent = 'LAP 1';
      raceOverlayEl.classList.add('show');
      triggerFlash(0.4);
    } else if (state.lap >= GOAL_LAPS) {
      state.raceOver = true;
      state.timeLeft = Math.max(state.timeLeft, 0);
      state.finishReason = 'GOAL!';
      state.goalFxTimer = 2.6;
      raceMessageEl.textContent = state.finishReason;
      raceOverlayEl.classList.add('show');
      triggerFlash(1);
    } else {
      state.lap += 1;
      state.timeLeft = Math.min(MAX_TIME_LIMIT, state.timeLeft + LAP_TIME_BONUS);
      state.messageTimer = 1.15;
      raceMessageEl.textContent = 'TIME EXTENDED';
      raceOverlayEl.classList.add('show');
      playTimeBonusSound();
      triggerFlash(0.55);
    }
  }
  state.lastProgress = state.progress;

  if (state.goalFxTimer > 0) {
    state.goalFxTimer = Math.max(0, state.goalFxTimer - dt);
    if (state.goalFxTimer === 0 && state.finishReason) {
      raceOverlayEl.classList.remove('show');
    }
  }

  if (state.messageTimer > 0) {
    state.messageTimer = Math.max(0, state.messageTimer - dt);
    if (state.messageTimer === 0 && state.goalFxTimer === 0 && state.startFlashTimer === 0 && !state.raceOver) {
      raceOverlayEl.classList.remove('show');
    }
  }

  if (state.shiftFxTimer > 0) {
    state.shiftFxTimer = Math.max(0, state.shiftFxTimer - dt);
  }

  const lateralRatio = THREE.MathUtils.clamp(frame.lateral / HALF_ROAD, -1.2, 1.2);
  const carPos = state.pos.clone();
  carPos.y = TRACK_BASE_Y + frame.bank * lateralRatio + CAR_RIDE_HEIGHT;
  car.position.copy(carPos);

  const bankRoll = -Math.atan2(frame.bank * 2, ROAD_WIDTH) * 0.6;
  const gripRoll = THREE.MathUtils.clamp(-state.vLat * 0.01, -0.08, 0.08);
  car.rotation.set(0, state.yaw, bankRoll + gripRoll);

  const forward = new THREE.Vector3(Math.sin(state.yaw), 0, Math.cos(state.yaw));
  const camPos = car.position.clone().addScaledVector(forward, -13.2).add(new THREE.Vector3(0, 5.0, 0));
  camera.position.copy(camPos);
  const lookTarget = car.position.clone().addScaledVector(forward, 70).add(new THREE.Vector3(0, 1.6, 0));
  camera.lookAt(lookTarget);

  const speedKmh = state.vLong * 3.6;
  const shiftBoost = state.shiftFxTimer > 0 ? state.shiftFxTimer / 0.28 : 0;
  const sparkBurst = !state.raceOver && state.startCountdown <= 0
    ? Math.max(
        shiftBoost * 1.35,
        THREE.MathUtils.clamp((state.throttleCmd - 0.82) * 2.4, 0, 0.45) * THREE.MathUtils.clamp((state.vLong - 28) / 18, 0, 1),
      )
    : 0;
  const burstFlicker = sparkBurst > 0 ? 0.8 + Math.sin(performance.now() * 0.06) * 0.2 : 0;
  plankGlow.material.opacity = sparkBurst * 0.42 * burstFlicker;
  plankGlow.scale.setScalar(1.1 + sparkBurst * 2.1);
  plankGlow.position.y = 0.012 + sparkBurst * 0.004;
  for (let i = 0; i < underbodySparks.length; i += 1) {
    const spark = underbodySparks[i];
    const burstActive = sparkBurst > 0.06;
    const phase = performance.now() * (0.016 + (i % 6) * 0.0018) + i * 2.3;
    if (burstActive) {
      const side = i % 2 === 0 ? -1 : 1;
      const spread = 0.12 + sparkBurst * (0.32 + (i % 5) * 0.05);
      const rearTravel = 0.14 + sparkBurst * (0.5 + (i % 4) * 0.11);
      spark.spread = side * (spread + Math.sin(phase) * 0.08 * sparkBurst);
      spark.height = 0.01 + Math.abs(Math.sin(phase * 1.3)) * 0.18 * (0.4 + sparkBurst);
      spark.streak = 1.2 + sparkBurst * (2.8 + (i % 3) * 0.45);
      spark.mesh.material.opacity = Math.min(1, 0.55 + sparkBurst * 0.7);
      spark.mesh.position.set(
        spark.spread,
        0.018 + spark.height,
        -0.5 - rearTravel - Math.abs(Math.cos(phase * 0.9)) * 0.32 * sparkBurst,
      );
      spark.mesh.scale.set(1 + sparkBurst * 0.5, 1 + sparkBurst * 0.3, spark.streak);
    } else {
      spark.mesh.material.opacity = 0;
      spark.mesh.scale.setScalar(1);
      spark.mesh.position.set(0, 0.02, -0.48);
    }
  }

  let nearestAIDist = Infinity;
  let nearestAISpeed = 0;
  for (const ai of aiCars) {
    const dx = ai.mesh.position.x - state.pos.x;
    const dz = ai.mesh.position.z - state.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < nearestAIDist) {
      nearestAIDist = dist;
      nearestAISpeed = ai.speed * 3.6;
    }
  }
  const aiBlend = nearestAIDist < 42 ? THREE.MathUtils.clamp(1 - nearestAIDist / 42, 0, 1) : 0;
  const highSpeedFactor = THREE.MathUtils.clamp((state.vLong - 20) / 14, 0, 1);
  const slipAmount = !state.raceOver && state.startCountdown <= 0
    ? THREE.MathUtils.clamp(
        (
          Math.abs(state.vLat) * (0.34 + highSpeedFactor * 0.34) +
          Math.abs(state.yawRate) * (2.2 + highSpeedFactor * 2.2) -
          0.06
        ) * THREE.MathUtils.clamp(state.vLong / 7, 0, 1),
        0,
        1,
      )
    : 0;
  updateEngineAudio(speedKmh, state.throttleCmd, aiBlend, nearestAISpeed, slipAmount);
  timeEl.textContent = state.timeLeft.toFixed(1);
  autoEl.textContent = input.autoPilot ? 'ON' : 'OFF';
  speedEl.textContent = String(Math.round(speedKmh));
  lapEl.textContent = String(state.lap);
  progressEl.textContent = String(Math.round((state.progress / TRACK_POINTS) * 100));
  drawMinimap(state.pos);
  updateCluster(speedKmh);
}

let last = performance.now();
function animate(now) {
  const dt = Math.min((now - last) / 1000, 0.033);
  last = now;

  update(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

camera.position.set(0, 8, -14);
camera.lookAt(0, 0, 0);
showStartScreen();
requestAnimationFrame(animate);
