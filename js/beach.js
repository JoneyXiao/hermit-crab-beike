import * as THREE from "three";

function toon(color, gradientMap, extras = {}) {
  return new THREE.MeshToonMaterial({ color, gradientMap, ...extras });
}

function basic(color, extras = {}) {
  return new THREE.MeshBasicMaterial({ color, ...extras });
}

function noOutline(mat) {
  mat.userData.outlineParameters = { visible: false };
  return mat;
}

function canvasTex(draw, w = 8, h = 256) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function add(parent, geo, mat, pos, scale, rot) {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.set(pos.x || 0, pos.y || 0, pos.z || 0);
  if (scale) m.scale.set(scale.x || 1, scale.y || 1, scale.z || 1);
  if (rot) m.rotation.set(rot.x || 0, rot.y || 0, rot.z || 0);
  parent.add(m);
  return m;
}

export function createBeach(scene, gradientMap) {
  const beach = {
    homePos: new THREE.Vector3(-2.45, 0, -0.25),
    foodPos: new THREE.Vector3(-1.15, 0, 1.62),
    waterPos: new THREE.Vector3(1.95, 0, 1.15),
    sandPos: new THREE.Vector3(1.22, 0, 0.18),
    shellsPos: new THREE.Vector3(-0.55, 0, -0.85),
    centerPos: new THREE.Vector3(0.05, 0, 1.22),
    homeDoor: new THREE.Vector3(-1.35, 0, 0.35),
    walkMin: new THREE.Vector3(-2.75, 0, -1.25),
    walkMax: new THREE.Vector3(2.75, 0, 2.15),
    labels: {},
    shellNodes: [],
    playBubbles: [],
  };

  const skyTex = canvasTex((g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, "#7fd0ff");
    grd.addColorStop(0.55, "#b7e7ff");
    grd.addColorStop(1, "#e7f7ff");
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
  });
  scene.background = skyTex;

  const hemi = new THREE.HemisphereLight(0xeaf7ff, 0xffe2b0, 1.15);
  scene.add(hemi);
  const sunLight = new THREE.DirectionalLight(0xfff4d8, 1.35);
  sunLight.position.set(4.2, 7.5, 3.4);
  scene.add(sunLight);
  const fill = new THREE.DirectionalLight(0xd7f0ff, 0.35);
  fill.position.set(-4, 3, 2);
  scene.add(fill);

  const sandMat = toon(0xffe6b8, gradientMap);
  const shoreMat = toon(0xfff1c9, gradientMap);
  const seaTex = canvasTex((g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, "#2f9fe0");
    grd.addColorStop(1, "#7fd8f7");
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
  });
  const seaMat = noOutline(new THREE.MeshToonMaterial({ map: seaTex, gradientMap }));
  const deepMat = noOutline(toon(0x2a9ad8, gradientMap));

  add(scene, new THREE.PlaneGeometry(22, 16), sandMat, { y: 0, z: 2.4 }, null, { x: -Math.PI / 2 });
  add(scene, new THREE.PlaneGeometry(18, 1.5), shoreMat, { y: 0.012, z: -2.15 }, null, { x: -Math.PI / 2 });
  const waterMesh = add(scene, new THREE.PlaneGeometry(22, 8), seaMat, { y: -0.03, z: -4.4 }, null, { x: -Math.PI / 2 });
  add(scene, new THREE.PlaneGeometry(22, 4), deepMat, { y: -0.06, z: -8.4 }, null, { x: -Math.PI / 2 });

  const foamMat = noOutline(basic(0xffffff));
  const waveNodes = [];
  for (let row = 0; row < 3; row++) {
    const line = new THREE.Group();
    line.position.set(0, 0.06, -2.15 - row * 0.28);
    scene.add(line);
    waveNodes.push(line);
    for (let i = 0; i < 12; i++) {
      add(
        line,
        new THREE.SphereGeometry(0.2, 10, 8),
        foamMat,
        { x: -5.2 + i * 0.95 + row * 0.22, y: 0, z: Math.sin(i * 0.9) * 0.1 },
        { x: 1.35, y: 0.1, z: 0.42 }
      );
    }
  }

  const dots = [
    [-1.8, 1.1], [1.0, 1.8], [2.4, 0.6], [-2.6, 1.5], [0.4, -0.5],
    [-0.6, 0.9], [1.8, -1.0], [-1.2, -0.3], [0.8, 0.3], [-2.0, -0.9],
    [2.5, 1.4], [-0.2, 1.6],
  ];
  dots.forEach((p, i) => {
    const col = i % 3 === 0 ? 0xe8b866 : i % 3 === 1 ? 0xf0d9a0 : 0xd9c4a0;
    add(scene, new THREE.SphereGeometry(0.035 + (i % 3) * 0.01, 8, 6), toon(col, gradientMap), { x: p[0], y: 0.03, z: p[1] }, { y: 0.55 });
  });

  // sun + clouds on a backdrop so they stay in the toy frame
  const board = new THREE.Group();
  board.position.set(0, 0, -2.7);
  scene.add(board);
  const sun = new THREE.Group();
  sun.position.set(0.42, 2.28, 0.1);
  board.add(sun);
  const sunDisc = add(sun, new THREE.SphereGeometry(0.42, 20, 16), noOutline(basic(0xffd84d)));
  const rayMat = noOutline(basic(0xf0a93a));
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4;
    add(
      sun,
      new THREE.BoxGeometry(0.06, 0.38 + (i % 2) * 0.1, 0.03),
      rayMat,
      { x: Math.cos(ang) * 0.58, y: Math.sin(ang) * 0.58 },
      null,
      { z: ang }
    );
  }
  const cloudMat = noOutline(basic(0xffffff));
  const cloudNodes = [];
  [[-2.15, 2.72, 0.72], [-0.2, 2.95, 0.58], [0.55, 2.62, 0.64]].forEach((c, idx) => {
    const g = new THREE.Group();
    g.position.set(c[0], c[1], 0.12);
    g.scale.setScalar(c[2]);
    board.add(g);
    [[0, 0], [0.42, 0.05], [-0.4, 0.02], [0.14, 0.2], [-0.12, 0.16]].forEach((o) => {
      add(g, new THREE.SphereGeometry(0.34, 12, 10), cloudMat, { x: o[0], y: o[1] }, { x: 1.3, y: 0.7, z: 0.55 });
    });
    cloudNodes.push(g);
    g.userData.phase = idx;
  });
  [[-1.7, 3.35], [1.35, 3.5]].forEach((p) => {
    const gull = new THREE.Group();
    gull.position.set(p[0], p[1], 0.16);
    board.add(gull);
    add(gull, new THREE.SphereGeometry(0.07, 8, 6), noOutline(basic(0xf5f5f5)), null, { x: 1.3, y: 0.7, z: 0.7 });
    add(gull, new THREE.BoxGeometry(0.48, 0.03, 0.08), noOutline(basic(0xececec)));
  });

  // purple shell home
  const home = new THREE.Group();
  home.position.copy(beach.homePos);
  scene.add(home);
  add(home, new THREE.CylinderGeometry(1.08, 1.18, 0.12, 22), toon(0xe9c98a, gradientMap), { y: 0.05 });
  add(home, new THREE.SphereGeometry(0.98, 26, 18, 0, Math.PI * 2, 0, Math.PI / 2), toon(0xb79cff, gradientMap), { y: 0.1 }, { x: 1.22, y: 0.86, z: 1.02 });
  add(home, new THREE.SphereGeometry(0.12, 10, 8), noOutline(basic(0xffffff, { transparent: true, opacity: 0.38 })), { x: -0.38, y: 0.72, z: 0.42 }, { x: 1.4, y: 0.45, z: 0.4 });
  add(home, new THREE.SphereGeometry(0.34, 16, 12), toon(0x4a2f4a, gradientMap), { x: 0.02, y: 0.4, z: 0.8 }, { x: 0.78, y: 1.08, z: 0.36 });
  add(home, new THREE.SphereGeometry(0.2, 12, 10), toon(0x2c1828, gradientMap), { x: 0.02, y: 0.38, z: 0.88 }, { x: 0.68, y: 1.0, z: 0.24 });
  add(home, new THREE.CylinderGeometry(0.025, 0.025, 0.58, 8), toon(0xa9713a, gradientMap), { x: 0.5, y: 1.18, z: -0.08 });
  add(home, new THREE.BoxGeometry(0.38, 0.2, 0.03), toon(0xff7f9f, gradientMap), { x: 0.71, y: 1.38, z: -0.08 });
  beach.labels.home = new THREE.Vector3(beach.homePos.x - 0.15, 1.28, beach.homePos.z + 1.05);
  beach.zzzAnchor = new THREE.Vector3(beach.homePos.x + 0.35, 1.85, beach.homePos.z + 0.35);

  // food plate
  const food = new THREE.Group();
  food.position.copy(beach.foodPos);
  scene.add(food);
  add(food, new THREE.CylinderGeometry(0.5, 0.55, 0.06, 20), toon(0xfff8ef, gradientMap), { y: 0.04 });
  add(food, new THREE.CylinderGeometry(0.36, 0.36, 0.02, 18), toon(0xffe3ea, gradientMap), { y: 0.08 });
  const foodItems = new THREE.Group();
  food.add(foodItems);
  function fish(col, pos, yaw) {
    const g = new THREE.Group();
    g.position.copy(pos);
    g.rotation.y = yaw;
    foodItems.add(g);
    add(g, new THREE.SphereGeometry(0.12, 12, 10), toon(col, gradientMap), null, { x: 1.35, y: 0.7, z: 0.7 });
    add(g, new THREE.ConeGeometry(0.08, 0.14, 8), toon(col, gradientMap), { x: -0.18 }, null, { z: Math.PI / 2 });
    add(g, new THREE.SphereGeometry(0.018, 6, 6), noOutline(basic(0x2b1d27)), { x: 0.08, y: 0.03, z: 0.06 });
  }
  fish(0xff8a4c, new THREE.Vector3(-0.12, 0.16, 0.02), 0.3);
  fish(0x7ec8ea, new THREE.Vector3(0.14, 0.16, -0.04), -0.5);
  add(foodItems, new THREE.ConeGeometry(0.05, 0.22, 6), toon(0x5fbf6a, gradientMap), { x: 0.02, y: 0.2, z: 0.12 }, null, { z: 0.2 });
  add(foodItems, new THREE.SphereGeometry(0.05, 8, 8), toon(0xffb347, gradientMap), { x: -0.02, y: 0.12, z: -0.12 });
  beach.foodItems = foodItems;
  beach.labels.food = new THREE.Vector3(beach.foodPos.x, 0.08, beach.foodPos.z + 0.72);

  // pond
  const pond = new THREE.Group();
  pond.position.copy(beach.waterPos);
  scene.add(pond);
  add(pond, new THREE.CylinderGeometry(0.58, 0.62, 0.08, 20), toon(0xcdb98a, gradientMap), { y: 0.04 });
  const pondWater = add(pond, new THREE.CylinderGeometry(0.46, 0.46, 0.05, 20), toon(0x5cc4f5, gradientMap), { y: 0.09 });
  add(pond, new THREE.SphereGeometry(0.12, 10, 8), noOutline(basic(0xffffff, { transparent: true, opacity: 0.45 })), { x: -0.14, y: 0.12, z: 0.04 }, { x: 1.3, y: 0.25, z: 0.6 });
  const drop = add(pond, new THREE.SphereGeometry(0.07, 10, 8), toon(0x7ed4ff, gradientMap), { x: 0.28, y: 0.28, z: 0.08 }, { x: 0.7, y: 1.15, z: 0.7 });
  beach.pondWater = pondWater;
  beach.drop = drop;
  beach.labels.water = new THREE.Vector3(beach.waterPos.x, 0.08, beach.waterPos.z + 0.72);

  // sand mound
  const pile = new THREE.Group();
  pile.position.copy(beach.sandPos);
  scene.add(pile);
  const sandHi = toon(0xf7d48a, gradientMap);
  const sandMid = toon(0xf0c46a, gradientMap);
  [
    [0.62, 0.08, 1.4, 0.42, 1.2, sandMid],
    [0.42, 0.2, 1.2, 0.55, 1.05, sandHi],
    [0.26, 0.32, 1.05, 0.65, 0.95, sandMid],
    [0.14, 0.42, 1, 0.7, 1, sandHi],
  ].forEach((layer) => {
    add(pile, new THREE.SphereGeometry(layer[0], 14, 10), layer[5], { y: layer[1] }, { x: layer[2], y: layer[3], z: layer[4] });
  });
  beach.sandPile = pile;

  const castle = new THREE.Group();
  castle.position.copy(beach.sandPos).add(new THREE.Vector3(0, 0.12, 0));
  castle.visible = false;
  scene.add(castle);
  const castleMat = toon(0xf6cf80, gradientMap);
  add(castle, new THREE.BoxGeometry(0.3, 0.42, 0.28), castleMat, { y: 0.28 });
  add(castle, new THREE.BoxGeometry(0.14, 0.26, 0.16), castleMat, { x: -0.22, y: 0.34 });
  add(castle, new THREE.BoxGeometry(0.14, 0.26, 0.16), castleMat, { x: 0.22, y: 0.34 });
  add(castle, new THREE.ConeGeometry(0.08, 0.16, 4), toon(0xff6f8f, gradientMap), { y: 0.58 });
  beach.castle = castle;

  // palm
  const palm = new THREE.Group();
  palm.position.set(2.55, 0, -1.05);
  scene.add(palm);
  add(palm, new THREE.CylinderGeometry(0.09, 0.15, 2.3, 10), toon(0xa9713a, gradientMap), { y: 1.15 }, null, { z: 0.16, x: 0.08 });
  for (let i = 0; i < 4; i++) {
    add(palm, new THREE.TorusGeometry(0.12 - i * 0.008, 0.018, 6, 12), toon(0x8a5a2e, gradientMap), { x: 0.05, y: 0.38 + i * 0.42 }, null, { x: Math.PI / 2, z: 0.16 });
  }
  const leaf = toon(0x5cc46a, gradientMap);
  const leafDark = toon(0x3a9a48, gradientMap);
  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI * 2) / 6 + 0.15;
    const frond = new THREE.Group();
    frond.position.set(Math.cos(ang) * 0.08, 2.22, Math.sin(ang) * 0.08);
    frond.rotation.set(0.55 + (i % 2) * 0.18, ang, 0.08);
    palm.add(frond);
    for (let seg = 0; seg < 4; seg++) {
      const t = seg / 3;
      add(
        frond,
        new THREE.SphereGeometry(0.2, 10, 8),
        seg % 2 === 0 ? leaf : leafDark,
        { x: 0.28 + seg * 0.28, y: -t * t * 0.22 },
        { x: 1.22 - t * 0.18, y: 0.24, z: 0.46 }
      );
    }
  }
  for (let i = 0; i < 3; i++) {
    const ang = -0.5 + i * 0.5;
    const frond = new THREE.Group();
    frond.position.set(Math.sin(ang) * 0.06, 2.16, 0.1);
    frond.rotation.set(1.05, ang, 0.1);
    palm.add(frond);
    for (let seg = 0; seg < 3; seg++) {
      add(frond, new THREE.SphereGeometry(0.18, 10, 8), seg === 1 ? leafDark : leaf, { x: 0.26 + seg * 0.26, y: -seg * 0.05 }, { x: 1.18, y: 0.22, z: 0.42 });
    }
  }
  [[0.12, 2.08, 0.08], [-0.08, 2.02, -0.1], [0.02, 1.98, 0.16]].forEach((p) => {
    add(palm, new THREE.SphereGeometry(0.09, 8, 8), toon(0x7a4a22, gradientMap), { x: p[0], y: p[1], z: p[2] });
  });
  beach.palm = palm;

  beach.setCastle = (v) => {
    castle.visible = v;
    pile.visible = !v;
  };
  beach.setFoodReady = (v) => {
    foodItems.visible = v;
  };
  beach.setWaterReady = (v) => {
    pondWater.scale.y = v ? 1 : 0.35;
    pondWater.position.y = v ? 0.09 : 0.06;
    drop.visible = v;
  };
  beach.clearShells = () => {
    beach.shellNodes.forEach((n) => scene.remove(n));
    beach.shellNodes = [];
  };
  beach.spawnShells = (spots) => {
    beach.clearShells();
    spots.forEach((p, i) => {
      const g = new THREE.Group();
      g.position.copy(p);
      scene.add(g);
      add(g, new THREE.SphereGeometry(0.11, 10, 8), toon(i % 2 ? 0xffd1dc : 0xfff4d6, gradientMap), { y: 0.07 }, { y: 0.55 });
      beach.shellNodes.push(g);
    });
  };
  beach.hideShell = (idx) => {
    if (beach.shellNodes[idx]) beach.shellNodes[idx].visible = false;
  };

  let waveT = 0;
  beach.update = (dt) => {
    waveT += dt;
    waterMesh.position.y = -0.04 + Math.sin(waveT * 1.6) * 0.03;
    waveNodes.forEach((w, i) => {
      w.position.x = Math.sin(waveT * 0.9 + i) * 0.22;
      w.position.y = 0.05 + Math.sin(waveT * 2.2 + i * 1.2) * 0.03;
    });
    cloudNodes.forEach((c, i) => {
      c.position.x += Math.sin(waveT * 0.15 + i) * 0.0015;
    });
    sunDisc.rotation.y += dt * 0.15;
    palm.rotation.z = Math.sin(waveT * 0.7) * 0.02;
  };

  return beach;
}
