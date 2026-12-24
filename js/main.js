import * as THREE from "three";
import { OutlineEffect } from "three/addons/effects/OutlineEffect.js";
import { createBeach } from "./beach.js";
import { createCrab } from "./crab.js";
import { reply, spontaneous } from "./dialogue.js";

const $ = (s) => document.querySelector(s);
const stage = $("#stage");
const canvas = $("#view");
const bubble = $("#bubble");
const toastEl = $("#toast");
const moodTag = $("#moodTag");
const logEl = $("#log");
const fxLayer = $("#fxLayer");
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const SAVE_KEY = "hermit_crab_beike_3d_v1";
const st = { full: 78, water: 74, energy: 82, mood: 80 };
let doneTasks = 0;
try {
  const saved = JSON.parse(localStorage.getItem(SAVE_KEY) || "null");
  if (saved && saved.st) {
    Object.assign(st, saved.st);
    doneTasks = saved.doneTasks || 0;
    const mins = Math.min(60, (Date.now() - (saved.t || Date.now())) / 60000);
    st.full -= mins * 1.2;
    st.water -= mins * 1.4;
    st.energy = Math.min(100, st.energy + mins * 2);
  }
} catch (e) {}
for (const k in st) st[k] = clamp(st[k], 5, 100);

function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ st, doneTasks, t: Date.now() })); } catch (e) {}
}

function renderStats() {
  const set = (id, b, v) => { $("#" + id).textContent = Math.round(v); $("#" + b).style.width = Math.round(v) + "%"; };
  set("vFull", "bFull", st.full);
  set("vWater", "bWater", st.water);
  set("vEnergy", "bEnergy", st.energy);
  set("vMood", "bMood", st.mood);
}

function makeGradient() {
  const colors = new Uint8Array([90, 150, 210, 255]);
  const tex = new THREE.DataTexture(colors, colors.length, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
const effect = new OutlineEffect(renderer, {
  defaultThickness: 0.0032,
  defaultColor: [0.357, 0.227, 0.267],
  defaultAlpha: 0.92,
});

const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-4, 4, 2.5, -2.5, 0.1, 40);
const gradientMap = makeGradient();
const beach = createBeach(scene, gradientMap);
const crab = createCrab(gradientMap);
scene.add(crab.group);
crab.group.position.copy(beach.centerPos);

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hitPoint = new THREE.Vector3();
const proj = new THREE.Vector3();

let portrait = false;
let camLocked = false;
let camFollow = new THREE.Vector3();
let bubbleTimer = 0;
let toastTimer = 0;
let nextBubble = rnd(5, 9);
let decideCooldown = 1.2;
let pendingOwner = null;
let foodReady = true;
let waterReady = true;
let task = null;
let shells = [];
let actionTimer = 0;
let afterAction = null;
let fxTick = 0;
let playBubbles = [];

function setLabel(t) {
  crab.actionLabel = t;
  moodTag.textContent = t;
}

function resize() {
  const r = stage.getBoundingClientRect();
  const w = Math.max(1, Math.floor(r.width));
  const h = Math.max(1, Math.floor(r.height));
  portrait = w < 640 || h > w * 1.15;
  renderer.setSize(w, h, false);
  const aspect = w / h;
  let viewW;
  let viewH;
  if (portrait) {
    viewH = 4.55;
    viewW = Math.max(5.35, viewH * aspect);
    viewH = viewW / aspect;
    if (viewH > 5.15) {
      viewH = 5.15;
      viewW = viewH * aspect;
    }
  } else {
    viewH = 4.05;
    viewW = viewH * aspect;
  }
  camera.left = -viewW / 2;
  camera.right = viewW / 2;
  camera.top = viewH / 2;
  camera.bottom = -viewH / 2;
  camera.updateProjectionMatrix();
  if (portrait) camera.position.set(0.0, 2.55, 6.35);
  else camera.position.set(0.05, 2.55, 6.25);
  camera.lookAt(0.02, portrait ? 1.05 : 1.22, 0.28);
}

function clampPt(p) {
  return new THREE.Vector3(
    clamp(p.x, beach.walkMin.x, beach.walkMax.x),
    0,
    clamp(p.z, beach.walkMin.z, beach.walkMax.z)
  );
}

function pushOut(p, center, radius) {
  const dx = p.x - center.x;
  const dz = p.z - center.z;
  const d = Math.hypot(dx, dz);
  if (d >= radius) return p;
  const k = radius / Math.max(d, 0.001);
  p.x = center.x + dx * k;
  p.z = center.z + dz * k;
  return clampPt(p);
}

function openSpot(p) {
  const q = clampPt(p);
  pushOut(q, beach.homePos, 1.22);
  pushOut(q, beach.foodPos, 0.7);
  pushOut(q, beach.waterPos, 0.72);
  pushOut(q, beach.sandPos, 0.78);
  return q;
}

function wanderTarget() {
  for (let i = 0; i < 8; i++) {
    const p = openSpot(new THREE.Vector3(
      rnd(beach.walkMin.x + 0.35, beach.walkMax.x - 0.35),
      0,
      rnd(beach.walkMin.z + 0.25, beach.walkMax.z - 0.2)
    ));
    if (p.distanceTo(beach.homePos) > 1.3 && p.distanceTo(beach.foodPos) > 0.75) return p;
  }
  return beach.centerPos.clone();
}

function projectToStage(world) {
  proj.copy(world).project(camera);
  const r = stage.getBoundingClientRect();
  return {
    x: (proj.x * 0.5 + 0.5) * r.width,
    y: (-proj.y * 0.5 + 0.5) * r.height,
    visible: proj.z < 1,
  };
}

function placeOverlay(el, world, dy = 0) {
  if (!el) return;
  const p = projectToStage(world);
  const r = stage.getBoundingClientRect();
  const hw = (el.offsetWidth || 48) / 2;
  const x = clamp(p.x, hw + 6, r.width - hw - 6);
  const y = clamp(p.y + dy, 12, r.height - 10);
  el.style.left = x + "px";
  el.style.top = y + "px";
  el.style.opacity = p.visible ? "" : "0";
}

function say(text, dur = 3.6) {
  bubble.textContent = text;
  bubble.classList.add("show");
  bubbleTimer = dur;
  positionBubble();
}
function hideBubble() {
  bubble.classList.remove("show");
  bubbleTimer = 0;
}
function positionBubble() {
  if (!bubble.classList.contains("show")) return;
  const r = stage.getBoundingClientRect();
  const anchor = crab.sleeping
    ? beach.zzzAnchor.clone().add(new THREE.Vector3(0, 0.15, 0))
    : crab.group.position.clone().add(new THREE.Vector3(0, 2.28, 0.15));
  const p = projectToStage(anchor);
  const bw = bubble.offsetWidth;
  const bh = bubble.offsetHeight;
  const cx = clamp(p.x, bw / 2 + 6, r.width - bw / 2 - 6);
  const topY = p.y - 8;
  if (topY - bh >= 4) {
    bubble.classList.remove("below");
    bubble.style.left = cx + "px";
    bubble.style.top = topY + "px";
  } else {
    const feet = projectToStage(crab.sleeping
      ? beach.homePos.clone().add(new THREE.Vector3(0.2, 0.2, 0.9))
      : crab.group.position.clone().add(new THREE.Vector3(0, 0.05, 0.55)));
    bubble.classList.add("below");
    bubble.style.left = cx + "px";
    bubble.style.top = clamp(feet.y + bh + 10, bh + 8, r.height - 8) + "px";
  }
}
function toast(t, dur = 2.6) {
  toastEl.textContent = t;
  toastEl.classList.add("show");
  toastTimer = dur;
}

function addLog(who, text) {
  const d = document.createElement("div");
  d.className = "msg " + (who === "me" ? "me" : "pet");
  const whoEl = document.createElement("span");
  whoEl.className = "who";
  whoEl.textContent = who === "me" ? "主人" : "贝壳";
  d.appendChild(whoEl);
  d.appendChild(document.createTextNode(text));
  logEl.appendChild(d);
  while (logEl.children.length > 40) logEl.firstChild.remove();
  logEl.scrollTop = logEl.scrollHeight;
}

function spawnFx(cls, world, extra) {
  const p = projectToStage(world);
  const el = document.createElement("div");
  el.className = "fx " + cls;
  el.style.left = p.x + "px";
  el.style.top = p.y + "px";
  if (extra) Object.assign(el.style, extra);
  fxLayer.appendChild(el);
  setTimeout(() => el.remove(), 4200);
  return el;
}
function fxHeart() {
  spawnFx("heart", crab.group.position.clone().add(new THREE.Vector3(rnd(-0.3, 0.3), 1.5, 0))).textContent = "💗";
}
function fxCrumb() {
  spawnFx("crumb", crab.group.position.clone().add(new THREE.Vector3(0.25, 0.45, 0.3)));
}
function fxDrop() {
  spawnFx("drop", crab.group.position.clone().add(new THREE.Vector3(0.2, 0.35, 0.3)));
}
function fxSand() {
  const el = spawnFx("sand", crab.group.position.clone().add(new THREE.Vector3(rnd(-0.3, 0.3), 0.1, 0.2)));
  el.style.setProperty("--dx", rnd(-24, 24) + "px");
}
function fxStar() {
  spawnFx("star", crab.group.position.clone().add(new THREE.Vector3(rnd(-0.4, 0.4), 1.4, 0)));
}

function shellSpots() {
  const a = beach.shellsPos;
  return [
    new THREE.Vector3(a.x - 0.55, 0, a.z + 0.1),
    new THREE.Vector3(a.x + 0.1, 0, a.z - 0.18),
    new THREE.Vector3(a.x + 0.65, 0, a.z + 0.12),
  ];
}

function taskLabel() {
  const tEl = $("#taskText");
  const cEl = $("#taskCount");
  if (!task) tEl.textContent = "暂时没有任务";
  else if (task.type === "shells") tEl.textContent = "捡贝壳：把沙滩上的 3 个小贝壳送回家";
  else if (task.type === "sand") tEl.textContent = "整理沙子：把沙堆堆成小城堡";
  else tEl.textContent = "给主人带一句话";
  cEl.textContent = doneTasks ? "（已完成 " + doneTasks + " 个）" : "";
}

function interruptToDecide() {
  if (crab.sleeping) return;
  if (crab.state === "eating" || crab.state === "drinking") return;
  crab.path = [];
  crab.onArrive = null;
  actionTimer = 0;
  afterAction = null;
  decideCooldown = 0.2;
  crab.state = "idle";
}

function goTo(pt, onArrive, label) {
  crab.goTo(clampPt(pt), onArrive, label);
  if (label) setLabel(label);
}

function assignTask(type, byOwner) {
  if (task) {
    if (byOwner) toast("贝壳手上还有任务没做完哦");
    return false;
  }
  type = type || pick(["shells", "sand", "message"]);
  task = { type, got: 0, stage: 0 };
  beach.setCastle(false);
  if (type === "shells") {
    shells = shellSpots().map((p) => ({ pos: p, taken: false }));
    beach.spawnShells(shells.map((s) => s.pos));
  }
  taskLabel();
  if (byOwner) {
    addLog("me", type === "shells" ? "贝壳，帮我把沙滩上的贝壳捡回家吧！" : type === "sand" ? "贝壳，帮忙把沙子整理一下，堆个小城堡吧！" : "贝壳，去沙滩上找一句好听的话带给我吧！");
  }
  const t = type === "shells" ? "收到！我去把贝壳一个个捡回家～" : type === "sand" ? "好嘞，看我把沙子堆成漂亮的城堡！" : "嗯嗯，我去沙滩上找一句好听的话！";
  say(t, 3.5);
  addLog("crab", t);
  if (crab.sleeping) wakeUp("有任务啦！");
  interruptToDecide();
  return true;
}

function finishTask() {
  if (!task) return;
  const type = task.type;
  task = null;
  doneTasks++;
  taskLabel();
  save();
  st.mood = clamp(st.mood + 12, 0, 100);
  st.energy = clamp(st.energy - 6, 0, 100);
  for (let i = 0; i < 3; i++) setTimeout(fxStar, i * 180);
  let t;
  if (type === "shells") {
    t = "三个贝壳都捡回家啦！任务完成～✨";
    shells = [];
    beach.clearShells();
    crab.setCarrying(false);
  } else if (type === "sand") t = "沙堡堆好啦！任务完成，漂不漂亮？✨";
  else t = pick(["带给你一句话：今天也要开开心心的！💌", "主人，海风说它很喜欢你哦～💌", "我想说：有你陪着，沙滩都变得更暖了！💌"]);
  say(t, 4.5);
  addLog("crab", t);
  toast("✅ 任务完成！");
  crab.rounds++;
  crab.state = "idle";
  decideCooldown = 1.2;
}

function goEat(msg) {
  if (!foodReady) {
    say("食物盘空了，主人帮我添点吃的吧～", 3);
    decideCooldown = 1.5;
    return;
  }
  if (msg) say(msg, 3);
  goTo(beach.foodPos.clone().add(new THREE.Vector3(0.86, 0, 0.08)), () => {
    crab.state = "eating";
    actionTimer = 4.0;
    setLabel("正在吃东西");
    say(pick(["啊呜啊呜～真好吃！", "咔嚓咔嚓，好吃！"]), 3.5);
  }, "去觅食");
}

function goDrink(msg) {
  if (!waterReady) {
    say("水塘有点干了，主人倒一点水好不好？", 3);
    decideCooldown = 1.5;
    return;
  }
  if (msg) say(msg, 3);
  goTo(beach.waterPos.clone().add(new THREE.Vector3(-0.82, 0, 0.06)), () => {
    crab.state = "drinking";
    actionTimer = 3.4;
    setLabel("正在喝水");
    say(pick(["咕嘟咕嘟～", "好喝！凉凉的～"]), 3);
  }, "去喝水");
}

function goHome(msg) {
  if (msg) say(msg, 3.2);
  goTo(beach.homeDoor, () => enterHome(), "回家中");
}

function enterHome() {
  crab.setSleeping(true);
  setLabel("在贝壳屋里休息");
  $("#zzz").classList.add("show");
  actionTimer = rnd(9, 14);
  setTimeout(() => { if (crab.sleeping) say(pick(["呼…在自己的小窝里最安心了。", "Zzz…回到家啦。"]), 3.5); }, 700);
}

function wakeUp(msg) {
  if (!crab.sleeping) return;
  crab.setSleeping(false);
  crab.group.position.copy(beach.homeDoor);
  $("#zzz").classList.remove("show");
  st.energy = clamp(st.energy + 10, 0, 100);
  crab.state = "idle";
  actionTimer = 1;
  setLabel("睡醒啦");
  say(msg || pick(["睡醒啦！伸个懒腰～", "早上好呀主人！我又满血复活了！"]), 3.2);
}

function startPlay(byOwner) {
  const kind = pick(["dig", "spin", "bubbles"]);
  if (byOwner) say("好呀好呀，一起玩！", 2.6);
  if (kind === "dig") {
    goTo(beach.sandPos.clone().add(new THREE.Vector3(-0.15, 0, 0.62)), () => {
      crab.state = "playing";
      crab.playKind = "sand";
      actionTimer = 4.2;
      setLabel("在玩沙子");
      if (!byOwner) say(pick(["挖沙沙，挖呀挖～", "沙子软软的，好好玩！"]), 3);
    }, "去玩沙子");
  } else if (kind === "spin") {
    goTo(wanderTarget(), () => {
      crab.state = "playing";
      crab.playKind = "spin";
      actionTimer = 2.8;
      setLabel("在转圈圈");
      say(pick(["转圈圈～晕乎乎的！", "看我转圈！"]), 3);
    }, "找地方玩耍");
  } else {
    playBubbles.forEach((b) => b.el.remove());
    playBubbles = [];
    for (let i = 0; i < 3; i++) {
      const pos = wanderTarget();
      const el = spawnFx("playbub", pos.clone().add(new THREE.Vector3(0, 0.7, 0)));
      const size = rnd(18, 30);
      el.style.width = size + "px";
      el.style.height = size + "px";
      el.style.setProperty("--dx", rnd(-30, 30) + "px");
      el.style.setProperty("--t", rnd(4.5, 6) + "s");
      playBubbles.push({ el, pos });
    }
    crab.playKind = "bubbles";
    setLabel("在追泡泡");
    say(pick(["泡泡！我来追你～", "好多泡泡，看我的！"]), 3);
    chaseBubble();
  }
}

function chaseBubble() {
  playBubbles = playBubbles.filter((b) => b.el.isConnected);
  if (!playBubbles.length) {
    crab.state = "hopping";
    actionTimer = 1.1;
    afterAction = () => {
      st.mood = clamp(st.mood + 7, 0, 100);
      crab.rounds++;
      say("泡泡玩完啦，开心！", 2.6);
      crab.state = "idle";
      decideCooldown = 1.1;
    };
    return;
  }
  const b = playBubbles[0];
  goTo(b.pos, () => {
    b.el.remove();
    playBubbles.shift();
    crab.state = "hopping";
    actionTimer = 0.65;
    afterAction = chaseBubble;
  }, "在追泡泡");
}

function doTaskStep() {
  if (!task) { decideCooldown = 1; return; }
  if (task.type === "shells") {
    if (crab.carrying) {
      goTo(beach.homeDoor, () => {
        crab.setCarrying(false);
        task.got++;
        crab.state = "hopping";
        actionTimer = 0.85;
        say("第 " + task.got + " 个贝壳送回家啦！", 2.4);
        afterAction = () => {
          if (task && task.got >= 3) finishTask();
          else decideCooldown = 0.3;
        };
      }, "把贝壳送回家");
      return;
    }
    const left = shells.filter((s) => !s.taken);
    if (!left.length) {
      if (task.got >= 3) finishTask();
      return;
    }
    left.sort((a, b) => a.pos.distanceTo(crab.group.position) - b.pos.distanceTo(crab.group.position));
    const sh = left[0];
    goTo(sh.pos, () => {
      sh.taken = true;
      const idx = shells.indexOf(sh);
      beach.hideShell(idx);
      crab.setCarrying(true);
      crab.state = "task";
      actionTimer = 0.8;
      setLabel("在捡贝壳");
      say("捡到一个贝壳！", 2);
      afterAction = () => { decideCooldown = 0.25; };
    }, "去捡贝壳");
  } else if (task.type === "sand") {
    goTo(beach.sandPos.clone().add(new THREE.Vector3(-0.15, 0, 0.62)), () => {
      crab.state = "task";
      actionTimer = 4.4;
      setLabel("堆沙堡中");
      say("嘿咻嘿咻，堆沙堡～", 3);
      afterAction = () => {
        beach.setCastle(true);
        finishTask();
      };
    }, "去堆沙堡");
  } else if (task.stage === 1) {
    goTo(beach.centerPos, () => {
      crab.state = "hopping";
      actionTimer = 1.2;
      setLabel("给主人带话");
      afterAction = () => finishTask();
    }, "回来找主人");
  } else {
    goTo(wanderTarget(), () => {
      crab.state = "idle";
      actionTimer = 2.0;
      setLabel("在找一句话");
      say(pick(["嗯…说什么好呢？", "让我想想，要说一句最暖的话！"]), 2.4);
      task.stage = 1;
      afterAction = () => { decideCooldown = 0.3; };
    }, "去沙滩上找话");
  }
}

function decide() {
  if (crab.sleeping) return;
  if (pendingOwner) {
    const p = pendingOwner;
    pendingOwner = null;
    if (p.type === "home") { goHome("主人叫我回家，这就回去～"); return; }
    if (p.type === "come") {
      goTo(openSpot(p.pt || beach.centerPos), () => {
        crab.state = "hopping";
        actionTimer = 1.1;
        setLabel("来找主人啦");
        say(pick(["我来啦！", "主人叫我吗？", "到！有什么吩咐？"]), 3);
      }, "朝主人爬过去");
      return;
    }
    if (p.type === "feed") { goEat("好香！我来吃啦～"); return; }
    if (p.type === "water") { goDrink("有水喝，太好啦！"); return; }
    if (p.type === "play") { startPlay(true); return; }
    if (p.type === "task") { assignTask(null, false); return; }
  }
  if (st.energy < 22) { goHome("哈欠～好累呀，我回自己的贝壳屋睡一会儿。"); return; }
  if (st.full < 38 && foodReady) { goEat(pick(["肚子咕咕叫，去找点吃的！", "闻到香味了，开饭开饭～"])); return; }
  if (st.water < 38 && waterReady) { goDrink(pick(["口好渴，去水塘喝点水～", "咕嘟咕嘟，想喝水了。"])); return; }
  if (task) { doTaskStep(); return; }
  if (crab.rounds >= 3) { crab.rounds = 0; goHome("忙了一轮啦，回我的贝壳屋歇歇脚～"); return; }
  const r = Math.random();
  if (r < 0.42) {
    goTo(wanderTarget(), () => {
      crab.state = "idle";
      actionTimer = rnd(1.2, 2.6);
      setLabel("正在散步");
    }, "正在散步");
    if (Math.random() < 0.35) spontaneousBubble();
  } else if (r < 0.78) startPlay(false);
  else if (st.energy > 45) assignTask(null, false);
  else {
    goTo(wanderTarget(), () => {
      crab.state = "idle";
      actionTimer = rnd(1, 2);
      setLabel("正在散步");
    }, "正在散步");
  }
}

function spontaneousBubble() {
  if (bubbleTimer > 0.5) return;
  const t = spontaneous(st, crab.sleeping, !!task);
  say(t, 3.8);
  if (Math.random() < 0.5) addLog("crab", t);
}

function petCrab() {
  st.mood = clamp(st.mood + 8, 0, 100);
  fxHeart();
  fxHeart();
  if (crab.sleeping) { wakeUp("唔…主人摸我啦？"); return; }
  setLabel("被摸摸头");
  say(pick(["嘿嘿，好舒服～", "再摸摸嘛～", "主人的手暖暖的！"]), 2.8);
  if (!["eating", "drinking", "walking"].includes(crab.state)) {
    crab.state = "hopping";
    actionTimer = Math.max(actionTimer, 0.8);
  }
}

function sendChat(text) {
  text = (text || "").trim();
  if (!text) return;
  addLog("me", text);
  const res = reply(text, st, crab.sleeping, crab.actionLabel, !!task);
  if (res.wake) wakeUp();
  st.mood = clamp(st.mood + res.moodBoost, 0, 100);
  if (res.pending) {
    pendingOwner = res.pending;
    if (res.pending.type === "task") {
      pendingOwner = null;
      setTimeout(() => assignTask(null, false), 300);
    } else interruptToDecide();
  }
  setTimeout(() => { say(res.text, 4.2); addLog("crab", res.text); }, 500);
}

const chips = ["你好呀！", "你在干嘛？", "你饿了吗？", "陪我玩吧", "讲个笑话", "你叫什么名字？", "回家休息吧", "给你布置个任务"];
$("#chips").innerHTML = chips.map((c) => "<button type=\"button\">" + c + "</button>").join("");
$("#chips").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (b) sendChat(b.textContent);
});
$("#btnSend").addEventListener("click", () => {
  const i = $("#chatInput");
  sendChat(i.value);
  i.value = "";
});
$("#chatInput").addEventListener("keydown", (e) => {
  if (e.key === "Enter") { sendChat(e.target.value); e.target.value = ""; }
});

$("#btnFeed").addEventListener("click", () => {
  foodReady = true;
  beach.setFoodReady(true);
  toast("🍚 食物放好啦，贝壳闻到香味了");
  if (crab.sleeping) wakeUp("闻到香味啦！");
  pendingOwner = { type: "feed" };
  interruptToDecide();
});
$("#btnWater").addEventListener("click", () => {
  waterReady = true;
  beach.setWaterReady(true);
  toast("💧 水塘加满啦");
  if (crab.sleeping) wakeUp("有水喝啦！");
  pendingOwner = { type: "water" };
  interruptToDecide();
});
$("#btnTask").addEventListener("click", () => assignTask(null, true));
$("#btnPlay").addEventListener("click", () => {
  if (crab.sleeping) wakeUp();
  pendingOwner = { type: "play" };
  interruptToDecide();
});
$("#btnPet").addEventListener("click", petCrab);
$("#btnHome").addEventListener("click", () => {
  if (crab.sleeping) { say("我已经在家休息啦～", 3); return; }
  pendingOwner = { type: "home" };
  interruptToDecide();
  say("收到，这就回家！", 2.5);
});

stage.addEventListener("click", (e) => {
  if (e.target.closest(".playbub")) return;
  const r = stage.getBoundingClientRect();
  pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
  pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  if (!crab.sleeping) {
    const hits = raycaster.intersectObject(crab.group, true);
    if (hits.length) { petCrab(); return; }
    const crabScreen = projectToStage(crab.group.position.clone().add(new THREE.Vector3(0, 0.9, 0)));
    const dx = e.clientX - r.left - crabScreen.x;
    const dy = e.clientY - r.top - crabScreen.y;
    if (Math.hypot(dx, dy) < 54) { petCrab(); return; }
  }
  if (crab.sleeping) wakeUp("主人来找我啦？");
  if (raycaster.ray.intersectPlane(ground, hitPoint)) {
    pendingOwner = { type: "come", pt: openSpot(hitPoint) };
    interruptToDecide();
    say("来啦～", 1.5);
  }
});

const Music = (() => {
  const btn = $("#btnMusic");
  const audio = $("#bgm");
  let started = false;
  let userMuted = false;
  audio.volume = 0.38;
  audio.loop = true;
  function setBtn(on, blocked) {
    btn.classList.toggle("on", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.textContent = on ? "🎵 关闭音乐" : (blocked ? "🎵 点击开启音乐" : "🎵 开启音乐");
  }
  async function start() {
    try {
      await audio.play();
      started = true;
      setBtn(true, false);
    } catch (e) {
      started = false;
      setBtn(false, true);
    }
  }
  function stop() {
    audio.pause();
    started = false;
    setBtn(false, false);
  }
  btn.addEventListener("pointerdown", (e) => e.stopPropagation());
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (started && !audio.paused) { userMuted = true; stop(); }
    else { userMuted = false; start(); }
  });
  function unlock(e) {
    if (userMuted || started) return;
    if (e && e.target && e.target.closest && e.target.closest("#btnMusic")) return;
    start();
  }
  ["pointerdown", "keydown", "touchstart"].forEach((ev) => window.addEventListener(ev, unlock, { passive: true }));
  start();
  return { start, stop };
})();

let last = performance.now();
let statTick = 0;
let saveTick = 0;

function update(dt) {
  statTick += dt;
  if (statTick >= 1) {
    const s = statTick;
    statTick = 0;
    st.full = clamp(st.full - 0.42 * s, 0, 100);
    st.water = clamp(st.water - 0.50 * s, 0, 100);
    if (crab.sleeping) st.energy = clamp(st.energy + 3.2 * s, 0, 100);
    else st.energy = clamp(st.energy - (crab.state === "walking" ? 0.32 : 0.18) * s, 0, 100);
    const low = (st.full < 30 ? 1 : 0) + (st.water < 30 ? 1 : 0) + (st.energy < 20 ? 1 : 0);
    st.mood = clamp(st.mood + (low ? -0.5 * low : 0.08) * s, 0, 100);
    renderStats();
  }
  saveTick += dt;
  if (saveTick > 5) { saveTick = 0; save(); }

  if (bubbleTimer > 0) { bubbleTimer -= dt; if (bubbleTimer <= 0) hideBubble(); }
  if (toastTimer > 0) { toastTimer -= dt; if (toastTimer <= 0) toastEl.classList.remove("show"); }
  nextBubble -= dt;
  if (nextBubble <= 0) { nextBubble = rnd(8, 14); spontaneousBubble(); }

  if (crab.state !== "walking" && actionTimer > 0) {
    actionTimer -= dt;
    fxTick += dt;
    if (crab.state === "eating" && fxTick > 0.6) { fxTick = 0; fxCrumb(); }
    if (crab.state === "drinking" && fxTick > 0.6) { fxTick = 0; fxDrop(); }
    if ((crab.state === "playing" && crab.playKind === "sand") || crab.state === "task") {
      if (fxTick > 0.3) { fxTick = 0; fxSand(); }
    }
    if (actionTimer <= 0) {
      if (crab.sleeping) {
        if (st.energy > 85) { wakeUp(); decideCooldown = 0.5; }
        else actionTimer = 2;
      } else if (crab.state === "eating") {
        st.full = clamp(st.full + 35, 0, 100);
        st.mood = clamp(st.mood + 4, 0, 100);
        foodReady = false;
        beach.setFoodReady(false);
        crab.rounds++;
        say("吃饱啦，满足～", 2.6);
        crab.state = "idle";
        decideCooldown = 1.2;
        toast("吃饱啦");
      } else if (crab.state === "drinking") {
        st.water = clamp(st.water + 40, 0, 100);
        st.mood = clamp(st.mood + 3, 0, 100);
        waterReady = false;
        beach.setWaterReady(false);
        crab.rounds++;
        say("喝饱水啦！", 2.4);
        crab.state = "idle";
        decideCooldown = 1.2;
        toast("喝够水啦");
      } else if (crab.playKind === "sand" || crab.playKind === "spin") {
        st.mood = clamp(st.mood + 8, 0, 100);
        st.energy = clamp(st.energy - 4, 0, 100);
        crab.rounds++;
        say(crab.playKind === "sand" ? "沙子城堡的地基打好啦！" : "转晕了，嘿嘿～", 2.4);
        crab.playKind = "";
        crab.state = "idle";
        decideCooldown = 1.2;
      } else if (afterAction) {
        const f = afterAction;
        afterAction = null;
        crab.state = "idle";
        f();
      } else {
        crab.state = "idle";
        decideCooldown = Math.max(decideCooldown, 0.3);
      }
    }
  }

  if (!camLocked && !crab.sleeping && crab.state === "idle" && actionTimer <= 0 && !crab.path.length) {
    decideCooldown -= dt;
    if (decideCooldown <= 0) { decide(); decideCooldown = 0.8; }
  }
  crab.group.position.x = clamp(crab.group.position.x, beach.walkMin.x, beach.walkMax.x);
  crab.group.position.z = clamp(crab.group.position.z, beach.walkMin.z, beach.walkMax.z);
  if (!crab.sleeping && crab.actionLabel !== "回家中" && crab.actionLabel !== "把贝壳送回家") {
    pushOut(crab.group.position, beach.homePos, 1.18);
  }

  crab.update(dt);
  beach.update(dt);

  if (!camLocked) {
    camFollow.lerp(crab.sleeping ? beach.homePos : crab.group.position, 1 - Math.exp(-dt * 1.2));
    const base = portrait ? new THREE.Vector3(0.0, 2.55, 6.35) : new THREE.Vector3(0.05, 2.55, 6.25);
    camera.position.set(base.x + camFollow.x * 0.04, base.y, base.z + camFollow.z * 0.03);
    camera.lookAt(camFollow.x * 0.06, portrait ? 1.05 : 1.22, 0.28 + camFollow.z * 0.03);
  }

  placeOverlay($("#lblHome"), beach.labels.home);
  placeOverlay($("#lblFood"), beach.labels.food);
  placeOverlay($("#lblWater"), beach.labels.water);
  placeOverlay($("#zzz"), beach.zzzAnchor);
  positionBubble();
  moodTag.textContent = crab.actionLabel;
}

function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  try { update(dt); } catch (e) { console.error(e); }
  effect.render(scene, camera);
  requestAnimationFrame(loop);
}

resize();
renderStats();
taskLabel();
beach.setFoodReady(true);
beach.setWaterReady(true);
setLabel("正在散步");
crab.state = "idle";
actionTimer = 2.4;
setTimeout(() => {
  const t = "主人好～我是寄居蟹贝壳！我会自己在沙滩上玩哦。";
  say(t, 4);
  addLog("crab", t);
}, 800);

window.addEventListener("resize", resize);
if (window.ResizeObserver) new ResizeObserver(resize).observe(stage);
requestAnimationFrame(loop);

window.__pet = {
  crab,
  st,
  beach,
  camera,
  get task() { return task; },
  say,
  petCrab,
  assignTask,
    setCloseup(on) {
    camLocked = !!on;
    if (on) {
      crab.path = [];
      crab.onArrive = null;
      if (!crab.sleeping) crab.state = "idle";
      crab.faceCamera(true);
      camera.position.set(crab.group.position.x + 0.15, 1.25, crab.group.position.z + 2.55);
      camera.lookAt(crab.group.position.x, 0.95, crab.group.position.z);
      const aspect = stage.clientWidth / Math.max(1, stage.clientHeight);
      camera.top = 1.2;
      camera.bottom = -1.2;
      camera.left = -1.2 * aspect;
      camera.right = 1.2 * aspect;
      camera.updateProjectionMatrix();
    } else resize();
  },
};
