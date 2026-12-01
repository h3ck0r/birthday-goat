// Things that make the air feel alive: bursts, drifting petals, wind ribbons, gulls.
import * as THREE from 'three';
import { mulberry32 } from './noise.js';
import { WIND, sampleHeight, centerX } from './world.js';

const rng = mulberry32(99);
const rand = (a, b) => a + rng() * (b - a);

// --- burst particles -------------------------------------------------------

export class Particles {
  constructor(scene, n = 900) {
    this.n = n;
    this.pos = new Float32Array(n * 3).fill(-9999);
    this.col = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.grav = new Float32Array(n);
    this.next = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.26, vertexColors: true, sizeAttenuation: true }));
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.c = new THREE.Color();
  }

  spawn(x, y, z, vx, vy, vz, life, color, gravity = -12) {
    const i = this.next;
    this.next = (i + 1) % this.n;
    this.pos.set([x, y, z], i * 3);
    this.vel.set([vx, vy, vz], i * 3);
    this.c.set(color);
    this.col.set([this.c.r, this.c.g, this.c.b], i * 3);
    this.life[i] = life;
    this.grav[i] = gravity;
  }

  burst(x, y, z, count, colors, speed = 4, up = 5, life = 0.8, gravity = -12) {
    for (let k = 0; k < count; k++) {
      const a = rng() * 6.28;
      const s = speed * (0.3 + rng() * 0.7);
      this.spawn(x, y, z, Math.cos(a) * s, up * (0.4 + rng() * 0.8), Math.sin(a) * s, life * (0.6 + rng() * 0.6),
        colors[Math.floor(rng() * colors.length)], gravity);
    }
  }

  update(dt) {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const k = i * 3;
      if (this.life[i] <= 0) {
        this.pos[k + 1] = -9999;
        continue;
      }
      this.vel[k + 1] += this.grav[i] * dt;
      this.pos[k] += this.vel[k] * dt;
      this.pos[k + 1] += this.vel[k + 1] * dt;
      this.pos[k + 2] += this.vel[k + 2] * dt;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }
}

// --- petals and seeds carried by the wind -----------------------------------

export class Petals {
  constructor(scene, n = 240) {
    this.n = n;
    this.pos = new Float32Array(n * 3);
    this.seed = new Float32Array(n * 2);
    const col = new Float32Array(n * 3);
    const tones = [0xffffff, 0xffd9ea, 0xfff3b0, 0xd9f5a0, 0xffe9d0];
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      this.pos.set([rand(-35, 35), rand(0.5, 8), rand(-28, 28)], i * 3);
      this.seed.set([rng() * 6.28, rand(0.6, 1.4)], i * 2);
      c.set(tones[i % tones.length]);
      col.set([c.r, c.g, c.b], i * 3);
    }
    this.world = new Float32Array(n * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.world, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.17, vertexColors: true, sizeAttenuation: true }));
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  update(dt, time, cx, cz) {
    for (let i = 0; i < this.n; i++) {
      const k = i * 3;
      const ph = this.seed[i * 2];
      const sp = this.seed[i * 2 + 1];
      this.pos[k] += (WIND.x * 7 * sp + Math.sin(time * 1.3 + ph) * 0.8) * dt;
      this.pos[k + 2] += (WIND.y * 7 * sp + Math.cos(time * 1.1 + ph) * 0.8) * dt;
      this.pos[k + 1] += Math.sin(time * 2 + ph * 3) * 0.6 * dt;
      if (this.pos[k] > 35) this.pos[k] -= 70;
      if (this.pos[k + 2] > 28) this.pos[k + 2] -= 56;
      const x = cx + this.pos[k];
      const z = cz + this.pos[k + 2];
      this.world[k] = x;
      this.world[k + 1] = Math.max(sampleHeight(x, z), 0) + Math.min(Math.max(this.pos[k + 1], 0.4), 9);
      this.world[k + 2] = z;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
  }
}

// --- wind ribbons: white curls that sweep over the grass --------------------

const SEG = 26;

class Ribbon {
  constructor(scene, mat) {
    this.pos = new Float32Array((SEG + 1) * 2 * 3);
    const idx = [];
    for (let i = 0; i < SEG; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.wait = rand(0.5, 5);
    this.head = 0;
    this.ox = this.oz = 0;
  }

  start(cx, cz) {
    this.ox = cx - WIND.x * rand(16, 26) - WIND.y * rand(-20, 20);
    this.oz = cz - WIND.y * rand(16, 26) + WIND.x * rand(-16, 16);
    this.head = 0;
    this.len = rand(34, 48);
    this.loopAt = rand(8, 20);
    this.loopR = rand(1.2, 2.2) * (rng() < 0.5 ? -1 : 1);
    this.ph = rng() * 6.28;
    this.high = rand(1.6, 3.2);
    this.mesh.visible = true;
  }

  point(u, out) {
    const a = 6.283 * Math.min(1, Math.max(0, (u - this.loopAt) / 6));
    const s = a * a * (3 - 2 * a / 6.283) / 6.283; // eased angle
    const sway = Math.sin(u * 0.2 + this.ph) * 2.0;
    const along = u + Math.abs(this.loopR) * Math.sin(s);
    const side = sway + this.loopR * (1 - Math.cos(s));
    out.x = this.ox + WIND.x * along - WIND.y * side;
    out.z = this.oz + WIND.y * along + WIND.x * side;
    out.y = Math.max(sampleHeight(out.x, out.z), 0) + this.high + Math.sin(u * 0.33 + this.ph) * 0.5;
  }

  update(dt, cx, cz) {
    if (!this.mesh.visible) {
      this.wait -= dt;
      if (this.wait < 0) this.start(cx, cz);
      return;
    }
    this.head += dt * 17;
    if (this.head > this.len + SEG * 0.36) {
      this.mesh.visible = false;
      this.wait = rand(1.5, 6);
      return;
    }
    const a = { x: 0, y: 0, z: 0 };
    const b = { x: 0, y: 0, z: 0 };
    for (let i = 0; i <= SEG; i++) {
      const u = Math.min(Math.max(this.head - i * 0.36, 0), this.len);
      this.point(u, a);
      this.point(u + 0.2, b);
      let tx = b.x - a.x;
      let tz = b.z - a.z;
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl;
      tz /= tl;
      const w = 0.11 * Math.sin((Math.PI * i) / SEG);
      const k = i * 6;
      this.pos[k] = a.x - tz * w;
      this.pos[k + 1] = a.y;
      this.pos[k + 2] = a.z + tx * w;
      this.pos[k + 3] = a.x + tz * w;
      this.pos[k + 4] = a.y;
      this.pos[k + 5] = a.z - tx * w;
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
  }
}

export class WindRibbons {
  constructor(scene, n = 5) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide,
    });
    this.list = Array.from({ length: n }, () => new Ribbon(scene, mat));
  }
  update(dt, cx, cz) {
    for (const r of this.list) r.update(dt, cx, cz);
  }
}

// --- gulls -------------------------------------------------------------------

export class Gulls {
  constructor(scene, n = 7) {
    this.birds = [];
    const white = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const grey = new THREE.MeshLambertMaterial({ color: 0xb8c0c8 });
    for (let i = 0; i < n; i++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.9), white);
      const beak = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.2), new THREE.MeshLambertMaterial({ color: 0xf2a53c }));
      beak.position.z = -0.52;
      g.add(body, beak);
      const wings = [-1, 1].map((s) => {
        const pivot = new THREE.Group();
        pivot.position.x = s * 0.14;
        const wing = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.07, 0.42), white);
        wing.position.x = s * 0.55;
        const tip = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.07, 0.34), grey);
        tip.position.x = s * 1.2;
        wing.castShadow = tip.castShadow = true;
        pivot.add(wing, tip);
        g.add(pivot);
        return pivot;
      });
      const z = rand(-130, 125);
      const side = i % 2 ? 1 : -1;
      this.birds.push({
        g, wings, cx: centerX(z) + side * rand(18, 46), cz: z, r: rand(10, 24), y: rand(9, 15),
        a: rng() * 6.28, w: rand(0.22, 0.4) * (rng() < 0.5 ? -1 : 1), ph: rng() * 6,
      });
      scene.add(g);
    }
  }

  update(dt, time) {
    for (const b of this.birds) {
      b.a += b.w * dt;
      const x = b.cx + Math.cos(b.a) * b.r;
      const z = b.cz + Math.sin(b.a) * b.r * 1.4;
      const y = Math.max(sampleHeight(b.cx, b.cz), 4) + b.y + Math.sin(time * 0.7 + b.ph) * 1.2;
      const tx = -Math.sin(b.a) * b.r * Math.sign(b.w);
      const tz = Math.cos(b.a) * b.r * 1.4 * Math.sign(b.w);
      b.g.position.set(x, y, z);
      b.g.rotation.set(0, Math.atan2(-tx, -tz), -0.35 * Math.sign(b.w), 'YXZ');
      const glide = Math.sin(time * 0.5 + b.ph) > 0.2 ? 0.25 : 1;
      const flap = Math.sin(time * 8 + b.ph) * 0.6 * glide + 0.15;
      b.wings[0].rotation.z = -flap;
      b.wings[1].rotation.z = flap;
    }
  }
}

// --- hearts: little sprites that float up and fade -----------------------------

function heartTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.translate(32, 34);
  g.beginPath();
  g.moveTo(0, 20);
  g.bezierCurveTo(-34, -4, -18, -30, 0, -12);
  g.bezierCurveTo(18, -30, 34, -4, 0, 20);
  g.closePath();
  g.fillStyle = '#ff3d6e';
  g.fill();
  g.lineWidth = 4;
  g.strokeStyle = '#ffffff';
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.75)';
  g.beginPath();
  g.ellipse(-10, -10, 5, 3.4, -0.6, 0, 6.3);
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Hearts {
  constructor(scene, n = 260) {
    this.n = n;
    this.pos = new Float32Array(n * 3).fill(-9999);
    this.life = new Float32Array(n);
    this.age = new Float32Array(n);
    this.vel = new Float32Array(n * 3);
    this.seed = new Float32Array(n);
    this.fade = new Float32Array(n);
    this.next = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('aFade', new THREE.BufferAttribute(this.fade, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: heartTexture() }, uSize: { value: 1 } },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute float aFade;
        uniform float uSize;
        varying float vFade;
        void main() {
          vFade = aFade;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = uSize * (0.55 + 0.45 * aFade) / -mv.z;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        varying float vFade;
        void main() {
          vec4 c = texture2D(uMap, vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y));
          if (c.a < 0.05) discard;
          gl_FragColor = vec4(c.rgb, c.a * smoothstep(0.0, 0.3, vFade));
          #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  // A few hearts around a point.
  puff(x, y, z, count = 3, spread = 0.6) {
    for (let k = 0; k < count; k++) {
      const i = this.next;
      this.next = (i + 1) % this.n;
      this.pos.set([x + (rng() - 0.5) * spread * 2, y + rng() * 0.5, z + (rng() - 0.5) * spread * 2], i * 3);
      this.vel.set([(rng() - 0.5) * 0.8, 1.1 + rng() * 1.1, (rng() - 0.5) * 0.8], i * 3);
      this.life[i] = 1.3 + rng() * 0.8;
      this.age[i] = 0;
      this.seed[i] = rng() * 6.28;
    }
  }

  update(dt, time, pixelHeight) {
    // World size of a heart is about 0.8 units whatever the screen.
    this.points.material.uniforms.uSize.value = pixelHeight * 0.95;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      this.age[i] += dt;
      const k = i * 3;
      if (this.age[i] >= this.life[i]) {
        this.life[i] = 0;
        this.pos[k + 1] = -9999;
        this.fade[i] = 0;
        continue;
      }
      this.pos[k] += (this.vel[k] + Math.sin(time * 3 + this.seed[i]) * 0.5) * dt;
      this.pos[k + 1] += this.vel[k + 1] * dt;
      this.pos[k + 2] += this.vel[k + 2] * dt;
      this.fade[i] = Math.min(1, (this.life[i] - this.age[i]) / 0.5) * Math.min(1, this.age[i] / 0.15);
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.aFade.needsUpdate = true;
  }
}
