// Every other goat on the island. They share the player's model and are drawn instanced:
// a few farm goats that wander and graze, and the big pack that stampedes, makes a heart and dances.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from './noise.js';
import { OBSTACLES, FARM, lineZ, centerX, sampleHeight, isOpen, zoneOf, steepness, islandR } from './world.js';

const SAY_FLEE = ['Ме-е!', 'Ме?!', 'Куди преш?', 'Ой, іменинниця!', 'Ме-е-ережно!', 'Обережно, роги!'];
const SAY_REPLY = ['Ме-е!', 'З днюхою!', 'Вітаю-ю-ме!', 'Сама ти ме!', 'Ме-е-егаславно!'];
const TINTS = [0xffffff, 0xffffff, 0xfff1dc, 0xf0d2a8, 0xc9a27c, 0xb9b9c2, 0x8a8587];
const PACK = 64;
const MAX = 96;

const _root = new THREE.Matrix4();
const _local = new THREE.Matrix4();
const _out = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

function wrap(a) {
  return ((a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
}

// Cuts the model into a body, a head and four legs, each around its own joint.
function extractParts(model) {
  model.updateMatrixWorld(true);
  const node = (name) => model.getObjectByName(name);
  const top = (name) => {
    const b = new THREE.Box3().setFromObject(node(name));
    return new THREE.Vector3((b.min.x + b.max.x) / 2, b.max.y, (b.min.z + b.max.z) / 2);
  };
  const cut = (name, pivot) => {
    const list = [];
    node(name).traverse((o) => {
      if (!o.isMesh) return;
      const g = o.geometry.clone();
      g.applyMatrix4(o.matrixWorld);
      g.translate(-pivot.x, -pivot.y, -pivot.z);
      list.push(g);
    });
    return mergeGeometries(list);
  };
  const names = ['right_front_leg', 'left_back_leg', 'left_front_leg', 'right_back_leg'];
  const pivots = [new THREE.Vector3(), new THREE.Vector3(-0.03, 1.0, -0.36), ...names.map(top)];
  const geos = [cut('body', pivots[0]), cut('head', pivots[1]), ...names.map((n, i) => cut(n, pivots[i + 2]))];
  let map = null;
  model.traverse((o) => {
    if (o.isMesh && !map) map = o.material.map;
  });
  return { geos, pivots, map };
}

export class Herd {
  constructor(scene, model, ui) {
    this.ui = ui;
    this.startled = 0;
    this.goats = [];
    this.pack = [];
    this.center = { x: 0, z: 0, dx: 0, dz: 1, speed: 0 };
    const rng = (this.rng = mulberry32(2024));
    const { geos, pivots, map } = extractParts(model);
    this.pivots = pivots;
    const mat = new THREE.MeshLambertMaterial({ map, alphaTest: 0.05, side: THREE.DoubleSide });
    this.meshes = geos.map((g) => {
      const m = new THREE.InstancedMesh(g, mat, MAX);
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
      for (let i = 0; i < MAX; i++) m.setMatrixAt(i, ZERO);
      scene.add(m);
      return m;
    });

    const make = (x, z, mode) => {
      const i = this.goats.length;
      const g = {
        i, x, z, mode, pos: new THREE.Vector3(x, sampleHeight(x, z), z), heading: rng() * 6.28, target: 0,
        speed: 0, state: 'idle', timer: rng() * 3, tx: x, tz: z, home: { x, z }, zone: zoneOf(x, z),
        phase: rng() * 6, hop: 0, nod: 0, graze: rng() < 0.6, scale: 0.92 + rng() * 0.28, reply: -1,
        ox: 0, oz: 0, ring: 0, a0: 0, dir: 1, face: 0, seed: rng(),
      };
      g.target = g.heading;
      _c.set(TINTS[Math.floor(rng() * TINTS.length)]);
      for (const m of this.meshes) m.setColorAt(i, _c);
      this.goats.push(g);
      return g;
    };

    // Goats that live on the farm and in the first meadows.
    const counts = [11, 4, 4, 6];
    counts.forEach((count, zone) => {
      let made = 0;
      for (let k = 0; k < 800 && made < count; k++) {
        let x;
        let z;
        if (zone === 0) {
          x = FARM.x + (rng() - 0.5) * 44;
          z = 84 + rng() * 40;
        } else if (zone === 3) {
          z = -90 + rng() * 60;
          x = centerX(z) + (rng() - 0.5) * 50;
        } else {
          z = OBSTACLES[zone - 1].z - 3 - rng() * 21;
          x = centerX(z) + (rng() - 0.5) * 56;
        }
        if (zoneOf(x, z) !== zone || !isOpen(x, z, 2)) continue;
        make(x, z, 'ambient');
        made++;
      }
    });

    // The pack waits out of sight until the story calls it.
    for (let k = 0; k < PACK; k++) this.pack.push(make(0, 0, 'hidden'));
    for (const m of this.meshes) m.instanceColor.needsUpdate = true;
  }

  // The player bleated: goats nearby look up and answer.
  hear(gx, gz) {
    let n = 0;
    for (const g of this.goats) {
      if (g.mode !== 'ambient' && g.mode !== 'mill' && g.mode !== 'stand') continue;
      if (Math.hypot(g.x - gx, g.z - gz) > 16) continue;
      g.target = Math.atan2(g.x - gx, g.z - gz);
      if (g.mode !== 'stand' && g.state !== 'flee') {
        g.state = 'idle';
        g.timer = 1.5 + this.rng() * 2;
        g.graze = false;
      }
      if (n < 3 && this.rng() < 0.7) g.reply = 0.35 + n++ * 0.4 + this.rng() * 0.3;
    }
  }

  // --- what the story asks of the pack ---------------------------------------

  // Line the pack up around a point, facing along (dx, dz), ready to run.
  startStampede(x, z, dx, dz) {
    Object.assign(this.center, { x, z, dx, dz, speed: 0 });
    for (const g of this.pack) {
      do {
        g.ox = (this.rng() - 0.5) * 11;
        g.oz = (this.rng() - 0.5) * 17 - 1.5;
      } while (Math.abs(g.ox) < 1.3 && Math.abs(g.oz) < 1.8);
      g.mode = 'stampede';
      g.x = x - dz * g.ox + dx * g.oz;
      g.z = z + dx * g.ox + dz * g.oz;
      g.heading = g.target = Math.atan2(-dx, -dz);
    }
  }

  // Let the pack loose to graze around a point.
  release(x, z, rMin, rMax) {
    for (const g of this.pack) {
      for (let k = 0; k < 30; k++) {
        const a = this.rng() * 6.28;
        const r = rMin + this.rng() * (rMax - rMin);
        g.home.x = x + Math.cos(a) * r;
        g.home.z = z + Math.sin(a) * r;
        if (this.dry(g.home.x, g.home.z)) break;
      }
      g.mode = 'mill';
      g.roll = g.pitch = 0;
      g.state = 'walk';
      g.tx = g.home.x;
      g.tz = g.home.z;
      g.timer = 12;
    }
  }

  // Put the pack somewhere else at once, already grazing.
  scatter(x, z, rMin, rMax) {
    this.release(x, z, rMin, rMax);
    for (const g of this.pack) {
      g.x = g.home.x;
      g.z = g.home.z;
      g.state = 'idle';
      g.timer = this.rng() * 4;
      g.heading = g.target = this.rng() * 6.28;
    }
  }

  // Send every goat of the pack to its place on a heart; halfWidth is in world units.
  formHeart(cx, cz, halfWidth) {
    const curve = (t, k) => [16 * Math.sin(t) ** 3 * k, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * k];
    const along = (count, k) => {
      const pts = [];
      const n = 600;
      const len = [0];
      let prev = curve(0, k);
      for (let i = 1; i <= n; i++) {
        const p = curve((i / n) * Math.PI * 2, k);
        len.push(len[i - 1] + Math.hypot(p[0] - prev[0], p[1] - prev[1]));
        prev = p;
      }
      let j = 0;
      for (let c = 0; c < count; c++) {
        const want = (len[n] * c) / count;
        while (len[j] < want) j++;
        pts.push(curve((j / n) * Math.PI * 2, k));
      }
      return pts;
    };
    const k = halfWidth / 16;
    const outer = Math.round(PACK * 0.66);
    const pts = [...along(outer, k), ...along(PACK - outer, k * 0.62)];
    // Nearest goat takes each spot, so they do not all cross paths.
    const free = new Set(this.pack);
    for (const [hx, hy] of pts) {
      const tx = cx + hx;
      const tz = cz - hy - 2.5 * k;
      let best = null;
      let bd = Infinity;
      for (const g of free) {
        const d = (g.x - tx) ** 2 + (g.z - tz) ** 2;
        if (d < bd) {
          bd = d;
          best = g;
        }
      }
      free.delete(best);
      Object.assign(best, { mode: 'goto', tx, tz, face: Math.PI });
    }
  }

  get formed() {
    return this.pack.every((g) => g.mode === 'stand');
  }

  // Rings around the cake.
  dance(cx, cz) {
    const rings = [[7.6, 14], [10.6, 22], [13.6, 28]];
    let n = 0;
    rings.forEach(([r, count], ri) => {
      for (let c = 0; c < count && n < this.pack.length; c++, n++) {
        Object.assign(this.pack[n], { mode: 'dance', ring: r, a0: (c / count) * Math.PI * 2, dir: ri % 2 ? -1 : 1 });
      }
    });
    this.danceAt = { x: cx, z: cz };
  }

  dry(x, z) {
    return sampleHeight(x, z) > 1.0 && steepness(x, z) < 0.7;
  }

  valid(g, x, z) {
    if (g.mode !== 'ambient') return this.dry(x, z);
    if (islandR(x, z) > 0.82 || steepness(x, z) > 0.6) return false;
    if (zoneOf(x, z) !== g.zone) return false;
    for (const o of OBSTACLES) if (Math.abs(z - lineZ(o, x)) < o.half + 1.2) return false;
    return true;
  }

  // --- per frame ---------------------------------------------------------------

  wander(g, dt, player, dist, dx, dz) {
    const rng = this.rng;
    const low = player.pos.y - sampleHeight(player.pos.x, player.pos.z) < 1.6;
    if (g.state !== 'flee' && low && !player.carried && (dist < 1.4 || (dist < 2.6 && player.vel.length() > 2))) {
      g.state = 'flee';
      g.timer = 0.9 + rng() * 0.8;
      g.target = Math.atan2(-dx, -dz);
      this.startled++;
      if (rng() < 0.45) this.ui.bubble(SAY_FLEE[Math.floor(rng() * SAY_FLEE.length)], g.pos, 2.2, 1.5);
      this.onStartle?.(g);
    }
    if (dist < 1.0 && dist > 0.01) {
      const push = (1.0 - dist) * 0.8;
      const nx = g.x + (dx / dist) * push;
      const nz = g.z + (dz / dist) * push;
      if (this.valid(g, nx, nz)) {
        g.x = nx;
        g.z = nz;
      }
    }
    g.timer -= dt;
    let want = 0;
    if (g.state === 'flee') {
      want = 4.6;
      if (g.timer < 0) {
        g.state = 'idle';
        g.timer = 1 + rng() * 2;
        if (g.mode === 'ambient') Object.assign(g.home, { x: g.x, z: g.z });
      }
    } else if (g.state === 'walk') {
      const tx = g.tx - g.x;
      const tz = g.tz - g.z;
      const td = Math.hypot(tx, tz);
      if (td < 0.5 || g.timer < 0) {
        g.state = 'idle';
        g.timer = 1.5 + rng() * 4;
        g.graze = rng() < 0.7;
      } else {
        g.target = Math.atan2(-tx, -tz);
        want = td > 8 ? 4 : 1.2;
      }
    } else if (g.timer < 0) {
      const a = rng() * 6.28;
      const r = 2 + rng() * 6;
      const tx = g.home.x + Math.cos(a) * r;
      const tz = g.home.z + Math.sin(a) * r;
      if (this.valid(g, tx, tz)) {
        Object.assign(g, { tx, tz, state: 'walk', timer: 9 });
      } else {
        g.timer = 0.5;
      }
    }
    return want;
  }

  update(dt, player, time, beat) {
    const pp = player.pos;
    const c = this.center;
    for (const g of this.goats) {
      if (g.mode === 'hidden') continue;
      if (g.mode === 'puppet') {
        // Somebody else (the beach) moves and poses this one.
        this.write(g, g.legs || 0);
        continue;
      }
      const dx = g.x - pp.x;
      const dz = g.z - pp.z;
      const dist = Math.hypot(dx, dz);
      let want = 0;
      let hop = 0;
      let nod = 0;
      let turn = 4;
      let step = true;

      if (g.mode === 'stampede') {
        const wob = Math.sin(time * 2.3 + g.seed * 30) * 0.7;
        const tx = c.x - c.dz * (g.ox + wob) + c.dx * g.oz;
        const tz = c.z + c.dx * (g.ox + wob) + c.dz * g.oz;
        const k = 1 - Math.exp(-dt * 7);
        const nx = g.x + (tx - g.x) * k;
        const nz = g.z + (tz - g.z) * k;
        const vx = nx - g.x;
        const vz = nz - g.z;
        if (vx * vx + vz * vz > 1e-6) g.target = Math.atan2(-vx, -vz);
        g.x = nx;
        g.z = nz;
        g.speed = c.speed;
        hop = Math.abs(Math.sin(g.phase * 0.5)) * 0.45 * Math.min(1, c.speed / 6);
        turn = 12;
        step = false;
      } else if (g.mode === 'dance') {
        const a = g.a0 + g.dir * time * 0.42;
        g.x = this.danceAt.x + Math.cos(a) * g.ring;
        g.z = this.danceAt.z + Math.sin(a) * g.ring;
        const spin = Math.floor(beat / 8) % 2 === 1 && beat % 8 < 1 ? (beat % 1) * Math.PI * 2 : 0;
        g.heading = g.target = Math.atan2(g.x - this.danceAt.x, g.z - this.danceAt.z) + Math.sin(beat * Math.PI) * 0.55 * g.dir + spin;
        g.speed = 3;
        hop = Math.abs(Math.sin((beat + (g.i % 2) * 0.5) * Math.PI)) * 0.6;
        step = false;
      } else if (g.mode === 'goto') {
        const tx = g.tx - g.x;
        const tz = g.tz - g.z;
        const td = Math.hypot(tx, tz);
        if (td < 0.25) {
          g.mode = 'stand';
          g.speed = 0;
        } else {
          g.target = Math.atan2(-tx, -tz);
          want = Math.min(6, 1.5 + td * 1.4);
          turn = 10;
        }
      } else if (g.mode === 'stand') {
        g.target = g.face;
        hop = Math.max(0, Math.sin(time * 5 + g.seed * 20)) ** 8 * 0.3;
      } else {
        want = this.wander(g, dt, player, dist, dx, dz);
        if (g.state === 'flee') {
          hop = Math.abs(Math.sin(g.phase * 0.5)) * 0.4;
          turn = 12;
        }
        if (g.state === 'idle' && g.graze) nod = -0.85 + Math.sin(time * 5 + g.phase) * 0.06;
        if (g.reply >= 0) {
          g.reply -= dt;
          if (g.reply < 0) {
            this.ui.bubble(SAY_REPLY[Math.floor(this.rng() * SAY_REPLY.length)], g.pos, 2.2, 1.6);
            this.onReply?.(g);
          }
        }
      }

      if (step) {
        g.speed += (want - g.speed) * (1 - Math.exp(-dt * 6));
        if (g.speed > 0.05) {
          const nx = g.x - Math.sin(g.heading) * g.speed * dt;
          const nz = g.z - Math.cos(g.heading) * g.speed * dt;
          if (g.mode === 'goto' || this.valid(g, nx, nz)) {
            g.x = nx;
            g.z = nz;
          } else if (g.state === 'flee') {
            g.target += 1.6;
          } else {
            g.state = 'idle';
            g.timer = 1;
          }
        }
      }
      g.heading += wrap(g.target - g.heading) * (1 - Math.exp(-dt * turn));
      g.phase += dt * (2 + g.speed * 2.6);
      g.hop += (hop - g.hop) * (1 - Math.exp(-dt * 16));
      g.nod += (nod - g.nod) * (1 - Math.exp(-dt * 5));
      g.pos.set(g.x, Math.max(sampleHeight(g.x, g.z), 0.2) + g.hop, g.z);

      this.write(g, Math.sin(g.phase) * Math.min(1, g.speed / 1.5) * 0.7);
    }
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
  }

  // Six matrices: body, head, four legs. Diagonal legs swing together.
  write(g, swing) {
    _root.compose(g.pos, _q.setFromEuler(_e.set(g.pitch || 0, g.heading, g.roll || 0, 'YXZ')), _s.setScalar(g.scale));
    const i = g.i;
    this.meshes[0].setMatrixAt(i, _root);
    for (let p = 1; p < 6; p++) {
      const angle = p === 1 ? g.nod : p < 4 ? swing : -swing;
      _local.makeRotationX(angle).setPosition(this.pivots[p]);
      this.meshes[p].setMatrixAt(i, _out.multiplyMatrices(_root, _local));
    }
  }
}
