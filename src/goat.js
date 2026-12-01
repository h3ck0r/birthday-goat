// The goat: movement, jumping, obstacle bookkeeping and the blocky animation.
import * as THREE from 'three';
import {
  BOUNDS, OBSTACLES, START, lineZ, pathX, groundAt, sampleHeight, steepness, inStream, circles,
} from './world.js';
import { clamp } from './noise.js';

const GRAVITY = 30;
const STEP = 0.4;
const SCALE = 1.3;

function lerpAngle(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export class Goat {
  constructor() {
    this.root = new THREE.Group();
    this.tilt = new THREE.Group();
    this.root.add(this.tilt);
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector2();
    this.events = [];
    this.legs = [];
    this.head = null;
    this.reset();
  }

  reset() {
    this.pos.set(START.x, sampleHeight(START.x, START.z), START.z);
    this.vel.set(0, 0);
    this.vy = 0;
    this.onGround = true;
    this.heading = 0;
    this.level = 0;
    this.speed = 6.5;
    this.jumpV = 9;
    this.checkpoint = { x: START.x, z: START.z };
    this.sides = OBSTACLES.map((o) => (START.z > o.z ? 1 : -1));
    this.cleared = OBSTACLES.map(() => false);
    this.jumpBuffer = 0;
    this.coyote = 0;
    this.bonkCool = 0;
    this.pushTime = 0;
    this.walkPhase = 0;
    this.squash = 0;
    this.squashV = 0;
    this.pitch = 0;
    this.bleatT = 0;
    this.idleT = 0;
    this.victory = false;
    this.spin = 0;
    this.carried = false;
    this.face = null;
    this.cheerT = 0;
    this.blowT = 0;
    this.chuteOut = 0;
    this.eatT = 0;
    this.clock = 0;
    this.grow = 1;
    this.events.length = 0;
  }

  // Takes the loaded model as her body and puts a party hat on it.
  attach(model) {
    model.updateMatrixWorld(true);
    // The export keeps every pivot at the origin; move them to the joints.
    const pivot = (name, at) => {
      const g = model.getObjectByName(name);
      const p = at(new THREE.Box3().setFromObject(g));
      for (const c of g.children) c.position.sub(p);
      g.position.copy(p);
      return g;
    };
    const top = (b) => new THREE.Vector3((b.min.x + b.max.x) / 2, b.max.y, (b.min.z + b.max.z) / 2);
    this.legs = [
      pivot('right_front_leg', top),
      pivot('left_back_leg', top),
      pivot('left_front_leg', top),
      pivot('right_back_leg', top),
    ];
    this.head = pivot('head', () => new THREE.Vector3(-0.03, 1.0, -0.36));
    model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    model.position.x = 0.03 * SCALE;
    model.scale.setScalar(SCALE);
    this.tilt.add(model);

    const hat = new THREE.Group();
    const pink = new THREE.MeshLambertMaterial({ color: 0xff6fa8 });
    const gold = new THREE.MeshLambertMaterial({ color: 0xffd84d });
    [[0.3, 0], [0.22, 0.13], [0.14, 0.26], [0.07, 0.39]].forEach(([w, y], i) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, w), i % 2 ? gold : pink);
      m.position.y = y;
      m.castShadow = true;
      hat.add(m);
    });
    const pom = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.13), gold);
    pom.position.y = 0.53;
    hat.add(pom);
    hat.position.set(0, 0.36, 0.06);
    hat.rotation.set(-0.3, 0, 0.12);
    this.head.add(hat);

    // A blocky parachute, folded away until the story needs it.
    this.chute = new THREE.Group();
    const cream = new THREE.MeshLambertMaterial({ color: 0xfff3dc });
    const arch = [-0.42, -0.12, 0, -0.12, -0.42];
    arch.forEach((dy, i) => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.42, 3.4), i % 2 ? cream : pink);
      strip.position.set((i - 2) * 0.76, 5.1 + dy, 0);
      strip.rotation.z = (2 - i) * 0.2;
      strip.castShadow = true;
      this.chute.add(strip);
    });
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.24, 1.6), gold);
    cap.position.y = 5.42;
    this.chute.add(cap);
    const cord = new THREE.MeshLambertMaterial({ color: 0x5a3a22 });
    const up = new THREE.Vector3(0, 1, 0);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const a = new THREE.Vector3(sx * 1.75, 4.6, sz * 1.5);
      const b = new THREE.Vector3(sx * 0.3, 1.45, sz * 0.4);
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1, 0.045), cord);
      line.position.copy(a).add(b).multiplyScalar(0.5);
      line.scale.y = a.distanceTo(b);
      line.quaternion.setFromUnitVectors(up, a.clone().sub(b).normalize());
      this.chute.add(line);
    }
    this.chute.visible = false;
    this.root.add(this.chute);
  }

  parachute(on) {
    this.chute.visible = on;
    this.chute.scale.setScalar(1);
    this.chute.position.set(0, 0, 0);
    this.chuteOut = 0;
  }

  // On the launch pad, and in the air above it: the story moves her.
  ride(x, y, z, dt, flying) {
    this.carried = true;
    this.onGround = !flying;
    this.vy = flying ? 20 : 0;
    this.vel.set(0, 0);
    this.clock += dt;
    if (flying) this.heading += dt * 7;
    this.pos.set(x, y, z);
    this.animate(dt, 0, 0);
  }

  // Hanging under the parachute: the story lowers her, she only dangles and turns.
  hang(x, y, z, dt, time) {
    this.carried = true;
    this.onGround = false;
    this.vy = -2;
    this.vel.set(0, 0);
    this.clock += dt;
    this.heading += dt * 0.6;
    this.pos.set(x, y, z);
    this.animate(dt, 0, 0);
    this.tilt.rotation.z = Math.sin(time * 1.7) * 0.16;
    this.chute.rotation.z = -Math.sin(time * 1.7 - 0.6) * 0.07;
  }

  // Feet on the ground: the canopy lets go and drifts off.
  land() {
    this.carried = false;
    this.onGround = true;
    this.vy = 0;
    this.tilt.rotation.z = 0;
    this.squashV = -6;
    this.chuteOut = 0.6;
  }

  // The herd has her: the story moves her, she only gallops along.
  carry(x, z, dx, dz, speed, dt) {
    this.carried = true;
    this.onGround = true;
    this.vy = 0;
    this.vel.set(dx * speed, dz * speed);
    this.clock += dt;
    const hop = Math.abs(Math.sin(this.clock * 9)) * 0.5;
    this.pos.set(x, Math.max(sampleHeight(x, z), 0.3), z);
    this.animate(dt, dx, dz);
    this.root.position.y += hop;
  }

  eat(seconds) {
    this.eatT = seconds;
  }

  // A happy twirl; she keeps running wherever the player steers.
  cheer() {
    this.cheerT = 1;
  }

  // Turn towards a point and blow at it.
  blowAt(x, z) {
    this.face = Math.atan2(-(x - this.pos.x), -(z - this.pos.z));
    this.blowT = 0.45;
  }

  // The finale: she stays where she is, hops on every beat and twirls.
  danceStep(dt, beat) {
    this.clock += dt;
    this.vel.set(0, 0);
    this.onGround = false;
    this.vy = Math.cos(beat * Math.PI) * 6;
    const hop = Math.abs(Math.sin(beat * Math.PI)) * 0.95;
    const twirl = Math.floor(beat / 4) % 2 === 0 && beat % 4 < 1 ? (beat % 1) * Math.PI * 2 : 0;
    this.spin = Math.sin(beat * Math.PI * 0.5) * 0.9 + twirl + Math.PI;
    this.victory = true;
    const y = this.danceY ?? (this.danceY = this.pos.y);
    this.pos.y = y + hop;
    this.animate(dt, 0, 0);
  }

  bleat() {
    this.bleatT = 0.7;
  }

  // Apex of a jump at the current level, in units above the ground.
  get apex() {
    return (this.jumpV * this.jumpV) / (2 * GRAVITY);
  }

  levelUp() {
    this.level++;
    this.jumpV += 0.7;
    this.speed += 0.25;
  }

  respawn(x, z) {
    this.pos.set(x, sampleHeight(x, z) + 0.1, z);
    this.vel.set(0, 0);
    this.vy = 7;
    this.onGround = false;
  }

  // input: {x, y} on the ground plane (y is world z), jump: pressed this frame.
  update(dt, input, jump) {
    const p = this.pos;
    this.clock += dt;
    this.grow = Math.min(1, this.grow + dt * 1.6);
    if (this.chuteOut > 0) {
      this.chuteOut -= dt;
      this.chute.scale.setScalar(Math.max(0.001, this.chuteOut / 0.6));
      this.chute.position.y += dt * 4;
      this.chute.position.x += dt * 3;
      if (this.chuteOut <= 0) this.chute.visible = false;
    }
    if (this.eatT > 0) {
      this.eatT -= dt;
      input = { x: 0, y: 0 };
      jump = false;
    }
    this.bonkCool -= dt;
    this.jumpBuffer = jump ? 0.14 : this.jumpBuffer - dt;
    this.coyote = this.onGround ? 0.1 : this.coyote - dt;

    let ix = input.x;
    let iz = input.y;
    if (this.victory) {
      ix = iz = 0;
      this.spin += dt * 7;
      if (this.onGround) this.jumpBuffer = 0.1;
    }
    const accel = this.onGround ? 13 : 5;
    const k = 1 - Math.exp(-accel * dt);
    this.vel.x += (ix * this.speed - this.vel.x) * k;
    this.vel.y += (iz * this.speed - this.vel.y) * k;

    // Cliffs are slippery: the goat slides down towards the sea.
    if (this.onGround && steepness(p.x, p.z) > 0.8 && groundAt(p.x, p.z) - sampleHeight(p.x, p.z) < 0.01) {
      const gx = (sampleHeight(p.x + 1, p.z) - sampleHeight(p.x - 1, p.z)) * 0.5;
      const gz = (sampleHeight(p.x, p.z + 1) - sampleHeight(p.x, p.z - 1)) * 0.5;
      this.vel.x -= gx * 26 * dt;
      this.vel.y -= gz * 26 * dt;
    }

    if (this.jumpBuffer > 0 && (this.onGround || this.coyote > 0)) {
      this.vy = this.jumpV;
      this.onGround = false;
      this.coyote = 0;
      this.jumpBuffer = 0;
      this.squashV = 5;
      this.events.push({ type: 'jump' });
    }

    // Horizontal move; a step higher than STEP is a wall.
    const free = (x, z) => groundAt(x, z) <= p.y + STEP;
    let nx = clamp(p.x + this.vel.x * dt, BOUNDS.minX + 2, BOUNDS.maxX - 2);
    let nz = clamp(p.z + this.vel.y * dt, BOUNDS.minZ + 2, BOUNDS.maxZ - 2);
    let blocked = false;
    if (!free(nx, nz)) {
      blocked = true;
      const vx = this.vel.x;
      const vz = this.vel.y;
      if (free(nx, p.z)) {
        nz = p.z;
        this.vel.y = 0;
      } else if (free(p.x, nz)) {
        nx = p.x;
        this.vel.x = 0;
      } else {
        nx = p.x;
        nz = p.z;
        this.vel.set(0, 0);
      }
      if (!this.onGround && this.bonkCool <= 0 && Math.hypot(vx, vz) > 2) {
        this.bonkCool = 0.8;
        this.vel.set(-vx * 0.35, -vz * 0.35);
        this.events.push({ type: 'bonk', ...this.obstacleNear(nx, nz) });
      }
    }
    if (blocked && this.onGround && Math.hypot(ix, iz) > 0.5) {
      this.pushTime += dt;
      if (this.pushTime > 1.1) {
        this.pushTime = -3;
        this.events.push({ type: 'push', ...this.obstacleNear(nx, nz) });
      }
    } else if (this.pushTime > 0) {
      this.pushTime = Math.max(0, this.pushTime - dt * 2);
    } else {
      this.pushTime = Math.min(0, this.pushTime + dt);
    }

    // Trunks and rocks push her aside.
    if (p.y - sampleHeight(nx, nz) < 2.2) {
      for (let i = 0; i < circles.length; i++) {
        const c = circles[i];
        if (c.soft) continue;
        const dx = nx - c.x;
        const dz = nz - c.z;
        const r = c.r + 0.42;
        const d2 = dx * dx + dz * dz;
        if (d2 < r * r && d2 > 1e-6) {
          const d = Math.sqrt(d2);
          nx = c.x + (dx / d) * r;
          nz = c.z + (dz / d) * r;
        }
      }
    }
    p.x = nx;
    p.z = nz;

    // Vertical.
    const g = groundAt(p.x, p.z);
    if (this.onGround) {
      if (g < p.y - 0.5) this.onGround = false;
      else p.y = g;
    }
    if (!this.onGround) {
      this.vy -= GRAVITY * dt;
      p.y += this.vy * dt;
      if (p.y <= g && this.vy <= 0) {
        p.y = g;
        this.onGround = true;
        this.squashV = clamp(this.vy * 0.45, -7, 0);
        this.events.push({ type: 'land', hard: -this.vy });
        this.vy = 0;
      }
    }

    // Which side of each obstacle line she is on; south to north counts.
    for (let i = 0; i < OBSTACLES.length; i++) {
      const o = OBSTACLES[i];
      const d = p.z - lineZ(o, p.x);
      const margin = o.half + 0.15;
      const side = d > margin ? 1 : d < -margin ? -1 : this.sides[i];
      if (side !== this.sides[i]) {
        this.sides[i] = side;
        if (side === -1 && !this.cleared[i]) {
          this.cleared[i] = true;
          const cx = pathX(o.z - 4);
          this.checkpoint = { x: cx, z: lineZ(o, cx) - o.half - 3 };
          this.events.push({ type: 'clear', index: i, id: o.id });
        }
      }
    }

    // Wet endings.
    if (this.onGround && inStream(p.x, p.z)) {
      const o = OBSTACLES.find((q) => q.water);
      const i = OBSTACLES.indexOf(o);
      this.events.push({ type: 'splash', x: p.x, y: p.y + 0.5, z: p.z });
      const back = lineZ(o, p.x) + this.sides[i] * (o.half + 1.8);
      this.respawn(p.x, back);
    } else if (p.y < 0.45) {
      this.events.push({ type: 'ocean', x: p.x, y: 0.4, z: p.z });
      this.respawn(this.checkpoint.x, this.checkpoint.z);
    }

    this.animate(dt, ix, iz);
  }

  obstacleNear(x, z) {
    for (const o of OBSTACLES) {
      if (o.water) continue;
      if (Math.abs(z - lineZ(o, x)) < o.half + 1.2) {
        const best = Math.max(o.height(x), o.height(x + 0.4), o.height(x - 0.4));
        return { id: o.id, tooHigh: best > this.apex + STEP - 0.05 };
      }
    }
    return { id: null, tooHigh: false };
  }

  animate(dt, ix, iz) {
    const sp = this.vel.length();
    const moving = sp > 0.5;
    if (this.victory) {
      this.heading = this.spin;
    } else if (this.face !== null) {
      this.heading = lerpAngle(this.heading, this.face, 1 - Math.exp(-dt * 16));
    } else if (moving && Math.hypot(ix, iz) > 0.05) {
      this.heading = lerpAngle(this.heading, Math.atan2(-this.vel.x, -this.vel.y), 1 - Math.exp(-dt * 12));
    }
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.heading;
    // Pops into the world with a little overshoot.
    const gs = this.grow < 1 ? this.grow * (1 + 0.9 * Math.sin(this.grow * Math.PI)) : 1;
    this.root.scale.setScalar(Math.max(gs, 0.001));

    // Squash and stretch on a spring.
    this.squashV += (-140 * this.squash - 13 * this.squashV) * dt;
    this.squash = clamp(this.squash + this.squashV * dt, -0.35, 0.35);
    this.tilt.scale.set(1 - this.squash * 0.5, 1 + this.squash, 1 - this.squash * 0.5);

    let pitch;
    let front;
    let back;
    if (this.onGround) {
      this.walkPhase += dt * sp * 2.3;
      const fx = -Math.sin(this.heading);
      const fz = -Math.cos(this.heading);
      const ha = sampleHeight(this.pos.x + fx * 0.7, this.pos.z + fz * 0.7);
      const hb = sampleHeight(this.pos.x - fx * 0.7, this.pos.z - fz * 0.7);
      pitch = clamp(Math.atan2(ha - hb, 1.4), -0.5, 0.5);
      const amp = Math.min(1, sp / 5) * 0.75;
      const s = Math.sin(this.walkPhase) * amp;
      front = [s, -s];
      back = [s, -s];
      this.tilt.position.y = moving ? Math.abs(Math.sin(this.walkPhase)) * 0.07 : 0;
      this.idleT = moving ? 0 : this.idleT + dt;
    } else {
      pitch = clamp(this.vy * 0.035, -0.4, 0.45);
      const up = clamp(this.vy / 8, -1, 1);
      front = [0.75 + up * 0.35, 0.75 + up * 0.35];
      back = [-0.55 - up * 0.45, -0.55 - up * 0.45];
      this.tilt.position.y = 0;
      this.idleT = 0;
    }
    this.pitch += (pitch - this.pitch) * (1 - Math.exp(-dt * 10));
    this.tilt.rotation.x = this.pitch;
    if (this.cheerT > 0) {
      // One full turn on the spot and two little hops on top of whatever she is doing.
      this.cheerT = Math.max(0, this.cheerT - dt / 0.95);
      const u = 1 - this.cheerT;
      const ease = u * u * (3 - 2 * u);
      this.tilt.rotation.y = ease * Math.PI * 2;
      this.tilt.position.y += Math.abs(Math.sin(u * Math.PI * 2)) * 0.55;
    } else {
      this.tilt.rotation.y = 0;
    }

    if (this.legs.length) {
      // Diagonal pairs move together: legs[0..1] are one pair, legs[2..3] the other.
      this.legs[0].rotation.x = front[0];
      this.legs[1].rotation.x = this.onGround ? back[0] : back[0];
      this.legs[2].rotation.x = front[1];
      this.legs[3].rotation.x = this.onGround ? back[1] : back[1];
    }
    if (this.head) {
      this.bleatT = Math.max(0, this.bleatT - dt);
      const idle = Math.min(1, Math.max(0, this.idleT - 1.2));
      let hx = this.onGround && moving ? Math.sin(this.walkPhase * 2) * 0.06 : 0;
      let hy = Math.sin(this.idleT * 0.9) * 0.55 * idle;
      if (this.bleatT > 0) {
        hx = 0.5 + Math.sin(this.bleatT * 45) * 0.06;
        hy *= 0.3;
      }
      if (this.eatT > 0) {
        hx = -0.95 + Math.sin(this.clock * 13) * 0.1;
        hy = 0;
      }
      if (this.blowT > 0) {
        // Head low and forward, cheeks puffed.
        this.blowT -= dt;
        hx = -0.35 + Math.sin(this.blowT * 50) * 0.05;
        hy = 0;
      }
      this.head.rotation.x += (hx - this.pitch * 0.5 - this.head.rotation.x) * (1 - Math.exp(-dt * 14));
      this.head.rotation.y += (hy - this.head.rotation.y) * (1 - Math.exp(-dt * 5));
    }
  }
}
