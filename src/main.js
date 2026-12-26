import * as THREE from 'three';
import { NetClient } from './net.js';

const lobby = document.getElementById('lobby');
const hud = document.getElementById('hud');
const controls = document.getElementById('controls');
const roomBadge = document.getElementById('room-badge');
const invEl = document.getElementById('inv');
const toastEl = document.getElementById('toast');
const lobbyMsg = document.getElementById('lobby-msg');

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.style.display = 'block';
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => {
    toastEl.style.display = 'none';
  }, 2200);
}

const params = new URLSearchParams(location.search);
if (params.get('room')) {
  document.getElementById('code-input').value = params.get('room').toUpperCase();
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.Fog(0x87ceeb, 35, 110);

const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.2, 160);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.BasicShadowMap;
document.body.appendChild(renderer.domElement);

const hemiLight = new THREE.HemisphereLight(0xffffff, 0x3a5a40, 0.75);
scene.add(hemiLight);

const sun = new THREE.DirectionalLight(0xfff1c1, 1.2);
sun.position.set(25, 35, 20);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.near = 5;
sun.shadow.camera.far = 90;
const d = 32;
sun.shadow.camera.left = -d;
sun.shadow.camera.right = d;
sun.shadow.camera.top = d;
sun.shadow.camera.bottom = -d;
scene.add(sun);

const mat = (c) => new THREE.MeshLambertMaterial({ color: c, flatShading: true });

const water = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), mat(0x1e88e5));
water.rotation.x = -Math.PI / 2;
water.position.y = -0.35;
scene.add(water);

const sand = new THREE.Mesh(new THREE.CylinderGeometry(36, 40, 0.6, 20), mat(0xe9c46a));
sand.position.y = -0.25;
sand.receiveShadow = true;
scene.add(sand);

const grass = new THREE.Mesh(new THREE.CylinderGeometry(28, 30, 0.5, 18), mat(0x52b788));
grass.position.y = 0;
grass.receiveShadow = true;
scene.add(grass);

const road = new THREE.Mesh(new THREE.BoxGeometry(5, 0.55, 42), mat(0x3a3f47));
road.position.set(8, 0.01, 0);
road.receiveShadow = true;
scene.add(road);

const resources = [];
function spawnResource(type, x, z) {
  const g = new THREE.Group();
  if (type === 'wood') {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 2.2, 6), mat(0x6c462f));
    trunk.position.y = 1.1;
    trunk.castShadow = true;
    const leaves = new THREE.Mesh(new THREE.ConeGeometry(1.4, 2.6, 6), mat(0x2d6a4f));
    leaves.position.y = 2.8;
    leaves.castShadow = true;
    g.add(trunk, leaves);
  } else if (type === 'stone') {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.9, 0), mat(0x8d99ae));
    rock.position.y = 0.55;
    rock.castShadow = true;
    g.add(rock);
  } else {
    const bush = new THREE.Mesh(new THREE.SphereGeometry(0.65, 6, 5), mat(0x40916c));
    bush.position.y = 0.5;
    const berry = new THREE.Mesh(new THREE.SphereGeometry(0.22, 5, 4), mat(0xe63946));
    berry.position.set(0.35, 0.75, 0.25);
    g.add(bush, berry);
  }
  g.position.set(x, 0.25, z);
  scene.add(g);
  resources.push({ type, mesh: g, active: true });
}

for (let i = 0; i < 8; i++) {
  const a = (i / 8) * Math.PI * 2;
  spawnResource('wood', Math.cos(a) * 18, Math.sin(a) * 18);
}
spawnResource('stone', -8, -10);
spawnResource('stone', -12, 4);
spawnResource('stone', 18, -6);
spawnResource('berries', -3, 10);
spawnResource('berries', 1, -12);
spawnResource('berries', 16, 10);

function setResourceDepleted(index, depleted) {
  const r = resources[index];
  if (!r) return;
  r.active = !depleted;
  r.mesh.visible = !depleted;
}

function makeNameSprite(name) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(0,0,0,0.62)';
  ctx.beginPath();
  ctx.roundRect(16, 8, 224, 48, 16);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name || 'Spieler', 128, 34);

  const tex = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  sprite.scale.set(2.2, 0.55, 1);
  sprite.position.y = 2.45;
  return sprite;
}

function createAvatar(color = 0xffd166, name = null) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.0, 0.45), mat(color));
  body.position.y = 1.0;
  body.castShadow = true;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), mat(0xf4a261));
  head.position.y = 1.75;
  head.castShadow = true;
  g.add(body, head);

  if (name) {
    const label = makeNameSprite(name);
    g.add(label);
    g.userData.label = label;
    g.userData.labelName = name;
  }
  return g;
}

const playerMesh = createAvatar(0xffd166);
playerMesh.position.set(0, 0.25, 0);
scene.add(playerMesh);

const buggyGroup = new THREE.Group();
const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.65, 3.4), mat(0xe63946));
chassis.position.y = 0.55;
chassis.castShadow = true;
const cab = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.55, 1.4), mat(0x264653));
cab.position.set(0, 1.1, -0.2);
cab.castShadow = true;
buggyGroup.add(chassis, cab);

const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.35, 10);
wheelGeo.rotateZ(Math.PI / 2);
[[-1.05, 0.42, 1.1], [1.05, 0.42, 1.1], [-1.05, 0.42, -1.1], [1.05, 0.42, -1.1]].forEach(([x, y, z]) => {
  const w = new THREE.Mesh(wheelGeo, mat(0x1d1f21));
  w.position.set(x, y, z);
  buggyGroup.add(w);
});
buggyGroup.position.set(8, 0.25, 4);
scene.add(buggyGroup);

const petGroup = new THREE.Group();
const petBody = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.65, 1.25), mat(0x9b5de5));
petBody.position.y = 0.55;
petBody.castShadow = true;
const petHead = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, 0.6), mat(0xf15bb5));
petHead.position.set(0, 0.9, 0.7);
petGroup.add(petBody, petHead);
petGroup.position.set(-6, 0.25, 6);
scene.add(petGroup);

const state = {
  joined: false,
  name: 'Spieler',
  inCar: false,
  velY: 0,
  onGround: true,
  inv: { wood: 0, stone: 0, berries: 0 },
  buggy: { x: 8, y: 0.25, z: 4, ry: 0, driverId: null },
  buggyTarget: { x: 8, y: 0.25, z: 4, ry: 0 },
  pet: { x: -6, y: 0.25, z: 6, ry: 0, ownerId: null },
  petTarget: { x: -6, y: 0.25, z: 6, ry: 0 },
  camYaw: 0,
  camPitch: 0.35,
  joyX: 0,
  joyY: 0
};

const remotePlayers = new Map();

function normalizeAngleDiff(target, current) {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function lerpGroupTo(group, target, alpha) {
  group.position.x = THREE.MathUtils.lerp(group.position.x, target.x, alpha);
  group.position.y = THREE.MathUtils.lerp(group.position.y, target.y, alpha);
  group.position.z = THREE.MathUtils.lerp(group.position.z, target.z, alpha);
  group.rotation.y += normalizeAngleDiff(target.ry, group.rotation.y) * alpha;
}

const net = new NetClient({
  onJoined(data) {
    state.joined = true;
    lobby.style.display = 'none';
    hud.style.display = 'flex';
    controls.style.display = 'block';
    roomBadge.textContent = `Raum: ${data.roomCode} (Kopieren)`;

    if (data.buggy) {
      state.buggy = data.buggy;
      state.buggyTarget = { x: data.buggy.x, y: data.buggy.y, z: data.buggy.z, ry: data.buggy.ry };
      buggyGroup.position.set(data.buggy.x, data.buggy.y, data.buggy.z);
      buggyGroup.rotation.y = data.buggy.ry;
    }
    if (data.pet) {
      state.pet = data.pet;
      state.petTarget = { x: data.pet.x, y: data.pet.y, z: data.pet.z, ry: data.pet.ry };
      petGroup.position.set(data.pet.x, data.pet.y, data.pet.z);
      petGroup.rotation.y = data.pet.ry;
    }
    if (Array.isArray(data.depleted)) {
      data.depleted.forEach((idx) => setResourceDepleted(idx, true));
    }
    (data.players || []).forEach(([id, pState]) => {
      if (id !== net.playerId) upsertRemotePlayer(id, pState, true);
    });
    showToast(`Raum ${data.roomCode} beigetreten!`);
  },
  onError(msg) {
    lobbyMsg.textContent = msg;
  },
  onPlayerUpdate(id, pState) {
    upsertRemotePlayer(id, pState, false);
  },
  onPlayerLeft(id) {
    const entry = remotePlayers.get(id);
    if (entry) {
      scene.remove(entry.mesh);
      remotePlayers.delete(id);
    }
  },
  onBuggyUpdate(b) {
    state.buggy = b;
    state.buggyTarget = { x: b.x, y: b.y, z: b.z, ry: b.ry };
  },
  onPetUpdate(p) {
    state.pet = p;
    state.petTarget = { x: p.x, y: p.y, z: p.z, ry: p.ry };
  },
  onResourceDepleted(index) {
    setResourceDepleted(index, true);
  },
  onResourceRespawn(index) {
    setResourceDepleted(index, false);
    showToast('Ressource nachgewachsen!');
  }
});

function upsertRemotePlayer(id, pState, snap = false) {
  let entry = remotePlayers.get(id);
  const name = pState.name || 'Spieler';

  if (!entry) {
    const mesh = createAvatar(0x06d6a0, name);
    mesh.position.set(pState.x, pState.y, pState.z);
    mesh.rotation.y = pState.ry;
    scene.add(mesh);
    entry = { mesh, target: { x: pState.x, y: pState.y, z: pState.z, ry: pState.ry } };
    remotePlayers.set(id, entry);
  } else if (entry.mesh.userData.labelName !== name) {
    if (entry.mesh.userData.label) entry.mesh.remove(entry.mesh.userData.label);
    const label = makeNameSprite(name);
    entry.mesh.add(label);
    entry.mesh.userData.label = label;
    entry.mesh.userData.labelName = name;
  }

  entry.mesh.visible = !pState.inCar;
  entry.target = { x: pState.x, y: pState.y, z: pState.z, ry: pState.ry };

  if (snap) {
    entry.mesh.position.set(pState.x, pState.y, pState.z);
    entry.mesh.rotation.y = pState.ry;
  }
}

document.getElementById('btn-create').onclick = () => {
  state.name = document.getElementById('name-input').value.trim() || 'Host';
  net.connect(() => net.send({ type: 'create' }));
};
document.getElementById('btn-join').onclick = () => {
  state.name = document.getElementById('name-input').value.trim() || 'Gast';
  const roomCode = document.getElementById('code-input').value.trim();
  if (!roomCode) {
    lobbyMsg.textContent = 'Bitte 4-stelligen Code eingeben!';
    return;
  }
  net.connect(() => net.send({ type: 'join', roomCode }));
};
roomBadge.onclick = () => {
  const url = `${location.origin}${location.pathname}?room=${net.roomCode}`;
  navigator.clipboard?.writeText(url);
  showToast('Einladungslink kopiert!');
};

const joyBase = document.getElementById('joy-base');
const joyKnob = document.getElementById('joy-knob');
let joyTouchId = null;
let camTouchId = null;
let lastCamX = 0;
let lastCamY = 0;

joyBase.addEventListener('touchstart', (e) => {
  e.preventDefault();
  joyTouchId = e.changedTouches[0].identifier;
  updateJoy(e.changedTouches[0]);
}, { passive: false });

window.addEventListener('touchmove', (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === joyTouchId) {
      updateJoy(t);
    } else if (t.identifier === camTouchId) {
      const dx = t.clientX - lastCamX;
      const dy = t.clientY - lastCamY;
      state.camYaw -= dx * 0.007;
      state.camPitch = Math.max(0.12, Math.min(1.1, state.camPitch + dy * 0.005));
      lastCamX = t.clientX;
      lastCamY = t.clientY;
    }
  }
}, { passive: false });

window.addEventListener('touchend', (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === joyTouchId) {
      joyTouchId = null;
      state.joyX = 0;
      state.joyY = 0;
      joyKnob.style.transform = 'translate(0px, 0px)';
    }
    if (t.identifier === camTouchId) camTouchId = null;
  }
});

function updateJoy(touch) {
  const r = joyBase.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const max = 40;
  let dx = touch.clientX - cx;
  let dy = touch.clientY - cy;
  const dist = Math.hypot(dx, dy);
  if (dist > max) {
    dx = (dx / dist) * max;
    dy = (dy / dist) * max;
  }
  state.joyX = dx / max;
  state.joyY = dy / max;
  joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
}

renderer.domElement.addEventListener('touchstart', (e) => {
  const t = e.changedTouches[0];
  if (t.clientX > window.innerWidth * 0.4) {
    camTouchId = t.identifier;
    lastCamX = t.clientX;
    lastCamY = t.clientY;
  }
});

document.getElementById('btn-jump').addEventListener('touchstart', (e) => {
  e.preventDefault();
  if (!state.inCar && state.onGround) {
    state.velY = 8.5;
    state.onGround = false;
  }
});

document.getElementById('btn-interact').addEventListener('touchstart', (e) => {
  e.preventDefault();
  const px = playerMesh.position.x;
  const pz = playerMesh.position.z;

  if (state.inCar) {
    state.inCar = false;
    state.buggy.driverId = null;
    playerMesh.visible = true;
    playerMesh.position.set(buggyGroup.position.x - 2, 0.25, buggyGroup.position.z);
    net.send({ type: 'buggy', buggy: state.buggy });
    showToast('Ausgestiegen');
    return;
  }

  if (Math.hypot(px - buggyGroup.position.x, pz - buggyGroup.position.z) < 3.6 && !state.buggy.driverId) {
    state.inCar = true;
    state.buggy.driverId = net.playerId;
    playerMesh.visible = false;
    net.send({ type: 'buggy', buggy: state.buggy });
    showToast('Buggy übernommen!');
    return;
  }

  if (Math.hypot(px - petGroup.position.x, pz - petGroup.position.z) < 3.2 && state.pet.ownerId !== net.playerId) {
    state.pet.ownerId = net.playerId;
    net.send({ type: 'pet', pet: state.pet });
    showToast('Dino gezähmt! Er folgt dir.');
    return;
  }

  for (let i = 0; i < resources.length; i++) {
    const r = resources[i];
    if (!r.active) continue;
    if (Math.hypot(px - r.mesh.position.x, pz - r.mesh.position.z) < 2.8) {
      setResourceDepleted(i, true);
      state.inv[r.type] += 1;
      invEl.textContent = `Holz: ${state.inv.wood} | Stein: ${state.inv.stone} | Beeren: ${state.inv.berries}`;
      net.send({ type: 'harvest', index: i });
      showToast(`+1 ${r.type.toUpperCase()} (Respawn in 25s)`);
      return;
    }
  }
  showToast('Nichts in Reichweite');
});

const clock = new THREE.Clock();
let syncTimer = 0;
let dayTime = 0.2;

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const lerpAlpha = 1 - Math.exp(-12 * dt);

  dayTime += dt * 0.02;
  const sunH = Math.sin(dayTime);
  sun.position.set(Math.cos(dayTime) * 35, Math.max(sunH * 40, -10), 20);
  sun.intensity = Math.max(0.25, sunH * 1.2 + 0.3);
  const skyColor = new THREE.Color().setHSL(0.58, 0.55, THREE.MathUtils.clamp(0.18 + sunH * 0.45, 0.08, 0.65));
  scene.background = skyColor;
  scene.fog.color = skyColor;

  if (state.joined) {
    if (state.inCar) {
      const speed = -state.joyY * 14;
      state.buggy.ry -= state.joyX * 2.2 * dt * (Math.abs(speed) > 0.5 ? Math.sign(speed) : 0);
      state.buggy.x += Math.sin(state.buggy.ry) * speed * dt;
      state.buggy.z += Math.cos(state.buggy.ry) * speed * dt;

      const distLimit = Math.hypot(state.buggy.x, state.buggy.z);
      if (distLimit > 33) {
        state.buggy.x *= 33 / distLimit;
        state.buggy.z *= 33 / distLimit;
      }

      buggyGroup.position.set(state.buggy.x, state.buggy.y, state.buggy.z);
      buggyGroup.rotation.y = state.buggy.ry;
      playerMesh.position.set(state.buggy.x, 0.25, state.buggy.z);
    } else {
      const moveSpeed = 7.5;
      const forwardX = -Math.sin(state.camYaw);
      const forwardZ = -Math.cos(state.camYaw);
      const rightX = Math.cos(state.camYaw);
      const rightZ = -Math.sin(state.camYaw);

      const vx = (forwardX * -state.joyY + rightX * state.joyX) * moveSpeed;
      const vz = (forwardZ * -state.joyY + rightZ * state.joyX) * moveSpeed;

      playerMesh.position.x += vx * dt;
      playerMesh.position.z += vz * dt;
      if (Math.hypot(vx, vz) > 0.2) {
        playerMesh.rotation.y = Math.atan2(vx, vz);
      }

      state.velY -= 22 * dt;
      playerMesh.position.y += state.velY * dt;
      if (playerMesh.position.y <= 0.25) {
        playerMesh.position.y = 0.25;
        state.velY = 0;
        state.onGround = true;
      }

      const distLimit = Math.hypot(playerMesh.position.x, playerMesh.position.z);
      if (distLimit > 33) {
        playerMesh.position.x *= 33 / distLimit;
        playerMesh.position.z *= 33 / distLimit;
      }

      if (state.buggy.driverId && state.buggy.driverId !== net.playerId) {
        lerpGroupTo(buggyGroup, state.buggyTarget, lerpAlpha);
      }
    }

    for (const entry of remotePlayers.values()) {
      lerpGroupTo(entry.mesh, entry.target, lerpAlpha);
    }

    if (state.pet.ownerId === net.playerId) {
      const dx = playerMesh.position.x - state.pet.x;
      const dz = playerMesh.position.z - state.pet.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 3.2) {
        state.pet.x += (dx / dist) * 6.0 * dt;
        state.pet.z += (dz / dist) * 6.0 * dt;
        state.pet.ry = Math.atan2(dx, dz);
      }
      petGroup.position.set(state.pet.x, state.pet.y, state.pet.z);
      petGroup.rotation.y = state.pet.ry;
    } else {
      lerpGroupTo(petGroup, state.petTarget, lerpAlpha);
    }

    const camTarget = state.inCar ? buggyGroup.position : playerMesh.position;
    const camDist = state.inCar ? 10.5 : 7.5;
    camera.position.set(
      camTarget.x + Math.sin(state.camYaw) * Math.cos(state.camPitch) * camDist,
      camTarget.y + 2.2 + Math.sin(state.camPitch) * camDist,
      camTarget.z + Math.cos(state.camYaw) * Math.cos(state.camPitch) * camDist
    );
    camera.lookAt(camTarget.x, camTarget.y + 1.2, camTarget.z);

    syncTimer += dt;
    if (syncTimer >= 0.05) {
      syncTimer = 0;
      net.send({
        type: 'state',
        x: +playerMesh.position.x.toFixed(2),
        y: +playerMesh.position.y.toFixed(2),
        z: +playerMesh.position.z.toFixed(2),
        ry: +playerMesh.rotation.y.toFixed(2),
        inCar: state.inCar,
        name: state.name
      });
      if (state.inCar) net.send({ type: 'buggy', buggy: state.buggy });
      if (state.pet.ownerId === net.playerId) net.send({ type: 'pet', pet: state.pet });
    }
  } else {
    const t = performance.now() * 0.0002;
    camera.position.set(Math.sin(t) * 28, 12, Math.cos(t) * 28);
    camera.lookAt(0, 1, 0);
  }

  renderer.render(scene, camera);
}
animate();
