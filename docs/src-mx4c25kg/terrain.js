// The island mesh and a height texture the ocean reads to draw shore foam.
import * as THREE from 'three';
import { BOUNDS, GW, GH, heights, steepness, terrainColorAt } from './world.js';

export function createTerrain() {
  const pos = new Float32Array(GW * GH * 3);
  const col = new Float32Array(GW * GH * 3);
  const c = new THREE.Color();
  for (let j = 0; j < GH; j++) {
    for (let i = 0; i < GW; i++) {
      const k = j * GW + i;
      const x = BOUNDS.minX + i;
      const z = BOUNDS.minZ + j;
      const h = heights[k];
      pos[k * 3] = x;
      pos[k * 3 + 1] = h;
      pos[k * 3 + 2] = z;
      terrainColorAt(x, z, h, steepness(x, z), c);
      col[k * 3] = c.r;
      col[k * 3 + 1] = c.g;
      col[k * 3 + 2] = c.b;
    }
  }
  const idx = [];
  for (let j = 0; j < GH - 1; j++) {
    for (let i = 0; i < GW - 1; i++) {
      const a = j * GW + i;
      const b = a + 1;
      const d = a + GW;
      const e = d + 1;
      // Skip the deep seabed: the ocean covers it.
      if (heights[a] < -3 && heights[b] < -3 && heights[d] < -3 && heights[e] < -3) continue;
      if ((i + j) % 2 === 0) idx.push(a, d, b, b, d, e);
      else idx.push(a, d, e, a, e, b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

export function createHeightTexture() {
  const data = new Uint16Array(GW * GH);
  for (let k = 0; k < GW * GH; k++) data[k] = THREE.DataUtils.toHalfFloat(heights[k]);
  const tex = new THREE.DataTexture(data, GW, GH, THREE.RedFormat, THREE.HalfFloatType);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}
