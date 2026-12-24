import * as THREE from "three";

const SPEED = 1.85;
const MODEL_SCALE = 1.22;
const FACE_CAMERA = 0.18;

function toon(color, extras = {}) {
  const mat = new THREE.MeshToonMaterial({ color, ...extras });
  return mat;
}

function basic(color, extras = {}) {
  return new THREE.MeshBasicMaterial({ color, ...extras });
}

function noOutline(mat) {
  mat.userData.outlineParameters = { visible: false };
  return mat;
}

function mesh(geo, mat, pos, scale, rot) {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.copy(pos);
  if (scale) m.scale.copy(scale);
  if (rot) m.rotation.set(rot.x || 0, rot.y || 0, rot.z || 0);
  return m;
}

function addSpiral(parent, mat, shellR) {
  const turns = 2.15;
  const segs = 68;
  const maxRad = shellR * 0.74;
  for (let i = 0; i < segs; i++) {
    const t = i / (segs - 1);
    const ang = t * Math.PI * 2 * turns + 0.55;
    const rad = THREE.MathUtils.lerp(maxRad, shellR * 0.05, Math.pow(t, 0.86));
    const x = Math.cos(ang) * rad;
    const y = Math.sin(ang) * rad * 0.96;
    const inside = x * x + y * y;
    if (inside >= shellR * shellR * 0.94) continue;
    const z = Math.sqrt(Math.max(0, shellR * shellR - inside));
    const r = THREE.MathUtils.lerp(0.05, 0.024, t);
    const bead = mesh(
      new THREE.SphereGeometry(r, 10, 8),
      mat,
      new THREE.Vector3(x, y, z + 0.018),
      new THREE.Vector3(1.2, 1.2, 0.62)
    );
    parent.add(bead);
  }
  parent.add(mesh(new THREE.SphereGeometry(0.05, 10, 8), mat, new THREE.Vector3(0.02, 0.02, shellR + 0.02)));
}

function buildClaw(scaleMul, big, silver, silverDark, gapMat) {
  const g = new THREE.Group();
  g.add(mesh(
    new THREE.CapsuleGeometry(0.06 * scaleMul, 0.2 * scaleMul, 4, 8),
    silver,
    new THREE.Vector3(0, 0.02, 0.12 * scaleMul),
    null,
    { x: Math.PI * 0.42 }
  ));
  g.add(mesh(
    new THREE.SphereGeometry(0.13 * scaleMul, 14, 12),
    silver,
    new THREE.Vector3(0, 0.04, 0.32 * scaleMul),
    new THREE.Vector3(1.18, 0.86, 1.08)
  ));
  g.add(mesh(
    new THREE.CapsuleGeometry(0.048 * scaleMul, 0.14 * scaleMul, 4, 8),
    silverDark,
    new THREE.Vector3(0.02, 0.1 * scaleMul, 0.48 * scaleMul),
    null,
    { x: Math.PI * 0.4, y: 0.18 }
  ));
  g.add(mesh(
    new THREE.CapsuleGeometry(0.042 * scaleMul, 0.12 * scaleMul, 4, 8),
    silver,
    new THREE.Vector3(-0.02, -0.04 * scaleMul, 0.46 * scaleMul),
    null,
    { x: Math.PI * 0.4, y: -0.16 }
  ));
  if (big) {
    g.add(mesh(
      new THREE.BoxGeometry(0.045 * scaleMul, 0.08 * scaleMul, 0.09 * scaleMul),
      gapMat,
      new THREE.Vector3(0, 0.03, 0.5 * scaleMul)
    ));
  }
  return g;
}

export function createCrab(gradientMap) {
  const root = new THREE.Group();
  const model = new THREE.Group();
  root.add(model);

  const silver = toon(0xb9c2cb, { gradientMap });
  const silverHi = toon(0xd7dee6, { gradientMap });
  const silverDark = toon(0x8a95a0, { gradientMap });
  const shellWhite = toon(0xf7f8fc, { gradientMap });
  const shellEdge = toon(0xc2c7d4, { gradientMap });
  const spiralMat = toon(0x6a7386, { gradientMap });
  const accent = toon(0xefc15a, { gradientMap });
  const blush = toon(0xff9bb8, { gradientMap });
  const white = toon(0xffffff, { gradientMap });
  const pupilMat = toon(0x2b2118, { gradientMap });
  const smileMat = toon(0x5b3a44, { gradientMap });
  const gapMat = toon(0xeef2f6, { gradientMap });
  const carryMat = toon(0xffd1dc, { gradientMap });
  const shineMat = noOutline(basic(0xffffff));

  const shadow = mesh(
    new THREE.SphereGeometry(0.62, 16, 10),
    noOutline(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18, depthWrite: false })),
    new THREE.Vector3(0, 0.03, 0.08),
    new THREE.Vector3(1.25, 0.08, 0.95)
  );
  model.add(shadow);

  const body = new THREE.Group();
  body.position.set(0, 0.4, 0.08);
  model.add(body);

  const shell = new THREE.Group();
  shell.position.set(0, 0.62, -0.38);
  body.add(shell);
  const shellR = 0.54;
  shell.add(mesh(
    new THREE.SphereGeometry(shellR, 28, 22),
    shellWhite,
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(1.04, 1.0, 1.08)
  ));
  shell.add(mesh(
    new THREE.TorusGeometry(0.28, 0.045, 8, 22),
    shellEdge,
    new THREE.Vector3(0, -0.12, 0.28),
    new THREE.Vector3(1, 1, 0.55),
    { x: Math.PI * 0.4 }
  ));
  addSpiral(shell, spiralMat, shellR);
  [[-0.28, 0.26, 0.4], [0.32, 0.08, 0.42], [0.08, 0.38, 0.36]].forEach((p) => {
    shell.add(mesh(
      new THREE.CapsuleGeometry(0.016, 0.07, 3, 6),
      accent,
      new THREE.Vector3(p[0], p[1], p[2]),
      null,
      { z: 0.9 }
    ));
  });
  shell.add(mesh(
    new THREE.SphereGeometry(0.1, 12, 10),
    noOutline(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.42, depthWrite: false })),
    new THREE.Vector3(-0.16, 0.24, 0.44),
    new THREE.Vector3(1.15, 0.72, 0.5)
  ));

  body.add(mesh(
    new THREE.SphereGeometry(0.34, 20, 16),
    silver,
    new THREE.Vector3(0, 0.04, 0.3),
    new THREE.Vector3(1.28, 1.06, 1.12)
  ));
  body.add(mesh(
    new THREE.SphereGeometry(0.22, 16, 12),
    silverHi,
    new THREE.Vector3(0, -0.04, 0.42),
    new THREE.Vector3(1.22, 0.82, 0.95)
  ));

  const head = new THREE.Group();
  head.position.set(0, 0.16, 0.52);
  body.add(head);

  const eyes = [];
  const lids = [];
  const pupils = [];
  [-1, 1].forEach((side) => {
    const stalk = new THREE.Group();
    stalk.position.set(side * 0.28, 0.2, 0.08);
    head.add(stalk);
    eyes.push(stalk);
    stalk.add(mesh(
      new THREE.CylinderGeometry(0.042, 0.052, 0.2, 10),
      silver,
      new THREE.Vector3(0, 0.08, 0)
    ));
    const eyeWhite = mesh(
      new THREE.SphereGeometry(0.175, 16, 14),
      white,
      new THREE.Vector3(side * 0.04, 0.3, 0.12),
      new THREE.Vector3(1.0, 1.0, 0.96)
    );
    stalk.add(eyeWhite);
    const pupil = mesh(
      new THREE.SphereGeometry(0.088, 12, 10),
      pupilMat,
      new THREE.Vector3(side * 0.04, 0.3, 0.32),
      new THREE.Vector3(0.95, 0.95, 0.55)
    );
    stalk.add(pupil);
    pupils.push(pupil);
    stalk.add(mesh(new THREE.SphereGeometry(0.036, 8, 8), shineMat, new THREE.Vector3(side * 0.04 + 0.05, 0.35, 0.35)));
    const lid = mesh(
      new THREE.SphereGeometry(0.2, 12, 10),
      silver,
      new THREE.Vector3(0, 0.27, 0.08),
      new THREE.Vector3(1.12, 0.16, 1.02)
    );
    lid.visible = false;
    stalk.add(lid);
    lids.push(lid);
  });

  [-1, 1].forEach((side) => {
    head.add(mesh(
      new THREE.SphereGeometry(0.085, 12, 10),
      blush,
      new THREE.Vector3(side * 0.26, -0.04, 0.22),
      new THREE.Vector3(1.22, 0.7, 0.48)
    ));
  });
  head.add(mesh(
    new THREE.TorusGeometry(0.09, 0.016, 8, 16, Math.PI),
    smileMat,
    new THREE.Vector3(0, -0.12, 0.3),
    new THREE.Vector3(1.25, 0.7, 1),
    { x: Math.PI * 0.15, z: Math.PI }
  ));

  const clawR = buildClaw(1.05, true, silver, silverDark, gapMat);
  clawR.position.set(0.52, -0.02, 0.44);
  body.add(clawR);
  const clawL = buildClaw(0.82, false, silver, silverDark, gapMat);
  clawL.position.set(-0.5, -0.02, 0.42);
  body.add(clawL);
  const clawRBase = clawR.position.clone();
  const clawLBase = clawL.position.clone();

  const legs = [];
  [-1, 1].forEach((side) => {
    for (let i = 0; i < 3; i++) {
      const leg = new THREE.Group();
      leg.position.set(side * (0.26 + i * 0.03), -0.18, 0.26 - i * 0.14);
      body.add(leg);
      leg.add(mesh(
        new THREE.CapsuleGeometry(0.034, 0.16, 3, 6),
        silverDark,
        new THREE.Vector3(side * 0.1, -0.1, 0),
        null,
        { z: side * 0.55, x: 0.3 }
      ));
      leg.add(mesh(
        new THREE.CapsuleGeometry(0.028, 0.14, 3, 6),
        silver,
        new THREE.Vector3(side * 0.18, -0.28, 0.02),
        null,
        { z: side * 0.28, x: -0.12 }
      ));
      leg.add(mesh(
        new THREE.SphereGeometry(0.04, 8, 8),
        silverDark,
        new THREE.Vector3(side * 0.22, -0.4, 0.04)
      ));
      legs.push(leg);
    }
  });

  const carryMesh = mesh(
    new THREE.SphereGeometry(0.11, 12, 10),
    carryMat,
    new THREE.Vector3(0.55, 0.28, 0.42),
    new THREE.Vector3(1.15, 0.7, 1)
  );
  carryMesh.visible = false;
  body.add(carryMesh);

  model.scale.setScalar(MODEL_SCALE);

  const crab = {
    group: root,
    state: "idle",
    actionLabel: "正在散步",
    sleeping: false,
    path: [],
    onArrive: null,
    animT: 0,
    rounds: 0,
    carrying: false,
    playKind: "",
    faceYaw: FACE_CAMERA,
    speed: SPEED,
  };

  function resetPose() {
    body.rotation.set(0, 0, 0);
    body.position.set(0, 0.4, 0.08);
    clawR.rotation.set(0, 0, 0);
    clawR.position.copy(clawRBase);
    clawL.rotation.set(0, 0, 0);
    clawL.position.copy(clawLBase);
    lids.forEach((lid) => { lid.visible = false; });
    pupils.forEach((p) => { p.visible = true; });
    eyes.forEach((e) => { e.scale.set(1, 1, 1); });
  }

  function animLegsIdle() {
    legs.forEach((leg, i) => {
      leg.rotation.x = Math.sin(crab.animT * 2 + i) * 0.07;
    });
  }

  function animIdle() {
    resetPose();
    body.position.y = 0.4 + Math.sin(crab.animT * 2.2) * 0.03;
    shell.rotation.z = Math.sin(crab.animT * 1.5) * 0.035;
    animLegsIdle();
    const blink = (crab.animT % 4.2) > 3.95;
    lids.forEach((lid) => { lid.visible = blink; });
    pupils.forEach((p) => { p.visible = !blink; });
  }

  function animWalk() {
    resetPose();
    body.position.y = 0.4 + Math.abs(Math.sin(crab.animT * 10)) * 0.05;
    body.rotation.z = Math.sin(crab.animT * 10) * 0.05;
    shell.rotation.x = Math.sin(crab.animT * 10) * 0.035;
    legs.forEach((leg, i) => {
      const phase = i % 2 === 0 ? 1 : -1;
      leg.rotation.x = Math.sin(crab.animT * 12) * 0.48 * phase;
    });
    clawR.rotation.x = Math.sin(crab.animT * 8) * 0.16;
    clawL.rotation.x = Math.sin(crab.animT * 8 + 1.2) * 0.13;
  }

  function animEat() {
    resetPose();
    body.position.y = 0.36;
    clawR.rotation.set(-0.6 + Math.sin(crab.animT * 10) * 0.3, 0, -0.16);
    clawR.position.set(0.3, 0.1, 0.54);
    clawL.rotation.set(-0.16, 0, 0.12);
    animLegsIdle();
  }

  function animDrink() {
    resetPose();
    body.rotation.x = 0.32;
    body.position.y = 0.32;
    body.position.z = 0.14;
    clawR.rotation.x = -0.32;
    animLegsIdle();
  }

  function animDig() {
    resetPose();
    body.position.y = 0.32 + Math.abs(Math.sin(crab.animT * 12)) * 0.04;
    body.rotation.x = 0.2;
    clawR.rotation.set(-0.85 + Math.sin(crab.animT * 14) * 0.4, 0, -0.24);
    clawR.position.set(0.38, -0.08, 0.5);
    clawL.rotation.set(-0.5 + Math.sin(crab.animT * 14 + 1) * 0.3, 0, 0.2);
    legs.forEach((leg, i) => {
      leg.rotation.x = Math.sin(crab.animT * 10 + i) * 0.2;
    });
  }

  crab.setCarrying = (v) => {
    crab.carrying = v;
    carryMesh.visible = v && !crab.sleeping;
  };

  crab.faceCamera = (immediate = false) => {
    crab.faceYaw = FACE_CAMERA;
    if (immediate) model.rotation.y = crab.faceYaw;
  };

  crab.goTo = (pt, cb, label) => {
    if (crab.sleeping) return;
    crab.path = [new THREE.Vector3(pt.x, root.position.y, pt.z)];
    crab.onArrive = cb || null;
    crab.state = "walking";
    if (label) crab.actionLabel = label;
    const dx = pt.x - root.position.x;
    const dz = pt.z - root.position.z;
    if (Math.abs(dx) + Math.abs(dz) > 0.01) crab.faceYaw = Math.atan2(dx, dz);
  };

  crab.setSleeping = (v) => {
    crab.sleeping = v;
    crab.path = [];
    crab.onArrive = null;
    if (v) {
      crab.state = "sleeping";
      crab.actionLabel = "在贝壳屋里休息";
      root.visible = false;
      crab.setCarrying(false);
    } else {
      crab.state = "idle";
      crab.actionLabel = "刚醒过来";
      root.visible = true;
      crab.faceCamera(true);
    }
  };

  crab.headWorld = (target = new THREE.Vector3()) => {
    if (crab.sleeping) return target;
    return root.localToWorld(target.set(0, 1.55, 0.2));
  };

  crab.update = (dt) => {
    crab.animT += dt;
    if (crab.sleeping) {
      root.visible = false;
      return;
    }
    root.visible = true;

    if (crab.state !== "walking" && crab.path.length === 0) {
      if (crab.state === "idle" || crab.state === "eating" || crab.state === "drinking" || crab.state === "task" || (crab.state === "playing" && crab.playKind !== "spin")) {
        crab.faceYaw = THREE.MathUtils.lerp(crab.faceYaw, FACE_CAMERA, Math.min(1, dt * 2.4));
      }
    }
    model.rotation.y = THREE.MathUtils.lerp(model.rotation.y, crab.faceYaw, Math.min(1, dt * 8));

    if (crab.state === "walking" && crab.path.length) {
      const target = crab.path[0];
      const dir = target.clone().sub(root.position);
      dir.y = 0;
      const dist = dir.length();
      if (dist < 0.08) {
        root.position.x = target.x;
        root.position.z = target.z;
        crab.path.shift();
        if (!crab.path.length) {
          crab.state = "idle";
          crab.faceYaw = FACE_CAMERA;
          const cb = crab.onArrive;
          crab.onArrive = null;
          if (cb) cb();
        }
      } else {
        const n = dir.normalize();
        crab.faceYaw = Math.atan2(n.x, n.z);
        root.position.addScaledVector(n, Math.min(crab.speed * dt, dist));
        animWalk();
      }
      return;
    }

    if (crab.state === "eating") animEat();
    else if (crab.state === "drinking") animDrink();
    else if (crab.state === "playing") {
      if (crab.playKind === "spin") {
        resetPose();
        body.rotation.y = crab.animT * 3.8;
        body.position.y = 0.4 + Math.abs(Math.sin(crab.animT * 10)) * 0.08;
        animLegsIdle();
      } else if (crab.playKind === "sand") animDig();
      else animWalk();
    } else if (crab.state === "task") {
      if ((crab.actionLabel || "").startsWith("堆沙堡") || (crab.actionLabel || "").startsWith("在整理") || (crab.actionLabel || "").startsWith("在捡")) animDig();
      else animIdle();
    } else if (crab.state === "hopping") {
      resetPose();
      const hop = Math.abs(Math.sin(crab.animT * 8));
      body.position.y = 0.4 + hop * 0.16;
      animLegsIdle();
    } else animIdle();
  };

  crab.faceCamera(true);
  return crab;
}
