// Things that fall out of the sky during the greeting: doughnuts that roll, cats that
// follow the goat and balloons for the party.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sampleHeight } from './world.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const X = new THREE.Vector3(1, 0, 0);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

class Pool {
  constructor(scene, geometry, material, max) {
    this.max = max;
    this.items = [];
    this.mesh = new THREE.InstancedMesh(geometry, material, max);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    for (let i = 0; i < max; i++) this.mesh.setMatrixAt(i, ZERO);
    this.mesh.setColorAt(0, _c.set(0xffffff));
    scene.add(this.mesh);
  }

  add(item, color) {
    if (this.items.length >= this.max) return null;
    item.i = this.items.length;
    item.scale = item.scale ?? 1;
    item.size = item.size ?? 1;
    item.leave = -1;
    this.mesh.setColorAt(item.i, _c.set(color));
    this.mesh.instanceColor.needsUpdate = true;
    this.items.push(item);
    return item;
  }

  // Shrink everything away, a few at a time.
  dismiss(spread = 1.2) {
    for (const it of this.items) if (it.leave < 0) it.leave = Math.random() * spread;
  }

  // Handles growing in and shrinking out; returns false once the item is gone.
  breathe(it, dt) {
    if (it.leave >= 0) {
      it.leave = Math.max(0, it.leave - dt);
      if (it.leave <= 0) it.scale = Math.max(0, it.scale - dt * 3.5);
    } else if (it.scale < 1) {
      it.scale = Math.min(1, it.scale + dt * 4);
    }
    return it.scale > 0 || it.leave > 0;
  }

  write(it, quat) {
    _m.compose(_p.set(it.x, it.y, it.z), quat, _s.setScalar(it.scale * it.size));
    this.mesh.setMatrixAt(it.i, _m);
  }

  flush() {
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  get alive() {
    return this.items.some((it) => it.scale > 0);
  }
}

// --- bagels and doughnuts ------------------------------------------------------

const DOUGH = [0xe2b274, 0xdcab6c, 0xe8bb80];
const GLAZES = [0xf58fb5, 0xf58fb5, 0x6b3f22, 0xfff3e0, 0xffd84d, 0x9be3c0, 0xb48cf0, 0xff7a5c];
const SPRINKLES = [0xffffff, 0xffe14d, 0x6fe36a, 0x4dc3ff, 0xff4d6d];
const R = 0.58;

// The top half of a doughnut: a shell of icing with sprinkles on it.
function glazeGeometry() {
  const torus = new THREE.TorusGeometry(0.4, 0.205, 8, 14).toNonIndexed();
  const src = torus.getAttribute('position');
  const pos = [];
  for (let i = 0; i < src.count; i += 3) {
    const z = (src.getZ(i) + src.getZ(i + 1) + src.getZ(i + 2)) / 3;
    if (z < 0.02) continue;
    for (let k = 0; k < 3; k++) pos.push(src.getX(i + k), src.getY(i + k), src.getZ(i + k));
  }
  const shell = new THREE.BufferGeometry();
  shell.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  shell.computeVertexNormals();
  shell.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(1), 3));
  const parts = [shell];
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + (i % 3) * 0.2;
    const r = 0.34 + (i % 3) * 0.06;
    const g = new THREE.BoxGeometry(0.11, 0.035, 0.035).toNonIndexed();
    g.rotateZ(i * 1.7);
    g.translate(Math.cos(a) * r, Math.sin(a) * r, 0.2 - Math.abs(r - 0.4) * 0.5);
    g.deleteAttribute('uv');
    const c = new THREE.Color(SPRINKLES[i % SPRINKLES.length]);
    const n = g.getAttribute('position').count;
    const col = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) col.set([c.r, c.g, c.b], k * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    parts.push(g);
  }
  return mergeGeometries(parts);
}

export class Bagels extends Pool {
  constructor(scene, max = 130) {
    const geo = new THREE.TorusGeometry(0.4, 0.19, 8, 14);
    super(scene, geo, new THREE.MeshLambertMaterial({ flatShading: true }), max);
    // Icing rides on the same matrices as the dough.
    this.glaze = new THREE.InstancedMesh(glazeGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), max);
    this.glaze.castShadow = true;
    this.glaze.frustumCulled = false;
    for (let i = 0; i < max; i++) this.glaze.setMatrixAt(i, ZERO);
    this.glaze.setColorAt(0, _c.set(0xffffff));
    scene.add(this.glaze);
  }

  // A ton of them over a point, each tumbling its own way.
  rain(x, z, count, radius) {
    for (let k = 0; k < count; k++) {
      const a = Math.random() * 6.28;
      const r = Math.sqrt(Math.random()) * radius;
      const b = this.add({
        x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, y: sampleHeight(x, z) + 22 + k * 0.45 + Math.random() * 6,
        vx: rand(-2, 2), vy: -rand(2, 8), vz: rand(-2, 2), yaw: Math.random() * 6.28, roll: Math.random() * 6,
        tilt: 0, state: 'fall', slow: 0, size: rand(0.85, 1.35), scale: 1,
        quat: new THREE.Quaternion().setFromEuler(_e.set(rand(0, 6.28), rand(0, 6.28), rand(0, 6.28))),
        spin: new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(), spinRate: rand(2, 8),
      }, pick(DOUGH));
      if (!b) return;
      this.glaze.setColorAt(b.i, _c.set(pick(GLAZES)));
      this.glaze.instanceColor.needsUpdate = true;
    }
  }

  write(it, quat) {
    super.write(it, quat);
    this.glaze.setMatrixAt(it.i, _m);
  }

  flush() {
    super.flush();
    this.glaze.instanceMatrix.needsUpdate = true;
  }

  update(dt, goat, onLand, onEat) {
    for (const b of this.items) {
      if (!this.breathe(b, dt)) {
        this.mesh.setMatrixAt(b.i, ZERO);
        this.glaze.setMatrixAt(b.i, ZERO);
        continue;
      }
      const ground = sampleHeight(b.x, b.z);
      if (b.state === 'fall') {
        b.vy -= 26 * dt;
        b.y += b.vy * dt;
        b.x += b.vx * dt;
        b.z += b.vz * dt;
        b.quat.premultiply(_q2.setFromAxisAngle(b.spin, b.spinRate * dt));
        if (b.y < ground + R * b.size) {
          b.y = ground + R * b.size;
          if (b.vy < -6) onLand?.(b);
          b.vy = -b.vy * 0.42;
          b.vx += rand(-3.5, 3.5);
          b.vz += rand(-3.5, 3.5);
          if (b.vy < 2.5) b.state = 'roll';
        }
      } else {
        // Rolling: downhill pulls, the grass slows.
        const gx = (sampleHeight(b.x + 0.6, b.z) - sampleHeight(b.x - 0.6, b.z)) / 1.2;
        const gz = (sampleHeight(b.x, b.z + 0.6) - sampleHeight(b.x, b.z - 0.6)) / 1.2;
        b.vx += (-gx * 11 - b.vx * 0.55) * dt;
        b.vz += (-gz * 11 - b.vz * 0.55) * dt;
        const dx = b.x - goat.pos.x;
        const dz = b.z - goat.pos.z;
        const d = Math.hypot(dx, dz);
        if (!b.eaten && d < 1.15 && Math.abs(goat.pos.y - ground) < 1.2) {
          // Goats eat everything, doughnuts first.
          b.eaten = true;
          b.leave = 0;
          this.eaten = (this.eaten || 0) + 1;
          onEat?.(b);
        }
        const sp = Math.hypot(b.vx, b.vz);
        b.x += b.vx * dt;
        b.z += b.vz * dt;
        if (sp > 0.3) {
          b.yaw = Math.atan2(-b.vz, b.vx);
          b.roll -= (sp * dt) / (R * b.size);
        }
        b.slow = sp < 0.7 ? b.slow + dt : 0;
        const lying = b.slow > 0.6 ? 1 : 0;
        b.tilt += (lying - b.tilt) * (1 - Math.exp(-dt * 5));
        b.y = ground + (R - 0.38 * b.tilt) * b.size;
        if (ground < 0.1 && b.leave < 0) b.leave = 0;
      }
      if (b.state !== 'fall') {
        // Upright while it rolls, then it tips over with the icing up.
        _q.setFromEuler(_e.set(0, b.yaw, b.roll, 'YXZ'));
        if (b.tilt > 0.01) _q.multiply(_q2.setFromAxisAngle(X, -b.tilt * Math.PI * 0.5));
        b.quat.slerp(_q, 1 - Math.exp(-dt * 16));
      }
      this.write(b, b.quat);
    }
    this.flush();
  }
}

// --- cats ------------------------------------------------------------------------

function box(x, y, z, w, h, d, color) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y + h / 2, z);
  const c = new THREE.Color(color);
  const n = g.getAttribute('position').count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

function catGeometry() {
  const F = 0xffffff;
  return mergeGeometries([
    box(0, 0.16, 0, 0.36, 0.3, 0.72, F),
    box(0, 0.3, -0.46, 0.4, 0.36, 0.34, F),
    box(-0.13, 0.66, -0.46, 0.11, 0.13, 0.1, F),
    box(0.13, 0.66, -0.46, 0.11, 0.13, 0.1, F),
    box(0, 0.36, 0.38, 0.09, 0.52, 0.09, F),
    box(-0.12, 0, -0.24, 0.1, 0.2, 0.1, F),
    box(0.12, 0, -0.24, 0.1, 0.2, 0.1, F),
    box(-0.12, 0, 0.26, 0.1, 0.2, 0.1, F),
    box(0.12, 0, 0.26, 0.1, 0.2, 0.1, F),
    box(-0.1, 0.48, -0.64, 0.08, 0.09, 0.02, 0x4a8a2a),
    box(0.1, 0.48, -0.64, 0.08, 0.09, 0.02, 0x4a8a2a),
    box(0, 0.4, -0.645, 0.07, 0.05, 0.02, 0xf08aa0),
  ]);
}

const CATS = [0xf2a25c, 0xf2a25c, 0x8f8f96, 0x3a3838, 0xfdf6ea, 0xe9c9a0, 0xb9b9c2, 0xd98a4a];
const MEOWS = ['Мяу!', 'Мяв!', 'Мр-р-р', 'Мяу-у-у!', 'Мур-мяу', '♥'];

export class Cats extends Pool {
  constructor(scene, ui, max = 60) {
    super(scene, catGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }), max);
    this.ui = ui;
  }

  rain(x, z, count, radius) {
    for (let k = 0; k < count; k++) {
      const a = Math.random() * 6.28;
      const r = Math.sqrt(Math.random()) * radius;
      this.add({
        x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, y: sampleHeight(x, z) + 20 + k * 0.7 + Math.random() * 4,
        vy: -rand(1, 5), heading: Math.random() * 6.28, state: 'fall', spot: Math.random() * 6.28,
        ring: rand(1.9, 5.2), phase: Math.random() * 6, hop: 0, say: rand(1, 9), size: rand(1.15, 1.6), scale: 1,
        pos: new THREE.Vector3(),
      }, pick(CATS));
    }
  }

  // The cat nearest to a point on the screen (CSS pixels), or null.
  pick(camera, sx, sy, reach = 52) {
    let best = null;
    let bd = reach;
    for (const c of this.items) {
      if (c.scale <= 0 || c.state === 'fall') continue;
      _p.set(c.x, c.y + 0.45, c.z).project(camera);
      if (_p.z > 1) continue;
      const d = Math.hypot((_p.x * 0.5 + 0.5) * window.innerWidth - sx, (-_p.y * 0.5 + 0.5) * window.innerHeight - sy);
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    return best;
  }

  // A happy little jump; the purring and the hearts are up to the caller.
  pet(c) {
    c.hop = 0.6;
    c.petT = 0.9;
    c.say = rand(6, 12);
    this.petted = (this.petted || 0) + 1;
  }

  // They go wherever she goes: drop every cat next to a point.
  bring(x, z) {
    for (const c of this.items) {
      const a = Math.random() * 6.28;
      const r = rand(3, 8);
      c.x = x + Math.cos(a) * r;
      c.z = z + Math.sin(a) * r;
      c.y = sampleHeight(c.x, c.z);
      c.state = 'seek';
      c.arrived = false;
    }
  }

  // A ring of cats that dances around a point.
  dance(x, z, radius) {
    this.danceAt = { x, z, radius };
  }

  update(dt, goat, onMeow, onLove, time = 0, beat = 0) {
    for (const c of this.items) {
      if (!this.breathe(c, dt)) {
        this.mesh.setMatrixAt(c.i, ZERO);
        continue;
      }
      const ground = Math.max(sampleHeight(c.x, c.z), 0.35);
      let spin = 0;
      if (this.danceAt && c.state !== 'fall') {
        // On the dance floor: round the cake, a hop on every beat, a twirl now and then.
        const d = this.danceAt;
        const a = c.spot - time * 0.55;
        const r = d.radius + (c.i % 2) * 1.3;
        const tx = d.x + Math.cos(a) * r;
        const tz = d.z + Math.sin(a) * r;
        const k = 1 - Math.exp(-dt * 3);
        c.x += (tx - c.x) * k;
        c.z += (tz - c.z) * k;
        c.petT = Math.max(0, (c.petT || 0) - dt);
        c.hop = Math.abs(Math.sin((beat + (c.i % 2) * 0.5) * Math.PI)) * 0.55 + c.petT * 0.8;
        const twirl = Math.floor(beat / 4) % 2 === c.i % 2 && beat % 4 < 1 ? (beat % 1) * Math.PI * 2 : 0;
        c.heading = Math.atan2(c.x - d.x, c.z - d.z) + Math.sin(beat * Math.PI) * 0.6 + twirl;
        c.y = Math.max(sampleHeight(c.x, c.z), 0.35) + 0.1 + c.hop;
        c.say -= dt;
        if (c.say < 0) {
          c.say = rand(4, 10);
          onLove?.(c, false);
        }
        c.pos.set(c.x, c.y, c.z);
        this.write(c, _q.setFromEuler(_e.set(0, c.heading, 0, 'YXZ')));
        continue;
      }
      if (c.state === 'fall') {
        c.vy -= 20 * dt;
        c.y += c.vy * dt;
        spin = c.y * 0.5;
        if (c.y < ground) {
          c.y = ground;
          c.state = 'seek';
          c.hop = 0.6;
          onMeow?.(c, true);
          if (Math.random() < 0.5) this.ui.bubble(pick(MEOWS), c.pos, 1.3, 1.3);
        }
      } else {
        // Walk to a place in the ring around the goat and sit there, looking at her.
        const tx = goat.pos.x + Math.cos(c.spot) * c.ring;
        const tz = goat.pos.z + Math.sin(c.spot) * c.ring;
        const dx = tx - c.x;
        const dz = tz - c.z;
        const d = Math.hypot(dx, dz);
        let want;
        if (d > 0.5) {
          const sp = Math.min(5.5, 1.5 + d * 0.9);
          c.x += (dx / d) * sp * dt;
          c.z += (dz / d) * sp * dt;
          want = Math.atan2(-dx, -dz);
          c.phase += dt * 12;
          c.hop = Math.abs(Math.sin(c.phase)) * 0.22;
        } else {
          want = Math.atan2(c.x - goat.pos.x, c.z - goat.pos.z);
          c.hop *= 1 - Math.min(1, dt * 8);
          if (c.petT > 0) {
            // Wriggles with delight for a moment after a pat.
            c.petT -= dt;
            c.hop = Math.abs(Math.sin(c.petT * 14)) * 0.3;
            want += Math.sin(c.petT * 20) * 0.5;
          }
          if (!c.arrived) {
            // Made it to her: hearts all round.
            c.arrived = true;
            c.hop = 0.4;
            onLove?.(c, true);
          }
          c.say -= dt;
          if (c.say < 0) {
            c.say = rand(5, 13);
            c.hop = 0.35;
            onLove?.(c, false);
            if (Math.random() < 0.6) {
              this.ui.bubble(pick(MEOWS), c.pos, 1.3, 1.3);
              onMeow?.(c, false);
            }
          }
        }
        let turn = want - c.heading;
        turn = ((turn + Math.PI) % 6.283 + 6.283) % 6.283 - Math.PI;
        c.heading += turn * (1 - Math.exp(-dt * 9));
        c.y = Math.max(sampleHeight(c.x, c.z), 0.35) + c.hop;
      }
      c.pos.set(c.x, c.y, c.z);
      this.write(c, _q.setFromEuler(_e.set(spin, c.heading, 0, 'YXZ')));
    }
    this.flush();
  }
}

// --- balloons ----------------------------------------------------------------------

const BALLOONS = [0xff6b7d, 0xffa24d, 0xffd84d, 0x8fdc6a, 0x62c8ff, 0xa894ff, 0xff8fd0];

export class Balloons extends Pool {
  constructor(scene, max = 46) {
    const geo = mergeGeometries([
      box(0, 0, 0, 0.62, 0.78, 0.62, 0xffffff),
      box(0, -0.12, 0, 0.16, 0.12, 0.16, 0xdddddd),
      box(0, -1.1, 0, 0.03, 1.0, 0.03, 0xfff6e4),
    ]);
    super(scene, geo, new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x2a2020 }), max);
    this.on = false;
  }

  start(x, z, radius) {
    this.on = true;
    this.at = { x, z, radius };
    while (this.items.length < this.max) {
      const b = this.add({ x: 0, y: 0, z: 0, vy: 0, sway: 0, size: 1, scale: 1 }, pick(BALLOONS));
      this.launch(b, true);
    }
  }

  launch(b, anywhere) {
    const a = Math.random() * 6.28;
    const r = rand(11, this.at.radius);
    b.x = this.at.x + Math.cos(a) * r;
    b.z = this.at.z + Math.sin(a) * r;
    b.y = sampleHeight(b.x, b.z) + (anywhere ? rand(0, 22) : 0.8);
    b.vy = rand(1.6, 3.2);
    b.sway = Math.random() * 6;
    b.size = rand(1.2, 1.9);
  }

  update(dt, time) {
    if (!this.on) return;
    for (const b of this.items) {
      b.y += b.vy * dt;
      b.x += Math.sin(time * 0.9 + b.sway) * 0.5 * dt + 0.5 * dt;
      if (b.y > sampleHeight(this.at.x, this.at.z) + 30) this.launch(b, false);
      this.write(b, _q.setFromEuler(_e.set(Math.sin(time * 1.3 + b.sway) * 0.12, b.sway, Math.cos(time * 1.1 + b.sway) * 0.12)));
    }
    this.flush();
  }
}
