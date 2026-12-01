// The farm where the story starts.
import * as THREE from 'three';
import { FARM, sampleHeight, addPlatform, addCircle } from './world.js';

const WHITE = 0xfbf3e2;
const BASALT = 0x4b4648;
const ROOF_A = 0xc8553a;
const ROOF_B = 0xd9673f;
const WOOD = 0xa8774a;

function barn(b) {
  const x = FARM.x + 15;
  const z = FARM.z + 3;
  const y = sampleHeight(x, z) - 0.5;
  b.box(x, y, z, 8.4, 0.9, 6.9, BASALT);
  b.box(x, y + 0.5, z, 8, 3.2, 6.5, WHITE, 0, 0.01);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(x + sx * 3.95, y + 0.5, z + sz * 3.2, 0.5, 3.3, 0.5, BASALT);
  for (let i = 0; i < 5; i++) b.box(x, y + 3.7 + i * 0.55, z, 9, 0.56, 7.6 - i * 1.6, i % 2 ? ROOF_B : ROOF_A, 0, 0.03);
  // Door and windows on the side the camera sees.
  b.box(x - 1.6, y + 0.5, z + 3.3, 1.5, 2.3, 0.12, BASALT);
  b.box(x - 1.6, y + 0.5, z + 3.36, 1.2, 2.1, 0.12, 0x4f7fb8, 0, 0.01);
  for (const wx of [1.4, 3.0]) {
    b.box(x + wx, y + 1.7, z + 3.3, 1.1, 1.2, 0.12, BASALT);
    b.box(x + wx, y + 1.8, z + 3.36, 0.85, 1.0, 0.12, 0xa9d8ee, 0, 0.01);
  }
  b.box(x + 2.6, y + 5.2, z - 1.2, 0.8, 1.6, 0.8, WHITE, 0, 0.01);
  b.box(x + 2.6, y + 6.8, z - 1.2, 1.0, 0.2, 1.0, BASALT);
  addPlatform(x, z, 8.4, 6.9, 7);
  // Milk cans by the door.
  for (const [dx, dz] of [[0.2, 4.1], [0.8, 4.3], [0.45, 4.8]]) {
    b.box(x + dx, y + 0.5, z + dz, 0.42, 0.62, 0.42, 0xb9c1c9);
    b.box(x + dx, y + 1.12, z + dz, 0.26, 0.16, 0.26, 0x9aa3ad);
    addCircle(x + dx, z + dz, 0.3);
  }
}

function windmill(b, scene) {
  const x = FARM.x - 17;
  const z = FARM.z + 5;
  const y = sampleHeight(x, z) - 0.4;
  b.box(x, y, z, 3.6, 0.8, 3.6, BASALT);
  const widths = [3.2, 2.95, 2.7, 2.45, 2.2];
  for (let i = 0; i < 5; i++) b.box(x, y + 0.8 + i * 1.15, z, widths[i], 1.16, widths[i], WHITE, 0, 0.012);
  b.box(x, y + 6.55, z, 2.6, 0.5, 2.6, 0xc23b32, 0, 0.02);
  b.box(x, y + 7.05, z, 1.9, 0.5, 1.9, 0xd0473a, 0, 0.02);
  b.box(x, y + 7.55, z, 1.0, 0.45, 1.0, 0xc23b32, 0, 0.02);
  b.box(x, y + 0.8, z + 1.62, 0.9, 1.7, 0.12, 0x4f7fb8, 0, 0.01);
  b.box(x, y + 4.0, z + 1.3, 0.6, 0.7, 0.12, 0xa9d8ee, 0, 0.01);
  b.box(x, y + 5.65, z + 1.4, 0.4, 0.4, 0.9, BASALT);
  addPlatform(x, z, 3.6, 3.6, 8);

  const blades = new THREE.Group();
  blades.position.set(x, y + 5.85, z + 1.95);
  const arm = new THREE.MeshLambertMaterial({ color: 0x8a5a2b });
  const sail = new THREE.MeshLambertMaterial({ color: 0xfff3da, side: THREE.DoubleSide });
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Group();
    g.rotation.z = (i * Math.PI) / 2;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 4.3, 0.12), arm);
    beam.position.y = 2.15;
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.85, 3.0, 0.05), sail);
    cloth.position.set(0.5, 2.6, 0.02);
    beam.castShadow = cloth.castShadow = true;
    g.add(beam, cloth);
    blades.add(g);
  }
  const hub = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.3), arm);
  blades.add(hub);
  scene.add(blades);
  return blades;
}

function yardThings(b) {
  // Practice hay bales: the first thing to hop onto.
  for (const [dx, dz, rot] of [[5.5, -6.5, 0.2], [7.2, -6.0, -0.3], [6.3, -4.6, 1.2]]) {
    const x = FARM.x + dx;
    const z = FARM.z + dz;
    const y = sampleHeight(x, z) - 0.08;
    b.box(x, y, z, 1.4, 1.0, 1.1, 0xe2bf5a, rot, 0.05);
    b.box(x, y + 0.42, z, 1.44, 0.14, 1.14, 0xc79f3f, rot, 0.03);
    addPlatform(x, z, 1.3, 1.2, 0.95);
  }
  // Cabbage patch.
  const px = FARM.x - 4;
  const pz = FARM.z + 13;
  for (let r = 0; r < 4; r++) {
    const z = pz + r * 1.25;
    b.box(px, sampleHeight(px, z) - 0.1, z, 9.4, 0.22, 0.8, 0x7a5a3c, 0, 0.04);
    for (let i = 0; i < 8; i++) {
      const x = px - 4.1 + i * 1.17;
      const y = sampleHeight(x, z) + 0.08;
      b.box(x, y, z, 0.56, 0.36, 0.56, 0x7fc44a, 0.3 * i, 0.07);
      b.box(x, y + 0.34, z, 0.34, 0.16, 0.34, 0xc8f08f, 0.3 * i + 0.6, 0.04);
    }
  }
  // Scarecrow.
  const sx = px + 5.6;
  const sz = pz + 1.6;
  const sy = sampleHeight(sx, sz);
  b.box(sx, sy, sz, 0.14, 2.3, 0.14, WOOD);
  b.box(sx, sy + 1.55, sz, 1.8, 0.14, 0.14, WOOD);
  b.box(sx, sy + 1.0, sz, 0.75, 0.85, 0.32, 0xd9553f, 0, 0.02);
  b.box(sx, sy + 1.9, sz, 0.46, 0.46, 0.46, 0xe8c98a, 0, 0.02);
  b.box(sx, sy + 2.33, sz, 0.8, 0.1, 0.8, 0x8a6a3a);
  b.box(sx, sy + 2.42, sz, 0.42, 0.28, 0.42, 0x8a6a3a);
  addCircle(sx, sz, 0.4);
  // Well.
  const wx = FARM.x + 3;
  const wz = FARM.z + 9.5;
  const wy = sampleHeight(wx, wz) - 0.1;
  for (const [dx, dz, w, d] of [[0, -0.7, 1.8, 0.4], [0, 0.7, 1.8, 0.4], [-0.7, 0, 0.4, 1.0], [0.7, 0, 0.4, 1.0]]) {
    b.box(wx + dx, wy, wz + dz, w, 0.95, d, 0x56524f);
  }
  b.box(wx, wy + 0.3, wz, 1.0, 0.3, 1.0, 0x3f8fb8, 0, 0.01);
  b.box(wx - 0.8, wy + 0.9, wz, 0.14, 1.5, 0.14, WOOD);
  b.box(wx + 0.8, wy + 0.9, wz, 0.14, 1.5, 0.14, WOOD);
  b.box(wx, wy + 2.4, wz, 2.2, 0.16, 1.5, ROOF_A);
  b.box(wx, wy + 2.56, wz, 1.5, 0.16, 1.1, ROOF_B);
  addPlatform(wx, wz, 1.8, 1.8, 0.95);
}

export function buildFarm(batch, scene) {
  barn(batch);
  const blades = windmill(batch, scene);
  yardThings(batch);
  return { blades };
}
