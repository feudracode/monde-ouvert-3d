import * as THREE from 'three';
import { Creatures } from './creatures.js';
import { Inventory, Loot, ITEMS } from './loot.js';
import { Builder, BLOCKS, BLOCK_IDS, harvest } from './build.js';
import { Audio3D } from './audio.js';
import { Sky } from './sky.js';

const audio = new Audio3D();
addEventListener('pointerdown', () => audio.unlock(), { once: true }); // le navigateur exige un geste avant tout son
addEventListener('keydown', (e) => { if (e.code === 'KeyM') say(audio.toggleMute() ? 'Son coupé' : 'Son activé'); });
import { World, SIZE, heightAt, biomeAt, BIOMES, findSpawn } from './world.js';

const RADIUS = 5, EYE = 1.7, DAY = 300; // DAY = secondes pour un cycle jour/nuit

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x87ceeb, 40, RADIUS * SIZE * 0.9);
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, RADIUS * SIZE * 1.3);

const hemi = new THREE.HemisphereLight(0xffffff, 0x445533, 0.6);
const sun = new THREE.DirectionalLight(0xfff2d0, 1);
scene.add(hemi, sun, sun.target);

// ombres : la caméra de la lumière suit le joueur et couvre ±70 unités
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 10, far: 500 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;

const skyFx = new Sky(scene, RADIUS); // soleil, lune, étoiles, nuages, eau

const world = new World(scene, RADIUS);
const [sx, sz] = findSpawn();
const player = { pos: new THREE.Vector3(sx, heightAt(sx, sz) + EYE, sz), vy: 0, yaw: 0, pitch: 0, fly: false };
world.update(sx, sz, 1000); // chargement initial complet

// --- Entrées -------------------------------------------------------------
const keys = {};
const help = document.getElementById('help'), hud = document.getElementById('hud');
addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'KeyF') player.fly = !player.fly;
  if (e.code === 'Space') e.preventDefault();
});
addEventListener('keyup', (e) => (keys[e.code] = false));
help.addEventListener('click', () => renderer.domElement.requestPointerLock());
document.addEventListener('pointerlockchange', () => (help.style.display = document.pointerLockElement ? 'none' : 'flex'));
document.addEventListener('mousemove', (e) => {
  if (!document.pointerLockElement) return;
  player.yaw -= e.movementX * 0.002;
  player.pitch = Math.max(-1.5, Math.min(1.5, player.pitch - e.movementY * 0.002));
});
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// --- Jour / nuit ---------------------------------------------------------
const NIGHT = new THREE.Color(0x05070f), DAYC = new THREE.Color(0x87ceeb), DUSK = new THREE.Color(0xff8c4a);
const sky = new THREE.Color();
let clock = DAY * 0.25;
function updateSky(dt, p) {
  clock += dt;
  const a = (clock / DAY) * Math.PI * 2, elev = Math.sin(a);
  sun.position.set(p.x + Math.cos(a) * 200, p.y + elev * 200, p.z + 60);
  sun.target.position.copy(p);
  sun.intensity = THREE.MathUtils.smoothstep(elev, 0, 0.35) * 1.2;
  hemi.intensity = 0.22 + 0.45 * Math.max(0, elev); // clair de lune minimal la nuit
  sky.copy(NIGHT).lerp(DAYC, THREE.MathUtils.smoothstep(elev, -0.1, 0.3));
  sky.lerp(DUSK, Math.max(0, 1 - Math.abs(elev) * 5) * 0.6);
  scene.background = sky;
  scene.fog.color.copy(sky);
  skyFx.update(p, a, elev, dt);
  return elev;
}

// --- Combat / créatures --------------------------------------------------
const creatures = new Creatures(scene);
const inv = new Inventory(), loot = new Loot(scene), invEl = document.getElementById('inv'), craftEl = document.getElementById('craft');
creatures.kills = inv.kills;
creatures.onKill = (c) => { audio.sfx('kill'); inv.kills = creatures.kills; inv.save(); loot.drop(c.key, c.mesh.position); };
addEventListener('keydown', (e) => {
  if (e.code === 'KeyI') invEl.style.display = invEl.style.display === 'none' ? '' : 'none';
  if (e.code === 'KeyC') craftEl.style.display = craftEl.style.display === 'none' ? '' : 'none';
  if (e.code === 'KeyB') { buildMode = !buildMode; builder.showGhost(null); }
  const m = /^Digit([1-9])$/.exec(e.code);
  if (m && craftEl.style.display !== 'none') { const r = inv.craft(+m[1] - 1); if (r) { say(r); audio.sfx(r.startsWith('Fabriqué') ? 'craft' : 'deny'); } return; }
  if (m && buildMode) { if (BLOCK_IDS[+m[1] - 1]) blockSel = +m[1] - 1; return; }
  const used = m && inv.use(+m[1] - 1, hp < MAXHP);
  if (used) {
    if (used.full) say('Vie déjà pleine');
    else if (used.heal) { audio.sfx('eat'); hp = Math.min(MAXHP, hp + used.heal); say(`${ITEMS[used.id].name} : +${used.heal} ♥`); } else say(`${ITEMS[used.id].name} : non consommable`);
  }
});
const MAXHP = 20;
let hp = MAXHP, sinceHit = 0, atkCd = 0, msg = '', msgT = 0;
const hurtFx = document.getElementById('hurt');
const say = (t) => { msg = t; msgT = 1.5; };
const hurt = (n) => { audio.sfx('hurt'); hp -= n * (1 - inv.stat('red')); sinceHit = 0; hurtFx.style.opacity = 0.6; };
const builder = new Builder(scene), aim = new THREE.Vector3();
let buildMode = false, blockSel = 0;
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousedown', (e) => {
  if (!document.pointerLockElement) return;
  camera.getWorldDirection(aim);
  if (buildMode) { // clic droit : poser · clic gauche : casser (rend le matériau)
    const t = builder.target(camera.position, aim), b = BLOCKS[BLOCK_IDS[blockSel]];
    if (e.button === 2 && t?.place) {
      if (!builder.canPlace(t.place, player.pos, player.pos.y - EYE)) { say('Impossible ici'); audio.sfx('deny'); }
      else if (!inv.take(b.item)) { say(`Il faut du ${ITEMS[b.item].name}`); audio.sfx('deny'); }
      else { builder.set(t.place, BLOCK_IDS[blockSel]); audio.sfx('place'); }
    } else if (e.button === 0 && t?.cell) { inv.add(BLOCKS[builder.del(t.cell)].item); audio.sfx('break'); }
    return;
  }
  if (e.button !== 0 || atkCd > 0) return;
  atkCd = 0.4;
  const k = creatures.kills, name = creatures.attack(player.pos, player.yaw, inv.stat('dmg') || 5);
  if (name) { if (creatures.kills === k) audio.sfx('hit'); return say(creatures.kills > k ? `${name} tué !` : `Touché : ${name}`); }
  const h = harvest(world, camera.position, aim);
  if (h?.refus) say(h.refus);
  else if (h) { inv.add(h.item, h.n); say(`+${h.n} ${ITEMS[h.item].name}`); audio.sfx(h.item === 'pierre' ? 'mine' : 'chop'); }
  else audio.sfx('swing');
});

// --- Boucle --------------------------------------------------------------
const fwd = new THREE.Vector3(), side = new THREE.Vector3();
let last = performance.now();
renderer.setAnimationLoop(() => {
  const now = performance.now(), dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  const p = player.pos, gh = heightAt(p.x, p.z), swim = gh < -0.8, ground = Math.max(gh, -0.8, builder.topAt(p.x, p.z, p.y - EYE)) + EYE;

  fwd.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  side.set(-fwd.z, 0, fwd.x).negate();
  const mv = new THREE.Vector3()
    .addScaledVector(fwd, (keys.KeyW || keys.KeyZ || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0))
    .addScaledVector(side, (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.KeyQ || keys.ArrowLeft ? 1 : 0));
  const mvLen = mv.length();
  if (mvLen) mv.normalize();
  mv.multiplyScalar((keys.ShiftLeft ? 14 : 7) * (player.fly ? 3 : swim ? 0.5 : 1) * dt);
  if (!builder.blocked(p.x + mv.x, p.y - EYE, p.z)) p.x += mv.x; // collision par axe avec les blocs
  if (!builder.blocked(p.x, p.y - EYE, p.z + mv.z)) p.z += mv.z;

  if (player.fly) {
    p.y = Math.max(p.y + ((keys.Space ? 1 : 0) - (keys.ControlLeft ? 1 : 0)) * 20 * dt, ground);
    player.vy = 0;
  } else {
    if (keys.Space && p.y <= ground + 0.01) { player.vy = 8; audio.sfx('jump'); }
    player.vy -= 25 * dt;
    p.y += player.vy * dt;
    if (p.y < ground) { p.y = ground; player.vy = 0; }
  }

  world.update(p.x, p.z);
  const elev = updateSky(dt, p);
  creatures.update(dt, p, elev < 0.05, hurt);
  audio.update(dt, {
    moving: mvLen > 0, sprint: !!keys.ShiftLeft, onGround: !player.fly && p.y <= ground + 0.05 && !swim, wade: swim,
    biome: biomeAt(p.x, p.z, gh), night: elev < 0.05, h: p.y - EYE, danger: creatures.danger(p),
    nearWater: Math.max(0, Math.min(1, (6 - gh) / 6)),
  });
  loot.update(dt, p, (id, n) => { audio.sfx('pickup'); inv.add(id, n); say(`+${n} ${ITEMS[id].name}`); });
  invEl.textContent = inv.text();
  craftEl.textContent = inv.craftText();
  atkCd -= dt; msgT -= dt; sinceHit += dt;
  hurtFx.style.opacity = Math.max(0, hurtFx.style.opacity - dt * 1.5);
  if (sinceHit > 5) hp = Math.min(MAXHP, hp + dt * 0.5);
  if (hp <= 0) { // mort : retour au point d'apparition
    hp = MAXHP; p.set(sx, heightAt(sx, sz) + EYE, sz); player.vy = 0; creatures.clearHostiles(); say("Tu es mort !"); msgT = 3; audio.sfx("death");
  }

  camera.position.copy(p);
  camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
  if (buildMode) { camera.updateMatrixWorld(); camera.getWorldDirection(aim); builder.showGhost(builder.target(camera.position, aim)?.place); }
  renderer.render(scene, camera);

  const h = (clock / DAY * 24 + 6) % 24;
  hud.textContent = `${BIOMES[biomeAt(p.x, p.z)].name}\nX ${p.x | 0}  Z ${p.z | 0}  Alt ${(p.y - EYE) | 0}\n${String(h | 0).padStart(2, '0')}h${String(((h % 1) * 60) | 0).padStart(2, '0')}${player.fly ? '  ✈ vol' : ''}\n♥ ${'█'.repeat(Math.ceil(hp / 2))}${'░'.repeat(MAXHP / 2 - Math.ceil(hp / 2))}  Kills ${creatures.kills}${msgT > 0 ? '\n' + msg : ''}${buildMode ? `\n🔨 ${BLOCK_IDS.map((id, i) => `${i + 1}.${BLOCKS[id].name}${i === blockSel ? '◀' : ''}(${inv.items[BLOCKS[id].item] || 0})`).join(' ')}\nClic droit poser · gauche casser` : ''}`;
});
window.dbg = { creatures, player, world, builder, inv, camera, audio, setClock: (t) => (clock = t * DAY) }; // debug console
