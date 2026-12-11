import * as THREE from 'three';
import { heightAt } from './world.js';

export const ITEMS = {
  viande:   { name: 'Viande',            color: 0xd9534f, heal: 6 },
  chair:    { name: 'Chair putréfiée',   color: 0x6b8f3a, heal: 2 },
  cuir:     { name: 'Cuir',              color: 0x8b5a2b },
  os:       { name: 'Os',                color: 0xeeeeee },
  croc:     { name: 'Croc',              color: 0xf5f0c8 },
  ramure:   { name: 'Ramure',            color: 0x9c7a4a },
  dard:     { name: 'Dard',              color: 0xaa44aa },
  chitine:  { name: 'Chitine',           color: 0x3a3a88 },
};

// [objet, probabilité, min, max] par créature
const DROPS = {
  lapin:    [['viande', 1, 1, 1], ['cuir', 0.4, 1, 1]],
  cerf:     [['viande', 1, 1, 3], ['cuir', 0.8, 1, 2], ['ramure', 0.4, 1, 1]],
  chameau:  [['viande', 1, 2, 3], ['cuir', 0.8, 1, 2]],
  loup:     [['viande', 0.8, 1, 2], ['cuir', 0.6, 1, 1], ['croc', 0.7, 1, 2]],
  zombie:   [['chair', 0.9, 1, 2], ['os', 0.6, 1, 2]],
  scorpion: [['dard', 0.7, 1, 1], ['chitine', 0.8, 1, 2]],
};

const SAVE = 'monde-ouvert-3d';

export class Inventory {
  constructor() {
    const s = JSON.parse(localStorage.getItem(SAVE) || '{}');
    this.items = Object.fromEntries(Object.entries(s.items || {}).filter(([k]) => ITEMS[k])); // ignore les objets inconnus
    this.kills = s.kills || 0;
  }
  save() { localStorage.setItem(SAVE, JSON.stringify({ items: this.items, kills: this.kills })); }
  add(id, n = 1) { this.items[id] = (this.items[id] || 0) + n; this.save(); }
  // Utilise le n-ième objet (0-based). Retourne { id, heal } si consommé, sinon null.
  use(slot) {
    const id = Object.keys(this.items)[slot];
    if (!id || !ITEMS[id].heal) return id ? { id, heal: 0 } : null;
    if (--this.items[id] <= 0) delete this.items[id];
    this.save();
    return { id, heal: ITEMS[id].heal };
  }
  text() {
    const rows = Object.entries(this.items).slice(0, 9).map(([id, n], i) => `${i + 1}. ${ITEMS[id].name} ×${n}${ITEMS[id].heal ? `  (+${ITEMS[id].heal} ♥)` : ''}`);
    return 'Inventaire [I]\n' + (rows.join('\n') || '(vide)') + (rows.length ? '\nChiffre = manger' : '');
  }
}

const geo = new THREE.BoxGeometry(0.35, 0.35, 0.35);
const mats = {};
const mat = (id) => (mats[id] ||= new THREE.MeshLambertMaterial({ color: ITEMS[id].color, emissive: ITEMS[id].color, emissiveIntensity: 0.35 }));

export class Loot {
  constructor(scene) { this.scene = scene; this.drops = []; }

  drop(key, pos) {
    for (const [id, chance, min, max] of DROPS[key] || []) {
      if (Math.random() > chance) continue;
      const mesh = new THREE.Mesh(geo, mat(id));
      mesh.position.set(pos.x + (Math.random() - 0.5) * 1.2, 0, pos.z + (Math.random() - 0.5) * 1.2);
      this.scene.add(mesh);
      this.drops.push({ id, n: min + Math.floor(Math.random() * (max - min + 1)), mesh, age: 0 });
    }
  }

  // onPick(id, n) appelé au ramassage automatique (< 2,2 unités). Les objets disparaissent après 2 min.
  update(dt, p, onPick) {
    this.drops = this.drops.filter((d) => {
      d.age += dt;
      const m = d.mesh;
      m.position.y = heightAt(m.position.x, m.position.z) + 0.6 + Math.sin(d.age * 3) * 0.12;
      m.rotation.y += dt * 2;
      const pick = Math.hypot(m.position.x - p.x, m.position.z - p.z) < 2.2 && Math.abs(m.position.y - (p.y - 1.7)) < 2.5;
      if (pick) onPick(d.id, d.n);
      if (pick || d.age > 120) { this.scene.remove(m); return false; }
      return true;
    });
  }
}
