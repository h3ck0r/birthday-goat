// Boot, the frame loop, the camera, and the glue between the goat and everything else.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { bakeWorld, OBSTACLES, START, SUMMIT, SUN_DIR, WIND, sampleHeight, circles } from './world.js';
import { createTerrain, createHeightTexture } from './terrain.js';
import { createGrass, cullGrass, grassUniforms } from './grass.js';
import { createOcean, createSky, HORIZON } from './ocean.js';
import { BoxBatch } from './boxes.js';
import { buildNature, buildFlowers, buildClouds } from './nature.js';
import { buildFarm } from './farm.js';
import { buildObstacles } from './obstacles.js';
import { Goat } from './goat.js';
import { Herd } from './herd.js';
import { BigSign } from './sign.js';
import { Bagels, Cats, Balloons } from './toys.js';
import { DeleteButton, Party, Gift, createDreamHouse } from './party.js';
import { Postcard } from './card.js';
import { BeachLife, reserveBeach } from './beach.js';
import { Particles, Petals, WindRibbons, Gulls, Hearts } from './fx.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { UI } from './ui.js';
import { Story, HOUSE } from './story.js';

const RANKS = ['Домашня коза', 'Коза-втікачка', 'Коза-спортсменка', 'Літаюча коза'];
const CLEARED = {
  fence: ['Паркан? Який паркан?', 'Козюля втекла з ферми. Фермер ще спить.'],
  hay: ['Сіно перестрибнуте, а не з’їдене', 'Сила волі: неймовірна.'],
  stream: ['Сухі копита!', 'Кози не плавають. Кози літають.'],
};
const BONKS = [
  'Бум! Розженися і стрибай вище', 'Ой! Перешкода виграла цей раунд',
  'Майже! Тисни СТРИБОК на бігу', 'Ріжки цілі? Тоді ще раз!',
];
const TOO_HIGH = { hay: 'Подвійний тюк зависокий — шукай одинарний' };
const SPLASHES = ['Плюх! Мокра коза — сумна коза', 'Міст з’їли кози. Доведеться стрибати!'];
const OCEANS = ['Кози літають… але тільки вниз', 'Купатися будемо потім!'];
const BLEATS = ['Ме-е-е!', 'Ме!', 'МЕ-Е-Е!', 'Ме-е?'];
const pick = (list) => list[Math.floor(Math.random() * list.length)];

const coarse = matchMedia('(pointer: coarse)').matches;
const low = coarse || (navigator.hardwareConcurrency || 8) <= 4;

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !low, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, low ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;

const scene = new THREE.Scene();
scene.background = HORIZON;
scene.fog = new THREE.Fog(HORIZON, 60, 430);
const camera = new THREE.PerspectiveCamera(46, 1, 0.5, 2600);

// Morning light: a low warm sun and a cool sky fill.
const sun = new THREE.DirectionalLight(0xffcf98, 3.1);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(low ? 1024 : 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.07;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 320;
scene.add(sun, sun.target);
const sky = new THREE.HemisphereLight(0xcfe6ff, 0x86a35c, 1.3);
scene.add(sky);
let dim = 1;
let dimTarget = 1;

const lightRight = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), SUN_DIR).normalize();
const lightUp = new THREE.Vector3().crossVectors(SUN_DIR, lightRight).normalize();
let shadowHalf = 0;
function setShadowSize(half) {
  if (half === shadowHalf) return;
  shadowHalf = half;
  const c = sun.shadow.camera;
  c.left = c.bottom = -half;
  c.right = c.top = half;
  c.updateProjectionMatrix();
}
const tmp = new THREE.Vector3();
function aimSun(center) {
  // Snap to shadow texels so the shadows do not shimmer as the goat walks.
  const texel = (shadowHalf * 2) / sun.shadow.mapSize.x;
  const r = Math.round(center.dot(lightRight) / texel) * texel;
  const u = Math.round(center.dot(lightUp) / texel) * texel;
  const d = center.dot(SUN_DIR);
  tmp.set(0, 0, 0).addScaledVector(lightRight, r).addScaledVector(lightUp, u).addScaledVector(SUN_DIR, d);
  sun.target.position.copy(tmp);
  sun.position.copy(tmp).addScaledVector(SUN_DIR, 160);
}

const ui = new UI(OBSTACLES.length);
const input = new Input();
const sound = new Sound();
const goat = new Goat();
const cam = { mode: 'title', zoom: 1, fit: 1, shake: 0, orbit: null, snap: true, party: false };
const SIGN_Z = 90;
let clock = 0;
let ocean, grass, herd, particles, petals, ribbons, gulls, farm, obst, clouds;
let sign, bagels, cats, balloons, button, house, party, story, hearts, gift, card, beach;

function refreshRank(pop) {
  ui.setRank(RANKS[Math.min(goat.level, RANKS.length - 1)], Math.round((goat.apex / 1.35) * 100), pop);
  ui.setProgress(goat.cleared);
}

async function boot() {
  try {
    await document.fonts.load('900 40px Nunito', 'ФІНІШ');
  } catch {
    // Signs fall back to the system font.
  }
  bakeWorld();
  scene.add(createTerrain());
  ocean = createOcean(createHeightTexture(), scene.fog);
  scene.add(ocean, createSky());

  // Keep the stage clear where the sign floats and where the party will be.
  circles.push({ x: START.x, z: SIGN_Z + 3, r: 15, soft: true }, { x: SUMMIT.x, z: SUMMIT.z, r: 26, soft: true });

  reserveBeach();

  const batch = new BoxBatch(7);
  farm = buildFarm(batch, scene);
  obst = buildObstacles(batch, scene);
  house = createDreamHouse(scene, HOUSE.x, HOUSE.z);
  buildNature(batch);
  scene.add(batch.build());
  scene.add(buildFlowers());
  clouds = buildClouds();
  scene.add(clouds);

  grass = createGrass(low ? 9 : 20);
  scene.add(grass);

  const gltf = await new GLTFLoader().loadAsync('./assets/Goat.gltf');
  herd = new Herd(scene, gltf.scene, ui);
  herd.onReply = () => sound.baa();
  herd.onStartle = () => Math.random() < 0.5 && sound.baa();
  goat.attach(gltf.scene);
  goat.reset();
  goat.root.visible = false;
  scene.add(goat.root);

  particles = new Particles(scene, 2400);
  petals = new Petals(scene, low ? 140 : 260);
  ribbons = new WindRibbons(scene, 5);
  gulls = new Gulls(scene, 7);
  hearts = new Hearts(scene);
  sign = new BigSign(scene, ['ДЕНЬ', 'НАРОДЖЕННЯ', 'АНАСТАСІЙКИ'], START.x, SIGN_Z);
  bagels = new Bagels(scene);
  cats = new Cats(scene, ui);
  balloons = new Balloons(scene);
  button = new DeleteButton(scene);
  party = new Party(scene, SUMMIT.x, SUMMIT.z);
  gift = new Gift(scene);
  beach = new BeachLife(scene);
  card = new Postcard();
  await card.load('./assets/card.png');
  card.bind(canvas);

  story = new Story({
    goat, herd, ui, sound, input, particles, hearts, sign, bagels, cats, balloons, button, house, party, gift, card, beach, cam, camera,
    setDim: (v) => (dimTarget = v),
  });
  input.onTap = (x, y) => story.tap(x, y);
  window.game = { story, goat, herd, cam, camera, scene, renderer, input, sound, start };

  resize();
  refreshRank(false);
  ui.showStart();
  ui.hideLoading();
  renderer.setAnimationLoop(frame);
}

function start() {
  if (story.phase !== 'start') return;
  sound.start();
  ui.hideStart();
  story.begin();
}

document.getElementById('playBtn').addEventListener('click', start);
// Every later tap makes sure the sound is still awake (phones put it to sleep readily).
for (const type of ['pointerdown', 'touchend', 'keydown']) {
  window.addEventListener(type, () => sound.ctx && sound.wake(), { passive: true });
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && sound.ctx && sound.ctx.state !== 'running') sound.ctx.resume().catch(() => {});
});
document.getElementById('againBtn').addEventListener('click', () => location.reload());
document.getElementById('cardBtn').addEventListener('click', () => story.showCard(!card.shown));
document.getElementById('muteBtn').addEventListener('click', (e) => {
  sound.setMuted(!sound.muted);
  e.currentTarget.textContent = sound.muted ? '🔇' : '🔊';
});

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

// --- what happens to the goat ------------------------------------------------

const DUST = [0xd9c08a, 0xb9d77a, 0xe9dcb8];
const SPARK = [0xfff3b0, 0xffd166, 0xffffff, 0xb5f08a];
const WATER = [0xbfeef5, 0xffffff, 0x7fd4e6];

function handleEvents() {
  const p = goat.pos;
  for (const e of goat.events) {
    if (e.type === 'jump') {
      sound.jump();
      particles.burst(p.x, p.y + 0.15, p.z, 6, DUST, 2.2, 1.6, 0.4);
    } else if (e.type === 'land') {
      if (e.hard > 5) {
        sound.land();
        particles.burst(p.x, p.y + 0.15, p.z, 9, DUST, 3, 1.8, 0.45);
      }
    } else if (e.type === 'bonk') {
      sound.bonk();
      cam.shake = 0.25;
      ui.bubble('Бум!', goat.pos, 2.8, 0.8, 'goat');
      ui.hint((e.tooHigh && TOO_HIGH[e.id]) || pick(BONKS), 3.2);
    } else if (e.type === 'push') {
      if (e.id) ui.hint((e.tooHigh && TOO_HIGH[e.id]) || 'Розженися і тисни СТРИБОК — прямо на бігу!', 3.5);
    } else if (e.type === 'clear') {
      goat.levelUp();
      const [title, sub] = CLEARED[e.id];
      ui.toast(title, sub, `⬆ Стрибок вищий · Біг швидший · Тепер вона «${RANKS[Math.min(goat.level, RANKS.length - 1)]}»`);
      refreshRank(true);
      sound.levelUp();
      sound.bleat(1.1);
      goat.bleat();
      ui.bubble(pick(BLEATS), goat.pos, 2.8, 1.3, 'goat');
      particles.burst(p.x, p.y + 1, p.z, 34, SPARK, 4.5, 7, 1.0, -9);
    } else if (e.type === 'splash' || e.type === 'ocean') {
      sound.splash();
      particles.burst(e.x, e.y, e.z, 40, WATER, 3.5, 7, 0.9);
      ui.hint(pick(e.type === 'splash' ? SPLASHES : OCEANS), 3.5);
      ui.bubble('Плюх!', goat.pos, 2.8, 1.0, 'goat');
    }
  }
  goat.events.length = 0;
}

// Sounds that could fire dozens of times a frame get a little gate.
const gate = {};
function limited(name, gap, fn) {
  if ((gate[name] || 0) > clock) return;
  gate[name] = clock + gap;
  fn();
}

// --- camera ----------------------------------------------------------------

const camPos = new THREE.Vector3();
const camLook = new THREE.Vector3();
const wantPos = new THREE.Vector3();
const wantLook = new THREE.Vector3();
let zoom = 1;
let fov = 46;

function updateCamera(dt) {
  const p = goat.pos;
  const fit = camera.aspect < 1 ? 1 + (1 - camera.aspect) * 0.75 : 1;
  cam.fit = fit;
  zoom += (cam.zoom - zoom) * (1 - Math.exp(-dt * 1.6));
  let wantFov = 38;
  let k = 5;

  if (cam.mode === 'title') {
    const a = -0.3 + Math.sin(clock * 0.1) * 0.45;
    wantPos.set(p.x + Math.sin(a) * 52, p.y + 23, p.z + Math.cos(a) * 52);
    wantLook.set(p.x, p.y + 2, p.z - 14);
    wantFov = 46;
    k = 2;
  } else if (cam.mode === 'low') {
    // Far enough back for the whole sign to fit, whatever the shape of the screen.
    wantFov = 46;
    const need = (sign.width / 2 + 2.5) / (Math.tan((wantFov * Math.PI) / 360) * camera.aspect);
    const back = Math.max(need, p.z - sign.z + 15);
    const cx = sign.x + (p.x - sign.x) * 0.35;
    wantPos.set(cx, sampleHeight(sign.x, sign.z) + 6 + back * 0.13, sign.z + back);
    wantLook.set(cx, sampleHeight(sign.x, sign.z) + 5.2, sign.z);
    k = 1.8;
  } else if (cam.mode === 'orbit') {
    const o = cam.orbit;
    // A full circle, or a swing from side to side when something stands behind.
    if (o.swing) o.a = Math.sin((o.t = (o.t || 0) + dt) * o.speed) * o.swing;
    else o.a += o.speed * dt;
    const ground = sampleHeight(o.x, o.z);
    wantPos.set(o.x + Math.sin(o.a) * o.r * fit, ground + o.h, o.z + Math.cos(o.a) * o.r * fit);
    wantLook.set(o.x, ground + (o.look ?? 2.5), o.z);
    wantFov = 44;
    k = 3;
  } else {
    let tx = p.x + goat.vel.x * 0.25;
    let tz = p.z + goat.vel.y * 0.2;
    let ty = p.y;
    if (cam.party) {
      tx = (tx + SUMMIT.x) / 2;
      tz = (tz + SUMMIT.z) / 2;
      ty = (ty + sampleHeight(SUMMIT.x, SUMMIT.z)) / 2;
    }
    const s = zoom * fit;
    wantPos.set(tx, ty + 21 * s, tz + 13.5 * s);
    wantLook.set(tx, ty + 0.9, tz - 2.4);
    k = cam.mode === 'follow' && !goat.carried ? 5 : 3;
  }

  if (cam.snap) {
    cam.snap = false;
    camPos.copy(wantPos);
    camLook.copy(wantLook);
    fov = wantFov;
  } else {
    const f = 1 - Math.exp(-dt * k);
    camPos.lerp(wantPos, f);
    camLook.lerp(wantLook, f);
    fov += (wantFov - fov) * (1 - Math.exp(-dt * 2));
  }
  camera.position.copy(camPos);
  if (cam.shake > 0) {
    cam.shake = Math.max(0, cam.shake - dt);
    camera.position.x += (Math.random() - 0.5) * cam.shake * 1.3;
    camera.position.y += (Math.random() - 0.5) * cam.shake * 1.3;
  }
  camera.fov = fov;
  camera.updateProjectionMatrix();
  camera.lookAt(camLook);
}

// --- frame -----------------------------------------------------------------

let last = performance.now();
let dustT = 0;
const still = { x: 0, y: 0 };

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  clock += dt;
  const t = clock;
  const beat = sound.beat ?? t * 2;

  const buttons = input.poll();
  story.update(dt, t);

  if (goat.dancing) {
    goat.danceStep(dt, beat);
  } else if (!goat.carried) {
    goat.update(dt, input.enabled ? input.move : still, input.enabled && buttons.jump);
    if (input.enabled && buttons.bleat) {
      goat.bleat();
      sound.bleat(0.95 + Math.random() * 0.2);
      ui.bubble(pick(BLEATS), goat.pos, 2.8, 1.2, 'goat');
      herd.hear(goat.pos.x, goat.pos.z);
      story.bleated();
    }
  }
  handleEvents();

  const p = goat.pos;
  if (story.phase === 'adventure' && !goat.cleared[0] && p.z < 86 && !gate.fenceHint) {
    gate.fenceHint = Infinity;
    ui.hint('Ось і паркан. Розженися і тисни СТРИБОК!', 4);
  }
  dustT -= dt;
  if (goat.onGround && !goat.carried && goat.vel.length() > 4.5 && dustT < 0) {
    dustT = 0.11;
    particles.spawn(p.x, p.y + 0.1, p.z, -goat.vel.x * 0.15, 1.3, -goat.vel.y * 0.15, 0.35, pick(DUST), -6);
  }

  herd.update(dt, goat, t, beat);
  sign.update(dt, t, () => sound.pop());
  bagels.update(dt, goat, (b) => {
    limited('bagel', 0.07, () => sound.tone({ type: 'sine', from: 170 + Math.random() * 90, to: 80, dur: 0.1, gain: 0.12 }));
    particles.burst(b.x, b.y, b.z, 3, DUST, 2, 2, 0.4);
  }, (b) => {
    sound.crunch();
    particles.burst(b.x, b.y, b.z, 8, [0xe2b274, 0xf58fb5, 0xfff3e0], 2.5, 3, 0.5);
    ui.bubble(pick(['Хрум!', 'Ням!', 'Мням-ме!']), goat.pos, 2.8, 0.8, 'goat');
  });
  cats.update(
    dt, goat,
    () => limited('meow', 0.16, () => sound.meow(0.85 + Math.random() * 0.5)),
    (c, arrived) => hearts.puff(c.x, c.y + 0.9, c.z, arrived ? 5 : 2, arrived ? 0.8 : 0.4),
    t, beat
  );
  balloons.update(dt, t);
  beach.update(dt, t, goat, { particles, ui, sound });
  house.update(dt, () => limited('block', 0.05, () => sound.pop()));
  if (party.update(dt, t, beat)) {
    sound.thud();
    cam.shake = 0.7;
    particles.burst(SUMMIT.x, sampleHeight(SUMMIT.x, SUMMIT.z) + 0.5, SUMMIT.z, 80, [0xfff3dc, 0xf7a8c4, 0xffffff], 9, 6, 1.1);
    if (Math.hypot(p.x - SUMMIT.x, p.z - SUMMIT.z) < 5.5) {
      goat.respawn(SUMMIT.x, SUMMIT.z + 8);
      goat.vy = 11;
    }
  }

  particles.update(dt);
  hearts.update(dt, t, renderer.domElement.height);
  petals.update(dt, t, p.x, p.z);
  ribbons.update(dt, p.x, p.z);
  gulls.update(dt, t);
  ui.update(dt);

  grassUniforms.uTime.value = t;
  grassUniforms.uGoat.value.copy(p);
  ocean.material.uniforms.uTime.value = t;
  obst.water.material.uniforms.uTime.value = t;
  farm.blades.rotation.z -= dt * 1.3;
  clouds.position.x += WIND.x * dt * 0.5;
  clouds.position.z += WIND.y * dt * 0.5;

  dim += (dimTarget - dim) * (1 - Math.exp(-dt * 2.5));
  sun.intensity = 3.1 * dim;
  sky.intensity = 1.3 * (0.4 + 0.6 * dim);

  updateCamera(dt);
  cullGrass(grass, camera, 300);
  const wide = cam.mode !== 'follow' || zoom > 1.3;
  setShadowSize(wide ? 62 : 34);
  aimSun(tmp.set(camLook.x, 0, camLook.z - (wide ? 8 : 3)));
  sound.update(dt, 0.5 + 0.5 * Math.sin(t * 0.7) * Math.sin(t * 0.23 + 1));

  renderer.render(scene, camera);
  card.update(dt, t, camera.aspect);
  card.render(renderer);
  ui.updateBubbles(dt, camera);
}

boot().catch((err) => {
  console.error(err);
  document.querySelector('#loading div:last-child').textContent = 'Ой. Щось зламалось: ' + err.message;
});
