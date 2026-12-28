import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const canvas = document.getElementById("scene");
const questEl = document.getElementById("quest");
const countEl = document.getElementById("count");
const speechEl = document.getElementById("speech");
const speechTextEl = document.getElementById("speech-text");
const hintEl = document.getElementById("hint");
const actionBtn = document.getElementById("action");
const stickEl = document.getElementById("stick");
const stickKnob = document.getElementById("stick-knob");
const loadingEl = document.getElementById("loading");

const HOME = new THREE.Vector3(0, 0, 2.2);
const HOME_DOOR = new THREE.Vector3(1.7, 0, 3.4);
const LOOKOUT = new THREE.Vector3(-8.2, 0, -2.3);
const DELIVERY = new THREE.Vector3(15.1, 0, 2.3);
const START = new THREE.Vector3(2.8, 0, 5.0);

const BEACH = { minX: -20, maxX: 24, minZ: -5.6, maxZ: 11.2 };
const WALK_SPEED = 5.1;
const INTERACT_RANGE = 2.8;

const LETTERS = [
  { out: "给沙滩那头的邻居。", back: "邻居说，傍晚潮水会退。" },
  { out: "问一声，码头的灯还亮不亮。", back: "回信写着：灯还亮着。" },
  { out: "把今天看到的浪捎过去。", back: "回信只有一句：收到了。" },
];

const state = {
  phase: "need_pickup",
  delivered: 0,
  carrying: null,
  watching: false,
  speechTimer: 0,
  hintTimer: 8,
};

const keys = new Set();
const pointer = {
  down: false,
  dragging: false,
  moved: 0,
  x: 0,
  y: 0,
  id: null,
};
const stick = { active: false, x: 0, y: 0, id: null };
const moveTarget = { active: false, x: 0, z: 0 };

let renderer, scene, camera, clock;
let sandMesh, waterMesh, foamMesh;
let player, shadow, letterMesh, homeLetter;
let modelRoot = null;
let cameraYaw = 0.18;
let cameraPitch = 0.42;
let facing = 1;
let walkPhase = 0;
let bob = 0;
let modelFacing = 0;
let mixer = null;
let crawlAction = null;
let crawlWeight = 0;
let modelLoaded = false;
let modelStats = null;
const MODEL_SCALE = 0.62;
const MODEL_GROUND_LIFT = 0.0;
let ready = false;

const colliders = [];
const waveBits = [];

function init() {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;

  scene = new THREE.Scene();
  scene.background = new THREE.Color("#9fd4ef");
  scene.fog = new THREE.Fog("#c7e6f4", 28, 62);

  camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 120);
  clock = new THREE.Clock();

  addLights();
  addSky();
  addBeach();
  addOcean();
  addHome();
  addLookout();
  addDelivery();
  addDecor();
  addClouds();
  loadPlayer();

  bindInput();
  window.addEventListener("resize", onResize);
  onResize();
  animate();
}

function toon(color, extras = {}) {
  return new THREE.MeshToonMaterial({
    color,
    gradientMap: gradientMap(),
    ...extras,
  });
}

let cachedGradient = null;
function gradientMap() {
  if (cachedGradient) return cachedGradient;
  const data = new Uint8Array([70, 70, 70, 255, 140, 140, 140, 255, 200, 200, 200, 255, 255, 255, 255, 255]);
  cachedGradient = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  cachedGradient.minFilter = THREE.NearestFilter;
  cachedGradient.magFilter = THREE.NearestFilter;
  cachedGradient.needsUpdate = true;
  return cachedGradient;
}

function addLights() {
  scene.add(new THREE.HemisphereLight("#fff4dc", "#d7b07a", 1.15));
  const sun = new THREE.DirectionalLight("#fff1cc", 1.35);
  sun.position.set(-10, 16, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 50;
  sun.shadow.camera.left = -24;
  sun.shadow.camera.right = 24;
  sun.shadow.camera.top = 24;
  sun.shadow.camera.bottom = -24;
  scene.add(sun);
}

function addSky() {
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(80, 24, 16),
    new THREE.MeshBasicMaterial({
      map: makeSkyTexture(),
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    })
  );
  scene.add(sky);
}

function makeSkyTexture() {
  const c = document.createElement("canvas");
  c.width = 16;
  c.height = 256;
  const g = c.getContext("2d");
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, "#6eb7e6");
  grd.addColorStop(0.45, "#9fd4ef");
  grd.addColorStop(0.78, "#d7eef6");
  grd.addColorStop(1, "#f3e2c4");
  g.fillStyle = grd;
  g.fillRect(0, 0, 16, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addBeach() {
  const sandGeo = new THREE.PlaneGeometry(56, 28, 40, 20);
  sandGeo.rotateX(-Math.PI / 2);
  const pos = sandGeo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const dune = Math.max(0, z - 7) * 0.08;
    const ripple = Math.sin(x * 0.35) * 0.03 + Math.cos(z * 0.4) * 0.02;
    pos.setY(i, dune + ripple);
  }
  sandGeo.computeVertexNormals();
  sandMesh = new THREE.Mesh(sandGeo, toon("#efd09a"));
  sandMesh.receiveShadow = true;
  scene.add(sandMesh);

  const wet = new THREE.Mesh(new THREE.PlaneGeometry(56, 3.2), toon("#e2c08a"));
  wet.rotation.x = -Math.PI / 2;
  wet.position.set(0, 0.02, -6.3);
  wet.receiveShadow = true;
  scene.add(wet);

  addPath(HOME_DOOR, DELIVERY, 1.15);
  addPath(HOME_DOOR, LOOKOUT, 1.05);

  const inland = new THREE.Mesh(new THREE.SphereGeometry(18, 20, 12), toon("#e4c48a"));
  inland.scale.set(1.6, 0.18, 0.7);
  // 原来的立绘关闭了深度测试，所以一直画在沙丘前面。换成 3D 模型后，
  // 这颗内陆沙丘球会伸进沙滩（前缘约 z=3.4），把朝镜头走过来的贝壳挡住。
  // 所以把沙丘整体下沉，让它在可行走范围（z<=11.2）内都低于沙面，
  // 沙滩外缘仍由它托住，不会露出天空。
  inland.position.set(-2, -3.1, 16);
  scene.add(inland);
}

function addPath(a, b, width) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz);
  const path = new THREE.Mesh(new THREE.PlaneGeometry(width, len), toon("#f3ddb0"));
  path.rotation.x = -Math.PI / 2;
  path.rotation.z = Math.atan2(dx, dz);
  path.position.set((a.x + b.x) / 2, 0.03, (a.z + b.z) / 2);
  path.receiveShadow = true;
  scene.add(path);
}

function addOcean() {
  waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(80, 36, 24, 12), toon("#4aa8bc"));
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(0, -0.08, -22);
  scene.add(waterMesh);

  foamMesh = new THREE.Mesh(new THREE.PlaneGeometry(56, 1.1), toon("#f4fbff"));
  foamMesh.rotation.x = -Math.PI / 2;
  foamMesh.position.set(0, 0.04, -6.9);
  scene.add(foamMesh);

  for (let i = 0; i < 7; i += 1) {
    const band = new THREE.Mesh(new THREE.PlaneGeometry(18 + i * 2, 0.18), toon(i % 2 ? "#7ec8d4" : "#d7f3f6"));
    band.rotation.x = -Math.PI / 2;
    band.position.set(-8 + i * 3.2, 0.02, -9.5 - i * 1.6);
    scene.add(band);
    waveBits.push(band);
  }

  for (let i = 0; i < 5; i += 1) {
    const rock = outlined(
      new THREE.Mesh(new THREE.DodecahedronGeometry(0.7 + (i % 3) * 0.25, 0), toon(i % 2 ? "#8d8a86" : "#a39a90"))
    );
    rock.position.set(-16 + i * 7.5, 0.15, -11.5 - (i % 2));
    rock.rotation.set(0.3, i, 0.2);
    scene.add(rock);
  }
}

function addHome() {
  const home = new THREE.Group();
  home.position.copy(HOME);

  const wall = outlined(new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.7, 1.7, 18), toon("#f6e2c4")));
  wall.position.y = 0.85;
  wall.castShadow = true;
  wall.receiveShadow = true;
  home.add(wall);

  const roof = outlined(new THREE.Mesh(new THREE.SphereGeometry(1.85, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), toon("#ffffff")));
  roof.material = toon("#ffffff");
  roof.material.map = makeShellRoofTexture();
  roof.position.y = 1.62;
  roof.castShadow = true;
  home.add(roof);

  const door = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.08, 16), toon("#d9785c"));
  door.rotation.x = Math.PI / 2;
  door.position.set(0, 0.55, 1.62);
  home.add(door);

  const windowMesh = new THREE.Mesh(new THREE.CircleGeometry(0.28, 16), toon("#8ecae0"));
  windowMesh.position.set(-0.7, 1.05, 1.48);
  home.add(windowMesh);

  const chimney = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.55, 10), toon("#e8c9a4")));
  chimney.position.set(0.7, 2.15, -0.2);
  home.add(chimney);

  home.add(makeSign("贝壳的家", 0, 1.55, 1.85));

  const box = makeMailbox("#e07a5f");
  box.position.set(1.7, 0, 1.2);
  home.add(box);
  homeLetter = makeEnvelope();
  homeLetter.position.set(1.7, 1.15, 1.2);
  home.add(homeLetter);

  scene.add(home);
  colliders.push({ x: HOME.x, z: HOME.z, r: 1.72 });
  colliders.push({ x: HOME.x + 1.7, z: HOME.z + 1.2, r: 0.45 });
}

function makeShellRoofTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = "#d7e08a";
  g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 10; i += 1) {
    g.fillStyle = i % 2 ? "#f0b7b0" : "#c5d36a";
    g.fillRect(i * 26, 0, 12, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

function addLookout() {
  const group = new THREE.Group();
  group.position.set(LOOKOUT.x, 0, LOOKOUT.z - 1.15);

  const rock = outlined(new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.25, 0.32, 10), toon("#cfc3b4")));
  rock.position.y = 0.16;
  rock.receiveShadow = true;
  group.add(rock);

  const seat = outlined(new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.14, 0.5), toon("#c9844a")));
  seat.position.set(0, 0.56, 0.1);
  seat.castShadow = true;
  group.add(seat);
  const back = outlined(new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.5, 0.12), toon("#b8733d")));
  back.position.set(0, 0.82, 0.32);
  group.add(back);
  for (const x of [-0.72, 0.72]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, 0.12), toon("#8d5a32"));
    leg.position.set(x, 0.32, 0.1);
    group.add(leg);
  }

  group.add(makeSign("看海", -1.55, 1.45, 0.55));
  scene.add(group);
  colliders.push({ x: LOOKOUT.x, z: LOOKOUT.z - 1.15, r: 1.35 });
}

function addDelivery() {
  const group = new THREE.Group();
  group.position.set(DELIVERY.x, 0, DELIVERY.z - 0.9);

  const hut = outlined(new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.25, 1.35, 14), toon("#f4d7b0")));
  hut.position.set(0.9, 0.68, -0.35);
  hut.castShadow = true;
  group.add(hut);
  const hutRoof = outlined(new THREE.Mesh(new THREE.ConeGeometry(1.45, 0.85, 14), toon("#e07a5f")));
  hutRoof.position.set(0.9, 1.7, -0.35);
  hutRoof.castShadow = true;
  group.add(hutRoof);

  const box = makeMailbox("#5aa0b5");
  box.scale.setScalar(1.45);
  box.position.set(-0.85, 0, 0.15);
  group.add(box);

  const pole = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.8, 8), toon("#8d5a32")));
  pole.position.set(-0.15, 1.4, -0.7);
  group.add(pole);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.5, 0.06), toon("#f0c14a"));
  flag.position.set(0.35, 2.5, -0.7);
  group.add(flag);

  group.add(makeSign("送信处", -0.85, 1.85, 0.55));

  const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.28), toon("#fff4c8"));
  marker.position.set(0.9, 2.45, -0.35);
  marker.name = "deliveryMarker";
  group.add(marker);
  waveBits.push(marker);
  scene.add(group);
  colliders.push({ x: DELIVERY.x + 0.9, z: DELIVERY.z - 1.25, r: 1.35 });
  colliders.push({ x: DELIVERY.x - 0.85, z: DELIVERY.z - 0.75, r: 0.55 });
}

function makeMailbox(color) {
  const box = new THREE.Group();
  const body = outlined(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.34), toon(color)));
  body.position.y = 0.55;
  body.castShadow = true;
  box.add(body);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.46, 12, 1, false, 0, Math.PI), toon(color));
  lid.rotation.z = Math.PI / 2;
  lid.position.y = 0.72;
  box.add(lid);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.4, 8), toon("#8d5a32"));
  pole.position.y = 0.2;
  box.add(pole);
  return box;
}

function makeEnvelope() {
  const env = new THREE.Group();
  const paper = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.3, 0.04),
    new THREE.MeshBasicMaterial({ color: "#fff8ea", depthTest: false })
  );
  paper.renderOrder = 4;
  env.add(paper);
  const flap = new THREE.Mesh(
    new THREE.ConeGeometry(0.2, 0.16, 3),
    new THREE.MeshBasicMaterial({ color: "#e7b089", depthTest: false })
  );
  flap.rotation.x = Math.PI;
  flap.position.z = 0.03;
  flap.renderOrder = 5;
  env.add(flap);
  const seal = new THREE.Mesh(
    new THREE.CircleGeometry(0.055, 12),
    new THREE.MeshBasicMaterial({ color: "#e07a5f", depthTest: false })
  );
  seal.position.z = 0.04;
  seal.renderOrder = 6;
  env.add(seal);
  return env;
}

function makeSign(text, x, y, z) {
  const group = new THREE.Group();
  const board = outlined(new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.52, 0.08), toon("#fff4df")));
  board.position.set(x, y, z);
  group.add(board);
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(1.52, 0.4),
    new THREE.MeshBasicMaterial({ map: makeTextTexture(text), transparent: true, depthTest: false })
  );
  label.position.set(x, y, z + 0.05);
  label.renderOrder = 2;
  group.add(label);
  return group;
}

function makeTextTexture(text) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 64;
  const g = c.getContext("2d");
  g.clearRect(0, 0, 256, 64);
  g.fillStyle = "#5a3d2e";
  g.font = "bold 36px 'PingFang SC', 'Noto Sans SC', 'Microsoft YaHei', sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, 128, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addDecor() {
  const shellColors = ["#f3d2b0", "#e7b089", "#f7e6cf", "#d9c2a4"];
  for (let i = 0; i < 18; i += 1) {
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(0.12 + (i % 3) * 0.03, 8, 6),
      toon(shellColors[i % shellColors.length])
    );
    shell.scale.set(1.3, 0.45, 1);
    shell.position.set(-18 + (i * 2.3) % 40, 0.06, -4.6 + ((i * 1.7) % 12));
    if (nearAny(shell.position.x, shell.position.z, 1.4)) continue;
    scene.add(shell);
  }

  for (let i = 0; i < 10; i += 1) {
    const tuft = new THREE.Group();
    for (let k = 0; k < 4; k += 1) {
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.38 + (k % 2) * 0.1, 5), toon("#8fbf62"));
      blade.position.set((k - 1.5) * 0.07, 0.18, (k % 2) * 0.05);
      blade.rotation.z = (k - 1.5) * 0.18;
      tuft.add(blade);
    }
    tuft.position.set(-16 + i * 4.1, 0, 8.4 + (i % 3) * 0.6);
    scene.add(tuft);
  }

  const palm = new THREE.Group();
  const trunk = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 2.4, 8), toon("#c0894e")));
  trunk.position.y = 1.2;
  trunk.rotation.z = 0.12;
  palm.add(trunk);
  for (let i = 0; i < 6; i += 1) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.35, 6), toon(i % 2 ? "#6aaa4e" : "#7fbf58"));
    const angle = (i / 6) * Math.PI * 2;
    leaf.position.set(Math.cos(angle) * 0.45, 2.28, Math.sin(angle) * 0.45);
    leaf.rotation.z = Math.cos(angle) * 1.05;
    leaf.rotation.x = -Math.sin(angle) * 1.05;
    palm.add(leaf);
  }
  palm.position.set(-14.5, 0, 8.8);
  scene.add(palm);
  colliders.push({ x: -14.5, z: 8.8, r: 0.45 });
}

function addClouds() {
  for (let i = 0; i < 5; i += 1) {
    const cloud = new THREE.Group();
    for (let k = 0; k < 3; k += 1) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.7 + k * 0.12, 10, 8), toon("#ffffff"));
      puff.position.set(k * 0.7 - 0.7, (k % 2) * 0.12, 0);
      cloud.add(puff);
    }
    cloud.position.set(-18 + i * 9, 8.5 + (i % 2), -16 - (i % 3));
    scene.add(cloud);
    waveBits.push(cloud);
  }
}

function outlined(mesh) {
  const outline = new THREE.Mesh(
    mesh.geometry,
    new THREE.MeshBasicMaterial({ color: "#5a3d2e", side: THREE.BackSide })
  );
  outline.scale.setScalar(1.045);
  mesh.add(outline);
  return mesh;
}

function nearAny(x, z, pad) {
  const spots = [HOME, HOME_DOOR, LOOKOUT, DELIVERY, START];
  return spots.some((p) => Math.hypot(x - p.x, z - p.z) < pad);
}

function loadPlayer() {
  player = new THREE.Group();
  player.position.set(START.x, 0, START.z);
  scene.add(player);

  shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1.0, 24),
    new THREE.MeshBasicMaterial({ color: "#c4a06a", transparent: true, opacity: 0.35, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(1.35, 1.05, 1);
  shadow.position.set(START.x, 0.04, START.z);
  scene.add(shadow);

  letterMesh = makeEnvelope();
  letterMesh.visible = false;
  scene.add(letterMesh);

  const loader = new GLTFLoader();
  loader.load(
    "./assets/beike_rigged.glb",
    (gltf) => {
      const model = gltf.scene;
      let meshes = 0;
      let skinned = 0;
      let colored = 0;
      let lines = 0;
      model.traverse((obj) => {
        if (!obj.isMesh) return;
        meshes += 1;
        if (obj.isSkinnedMesh) skinned += 1;
        if (/_line$/.test(obj.name)) lines += 1;
        obj.castShadow = !/_line$/.test(obj.name);
        obj.receiveShadow = false;
        obj.frustumCulled = false;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (!mat) continue;
          if (obj.geometry.attributes.color) {
            mat.vertexColors = true;
            colored += 1;
          }
          // watercolor 材质带 0.14 的灰色自发光，在 three.js 的光照下会把顶点色冲淡发灰。
          // 只在显示时关掉这份自发光，模型文件本身不改。描边和高光的自发光保留。
          if (mat.name === "watercolor" && mat.emissive) mat.emissive.setRGB(0, 0, 0);
          mat.needsUpdate = true;
        }
      });

      // 模型在 glTF 里面朝 +Z。外层 player 负责位置，内层 model 负责朝向和比例。
      model.scale.setScalar(MODEL_SCALE);
      model.position.y = MODEL_GROUND_LIFT;
      player.add(model);
      modelRoot = model;

      mixer = new THREE.AnimationMixer(model);
      const clip = THREE.AnimationClip.findByName(gltf.animations, "crawl") || gltf.animations[0];
      if (clip) {
        crawlAction = mixer.clipAction(clip);
        crawlAction.setLoop(THREE.LoopRepeat, Infinity);
        crawlAction.play();
        crawlAction.setEffectiveWeight(0);
        crawlAction.paused = true;
      }
      mixer.update(0);

      window.__beikeModel = model;
      window.__beikeGltf = gltf;
      modelStats = {
        meshes,
        skinned,
        colored,
        lines,
        animations: gltf.animations.map((a) => ({ name: a.name, duration: a.duration })),
      };
      modelLoaded = true;

      ready = true;
      loadingEl.classList.add("hidden");
      say("主人，我是寄居蟹。门口有信。");
      updateHud();
    },
    undefined,
    (err) => {
      console.error(err);
      loadingEl.textContent = "贝壳的模型没加载出来。";
    }
  );
}

function bindInput() {
  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", "w", "a", "s", "d", " ", "e"].includes(k) || e.key === " ") {
      e.preventDefault();
    }
    keys.add(k);
    if (k === "e" || k === " ") tryAction();
  });
  window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));

  canvas.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);

  actionBtn.addEventListener("click", (e) => {
    e.preventDefault();
    tryAction();
  });

  stickEl.addEventListener("pointerdown", onStickDown);
  window.addEventListener("pointermove", onStickMove);
  window.addEventListener("pointerup", onStickUp);
}

function onPointerDown(e) {
  if (e.target !== canvas) return;
  pointer.down = true;
  pointer.dragging = false;
  pointer.moved = 0;
  pointer.x = e.clientX;
  pointer.y = e.clientY;
  pointer.id = e.pointerId;
}

function onPointerMove(e) {
  if (!pointer.down || e.pointerId !== pointer.id) return;
  const dx = e.clientX - pointer.x;
  const dy = e.clientY - pointer.y;
  pointer.moved += Math.hypot(dx, dy);
  pointer.x = e.clientX;
  pointer.y = e.clientY;
  if (pointer.moved > 10) {
    pointer.dragging = true;
    cameraYaw -= dx * 0.005;
    cameraPitch = THREE.MathUtils.clamp(cameraPitch + dy * 0.003, 0.22, 0.7);
  }
}

function onPointerUp(e) {
  if (!pointer.down || (pointer.id !== null && e.pointerId !== pointer.id)) return;
  if (!pointer.dragging) clickGround(e.clientX, e.clientY);
  pointer.down = false;
  pointer.dragging = false;
  pointer.id = null;
}

function clickGround(clientX, clientY) {
  if (!ready) return;
  const ndc = new THREE.Vector2(
    (clientX / window.innerWidth) * 2 - 1,
    -(clientY / window.innerHeight) * 2 + 1
  );
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(ndc, camera);
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  if (!raycaster.ray.intersectPlane(plane, hit)) return;
  const dest = clearPoint(hit.x, hit.z);
  moveTarget.active = true;
  moveTarget.x = dest.x;
  moveTarget.z = dest.z;
  if (state.watching) stopWatching();
}

function onStickDown(e) {
  stick.active = true;
  stick.id = e.pointerId;
  stickEl.setPointerCapture(e.pointerId);
  updateStick(e);
  e.preventDefault();
}

function onStickMove(e) {
  if (!stick.active || e.pointerId !== stick.id) return;
  updateStick(e);
}

function onStickUp(e) {
  if (!stick.active || (stick.id !== null && e.pointerId !== stick.id)) return;
  stick.active = false;
  stick.x = 0;
  stick.y = 0;
  stick.id = null;
  stickKnob.style.transform = "translate(0px, 0px)";
}

function updateStick(e) {
  const rect = stickEl.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  let dx = e.clientX - cx;
  let dy = e.clientY - cy;
  const max = 36;
  const len = Math.hypot(dx, dy) || 1;
  if (len > max) {
    dx = (dx / len) * max;
    dy = (dy / len) * max;
  }
  stick.x = dx / max;
  stick.y = dy / max;
  stickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  moveTarget.active = false;
  if (state.watching) stopWatching();
}

function tryAction() {
  if (!ready) return;
  const near = nearestSpot();
  if (!near) return;
  if (near.id === "home") handleHome();
  if (near.id === "delivery") handleDelivery();
  if (near.id === "lookout") {
    if (state.watching) stopWatching();
    else startWatching();
  }
}

function handleHome() {
  if (state.phase === "need_pickup") {
    state.phase = "to_delivery";
    state.carrying = "letter";
    homeLetter.visible = false;
    letterMesh.visible = true;
    say(`拿到了。${currentLetter().out}`);
    updateHud();
    return;
  }
  if (state.phase === "to_home") {
    state.phase = "need_pickup";
    state.carrying = null;
    state.delivered += 1;
    letterMesh.visible = false;
    homeLetter.visible = true;
    say("回信放下了。门口又有一封。");
    updateHud();
    return;
  }
  if (state.phase === "to_delivery") say("信已经在身上了。");
}

function handleDelivery() {
  if (state.phase === "to_delivery") {
    state.phase = "to_home";
    state.carrying = "reply";
    say(`送到了。${currentLetter().back}`);
    updateHud();
    return;
  }
  if (state.phase === "need_pickup") say("信还在家门口。");
  if (state.phase === "to_home") say("回信要带回家里。");
}

function startWatching() {
  state.watching = true;
  moveTarget.active = false;
  say(state.delivered === 0 && state.phase !== "need_pickup" ? "浪一层一层过来。" : "这里能看海。");
  updateHud();
}

function stopWatching() {
  if (!state.watching) return;
  state.watching = false;
  say("走吧。");
  updateHud();
}

function nearestSpot() {
  if (!player) return null;
  const spots = [
    { id: "home", pos: HOME_DOOR, label: state.phase === "to_home" ? "交回信" : "取信" },
    { id: "delivery", pos: DELIVERY, label: "送信" },
    { id: "lookout", pos: LOOKOUT, label: state.watching ? "离开" : "看海" },
  ];
  let best = null;
  let bestD = INTERACT_RANGE;
  for (const spot of spots) {
    const d = Math.hypot(player.position.x - spot.pos.x, player.position.z - spot.pos.z);
    if (d < bestD) {
      bestD = d;
      best = spot;
    }
  }
  return best;
}

function currentLetter() {
  return LETTERS[state.delivered % LETTERS.length];
}

function say(text) {
  speechTextEl.textContent = text;
  speechEl.classList.remove("hidden");
  state.speechTimer = 3.4;
}

function updateHud() {
  if (state.phase === "need_pickup") questEl.textContent = "去家门口取信";
  if (state.phase === "to_delivery") questEl.textContent = "把信送到右边的送信处";
  if (state.phase === "to_home") questEl.textContent = "把回信带回家";
  if (state.watching) questEl.textContent = "停下来看海，不算耽误";
  countEl.textContent = `已送达 ${state.delivered} 封`;

  const near = nearestSpot();
  if (!near) {
    actionBtn.classList.add("hidden");
  } else if (near.id === "home" && state.phase === "to_delivery") {
    actionBtn.classList.add("hidden");
  } else if (near.id === "delivery" && state.phase !== "to_delivery") {
    actionBtn.classList.add("hidden");
  } else if (near.id === "lookout" && state.watching) {
    actionBtn.textContent = "离开";
    actionBtn.classList.remove("hidden");
  } else {
    actionBtn.textContent = near.label;
    actionBtn.classList.remove("hidden");
  }
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.08);
  const t = clock.elapsedTime;

  if (ready) {
    updatePlayer(dt, t);
    updateCamera(dt);
    updateWorld(t);
    updateHud();
    if (state.speechTimer > 0) {
      state.speechTimer -= dt;
      if (state.speechTimer <= 0) speechEl.classList.add("hidden");
    }
    if (state.hintTimer > 0) {
      state.hintTimer -= dt;
      if (state.hintTimer <= 0) hintEl.classList.add("hidden");
    }
    if (homeLetter) homeLetter.position.y = 1.15 + Math.sin(t * 2.4) * 0.06;
    if (letterMesh && letterMesh.visible) {
      letterMesh.position.set(
        player.position.x + Math.sin(modelFacing) * 1.35 + Math.cos(modelFacing) * 1.25 * facing,
        1.45,
        player.position.z + Math.cos(modelFacing) * 1.35 - Math.sin(modelFacing) * 1.25 * facing
      );
      letterMesh.rotation.y = Math.sin(t * 2.2) * 0.25;
      letterMesh.scale.setScalar(1.15);
    }
  }

  renderer.render(scene, camera);
}

function updatePlayer(dt, t) {
  let ix = 0;
  let iz = 0;
  if (keys.has("arrowleft") || keys.has("a")) ix -= 1;
  if (keys.has("arrowright") || keys.has("d")) ix += 1;
  if (keys.has("arrowup") || keys.has("w")) iz -= 1;
  if (keys.has("arrowdown") || keys.has("s")) iz += 1;
  if (stick.active) {
    ix += stick.x;
    iz += stick.y;
  }

  const keyMoving = Math.hypot(ix, iz) > 0.12;
  if (keyMoving) {
    moveTarget.active = false;
    if (state.watching) stopWatching();
  }

  let vx = 0;
  let vz = 0;
  if (keyMoving) {
    const len = Math.hypot(ix, iz) || 1;
    ix /= len;
    iz /= len;
    const sin = Math.sin(cameraYaw);
    const cos = Math.cos(cameraYaw);
    vx = ix * cos + iz * sin;
    vz = -ix * sin + iz * cos;
  } else if (moveTarget.active && !state.watching) {
    const dx = moveTarget.x - player.position.x;
    const dz = moveTarget.z - player.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.12) {
      moveTarget.active = false;
    } else {
      vx = dx / dist;
      vz = dz / dist;
    }
  }

  const moving = Math.hypot(vx, vz) > 0.05 && !state.watching;
  if (moving) {
    const step = WALK_SPEED * dt;
    tryMove(player.position.x + vx * step, player.position.z + vz * step);
    if (Math.abs(vx) > 0.08) facing = vx >= 0 ? 1 : -1;
    walkPhase += dt * 10;
  } else {
    walkPhase += dt * 2;
  }

  bob = 0;
  player.position.y = 0;

  if (moving) {
    const targetFacing = Math.atan2(vx, vz);
    let delta = targetFacing - modelFacing;
    delta = Math.atan2(Math.sin(delta), Math.cos(delta));
    modelFacing += delta * (1 - Math.pow(0.0005, dt));
  }
  if (modelRoot) modelRoot.rotation.y = modelFacing;

  if (mixer && crawlAction) {
    const targetWeight = moving ? 1 : 0;
    // 起步约 0.15 秒进入爬行；停下后约 0.35 秒回到静止站姿，不再长时间停在半爬姿势。
    if (moving) crawlWeight = Math.min(1, crawlWeight + dt / 0.15);
    else crawlWeight = Math.max(0, crawlWeight - dt / 0.35);
    if (!moving && crawlWeight < 0.01) crawlWeight = 0;
    crawlAction.paused = false;
    crawlAction.setEffectiveWeight(crawlWeight);
    // 权重为 0 时混合器会回到绑定姿势（静止站姿），所以停下后是自然站立。
    mixer.update(moving || crawlWeight > 0 ? dt : 0);
    if (crawlWeight === 0) crawlAction.paused = true;
  }

  shadow.position.x = player.position.x;
  shadow.position.z = player.position.z;
}

// 本地预览用的只读状态，方便核对模型和任务进度。
window.__beikeDebug = () => ({
  ready,
  modelLoaded,
  modelStats,
  phase: state.phase,
  delivered: state.delivered,
  carrying: state.carrying,
  position: player ? { x: player.position.x, y: player.position.y, z: player.position.z } : null,
  facing: modelFacing,
  crawlWeight,
  crawlTime: crawlAction ? crawlAction.time : null,
  crawlRunning: crawlAction ? crawlAction.isRunning() : null,
});


function clearPoint(x, z) {
  let nx = THREE.MathUtils.clamp(x, BEACH.minX, BEACH.maxX);
  let nz = THREE.MathUtils.clamp(z, BEACH.minZ, BEACH.maxZ);
  for (let pass = 0; pass < 3; pass += 1) {
    for (const c of colliders) {
      const dx = nx - c.x;
      const dz = nz - c.z;
      const d = Math.hypot(dx, dz);
      if (d < c.r) {
        const nxDir = d > 0.0001 ? dx / d : 1;
        const nzDir = d > 0.0001 ? dz / d : 0;
        nx = c.x + nxDir * (c.r + 0.04);
        nz = c.z + nzDir * (c.r + 0.04);
      }
    }
    nx = THREE.MathUtils.clamp(nx, BEACH.minX, BEACH.maxX);
    nz = THREE.MathUtils.clamp(nz, BEACH.minZ, BEACH.maxZ);
  }
  return { x: nx, z: nz };
}

function tryMove(nx, nz) {
  const dest = clearPoint(nx, nz);
  player.position.x = dest.x;
  player.position.z = dest.z;
}

function updateCamera(dt) {
  const target = state.watching ? LOOKOUT : player.position;
  const dist = state.watching ? 11.2 : 10.8;
  const height = state.watching ? 5.1 : 6.3;
  const yaw = state.watching ? 0 : cameraYaw;
  const desired = new THREE.Vector3(
    target.x + Math.sin(yaw) * dist,
    height,
    target.z + Math.cos(yaw) * dist
  );
  camera.position.lerp(desired, 1 - Math.pow(0.001, dt));
  const look = new THREE.Vector3(
    target.x,
    state.watching ? 0.9 : 1.15,
    state.watching ? target.z - 7.5 : target.z
  );
  camera.lookAt(look);
}

function updateWorld(t) {
  foamMesh.position.z = -6.9 + Math.sin(t * 1.4) * 0.18;
  foamMesh.scale.x = 1 + Math.sin(t * 1.1) * 0.02;
  waveBits.forEach((bit, i) => {
    if (bit.name === "deliveryMarker") {
      bit.rotation.y = t * 1.6;
      bit.position.y = 2.45 + Math.sin(t * 3) * 0.12;
    } else if (bit.type === "Group") {
      bit.position.x += Math.sin(t * 0.15 + i) * 0.002;
    } else {
      bit.position.x += Math.sin(t * 0.8 + i) * 0.01;
      bit.position.y = 0.03 + Math.sin(t * 1.6 + i) * 0.015;
    }
  });
}

function onResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}

init();
