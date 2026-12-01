// The greeting, scene by scene. Each phase has an `enter` that sets the stage and
// an `update` that decides when to move on.
import { OBSTACLES, BEACH, SUMMIT, lineZ, pathX, sampleHeight, sandMask, steepness, groundAt } from './world.js';

const TEXT = {
  bun: 'Бажаю тобі бути такою ж файною, красивою булочкою, як ти є',
  coffee: 'Щоб кава завжди була смачною, тістечка ніколи не закінчувались…',
  cats: '…щоб всі котики тебе любили…',
  fly: '…щоб кожна твоя мрія злітала високо-високо — прямо до успіху! 🚀',
  land: '…а всі перемоги м\u2019яко приземлялись просто тобі в копитця 🪂',
  laugh: 'Бажаю тобі побільше приводів сміятись, поменше приводів нервуватись…',
  inner: '…і щоб твоя внутрішня козочка завжди була задоволена 🐐',
  best: 'Ну і пам’ятай, що ти в мене найкраща козюля',
  love: 'Обіймаю міцно-міцно! Люблю тебе ❤️',
};
const SHOUTS = ['Ме-е-е!', 'Дорогу-у!', 'На море!', 'Іменинницю несемо!', 'Хто останній — той цап!', 'Тримайся!', 'Ме-е-ега!'];
const CONFETTI = [0xf2c14e, 0xff4d6d, 0x4dc3ff, 0x7fdc6a, 0xffa24d, 0xffffff, 0xff8fd0, 0xa27bff];
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const STREAM = OBSTACLES.find((o) => o.water);
// Where the dream house stands.
export const HOUSE = { x: SUMMIT.x - 19, z: SUMMIT.z + 8 };

export class Story {
  constructor(ctx) {
    this.c = ctx;
    this.phase = 'start';
    this.t = 0;
    this.flags = {};
    this.summitAt = { x: SUMMIT.x, z: SUMMIT.z };
  }

  go(phase) {
    this.phase = phase;
    this.t = 0;
    this.flags = {};
    this[`enter_${phase}`]?.();
  }

  // Runs once the first time `at` seconds of the phase have passed.
  once(name, at, fn) {
    if (this.t >= at && !this.flags[name]) {
      this.flags[name] = true;
      fn();
    }
  }

  begin() {
    this.go('appear');
  }

  update(dt, time) {
    this.t += dt;
    this[`update_${this.phase}`]?.(dt, time);
  }

  // --- 1. the goat arrives and the sign spells itself out --------------------

  enter_appear() {
    const { goat, particles, sound, cam, ui } = this.c;
    goat.grow = 0;
    goat.root.visible = true;
    cam.mode = 'low';
    sound.poof();
    particles.burst(goat.pos.x, goat.pos.y + 1, goat.pos.z, 40, [0xffffff, 0xfff3b0, 0xffd9ea], 4, 6, 0.9, -6);
    ui.showHud(true);
    ui.showRank(false);
  }

  update_appear() {
    const { sign, goat, sound, ui, input } = this.c;
    this.once('bleat', 0.9, () => {
      goat.bleat();
      sound.bleat(1.05);
      ui.bubble('Ме?', goat.pos, 2.8, 1.2, 'goat');
    });
    this.once('reveal', 1.5, () => sign.reveal());
    if (sign.revealed) {
      input.enabled = true;
      ui.showControls(true);
      ui.hint('Пройди крізь напис!', 7);
      this.go('intro');
    }
  }

  update_intro() {
    const { sign, goat, sound, ui, particles, cam } = this.c;
    if (goat.pos.z > sign.z + 0.9) return;
    sign.burst(goat.pos.x, goat.pos.z);
    sound.win();
    sound.bleat(1.15);
    cam.shake = 0.5;
    for (let i = 0; i < 90; i++) {
      particles.spawn(sign.x + (Math.random() - 0.5) * sign.width, sign.top - Math.random() * 8, sign.z,
        (Math.random() - 0.5) * 9, 4 + Math.random() * 7, -Math.random() * 7, 2.6, pick(CONFETTI), -6);
    }
    cam.mode = 'follow';
    ui.showRank(true);
    ui.bubble('Юху-у!', goat.pos, 2.8, 1.4, 'goat');
    ui.hint('Попереду паркан: розженися і тисни СТРИБОК', 6);
    this.go('adventure');
  }

  // --- 2. three obstacles, then the ground starts to shake -------------------

  update_adventure() {
    const { goat } = this.c;
    const i = OBSTACLES.indexOf(STREAM);
    if (goat.cleared[i] && goat.onGround && goat.pos.z < lineZ(STREAM, goat.pos.x) - 7) this.go('rumble');
  }

  enter_rumble() {
    const { goat, herd, ui } = this.c;
    const z = goat.pos.z - 44;
    herd.startStampede(pathX(z), z, 0, 1);
    herd.center.speed = 13;
    ui.hint('Земля тремтить… Це що, стадо кіз?!', 4);
    ui.showRank(false);
  }

  update_rumble(dt) {
    const { goat, herd, sound, cam } = this.c;
    const c = herd.center;
    const nz = c.z + 13 * dt;
    const nx = c.x + (pathX(nz) - c.x) * Math.min(1, dt * 6);
    const len = Math.hypot(nx - c.x, nz - c.z) || 1;
    c.dx = (nx - c.x) / len;
    c.dz = (nz - c.z) / len;
    c.x = nx;
    c.z = nz;
    const dist = Math.hypot(c.x - goat.pos.x, c.z - goat.pos.z);
    const near = Math.max(0, 1 - dist / 45);
    sound.setRumble(near);
    cam.shake = Math.max(cam.shake, near * 0.18);
    if (c.z > goat.pos.z - 3.5 || dist < 4) this.go('carry');
  }

  // --- 3. swept away to the sea ----------------------------------------------

  enter_carry() {
    const { goat, herd, input, cam, sound, ui } = this.c;
    const c = herd.center;
    input.enabled = false;
    cam.zoom = 1.4;
    sound.setRumble(1);
    sound.bleat(1.2);
    ui.bubble('Ой-ой-ой!', goat.pos, 2.8, 1.4, 'goat');
    // A curve that keeps going the way the herd runs, then bends to the beach.
    this.route = {
      p0: { x: c.x, z: c.z },
      p1: { x: c.x + c.dx * 16, z: c.z + c.dz * 16 },
      p2: { x: BEACH.x, z: BEACH.z },
      s: 0,
    };
    this.offset = { x: goat.pos.x - c.x, z: goat.pos.z - c.z };
    this.shoutT = 0.3;
  }

  update_carry(dt) {
    const { goat, herd, ui, particles } = this.c;
    const r = this.route;
    const s = r.s;
    const a = (1 - s) * (1 - s);
    const b = 2 * (1 - s) * s;
    const x = a * r.p0.x + b * r.p1.x + s * s * r.p2.x;
    const z = a * r.p0.z + b * r.p1.z + s * s * r.p2.z;
    let tx = 2 * (1 - s) * (r.p1.x - r.p0.x) + 2 * s * (r.p2.x - r.p1.x);
    let tz = 2 * (1 - s) * (r.p1.z - r.p0.z) + 2 * s * (r.p2.z - r.p1.z);
    const speed = 12.5;
    const tl = Math.hypot(tx, tz) || 1;
    r.s = Math.min(1, s + (speed * dt) / tl);
    tx /= tl;
    tz /= tl;
    Object.assign(herd.center, { x, z, dx: tx, dz: tz, speed });
    const k = Math.exp(-dt * 4);
    this.offset.x *= k;
    this.offset.z *= k;
    goat.carry(x + this.offset.x, z + this.offset.z, tx, tz, speed, dt);
    this.shoutT -= dt;
    if (this.shoutT < 0) {
      this.shoutT = 0.55 + Math.random() * 0.5;
      const g = pick(herd.pack);
      ui.bubble(pick(SHOUTS), g.pos, 2.3, 1.3);
      this.c.sound.baa();
    }
    for (let i = 0; i < 2; i++) {
      const g = pick(herd.pack);
      particles.spawn(g.x, g.pos.y + 0.2, g.z, -tx * 2, 1.6, -tz * 2, 0.5, pick([0xd9c08a, 0xe9dcb8, 0xb9d77a]), -5);
    }
    if (r.s >= 1) this.go('beach');
  }

  // --- helpers for scenes that wait for her -------------------------------------

  // A dry, open place `dist` away from a point; the top of the screen is tried first.
  spot(x, z, dist) {
    for (const a of [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1, 2.8, 3.14]) {
      const px = x + Math.sin(a) * dist;
      const pz = z - Math.cos(a) * dist;
      if (sampleHeight(px, pz) > 1.25 && steepness(px, pz) < 0.5 && groundAt(px, pz) - sampleHeight(px, pz) < 0.05) return { x: px, z: pz };
    }
    return { x, z: z - dist };
  }

  // What she is asked to do; it stays on the screen until something replaces it.
  task(text) {
    this.c.ui.hint(text, text ? 1e9 : 0.01);
  }

  // A present appears `at` seconds into the scene; true on the frame she takes it.
  // On the beach it is a cup of coffee instead of a box.
  present(dt, time, at, place, kind = 'gift') {
    const { gift, goat, sound, particles } = this.c;
    this.once('gift', at, () => {
      const p = place();
      gift.show(p.x, p.z, kind);
      sound.poof();
      this.task(kind === 'cup' ? 'Візьми каву ☕' : 'Забери подарунок 🎁');
    });
    if (!gift.update(dt, time, goat)) return false;
    sound.levelUp();
    particles.burst(gift.pos.x, gift.pos.y + 1, gift.pos.z, 40, CONFETTI, 5, 7, 1.0, -9);
    this.task('');
    return true;
  }

  // Confetti over the hilltop.
  festive(count) {
    const { particles, goat } = this.c;
    const cx = (goat.pos.x + SUMMIT.x) / 2;
    const cz = (goat.pos.z + SUMMIT.z) / 2;
    const top = sampleHeight(SUMMIT.x, SUMMIT.z) + 16;
    for (let i = 0; i < count; i++) {
      particles.spawn(cx + (Math.random() - 0.5) * 46, top + Math.random() * 4, cz + (Math.random() - 0.5) * 40,
        (Math.random() - 0.5) * 2, -1.5, (Math.random() - 0.5) * 2, 4.5, pick(CONFETTI), -2.2);
    }
  }

  // A tap on the world: a candle to blow out, or a cat to pat. True if it hit something.
  tap(x, y) {
    const { party, cats, goat, camera, sound, particles, hearts, ui, card } = this.c;
    if (card.shown) return false;
    if (this.phase === 'candles') {
      const c = party.pickCandle(camera, x, y);
      if (!c) return false;
      goat.blowAt(c.world.x, c.world.z);
      sound.blow();
      party.snuff(c);
      // Her breath: a few white puffs from her nose towards the flame.
      const fx = -Math.sin(goat.face);
      const fz = -Math.cos(goat.face);
      const mx = goat.pos.x + fx * 1.1;
      const my = goat.pos.y + 1.5;
      const mz = goat.pos.z + fz * 1.1;
      for (let i = 0; i < 9; i++) {
        const k = 2.2 + Math.random() * 1.6;
        particles.spawn(mx, my, mz, (c.world.x - mx) * k + (Math.random() - 0.5), (c.world.y - my) * k + Math.random(), (c.world.z - mz) * k + (Math.random() - 0.5), 0.3, 0xffffff, 0);
      }
      this.task(`Тикай на свічки: ${23 - party.lit}/23 🕯️`);
      return true;
    }
    if (this.phase === 'delete') return false;
    const cat = cats.pick(camera, x, y);
    if (!cat) return false;
    cats.pet(cat);
    hearts.puff(cat.x, cat.y + 0.9, cat.z, 7, 0.8);
    sound.purr();
    ui.bubble(pick(['Мур-р-р', 'Мр-р-р ♥', 'Мур-мур', 'Мр-р-мяу']), cat.pos, 1.3, 1.3);
    return true;
  }

  // She bleated. In the laughing scene that is the laugh everyone is waiting for.
  bleated() {
    if (this.phase !== 'laugh' || this.flags.laughed) return;
    const { herd, ui, goat, sound } = this.c;
    this.flags.laughed = this.t;
    this.task('');
    ui.bubble('Ха-ха-ме-е!', goat.pos, 2.9, 1.8, 'goat');
    const near = [...herd.pack].sort((a, b) => a.pos.distanceToSquared(goat.pos) - b.pos.distanceToSquared(goat.pos)).slice(0, 5);
    near.forEach((g, i) => {
      setTimeout(() => {
        ui.bubble(pick(['Ха-ха!', 'Хі-хі-ме!', 'Ме-ха-ха!', 'Ой, не можу!']), g.pos, 2.3, 1.5);
        sound.baa();
      }, 250 + i * 260);
    });
  }

  // --- 4. the beach: a bun, doughnuts, cats and a launch pad -------------------

  enter_beach() {
    const { goat, herd, input, cam, sound, ui } = this.c;
    herd.center.speed = 0;
    if (herd.pack[0].mode === 'hidden') herd.scatter(BEACH.x - 6, BEACH.z, 7, 22);
    else herd.release(BEACH.x - 6, BEACH.z, 7, 22);
    goat.carried = false;
    goat.vel.set(0, 0);
    goat.vy = 9;
    goat.onGround = false;
    goat.checkpoint = { x: BEACH.x, z: BEACH.z };
    this.c.beach.start(herd);
    input.enabled = true;
    cam.zoom = 1.12;
    sound.setRumble(0);
    sound.levelUp();
    ui.showRank(false);
    ui.caption(TEXT.bun);
  }

  update_beach(dt, time) {
    const { goat } = this.c;
    // The cup waits a little inland, clear of the volleyball court and the towels.
    if (this.present(dt, time, 2.2, () => this.spot(BEACH.x - 7, BEACH.z + 1, 0), 'cup')) this.go('bagels');
  }

  enter_bagels() {
    const { goat, bagels, ui } = this.c;
    ui.caption(TEXT.coffee);
    bagels.eaten = 0;
    bagels.rain(goat.pos.x, goat.pos.z, 125, 15);
    ui.bubble('?!', goat.pos, 2.8, 1.5, 'goat');
  }

  update_bagels() {
    const { bagels } = this.c;
    const n = Math.min(5, bagels.eaten);
    if (this.t > 3.5 && n !== this.flags.shown) {
      this.flags.shown = n;
      this.task(`З’їж 5 пончиків: ${n}/5 🍩`);
    }
    if (bagels.eaten >= 5) {
      this.task('');
      this.go('cats');
    }
  }

  enter_cats() {
    const { bagels, cats, ui } = this.c;
    bagels.dismiss(1.6);
    cats.petted = 0;
    ui.caption(TEXT.cats);
  }

  update_cats() {
    const { goat, cats } = this.c;
    this.once('rain', 1.4, () => cats.rain(goat.pos.x, goat.pos.z, 36, 12));
    const n = Math.min(3, cats.petted);
    if (this.t > 5 && n !== this.flags.shown) {
      this.flags.shown = n;
      this.task(`Тикни на 3 котиків: ${n}/3 🐈`);
    }
    if (cats.petted >= 3 && !this.flags.done) this.flags.done = this.t;
    if (this.flags.done && this.t > this.flags.done + 1.4) {
      this.task('');
      this.go('button');
    }
  }

  enter_button() {
    const { goat, button: pad, ui } = this.c;
    ui.caption(TEXT.fly);
    // Somewhere dry a few steps ahead of her.
    let x = goat.pos.x;
    let z = goat.pos.z - 6;
    if (sandMask(x, z) < 0.6 || sampleHeight(x, z) < 1.2) {
      x = BEACH.x - 4;
      z = BEACH.z - 4;
      if (Math.hypot(x - goat.pos.x, z - goat.pos.z) < 3) z += 8;
    }
    pad.show(x, z);
    this.c.sound.thud();
    this.c.cam.shake = 0.3;
  }

  update_button(dt, time) {
    const { button: pad, goat } = this.c;
    this.once('hint', 3, () => this.task('Стань на пружину ⤴'));
    if (pad.update(dt, time, goat)) this.go('delete');
  }

  // She is on the pad: three, two, one, and the spring throws her into the sky.
  enter_delete() {
    const { input, ui, goat, cam, button: pad } = this.c;
    input.enabled = false;
    ui.caption('');
    this.task('');
    this.from = { x: goat.pos.x, z: goat.pos.z };
    // The camera comes down beside the pad, so the whole flight up can be seen.
    cam.mode = 'orbit';
    cam.orbit = { x: pad.pos.x, z: pad.pos.z, r: 13, h: 5.5, look: 1.6, speed: 0, a: 0.25 };
  }

  update_delete(dt, time) {
    const { button: pad, goat, ui, herd, cats, bagels, cam, sound, particles } = this.c;
    pad.update(dt, time, goat);
    const T = 2.55;
    if (!this.flags.launch) {
      const n = 3 - Math.floor(this.t / 0.85);
      if (n >= 1 && n !== this.flags.n) {
        this.flags.n = n;
        ui.countdown(n);
        sound.beep(n === 1);
      }
      // A hop onto the plate, then she rides it down as the spring is wound up.
      pad.squeeze = Math.min(1, this.t / T);
      const k = Math.min(1, this.t / 0.3);
      goat.ride(
        this.from.x + (pad.pos.x - this.from.x) * k,
        pad.top + Math.sin(k * Math.PI) * 0.7,
        this.from.z + (pad.pos.z - this.from.z) * k,
        dt, false
      );
      if (this.t < T) return;
      this.flags.launch = this.t;
      this.vy = 50;
      this.y = pad.top;
      ui.countdown(null);
      pad.release();
      sound.spring();
      sound.bleat(1.3);
      cam.shake = 0.6;
      particles.burst(pad.pos.x, pad.pos.y + 0.6, pad.pos.z, 40, [0xffffff, 0xf2deb0, 0xffd84d], 6, 4, 0.7);
      ui.bubble('Ме-е-е-е-е!', goat.pos, 2.9, 1.2, 'goat');
      return;
    }
    // Up, up and away, with a white trail, until the sky swallows her.
    const up = this.t - this.flags.launch;
    this.vy -= 9 * dt;
    this.y += this.vy * dt;
    goat.ride(pad.pos.x, this.y, pad.pos.z, dt, true);
    // The camera stays low and tilts up after her.
    cam.orbit.look = this.y - pad.pos.y + 1;
    cam.orbit.h = 3 + (this.y - pad.pos.y) * 0.12;
    for (let i = 0; i < 3; i++) {
      particles.spawn(pad.pos.x + (Math.random() - 0.5) * 0.8, this.y - Math.random() * 2, pad.pos.z + (Math.random() - 0.5) * 0.8,
        (Math.random() - 0.5) * 2, -6, (Math.random() - 0.5) * 2, 0.7, pick([0xffffff, 0xffe9a8, 0xffd9ea]), 0);
    }
    ui.flash(Math.min(1, Math.max(0, (up - 0.85) / 0.5)));
    if (up < 1.45) return;

    // Above the clouds the island turns under her: she comes down over the hilltop.
    ui.flash(1);
    this.c.beach.stop();
    pad.hide();
    bagels.dismiss(0);
    const ground = sampleHeight(SUMMIT.x, SUMMIT.z);
    this.drop = { y: ground + 36, ground, landed: 0 };
    goat.heading = 0;
    goat.parachute(true);
    goat.hang(SUMMIT.x, this.drop.y, SUMMIT.z, 0, 0);
    goat.checkpoint = { x: pathX(SUMMIT.z + 11), z: SUMMIT.z + 11 };
    herd.scatter(SUMMIT.x, SUMMIT.z, 13, 30);
    cats.bring(SUMMIT.x, SUMMIT.z);
    cam.mode = 'orbit';
    cam.orbit = { x: SUMMIT.x, z: SUMMIT.z, r: 20, h: 43, look: 37, speed: 0.55, a: 0.5 };
    cam.snap = true;
    this.go('summit');
  }

  // --- 5. the top of the island: creative mode ---------------------------------

  enter_summit() {
    const { ui, house, sound, goat, particles, cam } = this.c;
    ui.caption(TEXT.land);
    house.start();
    // The new world starts with a bang: confetti from where she lands.
    const p = goat.pos;
    particles.burst(p.x, p.y + 1.5, p.z, 170, CONFETTI, 12, 10, 1.9, -7);
    particles.burst(p.x, p.y + 4, p.z, 80, CONFETTI, 6, 14, 2.2, -6);
    sound.thud();
    sound.firework();
    sound.poof();
    cam.shake = 0.6;
  }

  update_summit(dt, time) {
    const { ui, cam, input, goat, particles, sound } = this.c;
    ui.flash(Math.max(0, 1 - this.t / 1.3));
    const d = this.drop;
    if (!d.landed) {
      // Drifting down, swinging a little, while the camera circles her.
      d.y = Math.max(d.ground, d.y - 6.2 * dt);
      const high = Math.min(1, (d.y - d.ground) / 14);
      goat.hang(SUMMIT.x + Math.sin(time * 0.9) * 1.8 * high, d.y, SUMMIT.z + Math.cos(time * 0.7) * 1.4 * high, dt, time);
      cam.orbit.look = d.y - d.ground + 2.5;
      cam.orbit.h = cam.orbit.look + 5;
      if (d.y > d.ground) return;
      d.landed = this.t;
      goat.land();
      sound.land();
      sound.bleat(1.1);
      cam.shake = 0.25;
      particles.burst(goat.pos.x, goat.pos.y + 0.2, goat.pos.z, 26, [0xd9c08a, 0xe9dcb8, 0xffffff], 4, 2.5, 0.6);
      ui.bubble('Та-дам!', goat.pos, 2.8, 1.5, 'goat');
      return;
    }
    this.once('walk', d.landed + 0.9, () => {
      cam.mode = 'follow';
      cam.zoom = 1.25;
      input.enabled = true;
    });
    // The present stands on the road a few steps below her, well inside the picture.
    const place = () => ({ x: pathX(SUMMIT.z + 5), z: SUMMIT.z + 5 });
    if (this.present(dt, time, d.landed + 1.6, place)) this.go('laugh');
  }

  enter_laugh() {
    this.c.ui.caption(TEXT.laugh);
  }

  update_laugh() {
    this.once('task', 1.5, () => !this.flags.laughed && this.task('Тисни «Ме-е!» 😄'));
    if (this.flags.laughed && this.t > this.flags.laughed + 2.4) this.go('chew');
  }

  enter_chew() {
    const { ui, goat, sound } = this.c;
    ui.caption(TEXT.inner);
    goat.eat(3.6);
    sound.chew();
  }

  update_chew(dt, time) {
    const { ui, goat, sound } = this.c;
    this.once('a', 0.4, () => ui.bubble('😋', goat.pos, 2.6, 1.6, 'emoji'));
    this.once('b', 1.5, () => ui.bubble('🌿', goat.pos, 2.6, 1.6, 'emoji'));
    this.once('c', 2.0, () => sound.chew());
    this.once('d', 2.7, () => ui.bubble('😌', goat.pos, 2.6, 1.8, 'emoji'));
    this.once('e', 4.0, () => {
      goat.bleat();
      sound.bleat(0.95);
      ui.bubble('Смакота!', goat.pos, 2.8, 1.4, 'goat');
    });
    // This present waits in the very middle of the hilltop.
    if (this.present(dt, time, 4.8, () => ({ x: SUMMIT.x, z: SUMMIT.z }))) this.go('heart');
  }

  // --- 6. the heart ---------------------------------------------------------------

  enter_heart() {
    const { ui, goat, herd, cam, camera } = this.c;
    ui.caption(TEXT.best);
    cam.zoom = 1.95;
    // As big as the screen allows, around wherever she stands (but not off the hilltop).
    const dist = 25 * cam.zoom * cam.fit;
    const visible = dist * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
    const half = Math.max(6.5, Math.min(13, visible * 0.8));
    let cx = goat.pos.x;
    let cz = goat.pos.z;
    const d = Math.hypot(cx - SUMMIT.x, cz - SUMMIT.z);
    if (d > 14) {
      cx = SUMMIT.x + ((cx - SUMMIT.x) / d) * 14;
      cz = SUMMIT.z + ((cz - SUMMIT.z) / d) * 14;
    }
    this.heart = { x: cx, z: cz, half };
    herd.formHeart(cx, cz, half);
  }

  update_heart(dt, time) {
    const { herd, sound, ui, goat, hearts } = this.c;
    if (this.flags.formed && Math.random() < 0.25) {
      const g = pick(herd.pack);
      hearts.puff(g.x, g.pos.y + 1.7, g.z, 1, 0.4);
    }
    if (!this.flags.formed && (herd.formed || this.t > 10)) {
      this.flags.formed = this.t;
      sound.heart();
      for (const g of herd.pack) hearts.puff(g.x, g.pos.y + 1.7, g.z, 2, 0.5);
      ui.bubble('❤️', goat.pos, 2.6, 2.2, 'emoji');
    }
    if (!this.flags.formed) return;
    // The last present stands in the middle of the road, just below where the party will be.
    const place = () => ({ x: pathX(SUMMIT.z + 11), z: SUMMIT.z + 11 });
    if (this.present(dt, time, this.flags.formed + 1.6, place)) this.go('party');
  }

  // --- 7. the party -----------------------------------------------------------------

  enter_party() {
    const { ui, party, sound, herd, balloons, cam, cats } = this.c;
    cats.dance(SUMMIT.x, SUMMIT.z, 4.9);
    ui.caption(TEXT.love, true);
    party.start();
    sound.startDisco();
    ui.disco(true);
    herd.dance(SUMMIT.x, SUMMIT.z);
    balloons.start(SUMMIT.x, SUMMIT.z, 26);
    cam.zoom = 1.6;
    cam.party = true;
  }

  update_party() {
    const { goat, hearts, party } = this.c;
    this.once('hint', 3.5, () => this.task('Застрибуй на торт, ярус за ярусом ⤴'));
    if (Math.random() < 0.12) hearts.puff(goat.pos.x, goat.pos.y + 2.2, goat.pos.z, 1, 0.5);
    this.festive(3);
    if (party.onTop(goat)) this.go('candles');
  }

  // --- 8. twenty-three candles ------------------------------------------------------

  enter_candles() {
    const { goat, input, cam, ui, sound, party, particles } = this.c;
    input.enabled = false;
    goat.vel.set(0, 0);
    goat.face = Math.PI;
    ui.showControls(false);
    ui.caption('Загадай бажання і задуй усі 23 свічки!');
    this.task('Тикай на свічки: 0/23 🕯️');
    sound.bleat(1.2);
    ui.bubble('Ого!', goat.pos, 2.9, 1.4, 'goat');
    // The camera comes close and looks at the cake from the front, a little from above.
    cam.mode = 'orbit';
    cam.party = false;
    cam.orbit = { x: SUMMIT.x, z: SUMMIT.z, r: 10, h: 12.5, look: 3.9, speed: 0.45, swing: 0.32 };
    party.onSnuff = (c) => particles.burst(c.world.x, c.world.y, c.world.z, 5, [0xdddddd, 0xbbbbbb, 0xffffff], 0.5, 1.8, 0.8, 1.2);
  }

  update_candles() {
    const { party } = this.c;
    this.festive(2);
    if (party.lit === 0 && !this.flags.out) this.flags.out = this.t;
    if (this.flags.out && this.t > this.flags.out + 0.9) this.go('finale');
  }

  // --- 9. fireworks, a dance, and a postcard ------------------------------------------

  enter_finale() {
    const { goat, cam, ui, sound, hearts } = this.c;
    goat.face = null;
    goat.dancing = true;
    this.task('');
    ui.caption(TEXT.love, true);
    sound.win();
    sound.bleat(1.2);
    ui.bubble('МЕ-Е-Е-Е!', goat.pos, 2.9, 2, 'goat');
    hearts.puff(goat.pos.x, goat.pos.y + 2, goat.pos.z, 12, 1.2);
    cam.orbit = { x: SUMMIT.x, z: SUMMIT.z, r: 14, h: 10.5, look: 5.4, speed: 0.33, swing: 2.05 };
    this.fireT = 0;
  }

  // The postcard comes up over the party, or goes away again. The disco tint is
  // switched off while it is up, so its colours and the black ink stay true.
  showCard(on) {
    const { card, ui } = this.c;
    if (on) card.show();
    else card.hide();
    ui.showCard(on);
    ui.disco(!on);
    this.task('');
    if (on) ui.caption('Покрути листівку — на звороті щось є 💌');
    else ui.caption(TEXT.love, true);
  }

  update_finale(dt) {
    const { goat, hearts, particles, sound, ui } = this.c;
    this.festive(3);
    if (Math.random() < 0.15) hearts.puff(goat.pos.x, goat.pos.y + 2.2, goat.pos.z, 1, 0.6);
    this.fireT -= dt;
    if (this.fireT < 0) {
      this.fireT = 0.35 + Math.random() * 0.5;
      const top = sampleHeight(SUMMIT.x, SUMMIT.z);
      const color = pick(CONFETTI);
      particles.burst(SUMMIT.x + (Math.random() - 0.5) * 30, top + 13 + Math.random() * 9, SUMMIT.z + (Math.random() - 0.5) * 22,
        46, [color, color, 0xffffff], 8, 1.5, 1.2, -4);
      sound.firework();
    }
    this.once('card', 7, () => this.showCard(true));
    this.once('again', 9, () => ui.showAgain());
  }
}
