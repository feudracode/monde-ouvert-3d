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
  bois:     { name: 'Bois',              color: 0xb5894f },
  pierre:   { name: 'Pierre',            color: 0x8a8a8a },
  viande_cuite: { name: 'Viande cuite',  color: 0x9b5a2a, heal: 12 },
  // équipements (dmg = dégâts du coup, red = réduction des dégâts subis) : le meilleur possédé est actif
  epee_os:        { name: 'Épée en os',        color: 0xf0f0f0, dmg: 8 },
  lance_croc:     { name: 'Lance de croc',     color: 0xf5f0c8, dmg: 11 },
  epee_chitine:   { name: 'Épée de chitine',   color: 0x5a5acc, dmg: 14 },
  armure_cuir:    { name: 'Armure de cuir',    color: 0x8b5a2b, red: 0.25 },
  armure_chitine: { name: 'Armure de chitine', color: 0x3a3a88, red: 0.5 },
};

export const RECIPES = [
  { out: 'viande_cuite',   cost: { viande: 1 } },
  { out: 'epee_os',        cost: { os: 3, cuir: 1 } },
  { out: 'lance_croc',     cost: { croc: 3, ramure: 1 } },
  { out: 'epee_chitine',   cost: { chitine: 3, dard: 2 } },
  { out: 'armure_cuir',    cost: { cuir: 4 } },
  { out: 'armure_chitine', cost: { chitine: 4, cuir: 2 } },
];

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
  // Meilleure valeur d'une stat (dmg / red) parmi les équipements possédés.
  stat(k) { return Math.max(0, ...Object.keys(this.items).map((id) => ITEMS[id][k] || 0)); }
  canCraft(r) {
    const o = ITEMS[r.out];
    if ((o.dmg || o.red) && this.items[r.out]) return false; // équipement déjà possédé
    return Object.entries(r.cost).every(([id, n]) => (this.items[id] || 0) >= n);
  }
  craft(i) {
    const r = RECIPES[i];
    if (!r) return null;
    const gear = ITEMS[r.out].dmg || ITEMS[r.out].red;
    if (gear && this.items[r.out]) return `${ITEMS[r.out].name} : déjà possédé`;
    if (!this.canCraft(r)) return 'Matériaux insuffisants';
    for (const [id, n] of Object.entries(r.cost)) if ((this.items[id] -= n) <= 0) delete this.items[id];
    this.add(r.out);
    return `Fabriqué : ${ITEMS[r.out].name}`;
  }
  craftText() {
    const rows = RECIPES.map((r, i) => `${this.canCraft(r) ? '✓' : '✗'} ${i + 1}. ${ITEMS[r.out].name} ← ${Object.entries(r.cost).map(([id, n]) => `${n} ${ITEMS[id].name}`).join(', ')}`);
    return 'Fabrication [C]\n' + rows.join('\n') + '\nChiffre = fabriquer';
  }
  take(id, n = 1) {
    if ((this.items[id] || 0) < n) return false;
    if ((this.items[id] -= n) <= 0) delete this.items[id];
    this.save();
    return true;
  }
  foods() { return Object.keys(this.items).filter((id) => ITEMS[id].heal); }
  // Mange la n-ième nourriture (0-based). Retourne { id, heal } si consommée, sinon null.
  // canHeal=false : la nourriture n'est pas consommée (vie pleine).
  use(slot, canHeal = true) {
    const id = this.foods()[slot];
    if (!id) return null;
    if (!canHeal) return { id, heal: 0, full: true };
    if (--this.items[id] <= 0) delete this.items[id];
    this.save();
    return { id, heal: ITEMS[id].heal };
  }
  text() {
    const food = this.foods(), ids = [...food, ...Object.keys(this.items).filter((id) => !ITEMS[id].heal)];
    const rows = ids.map((id) => `${ITEMS[id].heal ? `${food.indexOf(id) + 1}.` : '·'} ${ITEMS[id].name} ×${this.items[id]}${ITEMS[id].heal ? `  (+${ITEMS[id].heal} ♥)` : ''}`);
    return 'Inventaire [I]\n' + (rows.join('\n') || '(vide)') + (food.length ? '\nChiffre = manger' : '') +
      `\n⚔ ${this.stat('dmg') || 5}  🛡 ${Math.round(this.stat('red') * 100)}%`;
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
