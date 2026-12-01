// The ocean with rolling swell and shore foam, and the morning sky dome.
import * as THREE from 'three';
import { BOUNDS, SUN_DIR } from './world.js';

export const HORIZON = new THREE.Color(0xffdcb8);

// Colours as the screen shows them, for shaders that skip tone mapping.
const display = (c) => c.clone().convertLinearToSRGB();

export function createOcean(heightTex, fog) {
  const geo = new THREE.PlaneGeometry(900, 900, 300, 300);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uHeight: { value: heightTex },
      uMin: { value: new THREE.Vector2(BOUNDS.minX, BOUNDS.minZ) },
      uSize: { value: new THREE.Vector2(BOUNDS.maxX - BOUNDS.minX, BOUNDS.maxZ - BOUNDS.minZ) },
      uSun: { value: SUN_DIR.clone() },
      uDeep: { value: new THREE.Color(0x0f5a9c) },
      uMid: { value: new THREE.Color(0x1787be) },
      uShallow: { value: new THREE.Color(0x45d2c6) },
      uFogColor: { value: fog.color },
      uFogDisplay: { value: fog.color.clone().convertLinearToSRGB() },
      uFogNear: { value: fog.near },
      uFogFar: { value: fog.far },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorld;
      varying float vWave;

      float swell(vec2 p, float t) {
        float rise = 0.75 + 0.45 * sin(t * 0.31 + p.x * 0.011 - p.y * 0.007);
        float h = 0.0;
        h += 0.62 * rise * sin(dot(p, vec2(-0.97, 0.24)) * 0.165 + t * 0.95);
        h += 0.34 * sin(dot(p, vec2(-0.55, -0.83)) * 0.27 + t * 1.25 + 1.3);
        h += 0.16 * sin(dot(p, vec2(0.29, 0.96)) * 0.48 + t * 1.7 + 4.0);
        return h;
      }

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float h = swell(wp.xz, uTime);
        wp.y += h;
        vWave = h;
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform sampler2D uHeight;
      uniform vec2 uMin;
      uniform vec2 uSize;
      uniform vec3 uSun;
      uniform vec3 uDeep;
      uniform vec3 uMid;
      uniform vec3 uShallow;
      uniform vec3 uFogColor;
      uniform vec3 uFogDisplay;
      uniform float uFogNear;
      uniform float uFogFar;
      varying vec3 vWorld;
      varying float vWave;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float swell(vec2 p, float t) {
        float rise = 0.75 + 0.45 * sin(t * 0.31 + p.x * 0.011 - p.y * 0.007);
        float h = 0.0;
        h += 0.62 * rise * sin(dot(p, vec2(-0.97, 0.24)) * 0.165 + t * 0.95);
        h += 0.34 * sin(dot(p, vec2(-0.55, -0.83)) * 0.27 + t * 1.25 + 1.3);
        h += 0.16 * sin(dot(p, vec2(0.29, 0.96)) * 0.48 + t * 1.7 + 4.0);
        h += 0.05 * sin(dot(p, vec2(0.8, -0.6)) * 1.3 + t * 2.6);
        h += 0.04 * sin(dot(p, vec2(-0.3, 0.95)) * 2.1 + t * 3.1);
        return h;
      }

      void main() {
        vec2 p = vWorld.xz;
        vec2 uv = (p - uMin) / uSize;
        float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
        float ground = mix(-8.0, texture2D(uHeight, clamp(uv, 0.0, 1.0)).r, inside);

        float e = 0.6;
        float h0 = swell(p, uTime);
        float hx = swell(p + vec2(e, 0.0), uTime);
        float hz = swell(p + vec2(0.0, e), uTime);
        vec3 n = normalize(vec3(h0 - hx, e, h0 - hz));

        float shallow = smoothstep(-8.0, -0.6, ground);
        vec3 col = mix(uDeep, uMid, smoothstep(-0.9, 1.0, vWave));
        col = mix(col, uShallow, shallow * shallow * 0.85);

        float light = dot(n, uSun);
        col *= 0.78 + 0.5 * light;

        vec3 view = normalize(cameraPosition - vWorld);
        float fres = pow(1.0 - max(dot(n, view), 0.0), 3.0);
        col = mix(col, mix(uMid, uFogColor, 0.5), fres * 0.45);

        // Sun glitter, chunky like the rest of the world.
        vec3 r = reflect(-uSun, n);
        float spec = pow(max(dot(r, view), 0.0), 90.0);
        float sparkle = step(0.55, noise(p * 1.7 + uTime * 0.8));
        col += vec3(1.0, 0.86, 0.62) * spec * (0.6 + sparkle) * 1.4;

        // Foam on the crests of the big swell.
        float crestN = noise(p * 0.55 + vec2(uTime * 0.35, 0.0));
        float far = length(cameraPosition.xz - p);
        float crest = smoothstep(0.74, 0.9, vWave * 0.75 + crestN * 0.38) * (1.0 - smoothstep(90.0, 260.0, far));
        // Foam where the water meets the rock, and rings rolling in.
        float shoreN = noise(p * 0.8 + uTime * 0.15);
        float lip = smoothstep(-1.9, -1.0, ground + vWave * 0.5 + shoreN * 0.7);
        float rings = smoothstep(-5.0, -1.2, ground) *
                      step(0.72, fract(ground * 0.5 + uTime * 0.26 + shoreN * 0.7)) *
                      step(0.45, shoreN + 0.1);
        float foam = clamp(crest * 0.8 + lip + rings * 0.5, 0.0, 1.0);
        col = mix(col, vec3(0.98, 0.99, 0.96), foam);

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        // Fog goes last and in display colours, the way the built-in materials do it.
        float dist = length(cameraPosition - vWorld);
        float fogF = smoothstep(uFogNear, uFogFar, dist);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogDisplay, fogF);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}

export function createSky() {
  const geo = new THREE.SphereGeometry(1100, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: false,
    uniforms: {
      uSun: { value: SUN_DIR.clone() },
      uHorizon: { value: display(HORIZON) },
      uMid: { value: display(new THREE.Color(0xa9d8f2)) },
      uZenith: { value: display(new THREE.Color(0x4f9fe0)) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uSun;
      uniform vec3 uHorizon;
      uniform vec3 uMid;
      uniform vec3 uZenith;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float y = max(d.y, 0.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.22, y));
        col = mix(col, uZenith, smoothstep(0.18, 0.75, y));
        float s = max(dot(d, uSun), 0.0);
        col += vec3(1.0, 0.72, 0.42) * pow(s, 6.0) * 0.45;
        col += vec3(1.0, 0.9, 0.7) * pow(s, 60.0) * 0.6;
        col += vec3(1.0, 0.97, 0.88) * smoothstep(0.9985, 0.9992, s) * 2.0;
        gl_FragColor = vec4(min(col, vec3(1.0)), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}
