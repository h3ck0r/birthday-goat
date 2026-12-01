// Wind-blown grass: instanced blades in chunks, bent in the vertex shader.
import * as THREE from 'three';
import { BOUNDS, WIND, sampleHeight, sampleDensity, grassColorAt, platforms } from './world.js';
import { mulberry32 } from './noise.js';

const CHUNK = 20;

export const grassUniforms = {
  uTime: { value: 0 },
  uGoat: { value: new THREE.Vector3(0, -100, 0) },
  uWind: { value: WIND.clone() },
};

function bladeGeometry() {
  const g = new THREE.InstancedBufferGeometry();
  const p = new Float32Array([-0.5, 0, 0, 0.5, 0, 0, -0.36, 0.5, 0, 0.36, 0.5, 0, 0, 1, 0]);
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
  g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
  return g;
}

function grassMaterial() {
  const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = grassUniforms.uTime;
    shader.uniforms.uGoat = grassUniforms.uGoat;
    shader.uniforms.uWind = grassUniforms.uWind;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        attribute vec3 aOffset;
        attribute vec4 aParams;
        attribute vec3 aColor;
        uniform float uTime;
        uniform vec3 uGoat;
        uniform vec2 uWind;
        varying float vBladeH;
        varying vec3 vBladeCol;
        varying float vGust;
        float gustAt(vec2 p, float t) {
          vec2 n = vec2(-uWind.y, uWind.x);
          float a = dot(p, uWind);
          float b = dot(p, n);
          float g = sin(a * 0.17 - t * 2.0 + sin(b * 0.08 + t * 0.35) * 1.7);
          g += 0.6 * sin(a * 0.071 - t * 1.15 + b * 0.05 + 2.0);
          g += 0.3 * sin(a * 0.43 - t * 3.3 + b * 0.21);
          return clamp(g / 1.9 * 0.5 + 0.5, 0.0, 1.0);
        }`
      )
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        float bh = position.y;
        float hgt = aParams.y;
        float rnd = aParams.w;
        float ca = cos(aParams.x);
        float sa = sin(aParams.x);
        vec3 bp = vec3(position.x * aParams.z * ca, bh * hgt, position.x * aParams.z * sa);
        vec2 wpos = aOffset.xz;
        float gust = gustAt(wpos, uTime);
        float flutter = sin(uTime * 6.5 + rnd * 40.0) * 0.07 * (0.35 + gust);
        float bend = (0.1 + 0.62 * gust * gust + flutter) * hgt;
        float k = bh * bh;
        vec2 lean = vec2(cos(rnd * 6.283), sin(rnd * 6.283)) * 0.2 * hgt;
        bp.xz += (uWind * bend + lean) * k;
        bp.y -= bend * bend * 0.45 / max(hgt, 0.05) * k;
        vec2 dg = wpos - uGoat.xz;
        float dl = length(dg);
        float press = smoothstep(1.5, 0.25, dl) * smoothstep(1.3, 0.1, uGoat.y - aOffset.y);
        bp.xz += dg / max(dl, 0.001) * press * 0.55 * k * hgt;
        bp.y *= 1.0 - press * 0.6;
        vec3 transformed = bp + aOffset;
        vBladeH = bh;
        vBladeCol = aColor;
        vGust = gust;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying float vBladeH;
        varying vec3 vBladeCol;
        varying float vGust;`
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        vec3 gBase = vBladeCol * vec3(0.4, 0.56, 0.42);
        vec3 gTip = vBladeCol * 1.12 + vec3(0.05, 0.06, 0.0);
        diffuseColor.rgb = mix(gBase, gTip, smoothstep(0.0, 0.9, vBladeH));
        diffuseColor.rgb += vec3(0.2, 0.2, 0.07) * vGust * vGust * vBladeH * vBladeH;`
      )
      .replace(
        '#include <normal_fragment_begin>',
        'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;'
      );
  };
  mat.customProgramCacheKey = () => 'goat-grass';
  return mat;
}

function onPlatform(x, z) {
  for (const p of platforms) if (x > p.minX && x < p.maxX && z > p.minZ && z < p.maxZ) return true;
  return false;
}

// perUnit: blades per square unit of open meadow.
export function createGrass(perUnit) {
  const group = new THREE.Group();
  const base = bladeGeometry();
  const mat = grassMaterial();
  const step = 1 / Math.sqrt(perUnit);
  const rng = mulberry32(4242);
  const col = new THREE.Color();
  const perChunk = Math.ceil(CHUNK / step) ** 2;
  const off = new Float32Array(perChunk * 3);
  const par = new Float32Array(perChunk * 4);
  const colors = new Float32Array(perChunk * 3);
  let total = 0;

  for (let cz = BOUNDS.minZ; cz < BOUNDS.maxZ; cz += CHUNK) {
    for (let cx = BOUNDS.minX; cx < BOUNDS.maxX; cx += CHUNK) {
      let n = 0;
      let minY = Infinity;
      let maxY = -Infinity;
      for (let z = cz; z < cz + CHUNK; z += step) {
        for (let x = cx; x < cx + CHUNK; x += step) {
          const px = x + rng() * step;
          const pz = z + rng() * step;
          const d = sampleDensity(px, pz);
          if (d < 0.02 || rng() > d) continue;
          if (onPlatform(px, pz)) continue;
          const y = sampleHeight(px, pz);
          off[n * 3] = px;
          off[n * 3 + 1] = y;
          off[n * 3 + 2] = pz;
          const tall = rng();
          par[n * 4] = rng() * Math.PI;
          par[n * 4 + 1] = (0.42 + tall * tall * 0.7) * (0.55 + 0.45 * d);
          par[n * 4 + 2] = 0.13 + rng() * 0.1;
          par[n * 4 + 3] = rng();
          grassColorAt(px, pz, col);
          const shade = 0.88 + rng() * 0.24;
          colors[n * 3] = col.r * shade;
          colors[n * 3 + 1] = col.g * shade;
          colors[n * 3 + 2] = col.b * shade;
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
          n++;
        }
      }
      if (n === 0) continue;
      const g = new THREE.InstancedBufferGeometry();
      g.index = base.index;
      g.setAttribute('position', base.getAttribute('position'));
      g.setAttribute('normal', base.getAttribute('normal'));
      g.setAttribute('aOffset', new THREE.InstancedBufferAttribute(off.slice(0, n * 3), 3));
      g.setAttribute('aParams', new THREE.InstancedBufferAttribute(par.slice(0, n * 4), 4));
      g.setAttribute('aColor', new THREE.InstancedBufferAttribute(colors.slice(0, n * 3), 3));
      g.instanceCount = n;
      const center = new THREE.Vector3(cx + CHUNK / 2, (minY + maxY) / 2, cz + CHUNK / 2);
      g.boundingSphere = new THREE.Sphere(center, Math.hypot(CHUNK * 0.75, (maxY - minY) / 2 + 2));
      const mesh = new THREE.Mesh(g, mat);
      mesh.receiveShadow = true;
      mesh.userData.center = center;
      group.add(mesh);
      total += n;
    }
  }
  group.userData.blades = total;
  return group;
}

// Hide chunks the fog would swallow anyway.
export function cullGrass(group, camera, maxDist) {
  const p = camera.position;
  for (const m of group.children) {
    const c = m.userData.center;
    m.visible = Math.hypot(c.x - p.x, c.z - p.z) < maxDist;
  }
}
