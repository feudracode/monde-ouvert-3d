import * as THREE from 'three';
import { heightAt, SIZE } from './world.js';

export const BLOCKS = {
  planches: { name: 'Planches', item: 'bois',   color: 0xb5894f },
  pierre:   { name: 'Pierre',   item: 'pierre', color: 0x8a8a8a },
};
export const BLOCK_IDS = Object.keys(BLOCKS);

const CAP = 4000, SAVE = 'monde-ouvert-3d-blocs';
const key = (x, y, z) => `${x},${y},${z}`;
const cellOf = (x, y, z) => [Math.floor(x), Math.floor(y), Math.floor(z)];

// Blocs posés sur une grille de 1 unité (un InstancedMesh par type), sauvegardés dans localStorage.
export class Builder {
  constructor(scene) {
    this.blocks = new Map();
    this.meshes = {};
    const g = new THREE.BoxGeometry(1, 1, 1);
    for (const id of BLOCK_IDS) {
      const m = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: BLOCKS[id].color }), CAP);
      m.count = 0; m.frustumCulled = false; m.castShadow = m.receiveShadow = true;
      scene.add(m); this.meshes[id] = m;
    }
    this.ghost = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: 0xffffff }));
    this.ghost.visible = false;
    scene.add(this.ghost);
    for (const [x, y, z, t] of JSON.parse(localStorage.getItem(SAVE) || '[]')) if (BLOCKS[t]) this.blocks.set(key(x, y, z), t);
    this.refresh();
  }

  refresh() {
    const m4 = new THREE.Matrix4(), n = {};
    for (const [k, t] of this.blocks) {
      const [x, y, z] = k.split(',').map(Number), mesh = this.meshes[t], i = (n[t] = (n[t] || 0) + 1) - 1;
      mesh.setMatrixAt(i, m4.makeTranslation(x + 0.5, y + 0.5, z + 0.5));
    }
    for (const id of BLOCK_IDS) { this.meshes[id].count = n[id] || 0; this.meshes[id].instanceMatrix.needsUpdate = true; }
    localStorage.setItem(SAVE, JSON.stringify([...this.blocks].map(([k, t]) => [...k.split(',').map(Number), t])));
  }

  count(id) { return this.meshes[id].count; }
  solid(x, y, z) { return this.blocks.has(key(...cellOf(x, y, z))); }

  // Un joueur (rayon r) à ces pieds est-il dans un bloc ? (3 hauteurs : pieds, torse, tête)
  blocked(x, feet, z, r = 0.3) {
    if (!this.blocks.size) return false;
    for (const dx of [-r, r]) for (const dz of [-r, r]) for (const h of [0.1, 1, 1.6]) if (this.solid(x + dx, feet + h, z + dz)) return true;
    return false;
  }

  // Dessus du bloc le plus haut sous les pieds (marche max 0,6), sinon -Infinity.
  topAt(x, z, feet) {
    if (!this.blocks.size) return -Infinity;
    const cx = Math.floor(x), cz = Math.floor(z), top = Math.floor(feet + 0.6);
    for (let cy = top; cy >= top - 8; cy--) if (this.blocks.has(key(cx, cy, cz))) return cy + 1;
    return -Infinity;
  }

  // Rayon pas à pas : { cell } = bloc visé (ou null si terrain), { place } = case libre juste avant.
  target(o, d, reach = 6) {
    let prev = null;
    for (let t = 0.2; t <= reach; t += 0.05) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, c = cellOf(x, y, z);
      if (this.blocks.has(key(...c))) return { cell: c, place: prev };
      if (y < heightAt(x, z)) return prev ? { cell: null, place: prev } : null;
      prev = c;
    }
    return null;
  }

  canPlace(c, p, feet, r = 0.3) {
    if (this.blocks.has(key(...c))) return false;
    const overlap = p.x + r > c[0] && p.x - r < c[0] + 1 && p.z + r > c[2] && p.z - r < c[2] + 1 && feet + 1.8 > c[1] && feet < c[1] + 1;
    return !overlap && this.blocks.size < CAP; // CAP par type : le total le borne aussi
  }

  set(c, id) { this.blocks.set(key(...c), id); this.refresh(); }
  del(c) { const id = this.blocks.get(key(...c)); this.blocks.delete(key(...c)); this.refresh(); return id; }

  showGhost(c) {
    this.ghost.visible = !!c;
    if (c) this.ghost.position.set(c[0] + 0.5, c[1] + 0.5, c[2] + 0.5);
  }
}

// --- Récolte : arbres → bois, rochers → pierre (3 coups par élément) ---------
const YIELD = { oak: ['bois', 2], pine: ['bois', 2], jungle: ['bois', 3], rock: ['pierre', 2] };
const ray = new THREE.Raycaster(), zero = new THREE.Matrix4().makeScale(0, 0, 0);

// Retourne { item, n } si quelque chose a été récolté, { refus } pour un cactus, sinon null.
export function harvest(world, o, d, reach = 4.5) {
  const pcx = Math.floor(o.x / SIZE), pcz = Math.floor(o.z / SIZE), meshes = [];
  for (const c of world.chunks.values())
    if (Math.abs(c.cx - pcx) <= 1 && Math.abs(c.cz - pcz) <= 1) meshes.push(...c.group.children.filter((m) => m.userData.type));
  ray.set(o, d); ray.far = reach;
  for (const h of ray.intersectObjects(meshes, false)) {
    const m = h.object, u = m.userData, id = h.instanceId;
    if (u.gone.has(id)) continue;
    if (!YIELD[u.type]) return { refus: 'Trop piquant !' };
    const hits = (u.hits.get(id) || 0) + 1;
    u.hits.set(id, hits);
    if (hits >= 3) { m.setMatrixAt(id, zero); m.instanceMatrix.needsUpdate = true; u.gone.add(id); }
    const [item, n] = YIELD[u.type];
    return { item, n };
  }
  return null;
}
