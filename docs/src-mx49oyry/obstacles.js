// What the obstacle lines of world.js look like: the fence, the hay and the stream.
import * as THREE from 'three';
import { makeSign } from './boxes.js';
import { mulberry32, hash2 } from './noise.js';
import {
  BOUNDS, OBSTACLES, lineZ, pathX, sampleHeight, HAY_STEP, hayStacked, addCircle,
} from './world.js';

const BASALT = [0x5c585c, 0x6a666a, 0x77726e, 0x64605c];
const WOOD = 0xa8774a;
const WOOD_LIGHT = 0xc79763;
const MIN_Y = 1.6;

const SIGNS = {
  fence: ['ФЕРМА', 'Кіз не випускати!'],
  hay: ['СІНО', 'Не їсти. Стрибати.'],
  stream: ['МІСТ З’ЇЛИ', 'КОЗИ'],
};

function fence(b, o) {
  let prev = null;
  for (let x = BOUNDS.minX; x <= BOUNDS.maxX; x += 1.8) {
    const z = lineZ(o, x);
    const y = sampleHeight(x, z);
    if (y < MIN_Y) {
      prev = null;
      continue;
    }
    b.box(x, y - 0.2, z, 0.2, 1.25, 0.2, WOOD);
    if (prev) {
      for (const h of [0.45, 0.85]) b.beam(prev.x, prev.y + h, prev.z, x, y + h, z, 0.13, 0.08, WOOD_LIGHT);
    }
    prev = { x, y, z };
  }
}

function hay(b, o) {
  for (let seg = 0; seg < (BOUNDS.maxX - BOUNDS.minX) / HAY_STEP; seg++) {
    const x = BOUNDS.minX + (seg + 0.5) * HAY_STEP;
    const z = lineZ(o, x);
    const y = sampleHeight(x, z) - 0.08;
    if (y < MIN_Y) continue;
    const rot = (hash2(seg, 5) - 0.5) * 0.25;
    b.box(x, y, z, 1.28, 1.05, 1.05, 0xe2bf5a, rot, 0.06);
    b.box(x, y + 0.45, z, 1.31, 0.13, 1.08, 0xc79f3f, rot, 0.03);
    if (hayStacked(seg, o.z)) {
      const r2 = rot + (hash2(seg, 9) - 0.5) * 0.4;
      b.box(x, y + 1.05, z, 1.24, 1.0, 1.0, 0xe9c968, r2, 0.06);
      b.box(x, y + 1.5, z, 1.27, 0.13, 1.03, 0xc79f3f, r2, 0.03);
    }
  }
}

function streamBanks(b, o) {
  const rng = mulberry32(88);
  for (let x = BOUNDS.minX; x <= BOUNDS.maxX; x += 0.7) {
    const side = rng() < 0.5 ? -1 : 1;
    const z = lineZ(o, x) + side * (2.0 + rng() * 0.6);
    const y = sampleHeight(x, z);
    if (y < MIN_Y + 1) continue;
    const roll = rng();
    if (roll < 0.3) {
      const s = 0.3 + rng() * 0.4;
      b.box(x, y - 0.1, z, s * 1.3, s, s, BASALT[Math.floor(rng() * 4)], rng() * 3);
    } else if (roll < 0.55) {
      const h = 0.9 + rng() * 0.7;
      b.box(x, y, z, 0.07, h, 0.07, 0x5f9a45);
      b.box(x, y + h, z, 0.13, 0.36, 0.13, 0x7a5233);
    }
  }
}

function streamWater(o) {
  const pos = [];
  const uv = [];
  const idx = [];
  const cx = pathX(o.z);
  let run = 0;
  for (let x = BOUNDS.minX; x <= BOUNDS.maxX; x += 1) {
    const z = lineZ(o, x);
    const y = sampleHeight(x, z);
    if (y < 0.3) {
      run = 0;
      continue;
    }
    const base = pos.length / 3;
    pos.push(x, y + 0.5, z - 2.0, x, y + 0.5, z + 2.0);
    uv.push(Math.abs(x - cx), 0, Math.abs(x - cx), 1);
    if (run > 0) idx.push(base - 2, base - 1, base, base, base - 1, base + 1);
    run++;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 } }]),
    side: THREE.DoubleSide,
    fog: true,
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      varying vec2 vUv;
      varying vec3 vWorld;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorld;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      void main() {
        float fall = smoothstep(0.25, 0.9, abs(dFdx(vWorld.y)) + abs(dFdy(vWorld.y)));
        float speed = mix(1.6, 5.0, fall);
        float streak = noise(vec2(vUv.x * 0.9 - uTime * speed, vUv.y * 5.0));
        float edge = smoothstep(0.32, 0.5, abs(vUv.y - 0.5));
        vec3 col = mix(vec3(0.07, 0.36, 0.62), vec3(0.16, 0.6, 0.74), streak);
        float foam = step(0.86, streak * 0.85 + edge * 0.4 + fall * 0.5);
        col = mix(col, vec3(0.97, 0.99, 1.0), foam * (0.55 + 0.45 * fall));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}

export function buildObstacles(batch, scene) {
  const by = Object.fromEntries(OBSTACLES.map((o) => [o.id, o]));
  fence(batch, by.fence);
  hay(batch, by.hay);
  streamBanks(batch, by.stream);

  // A signpost by the path in front of every obstacle.
  for (const o of OBSTACLES) {
    const x = pathX(o.z) + 3.4;
    const z = lineZ(o, x) + o.half + 2.6;
    const y = sampleHeight(x, z);
    batch.box(x, y - 0.2, z, 0.2, 1.7, 0.2, WOOD);
    addCircle(x, z, 0.5);
    const sign = makeSign(SIGNS[o.id], { w: 3.3, h: 1.35 });
    sign.position.set(x, y + 1.85, z + 0.05);
    sign.rotation.x = -0.5;
    scene.add(sign);
  }

  const water = streamWater(by.stream);
  scene.add(water);
  return { water };
}
