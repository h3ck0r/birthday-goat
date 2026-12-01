// Trees, hydrangeas, rocks, flowers, cows, sea stacks and clouds.
import * as THREE from 'three';
import { BoxBatch } from './boxes.js';
import { mulberry32, vnoise } from './noise.js';
import {
  pathX, sampleHeight, isOpen, zoneOf, addCircle, circles, islandR, centerX, FARM, SUMMIT, BEACH, pathMask, sandMask,
  trackDist, steepness,
} from './world.js';

const TRUNK = 0x7a5233;
const HYDRANGEA = [
  [0x6f9bea, 0x8fb4f5, 0x5b83d6],
  [0x8f88e6, 0xa9a2f2, 0x7a70d6],
  [0xe79ac2, 0xf2b6d4, 0xd97fae],
  [0xcfe0ff, 0xe9f1ff, 0xa9c6f5],
];
const BASALT = [0x6e6a72, 0x7c7880, 0x88837f, 0x74706c];

function leafyTree(put, rng) {
  put(0, 0, 0, 0.5, 1.8, 0.5, TRUNK);
  put(0, 1.4, 0, 2.5, 1.3, 2.5, 0x3f8f3a);
  put(0.1, 2.5, -0.1, 1.9, 1.0, 1.9, 0x4fa341);
  put(-0.15, 3.3, 0.1, 1.1, 0.6, 1.1, 0x66b84a);
  put(1.15, 1.7, 0.5, 1.0, 0.9, 1.0, 0x3a8536);
  put(-1.1, 1.9, -0.6, 0.9, 0.8, 1.1, 0x48993d);
  if (rng() < 0.5) put(0.3, 1.9, -1.2, 1.1, 0.8, 0.8, 0x3f8f3a);
}

function cedar(put) {
  put(0, 0, 0, 0.45, 1.2, 0.45, 0x6b4a30);
  const greens = [0x2c6e3f, 0x33793f, 0x3b8546, 0x44914c, 0x52a055];
  const widths = [2.4, 1.9, 1.4, 0.9, 0.45];
  for (let i = 0; i < 5; i++) put(0, 0.9 + i * 0.85, 0, widths[i], 0.9, widths[i], greens[i]);
}

function heather(put, rng) {
  put(0, 0, 0, 1.6, 0.7, 1.4, 0x3d7d45);
  put(0.3, 0.6, 0.1, 1.0, 0.45, 0.9, 0x4c9150);
  if (rng() < 0.6) put(-0.5, 0.55, -0.3, 0.6, 0.35, 0.6, 0x5aa058);
}

function hydrangea(put, rng) {
  const pal = HYDRANGEA[Math.floor(rng() * HYDRANGEA.length)];
  put(0, 0, 0, 1.3, 0.75, 1.3, 0x3c8a45);
  put(0.2, 0.6, -0.1, 0.9, 0.4, 0.9, 0x4a9a50);
  const n = 5 + Math.floor(rng() * 4);
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2;
    const r = 0.2 + rng() * 0.5;
    const s = 0.34 + rng() * 0.16;
    put(Math.cos(a) * r, 0.62 + rng() * 0.35, Math.sin(a) * r, s, s, s, pal[Math.floor(rng() * 3)], 0.03);
  }
}

function palm(put) {
  const trunk = 0xb08a5a;
  let x = 0;
  for (let i = 0; i < 6; i++) {
    put(x, i * 0.62, 0, 0.42 - i * 0.03, 0.66, 0.42 - i * 0.03, i % 2 ? trunk : 0xa07a4c);
    x += 0.09 + i * 0.03;
  }
  const top = 3.65;
  put(x, top, 0, 0.6, 0.4, 0.6, 0x4f9a3a);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    put(x + dx * 0.8, top + 0.15, dz * 0.8, 0.95, 0.16, 0.95, 0x5fb347);
    put(x + dx * 1.6, top - 0.1, dz * 1.6, 0.8, 0.16, 0.8, 0x4fa341);
    put(x + dx * 2.25, top - 0.5, dz * 2.25, 0.6, 0.16, 0.6, 0x3f8f3a);
  }
  put(x + 0.25, top - 0.25, 0.2, 0.3, 0.3, 0.3, 0x7a5233);
  put(x - 0.2, top - 0.3, -0.2, 0.3, 0.3, 0.3, 0x7a5233);
}

function rock(put, rng) {
  const c = () => BASALT[Math.floor(rng() * BASALT.length)];
  put(0, -0.15, 0, 1.3, 0.85, 1.1, c());
  if (rng() < 0.7) put(0.5, -0.1, 0.4, 0.8, 0.55, 0.7, c());
  if (rng() < 0.5) put(-0.2, 0.6, 0, 0.7, 0.35, 0.6, c());
  if (rng() < 0.45) put(0, 0.68, 0, 0.9, 0.1, 0.8, 0x5f8f4a);
}

function cow(put) {
  const W = 0xf7f2ea;
  const B = 0x2e2a2a;
  for (const [x, z] of [[-0.3, -0.6], [0.3, -0.6], [-0.3, 0.6], [0.3, 0.6]]) put(x, 0, z, 0.24, 0.7, 0.24, W);
  put(0, 0.65, 0, 1.0, 0.85, 1.9, W, 0.01);
  put(0.28, 0.9, 0.3, 0.5, 0.62, 0.8, B, 0.01);
  put(-0.3, 0.75, -0.45, 0.45, 0.6, 0.6, B, 0.01);
  put(0, 1.47, 0.5, 0.6, 0.06, 0.7, B, 0.01);
  put(0, 0.95, -1.25, 0.6, 0.62, 0.62, W, 0.01);
  put(0, 0.95, -1.6, 0.46, 0.34, 0.14, 0xf2a7b0, 0.01);
  put(-0.34, 1.5, -1.2, 0.12, 0.26, 0.12, 0xe9dcc0);
  put(0.34, 1.5, -1.2, 0.12, 0.26, 0.12, 0xe9dcc0);
  put(0, 0.55, 1.0, 0.12, 0.7, 0.12, W);
}

export function buildNature(batch) {
  const rng = mulberry32(777);

  // Hydrangeas line the path, the way they line the roads of the Azores.
  for (let z = 90; z > SUMMIT.z + 8; z -= 2.1) {
    for (const side of [-1, 1]) {
      if (rng() > 0.5) continue;
      const x = pathX(z) + side * (3.1 + rng() * 1.2);
      const zz = z + rng();
      if (!isOpen(x, zz, 1.6)) continue;
      hydrangea(batch.stamp(x, sampleHeight(x, zz), zz, rng() * 6.28, 0.8 + rng() * 0.5), rng);
    }
  }
  // Trees and rocks by zone.
  const want = [
    { leafy: 0.5, cedar: 0, heather: 0.1, rock: 0.05, hyd: 0.1, clump: 0.6 },
    { leafy: 0.45, cedar: 0, heather: 0.15, rock: 0.05, hyd: 0.2, clump: 0.62 },
    { leafy: 0.4, cedar: 0.05, heather: 0.1, rock: 0.1, hyd: 0.6, clump: 0.55 },
  ];
  // North of the stream the island changes as it climbs: grove, pasture, heath, highland.
  const north = [
    { leafy: 0.3, cedar: 0.5, heather: 0.15, rock: 0.15, hyd: 0.3, clump: 0.5 },
    { leafy: 0.35, cedar: 0.1, heather: 0.3, rock: 0.3, hyd: 0.15, clump: 0.6 },
    { leafy: 0.1, cedar: 0.15, heather: 0.6, rock: 0.7, hyd: 0.1, clump: 0.55 },
    { leafy: 0.05, cedar: 0.7, heather: 0.4, rock: 0.6, hyd: 0.1, clump: 0.5 },
    { leafy: 0.2, cedar: 0.15, heather: 0.3, rock: 0.3, hyd: 0.5, clump: 0.62 },
  ];
  for (let i = 0; i < 2600; i++) {
    const z = -140 + rng() * 278;
    const x = centerX(z) + (rng() - 0.5) * 100;
    const zone = zoneOf(x, z);
    const w = zone < 3 ? want[zone] : north[Math.min(4, Math.max(0, Math.floor((24 - z) / 30)))];
    const clump = vnoise(x * 0.07 + 3, z * 0.07 + 8);
    const roll = rng();
    const kind = rng();
    if (Math.abs(x - pathX(z)) < 5.5) continue;
    if (Math.hypot(x - FARM.x, z - FARM.z) < 15 || Math.hypot(x - SUMMIT.x, z - SUMMIT.z) < 30) continue;
    if (!isOpen(x, z, 3)) continue;
    const y = sampleHeight(x, z);
    const rot = rng() * 6.28;
    if (kind < 0.42) {
      if (clump < w.clump) continue;
      const s = 0.85 + rng() * 0.6;
      const total = w.leafy + w.cedar;
      if (rng() > total * 1.3) continue;
      if (roll * total < w.leafy) leafyTree(batch.stamp(x, y - 0.1, z, rot, s), rng);
      else cedar(batch.stamp(x, y - 0.1, z, rot, s * 1.1));
      addCircle(x, z, 0.5 * s);
    } else if (kind < 0.62) {
      if (roll > w.rock) continue;
      const s = 0.7 + rng() * 0.9;
      rock(batch.stamp(x, y, z, rot, s), rng);
      addCircle(x, z, 0.75 * s);
    } else if (kind < 0.8) {
      if (roll > w.heather) continue;
      heather(batch.stamp(x, y - 0.05, z, rot, 0.8 + rng() * 0.6), rng);
    } else {
      if (roll > w.hyd * 0.5) continue;
      hydrangea(batch.stamp(x, y, z, rot, 0.8 + rng() * 0.5), rng);
    }
  }

  // A few contented cows in the upper pastures.
  let cows = 0;
  for (let i = 0; i < 400 && cows < 6; i++) {
    const z = -60 + rng() * 40;
    const x = centerX(z) + (rng() - 0.5) * 60;
    if (!isOpen(x, z, 4) || Math.abs(x - pathX(z)) < 7) continue;
    cow(batch.stamp(x, sampleHeight(x, z), z, rng() * 6.28, 1.1));
    addCircle(x, z, 1.2);
    cows++;
  }

  // Palms and a parasol on the beach.
  let palms = 0;
  for (let i = 0; i < 300 && palms < 7; i++) {
    const a = rng() * 6.28;
    const r = 9 + rng() * 14;
    const x = BEACH.x + Math.cos(a) * r;
    const z = BEACH.z + Math.sin(a) * r;
    const y = sampleHeight(x, z);
    if (sandMask(x, z) < 0.9 || y < 1.25 || trackDist(x, z) < 5) continue;
    let near = false;
    for (const c of circles) if (Math.hypot(x - c.x, z - c.z) < 5) near = true;
    if (near) continue;
    palm(batch.stamp(x, y - 0.1, z, rng() * 6.28, 0.9 + rng() * 0.4));
    addCircle(x, z, 0.4);
    palms++;
  }
  {
    const x = BEACH.x + 6;
    const z = BEACH.z + 7;
    const y = sampleHeight(x, z);
    batch.box(x, y, z, 0.12, 2.3, 0.12, 0xf4ead8);
    batch.box(x, y + 2.2, z, 3.0, 0.16, 3.0, 0xe9534a, 0.4, 0.01);
    batch.box(x, y + 2.36, z, 2.0, 0.16, 2.0, 0xfff3dc, 0.4, 0.01);
    batch.box(x, y + 2.52, z, 1.0, 0.16, 1.0, 0xe9534a, 0.4, 0.01);
    batch.box(x + 1.3, y - 0.02, z + 0.6, 1.1, 0.08, 2.1, 0x6ec5ff, 0.3, 0.02);
    batch.box(x - 1.4, y - 0.02, z + 0.4, 1.1, 0.08, 2.1, 0xffd166, -0.2, 0.02);
    addCircle(x, z, 0.3);
  }

  // Sea stacks off the coast.
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rng() * 0.4;
    const z = Math.sin(a) * (175 + rng() * 30);
    const x = Math.cos(a) * (72 + rng() * 26);
    if (sampleHeight(x, z) > -3) continue;
    const s = 2.5 + rng() * 3.5;
    const put = batch.stamp(x, -1.5, z, rng() * 6.28, s);
    put(0, 0, 0, 1.6, 1.6, 1.4, BASALT[0]);
    put(0.2, 1.5, 0.1, 1.1, 1.2, 1.0, BASALT[1]);
    put(-0.5, 0.4, 0.6, 0.8, 1.0, 0.8, BASALT[3]);
    put(0.2, 2.65, 0.1, 0.9, 0.2, 0.8, 0x5b9a45);
  }
}

// Small flowers in the grass: one stem and one bright head each.
export function buildFlowers() {
  const batch = new BoxBatch(31);
  const rng = mulberry32(909);
  const heads = [0xffe066, 0xffffff, 0xff9ec4, 0xfff3b0, 0xc9a7ff, 0xff8a5c];
  let n = 0;
  for (let i = 0; i < 60000 && n < 3200; i++) {
    const z = -140 + rng() * 280;
    const x = centerX(z) + (rng() - 0.5) * 96;
    const patch = vnoise(x * 0.11 + 40, z * 0.11 - 12);
    if (patch < 0.58) continue;
    if (islandR(x, z) > 0.84 || steepness(x, z) > 0.5 || pathMask(x, z) > 0.2 || sandMask(x, z) > 0.1) continue;
    const y = sampleHeight(x, z);
    if (y < 3) continue;
    const h = 0.45 + rng() * 0.45;
    const tone = Math.floor(vnoise(x * 0.04, z * 0.04 + 9) * heads.length * 0.999 + rng() * 1.2) % heads.length;
    batch.box(x, y, z, 0.05, h, 0.05, 0x4f9a3a, 0, 0.05);
    const s = 0.16 + rng() * 0.1;
    batch.box(x, y + h, z, s, s * 0.8, s, heads[tone], rng() * 1.5, 0.04);
    n++;
  }
  return batch.build({ shadows: false });
}

export function buildClouds() {
  const batch = new BoxBatch(55);
  const rng = mulberry32(1234);
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2 + rng() * 0.3;
    const rad = 250 + rng() * 260;
    const x = Math.cos(a) * rad * 0.9;
    const z = Math.sin(a) * rad;
    const y = 46 + rng() * 50;
    const s = 8 + rng() * 8;
    const put = batch.stamp(x, y, z, 0.2 * (rng() - 0.5), s);
    put(0, 0, 0, 4.2, 1.0, 2.2, 0xffffff, 0.015);
    put(0.6, 0.8, 0.1, 2.4, 0.9, 1.6, 0xffffff, 0.015);
    put(-1.3, 0.6, -0.2, 1.6, 0.7, 1.3, 0xfff4e6, 0.015);
    put(2.2, 0.3, 0.3, 1.5, 0.6, 1.2, 0xfff4e6, 0.015);
    if (rng() < 0.6) put(-0.2, 1.5, 0, 1.3, 0.6, 1.0, 0xffffff, 0.015);
  }
  const mat = new THREE.MeshBasicMaterial({ color: 0xfffaf2, fog: false, toneMapped: false });
  return batch.build({ shadows: false, material: mat });
}
