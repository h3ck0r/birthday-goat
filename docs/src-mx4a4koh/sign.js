// The giant floating inscription at the start. It is made of blocks and bursts
// into a shower of them when the goat runs through it.
import * as THREE from 'three';
import { sampleHeight } from './world.js';
import { mulberry32 } from './noise.js';

const FONT = {
  Д: ['.###.', '.#.#.', '.#.#.', '.#.#.', '.#.#.', '#####', '#...#'],
  Е: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  Н: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  Ь: ['#....', '#....', '#....', '####.', '#...#', '#...#', '####.'],
  А: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  Р: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  О: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  Ж: ['#.#.#', '#.#.#', '.###.', '..#..', '.###.', '#.#.#', '#.#.#'],
  Я: ['.####', '#...#', '#...#', '.####', '..#.#', '.#..#', '#...#'],
  С: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  Т: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  І: ['.###.', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  Й: ['.#.#.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '#...#'],
  К: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  И: ['#...#', '#...#', '#..##', '#.#.#', '##..#', '#...#', '#...#'],
};
const COLORS = [0xff6b7d, 0xffa24d, 0xffd84d, 0x8fdc6a, 0x62c8ff, 0xa894ff, 0xff8fd0];
const GRAVITY = 22;

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

export class BigSign {
  // lines: array of strings; (x, z): the middle of the sign on the ground; px: block size.
  constructor(scene, lines, x, z, px = 0.42) {
    this.x = x;
    this.z = z;
    this.px = px;
    this.blocks = [];
    this.broken = false;
    this.gone = false;
    this.age = 0;
    this.revealT = -1;
    this.popped = 0;
    const rng = mulberry32(5);
    const base = sampleHeight(x, z) + 1.0;
    let letter = 0;
    this.width = 0;
    lines.forEach((line, li) => {
      const w = line.length * 6 - 1;
      this.width = Math.max(this.width, w * px);
      const rowY = base + (lines.length - 1 - li) * 9 * px;
      [...line].forEach((ch, ci) => {
        const glyph = FONT[ch];
        letter++;
        if (!glyph) return;
        const color = COLORS[letter % COLORS.length];
        for (let r = 0; r < 7; r++) {
          for (let c = 0; c < 5; c++) {
            if (glyph[r][c] !== '#') continue;
            this.blocks.push({
              x: x + (ci * 6 + c - w / 2 + 0.5) * px, y: rowY + (6 - r + 0.5) * px, z,
              vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, sx: 0, sy: 0, sz: 0,
              letter, color, wait: rng() * 0.25, life: 3 + rng() * 2, scale: 1,
            });
          }
        }
      });
    });
    this.letters = letter;
    this.top = base + lines.length * 9 * px;
    const mat = new THREE.MeshLambertMaterial({ emissive: 0x4a4038 });
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(px, px, px * 2.2), mat, this.blocks.length);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    this.blocks.forEach((b, i) => this.mesh.setColorAt(i, _c.set(b.color)));
    scene.add(this.mesh);
    this.update(0, 0);
  }

  // Letters pop in one after another.
  reveal() {
    if (this.revealT < 0) this.revealT = 0;
  }

  get revealed() {
    return this.revealT * 12 > this.letters + 1;
  }

  // Blow the sign apart away from a point.
  burst(fromX, fromZ) {
    if (this.broken) return;
    this.broken = true;
    const rng = mulberry32(11);
    for (const b of this.blocks) {
      const dx = b.x - fromX;
      const dist = Math.abs(dx) + 1;
      b.vx = (dx / dist) * (3 + rng() * 5) + (rng() - 0.5) * 4;
      b.vy = 6 + rng() * 9;
      b.vz = -(3 + rng() * 9) + (rng() - 0.5) * 3;
      b.sx = (rng() - 0.5) * 12;
      b.sy = (rng() - 0.5) * 12;
      b.sz = (rng() - 0.5) * 12;
      b.wait = Math.min(0.5, Math.abs(dx) * 0.03) + rng() * 0.08;
    }
    void fromZ;
  }

  update(dt, time, onLetter) {
    if (this.gone) return;
    this.age += dt;
    if (this.revealT >= 0 && !this.broken) {
      this.revealT += dt;
      const now = Math.min(this.letters, Math.floor(this.revealT * 12));
      if (now > this.popped) {
        this.popped = now;
        onLetter?.();
      }
    }
    let alive = 0;
    this.blocks.forEach((b, i) => {
      let bob = 0;
      if (!this.broken) {
        bob = Math.sin(time * 1.6 + b.letter * 0.55) * 0.16;
        const a = this.revealT < 0 ? 0 : Math.min(1, Math.max(0, (this.revealT * 12 - b.letter) / 3 + 0.34));
        b.scale = a < 1 ? a * (1 + 0.6 * Math.sin(a * Math.PI)) : 1;
      } else if (b.wait > 0) {
        b.wait -= dt;
      } else {
        b.vy -= GRAVITY * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
        b.rx += b.sx * dt;
        b.ry += b.sy * dt;
        b.rz += b.sz * dt;
        const ground = sampleHeight(b.x, b.z) + this.px * 0.5;
        if (b.y < ground) {
          b.y = ground;
          b.vy = -b.vy * 0.42;
          b.vx *= 0.7;
          b.vz *= 0.7;
          b.sx *= 0.6;
          b.sy *= 0.6;
          b.sz *= 0.6;
        }
        b.life -= dt;
        if (b.life < 0.5) b.scale = Math.max(0, b.life / 0.5);
      }
      if (b.scale > 0) alive++;
      _p.set(b.x, b.y + bob, b.z);
      _q.setFromEuler(_e.set(b.rx, b.ry, b.rz));
      _m.compose(_p, _q, _s.setScalar(b.scale));
      this.mesh.setMatrixAt(i, _m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.broken && alive === 0) {
      this.gone = true;
      this.mesh.visible = false;
    }
  }
}
