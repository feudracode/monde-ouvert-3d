import * as THREE from 'three';

const DIST = 340; // sous la distance de vue de la caméra
const disc = (r, color) => {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 32), new THREE.MeshBasicMaterial({ color, fog: false, depthWrite: false }));
  m.renderOrder = -10;
  return m;
};

// Soleil, lune, étoiles, nuages dérivants et eau animée.
export class Sky {
  constructor(scene, radius) {
    this.sun = disc(16, 0xfff0b0); this.moon = disc(9, 0xdfe8ff);
    scene.add(this.sun, this.moon);

    const n = 700, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3().randomDirection(); v.y = Math.abs(v.y) * 0.9 + 0.05; v.normalize().multiplyScalar(DIST);
      pos.set([v.x, v.y, v.z], i * 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
    this.stars = new THREE.Points(g, this.starMat); this.stars.frustumCulled = false;
    scene.add(this.stars);

    // nuages : amas de boîtes aplaties, recyclés autour du joueur
    this.cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.35, transparent: true, opacity: 0.92 });
    this.clouds = new THREE.Group();
    this.span = 700;
    for (let i = 0; i < 28; i++) {
      const c = new THREE.Group();
      for (let j = 0; j < 3 + Math.floor(Math.random() * 4); j++) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(18 + Math.random() * 22, 5 + Math.random() * 3, 12 + Math.random() * 14), this.cloudMat);
        b.position.set((Math.random() - 0.5) * 36, Math.random() * 4, (Math.random() - 0.5) * 22);
        c.add(b);
      }
      c.userData = { x: (Math.random() - 0.5) * this.span, z: (Math.random() - 0.5) * this.span, y: 110 + Math.random() * 40 };
      this.clouds.add(c);
    }
    scene.add(this.clouds);

    // eau : texture procédurale ancrée au monde, qui défile doucement
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const x = cv.getContext('2d'); x.fillStyle = '#2a6fb0'; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 90; i++) {
      x.strokeStyle = `rgba(190,225,255,${0.06 + Math.random() * 0.14})`; x.lineWidth = 1 + Math.random() * 2;
      const px = Math.random() * 128, py = Math.random() * 128, w = 8 + Math.random() * 18;
      for (const o of [-128, 0, 128]) { x.beginPath(); x.moveTo(px + o, py); x.quadraticCurveTo(px + o + w / 2, py - 3, px + o + w, py); x.stroke(); }
    }
    const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace;
    this.tile = 10; this.size = radius * 64 * 3;
    tex.repeat.set(this.size / this.tile, this.size / this.tile);
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(this.size, this.size).rotateX(-Math.PI / 2),
      new THREE.MeshLambertMaterial({ map: tex, transparent: true, opacity: 0.85 }));
    this.water.receiveShadow = true;
    scene.add(this.water);
    this.t = 0;
  }

  // a : angle du soleil, elev : sin(a), day : 0..1 luminosité du ciel
  update(p, a, elev, dt) {
    this.t += dt;
    const dir = new THREE.Vector3(Math.cos(a), Math.sin(a), 0.3).normalize();
    this.sun.position.copy(p).addScaledVector(dir, DIST); this.sun.lookAt(p);
    this.moon.position.copy(p).addScaledVector(dir, -DIST); this.moon.lookAt(p);
    this.sun.material.color.set(0xfff0b0).lerp(new THREE.Color(0xff8a3a), Math.max(0, 1 - elev * 4));
    this.stars.position.copy(p);
    this.starMat.opacity = THREE.MathUtils.clamp(-elev * 3 + 0.2, 0, 1);

    const day = THREE.MathUtils.smoothstep(elev, -0.15, 0.25);
    this.cloudMat.color.setRGB(0.25 + 0.75 * day, 0.27 + 0.73 * day, 0.35 + 0.65 * day);
    this.cloudMat.emissive.copy(this.cloudMat.color);
    for (const c of this.clouds.children) {
      const u = c.userData; u.x += dt * 2.5;
      c.position.set(p.x + ((u.x - p.x + this.span * 1.5) % this.span) - this.span / 2, u.y, p.z + ((u.z - p.z + this.span * 1.5) % this.span) - this.span / 2);
    }

    this.water.position.set(p.x, 0, p.z);
    const m = this.water.material.map;
    m.offset.set(p.x / this.tile + this.t * 0.02, -p.z / this.tile + this.t * 0.013);
    this.water.material.color.setRGB(0.5 + 0.5 * day, 0.55 + 0.45 * day, 0.7 + 0.3 * day); // sombre la nuit
  }
}
