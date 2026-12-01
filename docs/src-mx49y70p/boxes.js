// Everything blocky in the world is a box in one instanced mesh.
import * as THREE from 'three';
import { mulberry32 } from './noise.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _d = new THREE.Vector3();
const _c = new THREE.Color();
const _e = new THREE.Euler();
const X_AXIS = new THREE.Vector3(1, 0, 0);

export class BoxBatch {
  constructor(seed = 1) {
    this.mats = [];
    this.cols = [];
    this.rng = mulberry32(seed);
  }

  push(color, jitter) {
    _m.toArray(this.mats, this.mats.length);
    _c.set(color);
    const k = 1 + (this.rng() - 0.5) * 2 * jitter;
    this.cols.push(_c.r * k, _c.g * k, _c.b * k);
  }

  // A box standing on height y, centred on x and z.
  box(x, y, z, w, h, d, color, rotY = 0, jitter = 0.06) {
    _p.set(x, y + h / 2, z);
    _q.setFromEuler(_e.set(0, rotY, 0));
    _s.set(w, h, d);
    _m.compose(_p, _q, _s);
    this.push(color, jitter);
  }

  // A beam between two points.
  beam(ax, ay, az, bx, by, bz, thickY, thickZ, color, jitter = 0.06) {
    _d.set(bx - ax, by - ay, bz - az);
    const len = _d.length();
    _d.divideScalar(len || 1);
    _p.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    _q.setFromUnitVectors(X_AXIS, _d);
    _s.set(len, thickY, thickZ);
    _m.compose(_p, _q, _s);
    this.push(color, jitter);
  }

  // Returns a function that places boxes in the local frame of a prop.
  stamp(ox, oy, oz, rot = 0, scale = 1) {
    const cs = Math.cos(rot);
    const sn = Math.sin(rot);
    return (lx, ly, lz, w, h, d, color, jitter) => {
      const x = ox + (lx * cs + lz * sn) * scale;
      const z = oz + (-lx * sn + lz * cs) * scale;
      this.box(x, oy + ly * scale, z, w * scale, h * scale, d * scale, color, rot, jitter);
    };
  }

  build({ shadows = true, material } = {}) {
    const n = this.mats.length / 16;
    const mesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      material || new THREE.MeshLambertMaterial(),
      n
    );
    mesh.instanceMatrix.array.set(this.mats);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.cols), 3);
    mesh.castShadow = shadows;
    mesh.receiveShadow = shadows;
    mesh.frustumCulled = false;
    return mesh;
  }
}

// A wooden board with text, leaning back so the camera above can read it.
export function makeSign(lines, { w = 3.2, h = 1.2, bg = '#f3dfae', ink = '#5a3418', edge = '#8a5a2b', checker = false } = {}) {
  const cw = 512;
  const ch = Math.round((cw * h) / w);
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const g = canvas.getContext('2d');
  g.fillStyle = edge;
  g.fillRect(0, 0, cw, ch);
  g.fillStyle = bg;
  g.fillRect(12, 12, cw - 24, ch - 24);
  if (checker) {
    const s = 13;
    for (let i = 0; i * s < cw; i++) {
      for (const row of [0, 1]) {
        g.fillStyle = (i + row) % 2 ? '#2d2a2a' : '#ffffff';
        g.fillRect(i * s, row * s, s, s);
        g.fillRect(i * s, ch - (row + 1) * s, s, s);
      }
    }
  }
  g.fillStyle = ink;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const pad = checker ? 56 : 34;
  const lineH = (ch - pad) / lines.length;
  lines.forEach((text, i) => {
    let size = Math.min(lineH * (checker ? 1.05 : 0.82), 120);
    g.font = `900 ${size}px Nunito, "Segoe UI", sans-serif`;
    const tw = g.measureText(text).width;
    if (tw > cw - 60) size *= (cw - 60) / tw;
    g.font = `900 ${size}px Nunito, "Segoe UI", sans-serif`;
    g.fillText(text, cw / 2, pad / 2 + lineH * (i + 0.5) + size * 0.04);
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const side = new THREE.MeshLambertMaterial({ color: edge });
  const front = new THREE.MeshLambertMaterial({ map: tex });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), [side, side, side, side, front, side]);
  mesh.castShadow = true;
  return mesh;
}
