import * as THREE from 'three';
import { makeNoise } from './noise.js';
import { PROPS, propMaterial } from './props.js';

const N = makeNoise(20240611);
export const SIZE = 64;      // taille d'un chunk (unités)
const SEGS = 32;             // résolution du terrain par chunk
const CELL = 8;              // grille de placement des props

// --- Terrain -------------------------------------------------------------
export function heightAt(x, z) {
  const c = N.fbm(x / 700, z / 700, 3) * 2;                          // continents (-1..1), <0 = mer
  const hills = N.fbm(x / 120 + 50, z / 120 + 50, 4) * 8;
  const ridge = 1 - Math.abs(N.noise(x / 260 + 300, z / 260 + 300) * 1.8);
  const mountains = Math.max(0, c - 0.15) * ridge * ridge * 110;
  return c * 30 + hills + mountains;
}

// --- Biomes --------------------------------------------------------------
export const BIOMES = {
  ocean:    { name: 'Océan',             color: [0.76, 0.70, 0.50] },
  beach:    { name: 'Plage',             color: [0.86, 0.80, 0.56] },
  desert:   { name: 'Désert',            color: [0.90, 0.78, 0.45], prop: 'cactus', density: 0.05 },
  plains:   { name: 'Plaine',            color: [0.45, 0.72, 0.25], prop: 'oak',    density: 0.03 },
  forest:   { name: 'Forêt',             color: [0.22, 0.52, 0.20], prop: 'oak',    density: 0.45 },
  jungle:   { name: 'Jungle',            color: [0.12, 0.55, 0.15], prop: 'jungle', density: 0.6 },
  taiga:    { name: 'Taïga',             color: [0.24, 0.44, 0.32], prop: 'pine',   density: 0.4 },
  tundra:   { name: 'Toundra',           color: [0.88, 0.92, 0.95], prop: 'pine',   density: 0.05 },
  mountain: { name: 'Montagne',          color: [0.50, 0.50, 0.50], prop: 'rock',   density: 0.08 },
  snow:     { name: 'Sommets enneigés',  color: [0.97, 0.98, 1.00] },
};

export function biomeAt(x, z, h = heightAt(x, z)) {
  if (h < -1) return 'ocean';
  if (h < 1.5) return 'beach';
  if (h > 62) return 'snow';
  if (h > 40) return 'mountain';
  const temp = N.fbm(x / 900 + 1000, z / 900, 3) * 2.2 - Math.max(0, h - 25) / 60;
  const wet = N.fbm(x / 800, z / 800 - 1000, 3) * 2.2;
  if (temp < -0.3) return wet > 0 ? 'taiga' : 'tundra';
  if (temp > 0.3) return wet < 0 ? 'desert' : 'jungle';
  return wet > 0.1 ? 'forest' : 'plains';
}

// Point de départ : première terre ferme en spirale autour de l'origine.
export function findSpawn() {
  for (let r = 0; r < 4000; r += 10)
    for (let a = 0; a < 6.28; a += 0.5) {
      const x = Math.cos(a) * r, z = Math.sin(a) * r, h = heightAt(x, z);
      if (h > 3 && h < 25) return [x, z];
    }
  return [0, 0];
}

// --- Chunks --------------------------------------------------------------
const hash = (a, b, c) => {
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

function buildTerrain(cx, cz) {
  const ox = cx * SIZE, oz = cz * SIZE, step = SIZE / SEGS, n = SEGS + 1;
  const pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3);
  const tmp = new THREE.Vector3();
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = ox + i * step, z = oz + j * step, h = heightAt(x, z), k = (j * n + i) * 3;
    pos.set([i * step, h, j * step], k);
    // normale par différences finies (continue entre chunks, pas de coutures)
    tmp.set(heightAt(x - step, z) - heightAt(x + step, z), 2 * step, heightAt(x, z - step) - heightAt(x, z + step)).normalize();
    nor.set([tmp.x, tmp.y, tmp.z], k);
    const base = BIOMES[biomeAt(x, z, h)].color, v = 0.92 + 0.16 * hash(Math.round(x), Math.round(z), 7);
    const rock = tmp.y < 0.72 && h > 1.5 ? Math.min(1, (0.72 - tmp.y) * 4) : 0; // pentes raides = roche
    col.set([base[0] * v + (0.45 - base[0] * v) * rock, base[1] * v + (0.43 - base[1] * v) * rock, base[2] * v + (0.42 - base[2] * v) * rock], k);
  }
  const idx = [];
  for (let j = 0; j < SEGS; j++) for (let i = 0; i < SEGS; i++) {
    const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

function buildProps(cx, cz, group) {
  const groups = {}, dummy = new THREE.Object3D();
  for (let gz = 0; gz < SIZE / CELL; gz++) for (let gx = 0; gx < SIZE / CELL; gx++) {
    const wx = cx * SIZE + gx * CELL + hash(cx * 8 + gx, cz * 8 + gz, 1) * CELL;
    const wz = cz * SIZE + gz * CELL + hash(cx * 8 + gx, cz * 8 + gz, 2) * CELL;
    const h = heightAt(wx, wz);
    if (h < 1.5) continue;
    const b = BIOMES[biomeAt(wx, wz, h)];
    if (!b.prop || hash(cx * 8 + gx, cz * 8 + gz, 3) > b.density) continue;
    const s = 0.8 + hash(cx * 8 + gx, cz * 8 + gz, 4) * 0.7;
    dummy.position.set(wx, h - 0.1, wz);
    dummy.rotation.y = hash(cx * 8 + gx, cz * 8 + gz, 5) * 6.28;
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    (groups[b.prop] ||= []).push(dummy.matrix.clone());
  }
  const tint = new THREE.Color();
  for (const [type, mats] of Object.entries(groups)) {
    const m = new THREE.InstancedMesh(PROPS[type], propMaterial, mats.length);
    mats.forEach((mat, i) => {
      m.setMatrixAt(i, mat);
      const v = 0.85 + hash(cx * 100 + i, cz * 100 + i, 9) * 0.3; // légère variation de teinte par instance
      m.setColorAt(i, tint.setRGB(v, v, v));
    });
    m.castShadow = m.receiveShadow = true;
    m.userData = { type, hits: new Map(), gone: new Set() }; // pour la récolte
    group.add(m);
  }
  buildDeco(cx, cz, group);
}

// Décor : herbes, fleurs, buissons (sans collision, sans ombre portée, non récoltables).
const DECO = {
  plains:   { d: 0.55, t: ['tuft', 'tuft', 'tuft', 'flowerY', 'flowerR', 'flowerB', 'bush'] },
  forest:   { d: 0.4,  t: ['tuft', 'bush', 'bush', 'flowerB'] },
  jungle:   { d: 0.5,  t: ['bush', 'tuft', 'flowerR'] },
  taiga:    { d: 0.25, t: ['tuft', 'bush'] },
  desert:   { d: 0.12, t: ['shrub'] },
  tundra:   { d: 0.08, t: ['tuft'] },
  mountain: { d: 0.05, t: ['tuft'] },
};
function buildDeco(cx, cz, group) {
  const groups = {}, dummy = new THREE.Object3D(), C = 4;
  for (let gz = 0; gz < SIZE / C; gz++) for (let gx = 0; gx < SIZE / C; gx++) {
    const a = cx * 16 + gx, b = cz * 16 + gz;
    const wx = cx * SIZE + gx * C + hash(a, b, 11) * C, wz = cz * SIZE + gz * C + hash(a, b, 12) * C;
    const h = heightAt(wx, wz);
    if (h < 1.5) continue;
    const d = DECO[biomeAt(wx, wz, h)];
    if (!d || hash(a, b, 13) > d.d) continue;
    dummy.position.set(wx, h - 0.05, wz);
    dummy.rotation.y = hash(a, b, 14) * 6.28;
    dummy.scale.setScalar(0.55 + hash(a, b, 15) * 0.5);
    dummy.updateMatrix();
    (groups[d.t[Math.floor(hash(a, b, 16) * d.t.length)]] ||= []).push(dummy.matrix.clone());
  }
  for (const [type, mats] of Object.entries(groups)) {
    const m = new THREE.InstancedMesh(PROPS[type], propMaterial, mats.length);
    mats.forEach((mat, i) => m.setMatrixAt(i, mat));
    m.receiveShadow = true;
    m.userData.deco = true; // pas de userData.type : ignoré par la récolte
    group.add(m);
  }
}

export class World {
  constructor(scene, radius = 4) {
    this.scene = scene; this.radius = radius; this.chunks = new Map();
    this.material = new THREE.MeshLambertMaterial({ vertexColors: true });
  }
  // Charge au plus `budget` chunks par appel (le plus proche d'abord) pour éviter les saccades.
  update(px, pz, budget = 1) {
    const pcx = Math.floor(px / SIZE), pcz = Math.floor(pz / SIZE), R = this.radius, need = [];
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const d = dx * dx + dz * dz, key = `${pcx + dx},${pcz + dz}`;
      if (d <= R * R && !this.chunks.has(key)) need.push([d, pcx + dx, pcz + dz, key]);
    }
    need.sort((a, b) => a[0] - b[0]).slice(0, budget).forEach(([, cx, cz, key]) => this.chunks.set(key, this.make(cx, cz)));
    for (const [key, c] of this.chunks) {
      if (Math.hypot(c.cx - pcx, c.cz - pcz) > R + 1.5) {
        this.scene.remove(c.group); c.mesh.geometry.dispose(); c.group.children.forEach((m) => m.dispose?.());
        this.chunks.delete(key);
      }
    }
  }
  make(cx, cz) {
    const group = new THREE.Group(), mesh = new THREE.Mesh(buildTerrain(cx, cz), this.material);
    mesh.position.set(cx * SIZE, 0, cz * SIZE);
    mesh.receiveShadow = true;
    group.add(mesh);
    buildProps(cx, cz, group);
    this.scene.add(group);
    return { cx, cz, group, mesh };
  }
}
