import * as THREE from 'three';
import { heightAt, biomeAt } from './world.js';

// size = [largeur, hauteur du corps, longueur], leg = hauteur des pattes.
// Passifs : fuient le joueur. Hostiles : le poursuivent et attaquent au contact.
const TYPES = {
  lapin:    { name: 'Lapin',    color: 0xcfc0a8, size: [0.4, 0.35, 0.6], leg: 0.2, speed: 3, run: 7, hp: 3,  biomes: ['plains', 'forest'] },
  cerf:     { name: 'Cerf',     color: 0x8a5a2b, size: [0.6, 0.8, 1.4],  leg: 0.9, speed: 3, run: 9, hp: 10, biomes: ['forest', 'jungle', 'taiga'] },
  chameau:  { name: 'Chameau',  color: 0xc9a15a, size: [0.8, 1.0, 1.8],  leg: 1.1, speed: 2.5, run: 5, hp: 12, biomes: ['desert'] },
  loup:     { name: 'Loup',     color: 0x777777, size: [0.5, 0.6, 1.2],  leg: 0.5, speed: 6, hp: 12, biomes: ['taiga', 'tundra', 'forest'], hostile: true, dmg: 3, detect: 25 },
  zombie:   { name: 'Zombie',   color: 0x4f7f3f, size: [0.6, 1.0, 0.35], leg: 0.8, speed: 3.5, hp: 15, biomes: ['plains', 'forest', 'desert', 'jungle', 'taiga', 'tundra', 'beach'], hostile: true, dmg: 4, detect: 30, night: true },
  scorpion: { name: 'Scorpion', color: 0x8a2a1a, size: [0.8, 0.3, 1.0],  leg: 0.2, speed: 4, hp: 8, biomes: ['desert'], hostile: true, dmg: 2, detect: 16 },
};

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const mats = Object.fromEntries(Object.entries(TYPES).map(([k, t]) => [k, new THREE.MeshLambertMaterial({ color: t.color, flatShading: true })]));
const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff2020 });

function model(key) {
  const t = TYPES[key], [w, h, l] = t.size, m = mats[key], g = new THREE.Group(), legs = [];
  const body = new THREE.Mesh(box(w, h, l), m); body.position.y = t.leg + h / 2; g.add(body);
  const hs = Math.max(w, h) * 0.7, head = new THREE.Mesh(box(hs, hs, hs), m);
  head.position.set(0, t.leg + h * (t.size[2] < t.size[1] ? 1.3 : 0.9), -l / 2 - hs * 0.3); g.add(head);
  if (t.hostile) for (const s of [-1, 1]) {
    const e = new THREE.Mesh(box(0.08, 0.08, 0.04), eyeMat);
    e.position.set(s * hs * 0.25, head.position.y + hs * 0.1, head.position.z - hs / 2); g.add(e);
  }
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = new THREE.Mesh(box(w * 0.25, t.leg, w * 0.25).translate(0, -t.leg / 2, 0), m);
    leg.position.set(sx * w * 0.35, t.leg, sz * l * 0.35); g.add(leg); legs.push(leg);
  }
  g.userData.legs = legs;
  g.traverse((o) => (o.castShadow = true));
  return g;
}

export class Creatures {
  constructor(scene, max = 24) { this.scene = scene; this.max = max; this.list = []; this.timer = 0; this.kills = 0; }

  clearHostiles() { this.list = this.list.filter((c) => (c.t.hostile ? (this.scene.remove(c.mesh), false) : true)); }

  spawn(p, night) {
    const a = Math.random() * 6.28, d = 30 + Math.random() * 30, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
    const h = heightAt(x, z);
    if (h < 1.5) return;
    const b = biomeAt(x, z, h), hostiles = this.list.filter((c) => c.t.hostile).length;
    const opts = Object.keys(TYPES).filter((k) => {
      const t = TYPES[k];
      return t.biomes.includes(b) && (!t.night || night) && (!t.hostile || hostiles < 8);
    });
    if (!opts.length) return;
    const key = opts[Math.floor(Math.random() * opts.length)], mesh = model(key);
    mesh.position.set(x, h, z);
    this.scene.add(mesh);
    this.list.push({ key, t: TYPES[key], mesh, hp: TYPES[key].hp, yaw: Math.random() * 6.28, wander: 0, moving: false, cd: 0, kb: new THREE.Vector3(), phase: 0 });
  }

  // Un ennemi est-il en train de te traquer (dans 70 % de sa portée de détection) ?
  danger(p) { return this.list.some((c) => c.t.hostile && Math.hypot(c.mesh.position.x - p.x, c.mesh.position.z - p.z) < c.t.detect * 0.7); }

  remove(c) { this.scene.remove(c.mesh); this.list.splice(this.list.indexOf(c), 1); }

  // hurt(n) : dégâts infligés au joueur
  update(dt, p, night, hurt) {
    this.timer += dt;
    if (this.timer > 0.5) { this.timer = 0; if (this.list.length < this.max) this.spawn(p, night); }

    for (const c of [...this.list]) {
      const m = c.mesh, dx = p.x - m.position.x, dz = p.z - m.position.z, dist = Math.hypot(dx, dz);
      if (dist > 100) { this.remove(c); continue; }
      if (c.t.night && !night && (c.hp -= 4 * dt) <= 0) { this.remove(c); continue; } // zombies brûlent le jour

      let speed = 0, target = c.yaw;
      if (c.t.hostile && dist < c.t.detect) { target = Math.atan2(-dx, -dz); speed = c.t.speed; }
      else if (!c.t.hostile && dist < 9) { target = Math.atan2(-dx, -dz) + Math.PI; speed = c.t.run; }
      else {
        if ((c.wander -= dt) <= 0) { c.wander = 2 + Math.random() * 4; c.moving = Math.random() < 0.6; c.yaw += (Math.random() - 0.5) * 3; target = c.yaw; }
        target = c.yaw; speed = c.moving ? c.t.speed * 0.4 : 0;
      }
      // rotation lissée vers la cible
      let dy = ((target - c.yaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
      c.yaw += Math.sign(dy) * Math.min(Math.abs(dy), 6 * dt);

      if (c.t.hostile && dist < 1.6 + c.t.size[2] / 2 && Math.abs(p.y - 1.7 - m.position.y) < 2) {
        speed = 0;
        if ((c.cd -= dt) <= 0) { c.cd = 1; hurt(c.t.dmg); }
      } else c.cd = Math.max(0, c.cd - dt);

      const nx = m.position.x - Math.sin(c.yaw) * speed * dt + c.kb.x * dt, nz = m.position.z - Math.cos(c.yaw) * speed * dt + c.kb.z * dt;
      c.kb.multiplyScalar(Math.max(0, 1 - 6 * dt));
      const nh = heightAt(nx, nz);
      if (nh > 0.8) { m.position.set(nx, nh, nz); } else { c.yaw += 2; c.moving = true; } // évite l'eau
      m.rotation.y = c.yaw;
      c.phase += (speed + c.kb.length()) * dt * 2.5;
      m.userData.legs.forEach((l, i) => (l.rotation.x = Math.sin(c.phase + (i % 3 ? Math.PI : 0)) * (speed ? 0.7 : 0)));
    }
  }

  // Coup du joueur : touche la créature la plus proche devant lui. Retourne son nom ou null.
  attack(p, yaw, dmg = 5) {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    let best = null, bd = 3.5;
    for (const c of this.list) {
      const dx = c.mesh.position.x - p.x, dz = c.mesh.position.z - p.z, d = Math.hypot(dx, dz);
      if (d < bd && (dx * fx + dz * fz) / (d || 1) > 0.5) { best = c; bd = d; }
    }
    if (!best) return null;
    best.kb.set(fx * 8, 0, fz * 8);
    if ((best.hp -= dmg) <= 0) { this.remove(best); this.kills++; this.onKill?.(best); }
    return best.t.name;
  }
}
