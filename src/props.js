import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Assemble des formes simples en une seule géométrie colorée (1 draw call par type et par chunk).
function build(parts) {
  const geos = parts.map(([geo, color, x = 0, y = 0, z = 0]) => {
    const g = geo.toNonIndexed();
    g.translate(x, y, z);
    const c = new THREE.Color(color), n = g.attributes.position.count, arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    g.deleteAttribute('uv');
    return g;
  });
  return mergeGeometries(geos);
}

const cyl = (r, h) => new THREE.CylinderGeometry(r * 0.8, r, h, 6);
const cone = (r, h) => new THREE.ConeGeometry(r, h, 7);
const ico = (r) => new THREE.IcosahedronGeometry(r, 0);

export const PROPS = {
  oak: build([[cyl(0.25, 2.2), 0x6b4a2b, 0, 1.1, 0], [ico(1.7), 0x3f8f2f, 0, 3.3, 0]]),
  pine: build([[cyl(0.22, 1.6), 0x5a3d24, 0, 0.8, 0], [cone(1.8, 2.2), 0x1f5a3a, 0, 2.6, 0],
               [cone(1.4, 2.0), 0x23653f, 0, 3.8, 0], [cone(0.9, 1.8), 0x2a7248, 0, 4.9, 0]]),
  jungle: build([[cyl(0.3, 6), 0x7a5a35, 0, 3, 0], [ico(2.5), 0x1f7a22, 0, 6.6, 0], [ico(1.6), 0x2a9a2d, 1.4, 5.6, 0.6]]),
  cactus: build([[cyl(0.35, 3), 0x3f8f4a, 0, 1.5, 0], [cyl(0.2, 1.2), 0x3f8f4a, 0.7, 1.9, 0], [cyl(0.2, 1), 0x3f8f4a, -0.65, 1.4, 0]]),
  rock: build([[new THREE.DodecahedronGeometry(1, 0), 0x777777, 0, 0.4, 0], [new THREE.DodecahedronGeometry(0.55, 0), 0x8a8a8a, 0.9, 0.2, 0.3]]),
  // décor sans collision ni récolte
  tuft: build([[cone(0.07, 0.7), 0x6fae3a, 0, 0.35, 0], [cone(0.06, 0.55), 0x7cc144, 0.12, 0.28, 0.05], [cone(0.06, 0.5), 0x5c9a2f, -0.1, 0.25, -0.06]]),
  bush: build([[ico(0.7), 0x2f7a2a, 0, 0.5, 0], [ico(0.5), 0x3a8a31, 0.55, 0.35, 0.2]]),
  flowerR: flower(0xe0383e), flowerY: flower(0xf6d33a), flowerB: flower(0x8f7cf0),
  shrub: build([[cone(0.25, 0.9), 0x9a7b3a, 0, 0.45, 0], [cone(0.2, 0.7), 0xb08c46, 0.3, 0.35, 0.1], [cone(0.18, 0.6), 0x86692f, -0.25, 0.3, -0.1]]),
};

function flower(color) {
  return build([[cyl(0.03, 0.5), 0x4a8f2f, 0, 0.25, 0], [ico(0.13), color, 0, 0.55, 0], [cyl(0.03, 0.35), 0x4a8f2f, 0.2, 0.17, 0.1], [ico(0.1), color, 0.2, 0.38, 0.1]]);
}

export const propMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
