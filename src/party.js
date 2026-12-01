// Set pieces of the greeting: the launch pad, the dream house that builds itself,
// the cake, the dance floor and the disco lights.
import * as THREE from 'three';
import { BoxBatch, makeSign } from './boxes.js';
import { sampleHeight, addPlatform } from './world.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);

// --- the launch pad: a plate on a spring that throws her into the sky -----------

export class LaunchPad {
  constructor(scene) {
    this.group = new THREE.Group();
    const dark = new THREE.MeshLambertMaterial({ color: 0x4a4a52 });
    const steel = new THREE.MeshLambertMaterial({ color: 0xc3ccd6 });
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.1, 3.3), new THREE.MeshLambertMaterial({ color: 0xf2c14e }));
    stripe.position.y = 0.05;
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.26, 3.0), dark);
    base.position.y = 0.13;
    // The spring: flat rings, every other one turned, that squeeze together and fly apart.
    this.coils = [0, 1, 2, 3, 4].map((i) => {
      const ring = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.11, 1.5), steel);
      ring.rotation.y = i % 2 ? Math.PI / 4 : 0;
      ring.castShadow = true;
      this.group.add(ring);
      return ring;
    });
    this.plate = new THREE.Group();
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.22, 2.4), new THREE.MeshLambertMaterial({ color: 0xff6fa8, emissive: 0x5a1030 }));
    const gold = new THREE.MeshLambertMaterial({ color: 0xffd84d, emissive: 0x4a3a00 });
    // An arrow pointing up the screen.
    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.04, 0.24), gold);
      wing.position.set(s * 0.28, 0.13, -0.15);
      wing.rotation.y = s * 0.8;
      this.plate.add(wing);
    }
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 1.1), gold);
    shaft.position.set(0, 0.13, 0.25);
    this.plate.add(top, shaft);
    top.castShadow = base.castShadow = true;
    base.receiveShadow = true;
    this.sign = makeSign(['СТАРТ', 'три · два · один'], { w: 3.6, h: 1.7, bg: '#ff6fa8', ink: '#ffffff', edge: '#a8104a' });
    this.sign.position.set(0, 3.0, -2.5);
    this.sign.rotation.x = -0.45;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.3, 0.2), dark);
    post.position.set(0, 1.15, -2.4);
    this.beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 1.5, 24, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfff1c0, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending, fog: false,
      })
    );
    this.beam.position.y = 12;
    this.group.add(stripe, base, this.plate, this.sign, post, this.beam);
    this.group.visible = false;
    scene.add(this.group);
    this.pos = new THREE.Vector3();
    this.t = 0;
    this.squeeze = 0;
    this.kick = 0;
    this.kickV = 0;
    this.armed = false;
  }

  show(x, z) {
    this.pos.set(x, sampleHeight(x, z), z);
    this.group.position.copy(this.pos);
    this.group.visible = true;
    this.group.scale.setScalar(0.01);
    this.t = 0;
    this.squeeze = this.kick = this.kickV = 0;
    this.armed = false;
  }

  hide() {
    this.group.visible = false;
  }

  // Height of the top of the plate in the world: where her hooves stand.
  get top() {
    return this.pos.y + this.plate.position.y + 0.11;
  }

  // Lets the squeezed spring go.
  release() {
    this.squeeze = 0;
    this.kickV = 30;
  }

  // True on the frame she walks up to it.
  update(dt, time, goat) {
    if (!this.group.visible) return false;
    this.t += dt;
    const k = Math.min(1, this.t * 2.2);
    this.group.scale.setScalar(k * (1 + 0.35 * Math.sin(k * Math.PI)));
    this.beam.material.opacity = 0.12 + 0.05 * Math.sin(time * 3);
    // The plate rides on the spring: pushed down while it is squeezed, thrown up when let go.
    this.kickV += (-95 * this.kick - 7 * this.kickV) * dt;
    this.kick += this.kickV * dt;
    const shake = Math.sin(time * 47) * 0.025 * this.squeeze;
    const y = Math.max(0.42, 1.05 - 0.6 * this.squeeze + this.kick);
    this.plate.position.set(shake, y, 0);
    this.coils.forEach((ring, i) => ring.position.set(shake * (i / 4), 0.3 + ((y - 0.4) * (i + 0.5)) / 5, 0));
    if (this.armed) return false;
    const d = Math.hypot(goat.pos.x - this.pos.x, goat.pos.z - this.pos.z);
    if (this.t > 0.8 && d < 1.7 && goat.pos.y - this.pos.y < 1.6) {
      this.armed = true;
      return true;
    }
    return false;
  }
}

// --- a present: walking into it opens the next wish ------------------------------

const WRAPS = [0xff6b9d, 0x62c8ff, 0xa894ff, 0x8fdc6a, 0xffa24d];

export class Gift {
  constructor(scene) {
    this.group = new THREE.Group();
    this.box = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.0, 1.15), new THREE.MeshLambertMaterial({ color: WRAPS[0], emissive: 0x331a22 }));
    const gold = new THREE.MeshLambertMaterial({ color: 0xffd84d, emissive: 0x4a3a00 });
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.04, 0.26), gold);
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 1.04, 1.2), gold);
    const bowA = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.24), gold);
    const bowB = bowA.clone();
    bowA.position.set(-0.26, 0.66, 0);
    bowB.position.set(0.26, 0.66, 0);
    bowA.rotation.z = 0.5;
    bowB.rotation.z = -0.5;
    this.wrapped = new THREE.Group();
    this.wrapped.add(this.box, r1, r2, bowA, bowB);

    // The other thing she can be given: a paper cup of coffee, like the one on the postcard.
    this.cup = new THREE.Group();
    const paper = new THREE.MeshLambertMaterial({ color: 0xfffaf0, emissive: 0x2a2620, flatShading: true });
    const brown = new THREE.MeshLambertMaterial({ color: 0x8a5a36, emissive: 0x1c1008, flatShading: true });
    const coffee = new THREE.MeshLambertMaterial({ color: 0x4a2c18, flatShading: true });
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.42, 1.25, 10), paper);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.535, 0.47, 0.5, 10), brown);
    sleeve.position.y = -0.06;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.12, 10), paper);
    rim.position.y = 0.63;
    const drink = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.06, 10), coffee);
    drink.position.y = 0.68;
    const bean = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.06), coffee);
    bean.position.set(0, -0.06, 0.52);
    bean.rotation.z = 0.5;
    this.cup.add(wall, sleeve, rim, drink, bean);
    this.steam = [0, 1, 2].map((i) => {
      const puff = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 }));
      puff.position.x = (i - 1) * 0.22;
      this.cup.add(puff);
      return puff;
    });
    this.cup.position.y = 0.45;
    this.cup.scale.setScalar(1.55);
    this.cup.rotation.x = 0.22;

    this.body = new THREE.Group();
    this.body.add(this.wrapped, this.cup);
    this.body.traverse((o) => (o.castShadow = o.isMesh && !o.material.transparent));
    this.beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.9, 0.9, 22, 14, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfff1c0, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending, fog: false,
      })
    );
    this.beam.position.y = 11;
    this.group.add(this.body, this.beam);
    this.group.visible = false;
    scene.add(this.group);
    this.pos = new THREE.Vector3();
    this.t = 0;
    this.count = 0;
  }

  // kind: 'gift' for a wrapped box, 'cup' for the coffee.
  show(x, z, kind = 'gift') {
    this.pos.set(x, sampleHeight(x, z), z);
    this.group.position.copy(this.pos);
    this.wrapped.visible = kind !== 'cup';
    this.cup.visible = kind === 'cup';
    if (kind !== 'cup') this.box.material.color.set(WRAPS[this.count++ % WRAPS.length]);
    this.group.visible = true;
    this.t = 0;
  }

  get shown() {
    return this.group.visible;
  }

  // True on the frame the goat walks into it.
  update(dt, time, goat) {
    if (!this.group.visible) return false;
    this.t += dt;
    const k = Math.min(1, this.t * 2.5);
    this.body.scale.setScalar(k * (1 + 0.4 * Math.sin(k * Math.PI)));
    this.body.position.y = 0.95 + Math.sin(time * 2.6) * 0.22;
    this.body.rotation.y = time * 1.3;
    this.steam.forEach((puff, i) => {
      // Steam: three little clouds that rise, thin out and start again.
      const u = (time * 0.6 + i / 3) % 1;
      puff.position.y = 0.85 + u * 0.9;
      puff.scale.setScalar(0.6 + u * 0.9);
      puff.material.opacity = 0.75 * (1 - u);
    });
    this.beam.material.opacity = 0.14 + 0.07 * Math.sin(time * 3.2);
    if (this.t > 0.5 && Math.hypot(goat.pos.x - this.pos.x, goat.pos.z - this.pos.z) < 1.35 && Math.abs(goat.pos.y - this.pos.y) < 2.5) {
      this.group.visible = false;
      return true;
    }
    return false;
  }
}

// --- blocks that fly into place one after another --------------------------------

class Builder {
  constructor(scene, boxes, perSecond) {
    this.boxes = boxes;
    this.rate = perSecond;
    this.t = -1;
    this.placed = 0;
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), boxes.length);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    boxes.forEach((b, i) => {
      this.mesh.setMatrixAt(i, ZERO);
      this.mesh.setColorAt(i, _c.set(b.c));
    });
    scene.add(this.mesh);
  }

  start() {
    if (this.t < 0) this.t = 0;
  }

  get done() {
    return this.t >= 0 && this.t * this.rate > this.boxes.length + this.rate * 0.4;
  }

  // Calls onPlace when new blocks land.
  update(dt, onPlace) {
    if (this.t < 0) return;
    if (this.done && this.settled) return;
    this.t += dt;
    const head = this.t * this.rate;
    const shown = Math.min(this.boxes.length, Math.floor(head));
    if (shown > this.placed) {
      this.placed = shown;
      onPlace?.(this.boxes[shown - 1]);
    }
    for (let i = 0; i < shown; i++) {
      const b = this.boxes[i];
      const age = Math.min(1, (head - i) / (this.rate * 0.3));
      const pop = age < 1 ? age * (1 + 0.5 * Math.sin(age * Math.PI)) : 1;
      _p.set(b.x, b.y + (1 - age) * 2.5, b.z);
      _m.compose(_p, _q.identity(), _s.set(b.w * pop, b.h * pop, b.d * pop));
      this.mesh.setMatrixAt(i, _m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.settled = this.done;
  }
}

// A snug Minecraft-style house: stone floor, white walls, windows, a red roof.
export function createDreamHouse(scene, cx, cz) {
  const boxes = [];
  let base = -Infinity;
  for (const [dx, dz] of [[-3, -3], [3, -3], [-3, 3], [3, 3], [0, 0]]) base = Math.max(base, sampleHeight(cx + dx, cz + dz));
  base = Math.floor(base);
  const add = (x, y, z, c, w = 1, h = 1, d = 1) => boxes.push({ x: cx + x, y: base + y + h / 2, z: cz + z, c, w, h, d });
  const stone = [0x8d8782, 0x7c7672, 0x97918b];
  for (let x = -3; x <= 3; x++) {
    for (let z = -3; z <= 3; z++) {
      for (let y = -3; y <= 0; y++) if (y === 0 || Math.abs(x) === 3 || Math.abs(z) === 3) add(x, y, z, stone[(x + z + 9) % 3]);
    }
  }
  for (let y = 1; y <= 3; y++) {
    for (let x = -2; x <= 2; x++) {
      for (let z = -2; z <= 2; z++) {
        if (Math.abs(x) !== 2 && Math.abs(z) !== 2) continue;
        const corner = Math.abs(x) === 2 && Math.abs(z) === 2;
        const door = z === 2 && x === 0 && y <= 2;
        const windowX = Math.abs(x) === 2 && z === 0 && y === 2;
        const windowZ = z === 2 && Math.abs(x) === 1 && y === 2;
        let c = 0xfbf3e2;
        if (corner) c = 0x9a6b3f;
        else if (door) c = 0x4f7fb8;
        else if (windowX || windowZ) c = 0xa9d8ee;
        add(x, y, z, c);
      }
    }
  }
  const roof = [0xc8553a, 0xd9673f];
  for (let layer = 0; layer < 4; layer++) {
    const half = 3 - layer;
    for (let x = -half; x <= half; x++) {
      for (let z = -half; z <= half; z++) {
        if (layer < 3 && Math.abs(x) !== half && Math.abs(z) !== half) continue;
        add(x, 4 + layer, z, roof[(x + z + layer + 12) % 2]);
      }
    }
  }
  add(-1.5, 5, -1.5, 0xfbf3e2, 0.8, 2.2, 0.8);
  add(-1.5, 7.2, -1.5, 0x4b4648, 1.0, 0.25, 1.0);
  // Flower boxes and a lantern, because it is a dream house.
  for (const x of [-1, 1]) {
    add(x, 1.0, 2.65, 0x9a6b3f, 0.9, 0.3, 0.3);
    add(x - 0.2, 1.3, 2.65, 0xff8fd0, 0.25, 0.25, 0.25);
    add(x + 0.2, 1.3, 2.65, 0xffd84d, 0.25, 0.25, 0.25);
  }
  add(0, 3.2, 2.7, 0xffe9a8, 0.3, 0.3, 0.3);
  addPlatform(cx, cz, 7, 7, 9);
  return new Builder(scene, boxes, 60);
}

// --- the party --------------------------------------------------------------------

const FLOOR = [0xff4d6d, 0xffa24d, 0xffe14d, 0x6fe36a, 0x4dc3ff, 0xa27bff, 0xff6fd0];

export class Party {
  constructor(scene, cx, cz) {
    this.cx = cx;
    this.cz = cz;
    this.on = false;
    this.t = 0;
    this.landed = false;
    const ground = sampleHeight(cx, cz);
    this.ground = ground;

    // The cake: three tiers, icing, cherries and candles.
    const b = new BoxBatch(21);
    const tier = (y, w, h, body, icing) => {
      b.box(0, y, 0, w, h, w, body, 0, 0.02);
      b.box(0, y + h - 0.22, 0, w + 0.18, 0.3, w + 0.18, icing, 0, 0.01);
      const n = Math.round(w * 1.2);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n - 0.5;
        const drip = 0.3 + ((i * 7) % 5) * 0.12;
        for (const [sx, sz] of [[t * w, w / 2 + 0.05], [t * w, -w / 2 - 0.05], [w / 2 + 0.05, t * w], [-w / 2 - 0.05, t * w]]) {
          b.box(sx, y + h - 0.2 - drip, sz, 0.34, drip, 0.34, icing, 0, 0.01);
        }
      }
    };
    b.box(0, 0, 0, 7.6, 0.25, 7.6, 0xf4ead8, 0, 0.01);
    tier(0.25, 6.4, 1.7, 0x7a4a2e, 0xfff3dc);
    tier(1.95, 4.7, 1.5, 0xf7a8c4, 0xfff3dc);
    tier(3.45, 3.1, 1.3, 0xfff3dc, 0xff6fa8);
    // Cherries on the corners of the two lower tiers.
    for (const [r, y] of [[2.85, 1.95], [2.0, 3.45]]) {
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(sx * r, y, sz * r, 0.36, 0.36, 0.36, 0xd0283a, 0, 0.03);
    }
    // Twenty-three candles: a ring on top, and rows along the front and the sides of the two
    // ledges below, where the camera in front of the cake can see every one of them.
    const spots = [];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.2;
      spots.push([Math.cos(a) * 1.27, 4.75, Math.sin(a) * 1.27]);
    }
    for (const [r, y, xs, zs] of [[1.95, 3.45, [-1.6, -0.55, 0.55, 1.6], [0.7, -0.6]], [2.78, 1.95, [-2.3, -0.8, 0.8, 2.3], [1.1, -0.8]]]) {
      for (const x of xs) spots.push([x, y, r]);
      for (const z of zs) spots.push([r, y, z], [-r, y, z]);
    }
    const tints = [0x62c8ff, 0xffd84d, 0x8fdc6a, 0xff8fd0, 0xa894ff, 0xffa24d];
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xffc233, toneMapped: false });
    this.cake = new THREE.Group();
    this.candles = spots.map(([x, y, z], i) => {
      b.box(x, y, z, 0.24, 0.85, 0.24, tints[i % tints.length], 0, 0.01);
      b.box(x, y + 0.85, z, 0.05, 0.1, 0.05, 0x3a3030, 0, 0.01);
      const flame = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.38, 0.26), flameMat);
      flame.position.set(x, y + 0.85 + 0.3, z);
      this.cake.add(flame);
      return { flame, lit: true, out: -1, world: new THREE.Vector3() };
    });
    const mesh = b.build();
    this.cake.add(mesh);
    this.cake.visible = false;
    scene.add(this.cake);

    // The banner behind the cake.
    this.banner = makeSign(['З Днем Народження,', 'моя Бібічка ♥'], { w: 11, h: 2.9, bg: '#fff7e6', ink: '#e0407a', edge: '#ffb5d2' });
    this.banner.position.set(cx, ground + 9.2, cz - 6.5);
    this.banner.rotation.x = -0.4;
    this.banner.visible = false;
    scene.add(this.banner);
    this.poles = [-5.3, 5.3].map((dx) => {
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.3, 9, 0.3), new THREE.MeshLambertMaterial({ color: 0xf4ead8 }));
      pole.position.set(cx + dx, sampleHeight(cx + dx, cz - 6.5) + 4.3, cz - 6.6);
      pole.visible = false;
      pole.castShadow = true;
      scene.add(pole);
      return pole;
    });

    // Dance floor tiles that follow the hilltop.
    this.tiles = [];
    const size = 1.7;
    for (let ix = -5; ix <= 5; ix++) {
      for (let iz = -5; iz <= 5; iz++) {
        if (Math.abs(ix) < 3 && Math.abs(iz) < 3) continue;
        // A round floor that stays inside the bare hilltop, where no grass pokes through.
        if (Math.hypot(ix, iz) * size > 8.8) continue;
        const x = cx + ix * size;
        const z = cz + iz * size;
        // Each tile lies on the slope of the hill under it.
        const gx = (sampleHeight(x + 0.8, z) - sampleHeight(x - 0.8, z)) / 1.6;
        const gz = (sampleHeight(x, z + 0.8) - sampleHeight(x, z - 0.8)) / 1.6;
        const lean = new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(-gx, 1, -gz).normalize());
        this.tiles.push({ x, z, y: sampleHeight(x, z) + 0.1, lean, k: (ix + iz + 20) % 2, r: Math.hypot(ix, iz) });
      }
    }
    this.floor = new THREE.InstancedMesh(
      new THREE.BoxGeometry(size * 0.94, 0.12, size * 0.94),
      new THREE.MeshBasicMaterial({ toneMapped: false }),
      this.tiles.length
    );
    this.floor.frustumCulled = false;
    this.tiles.forEach((t, i) => {
      this.floor.setMatrixAt(i, ZERO);
      this.floor.setColorAt(i, _c.set(0xffffff));
    });
    scene.add(this.floor);

    // Disco ball and four sweeping beams.
    this.ball = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.1, 1),
      new THREE.MeshLambertMaterial({ color: 0xe8eef5, emissive: 0x8a8fa0, flatShading: true })
    );
    this.ball.visible = false;
    scene.add(this.ball);
    this.beams = FLOOR.slice(0, 5).map((color) => {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(1.7, 16, 14, 1, true),
        new THREE.MeshBasicMaterial({
          color, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending, fog: false,
        })
      );
      cone.geometry.translate(0, -8, 0);
      cone.visible = false;
      scene.add(cone);
      return cone;
    });
  }

  start() {
    this.on = true;
    this.t = 0;
    this.cake.visible = true;
  }

  // Candles still burning.
  get lit() {
    return this.candles.filter((c) => c.lit).length;
  }

  // The burning candle nearest to a point on the screen (CSS pixels), or null.
  pickCandle(camera, sx, sy, reach = 46) {
    let best = null;
    let bd = reach;
    for (const c of this.candles) {
      if (!c.lit) continue;
      _p.copy(c.world).project(camera);
      const d = Math.hypot((_p.x * 0.5 + 0.5) * window.innerWidth - sx, (-_p.y * 0.5 + 0.5) * window.innerHeight - sy);
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    return best;
  }

  // Blow one out; the flame dies a moment later, when the breath arrives.
  snuff(c, delay = 0.22) {
    c.lit = false;
    c.out = delay;
  }

  // Is she standing on the very top of the cake?
  onTop(goat) {
    return this.landed && goat.onGround && goat.pos.y > this.ground + 4.3 &&
      Math.abs(goat.pos.x - this.cx) < 1.6 && Math.abs(goat.pos.z - this.cz) < 1.6;
  }

  // Returns true on the frame the cake hits the hilltop.
  update(dt, time, beat) {
    if (!this.on) return false;
    this.t += dt;
    let thud = false;
    // The cake falls from the sky and wobbles as it lands.
    const fall = Math.max(0, 1 - this.t / 1.1);
    let squash = 0;
    if (fall === 0) {
      if (!this.landed) {
        this.landed = true;
        thud = true;
        // Each tier is a step she can jump onto.
        const y0 = this.ground - 0.2;
        addPlatform(this.cx, this.cz, 6.5, 6.5, 0, y0 + 1.95);
        addPlatform(this.cx, this.cz, 4.8, 4.8, 0, y0 + 3.45);
        addPlatform(this.cx, this.cz, 3.2, 3.2, 0, y0 + 4.75);
        this.banner.visible = this.ball.visible = true;
        this.poles.forEach((p) => (p.visible = true));
        this.beams.forEach((c) => (c.visible = true));
      }
      const s = this.t - 1.1;
      squash = Math.sin(s * 16) * Math.exp(-s * 5) * 0.16;
    }
    this.cake.position.set(this.cx, this.ground - 0.2 + fall * fall * 45, this.cz);
    this.cake.scale.set(1 + squash, 1 - squash, 1 + squash);
    this.candles.forEach((c, i) => {
      const k = 0.8 + 0.35 * Math.sin(time * 17 + i * 2.1) * Math.sin(time * 11 + i);
      c.flame.scale.set(k, 0.8 + k * 0.5, k);
      c.world.copy(c.flame.position).add(this.cake.position);
      if (c.out > 0) {
        // The puff of breath is on its way; then the flame is gone.
        c.out -= dt;
        if (c.out <= 0) {
          c.flame.visible = false;
          this.onSnuff?.(c);
        }
      }
    });
    if (!this.landed) return thud;

    const pulse = 1 - (beat % 1);
    const step = Math.floor(beat);
    this.tiles.forEach((t, i) => {
      const grow = Math.min(1, Math.max(0, (this.t - 1.1) * 3 - t.r * 0.18));
      _p.set(t.x, t.y, t.z);
      _m.compose(_p, t.lean, _s.set(grow, 1, grow));
      this.floor.setMatrixAt(i, _m);
      const hue = FLOOR[(step * (t.k ? 3 : 5) + Math.floor(t.r) + i * (step % 2 ? 1 : 2)) % FLOOR.length];
      _c.set(hue).multiplyScalar(0.55 + 0.45 * pulse);
      this.floor.setColorAt(i, _c);
    });
    this.floor.instanceMatrix.needsUpdate = true;
    this.floor.instanceColor.needsUpdate = true;

    const by = this.ground + 11 + Math.sin(time * 1.5) * 0.3;
    this.ball.position.set(this.cx, by, this.cz);
    this.ball.rotation.y = time * 1.4;
    this.ball.material.emissive.setHSL((time * 0.25) % 1, 0.5, 0.45 + 0.2 * pulse);
    this.beams.forEach((cone, i) => {
      const a = time * (0.7 + i * 0.13) * (i % 2 ? -1 : 1) + i * 1.3;
      cone.position.set(this.cx, by, this.cz);
      cone.rotation.set(0.55 + 0.2 * Math.sin(time * 0.9 + i), a, 0, 'YXZ');
      cone.material.opacity = 0.05 + 0.08 * pulse;
    });
    return thud;
  }
}
