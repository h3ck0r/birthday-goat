// The island: its shape, heights, colours, the path and the obstacle lines.
// Everything here is plain math, so the terrain, the grass, the props and the
// goat all agree about where the ground is.
import * as THREE from 'three';
import { fbm, vnoise, hash2, smoothstep, clamp, lerp } from './noise.js';

export const BOUNDS = { minX: -100, maxX: 100, minZ: -180, maxZ: 180 };
export const GW = BOUNDS.maxX - BOUNDS.minX + 1;
export const GH = BOUNDS.maxZ - BOUNDS.minZ + 1;

// Direction the wind blows towards (xz) and the direction to the morning sun.
export const WIND = new THREE.Vector2(0.93, 0.37).normalize();
export const SUN_DIR = new THREE.Vector3(0.78, 0.4, -0.48).normalize();

export const centerX = (z) => 13 * Math.sin(z * 0.019 + 0.4);
export const pathX = (z) => centerX(z) + 4.5 * Math.sin(z * 0.055 + 1.0);
const halfWidth = (z) => 43 + 7 * Math.sin(z * 0.031 + 2.0);

export const FARM = { x: centerX(110), z: 110 };
export const START = { x: centerX(104) - 1, z: 104 };
export const SUMMIT = { x: pathX(-118), z: -118 };
export const PATH_FROM = 94;

// --- obstacles: lines across the whole island, south to north -------------

const hayStackedAt = (seg) => hash2(seg, 77) < 0.34;
export const HAY_STEP = 1.35;
export const haySeg = (x) => Math.floor((x - BOUNDS.minX) / HAY_STEP);
export function hayStacked(seg, z) {
  const cx = BOUNDS.minX + (seg + 0.5) * HAY_STEP;
  if (Math.abs(cx - pathX(z)) < 4) return false;
  return hayStackedAt(seg);
}

export const OBSTACLES = [
  { id: 'fence', z: 80, amp: 1.4, k: 0.07, ph: 0.3, half: 0.4, height: () => 0.95 },
  { id: 'hay', z: 54, amp: 1.0, k: 0.05, ph: 1.2, half: 0.6, height: (x) => (hayStacked(haySeg(x), 54) ? 2.0 : 1.0) },
  { id: 'stream', z: 28, amp: 2.2, k: 0.06, ph: 2.0, half: 1.45, water: true, height: () => 0 },
];
export const lineZ = (o, x) => o.z + o.amp * Math.sin(x * o.k + o.ph);
const STREAM = OBSTACLES[2];

// --- island shape ----------------------------------------------------------

export function islandR(x, z) {
  const u = (x - centerX(z)) / halfWidth(z);
  const v = Math.abs(z / 152);
  let r = Math.sqrt(u * u + v * v * v * v * v);
  r += (fbm(x * 0.03 + 3.1, z * 0.03 + 9.4, 3) - 0.5) * 0.3;
  return r;
}

const plateau = (z) => 7 + 12 * smoothstep(110, -110, z);

// --- the bay: a wide valley on the east coast that runs down to a sandy beach ---

function findEdge(z, target) {
  for (let x = centerX(z); x < 99; x += 0.25) if (islandR(x, z) > target) return x;
  return 60;
}
export const COVE = { x: findEdge(-2, 0.97), z: -2 };
export const BEACH = { x: findEdge(-2, 0.8), z: -2 };
// Where the side track leaves the main path for the beach.
export const TURN = { x: pathX(12), z: 12 };

export function coveBlend(x, z) {
  return smoothstep(48, 12, Math.hypot(x - COVE.x, z - COVE.z));
}
export const sandMask = (x, z) => smoothstep(0.55, 0.8, coveBlend(x, z));

function segDist(x, z, a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
}
export const trackDist = (x, z) => segDist(x, z, TURN, BEACH);

function rawHeight(x, z) {
  const r = islandR(x, z);
  if (r >= 1) return -0.4 - 8 * Math.pow(clamp((r - 1) / 0.4, 0, 1), 0.75);
  const edge = Math.pow(smoothstep(1.0, 0.86, r), 0.8);
  const fd = Math.hypot(x - FARM.x, z - FARM.z);
  const calm = lerp(0.22, 1, smoothstep(16, 44, fd));
  const hills = (fbm(x * 0.021 + 13.1, z * 0.021 + 7.7, 3) - 0.5) * 17 * calm * smoothstep(0.98, 0.55, r);
  const small = (fbm(x * 0.11, z * 0.11, 2) - 0.5) * 0.9 * calm;
  const sd = Math.hypot(x - SUMMIT.x, z - SUMMIT.z);
  const bump = 7 * Math.exp(-(sd * sd) / (2 * 15 * 15));
  let h = plateau(z) + hills + small + bump;
  const cb = coveBlend(x, z);
  if (cb > 0) h = lerp(h, 1.4 + (vnoise(x * 0.22, z * 0.22) - 0.5) * 0.3, cb);
  const ds = Math.abs(z - lineZ(STREAM, x));
  h -= 1.25 * smoothstep(2.9, 0.9, ds);
  return -0.4 + (h + 0.4) * edge;
}

// --- baked grids -----------------------------------------------------------

export const heights = new Float32Array(GW * GH);
export const density = new Float32Array(GW * GH);

function sampleGrid(grid, x, z) {
  const gx = clamp(x - BOUNDS.minX, 0, GW - 1.001);
  const gz = clamp(z - BOUNDS.minZ, 0, GH - 1.001);
  const ix = Math.floor(gx);
  const iz = Math.floor(gz);
  const fx = gx - ix;
  const fz = gz - iz;
  const i = iz * GW + ix;
  return lerp(lerp(grid[i], grid[i + 1], fx), lerp(grid[i + GW], grid[i + GW + 1], fx), fz);
}

export const sampleHeight = (x, z) => sampleGrid(heights, x, z);
export const sampleDensity = (x, z) => sampleGrid(density, x, z);

export function steepness(x, z) {
  const gx = (sampleHeight(x + 1, z) - sampleHeight(x - 1, z)) * 0.5;
  const gz = (sampleHeight(x, z + 1) - sampleHeight(x, z - 1)) * 0.5;
  return Math.hypot(gx, gz);
}

export function pathMask(x, z) {
  if (z > PATH_FROM + 3 || z < SUMMIT.z - 3) return 0;
  const dp = Math.abs(x - pathX(z));
  const w = 1.15 + 0.6 * vnoise(x * 0.4, z * 0.4);
  const ends = smoothstep(PATH_FROM + 3, PATH_FROM - 2, z) * smoothstep(SUMMIT.z - 3, SUMMIT.z + 2, z);
  const main = (1 - smoothstep(w, w + 0.9, dp)) * ends;
  const side = 1 - smoothstep(w, w + 0.9, trackDist(x, z));
  return Math.max(main, side);
}

export function yardMask(x, z) {
  const dx = (x - (FARM.x + 5)) / 13;
  const dz = (z - (FARM.z - 1)) / 9;
  const d = Math.sqrt(dx * dx + dz * dz) + (vnoise(x * 0.3, z * 0.3) - 0.5) * 0.35;
  const yard = 1 - smoothstep(0.75, 1.0, d);
  const sd = Math.hypot(x - SUMMIT.x, z - SUMMIT.z);
  const top = 1 - smoothstep(9.2, 10.6, sd + (vnoise(x * 0.5, z * 0.5) - 0.5));
  return Math.max(yard * 0.9, top);
}

// --- colours ---------------------------------------------------------------

const C = (hex) => new THREE.Color(hex);
const G_DEEP = C(0x3f9a3a);
const G_LUSH = C(0x6fc13c);
const G_LIME = C(0xb5d94a);
const G_GOLD = C(0xd9d55a);
const DIRT = C(0xc9a468);
const DIRT_DARK = C(0xa98452);
const ROCK_A = C(0x4b4542);
const ROCK_B = C(0x6c5f52);
const ROCK_WET = C(0x2f3438);
const MOSS = C(0x5b8f3e);
const SAND = C(0xf2deb0);
const SAND_WET = C(0xc9ad7c);

export function grassColorAt(x, z, out) {
  const n1 = fbm(x * 0.035 + 50, z * 0.035 + 20, 2);
  const n2 = vnoise(x * 0.17 + 7, z * 0.17 + 3);
  const n3 = vnoise(x * 0.05 - 31, z * 0.05 + 64);
  out.copy(G_DEEP).lerp(G_LUSH, smoothstep(0.3, 0.68, n1));
  out.lerp(G_LIME, smoothstep(0.5, 0.9, n2) * 0.55);
  out.lerp(G_GOLD, smoothstep(0.62, 0.9, n3) * 0.35);
  return out;
}

const tmpC = new THREE.Color();
export function terrainColorAt(x, z, h, steep, out) {
  const sand = sandMask(x, z);
  if (sand > 0.5 && h < 3) {
    out.copy(SAND_WET).lerp(SAND, smoothstep(0.3, 1.1, h));
    return out.multiplyScalar(0.92 + 0.12 * vnoise(x * 0.6, z * 0.6));
  }
  if (h < 0.5) {
    out.copy(ROCK_WET).lerp(ROCK_A, smoothstep(-2, 0.5, h));
    return out;
  }
  const n = vnoise(x * 0.35 + 5, z * 0.35 + 11);
  grassColorAt(x, z, out).multiplyScalar(0.62);
  const pm = pathMask(x, z);
  const ym = yardMask(x, z);
  const dirt = Math.max(pm, ym);
  if (dirt > 0) out.lerp(tmpC.copy(DIRT).lerp(DIRT_DARK, n * 0.7), dirt);
  const rock = smoothstep(0.75, 1.25, steep);
  if (rock > 0) {
    tmpC.copy(ROCK_A).lerp(ROCK_B, n);
    tmpC.lerp(MOSS, smoothstep(0.55, 0.9, vnoise(x * 0.2, z * 0.2 + h * 0.3)) * 0.5);
    out.lerp(tmpC, rock);
  }
  out.lerp(ROCK_WET, 1 - smoothstep(0.5, 2.2, h));
  if (sand > 0) out.lerp(SAND, sand);
  return out;
}

// --- colliders -------------------------------------------------------------

// Raised boxes (barn, hay stacks...) the goat can not walk through but may
// land on, and round things (trunks, rocks) that push her aside.
export const platforms = [];
export const circles = [];

// h is the height above the terrain; pass `top` instead for a flat top at a fixed altitude.
export function addPlatform(cx, cz, w, d, h, top) {
  platforms.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, h, top });
  circles.push({ x: cx, z: cz, r: Math.max(w, d) * 0.6, soft: true });
}
export function addCircle(x, z, r) {
  circles.push({ x, z, r, soft: false });
}

// Ground the goat stands on: terrain plus whatever obstacle is under her.
export function groundAt(x, z) {
  let extra = 0;
  for (let i = 0; i < OBSTACLES.length; i++) {
    const o = OBSTACLES[i];
    if (o.water) continue;
    if (Math.abs(z - o.z) > o.amp + o.half) continue;
    if (Math.abs(z - lineZ(o, x)) < o.half) extra = Math.max(extra, o.height(x));
  }
  const terrain = sampleHeight(x, z);
  for (let i = 0; i < platforms.length; i++) {
    const p = platforms[i];
    if (x > p.minX && x < p.maxX && z > p.minZ && z < p.maxZ) extra = Math.max(extra, p.top !== undefined ? p.top - terrain : p.h);
  }
  return terrain + extra;
}

export function inStream(x, z) {
  return Math.abs(z - lineZ(STREAM, x)) < STREAM.half - 0.25;
}

// Zone index of a point: 0 is the farm, 7 is the summit meadow.
export function zoneOf(x, z) {
  let zone = 0;
  for (let i = 0; i < OBSTACLES.length; i++) if (z < lineZ(OBSTACLES[i], x)) zone = i + 1;
  return zone;
}

// A free spot for props and sheep: on the plateau, off the path and the lines.
export function isOpen(x, z, margin = 2.5) {
  if (islandR(x, z) > 0.8) return false;
  if (steepness(x, z) > 0.6) return false;
  if (pathMask(x, z) > 0.05 || yardMask(x, z) > 0.05) return false;
  if (sandMask(x, z) > 0.02 || trackDist(x, z) < 9) return false;
  for (const o of OBSTACLES) if (Math.abs(z - lineZ(o, x)) < o.half + margin) return false;
  for (const c of circles) if (Math.hypot(x - c.x, z - c.z) < c.r + margin * 0.6) return false;
  return true;
}

export function bakeWorld() {
  for (let j = 0; j < GH; j++) {
    for (let i = 0; i < GW; i++) {
      heights[j * GW + i] = rawHeight(BOUNDS.minX + i, BOUNDS.minZ + j);
    }
  }
  for (let j = 0; j < GH; j++) {
    for (let i = 0; i < GW; i++) {
      const x = BOUNDS.minX + i;
      const z = BOUNDS.minZ + j;
      const h = heights[j * GW + i];
      let d = 0;
      if (h > 1.5) {
        d = 1 - smoothstep(0.55, 0.85, steepness(x, z));
        d *= 1 - Math.max(pathMask(x, z), yardMask(x, z), sandMask(x, z));
        d *= smoothstep(1.2, 2.6, Math.abs(z - lineZ(STREAM, x)));
        d *= smoothstep(1.5, 3.5, h);
      }
      density[j * GW + i] = d;
    }
  }
}
