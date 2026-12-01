// Life on the beach: a few goats of the pack sunbathe on towels, a few splash about
// in the shallows, and four play volleyball with their horns.
import * as THREE from 'three';
import { BEACH, sampleHeight, circles } from './world.js';

const COURT = { x: BEACH.x - 3, z: BEACH.z - 13 };
const TOWELS = [0, 1, 2, 3].map((i) => ({ x: BEACH.x + 1.5, z: BEACH.z + 3.2 + i * 2.6 }));
const SWIM_Z = [-10, -5, 4, 9];
const TOWEL_COLORS = [0xff6b9d, 0x62c8ff, 0xffd84d, 0x8fdc6a];
const SAY_SUN = ['Засмагаю…', 'Ще п’ять хвилин', 'Крем є в когось?', 'Оце життя', 'Не затуляй сонце'];
const SAY_SWIM = ['Бульк!', 'Плюх!', 'Вода — супер!', 'Дивись, як я вмію!'];
const SAY_BALL = ['Моя!', 'Рогом, рогом!', 'Подача!', 'Тримай!', 'Ме-е-еч!'];
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const rand = (a, b) => a + Math.random() * (b - a);

// Keeps palms and bushes off the court and the towels; call before the nature is planted.
export function reserveBeach() {
  circles.push({ x: COURT.x, z: COURT.z, r: 6.5, soft: true }, { x: TOWELS[1].x, z: (TOWELS[1].z + TOWELS[2].z) / 2, r: 5.5, soft: true });
}

export class BeachLife {
  constructor(scene) {
    this.on = false;
    this.sun = [];
    this.swim = [];
    this.teams = [[], []];
    const sand = (x, z) => sampleHeight(x, z);

    // Towels.
    TOWELS.forEach((t, i) => {
      const towel = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.07, 1.35), new THREE.MeshLambertMaterial({ color: TOWEL_COLORS[i] }));
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.08, 1.36), new THREE.MeshLambertMaterial({ color: 0xffffff }));
      stripe.position.x = 0.7;
      towel.add(stripe);
      towel.position.set(t.x, sand(t.x, t.z) + 0.04, t.z);
      towel.receiveShadow = true;
      scene.add(towel);
    });

    // The net.
    const white = new THREE.MeshLambertMaterial({ color: 0xf4ead8 });
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.9, 0.2), white);
      post.position.set(COURT.x, sand(COURT.x, COURT.z + s * 3.5) + 1.3, COURT.z + s * 3.5);
      post.castShadow = true;
      scene.add(post);
    }
    const net = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 1.0, 7),
      new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 })
    );
    this.netTop = sand(COURT.x, COURT.z) + 2.75;
    net.position.set(COURT.x, this.netTop - 0.5, COURT.z);
    const tape = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 7), new THREE.MeshLambertMaterial({ color: 0xff6b9d }));
    tape.position.y = 0.5;
    net.add(tape);
    scene.add(net);

    this.ball = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.42, 0),
      new THREE.MeshLambertMaterial({ color: 0xfff3a8, emissive: 0x4a3f10, flatShading: true })
    );
    this.ball.castShadow = true;
    this.ball.visible = false;
    scene.add(this.ball);
    this.flight = null;
  }

  // Twelve goats of the pack get a job; the rest go on grazing.
  start(herd) {
    this.on = true;
    const crew = herd.pack.slice(-12);
    const send = (g, x, z, face) => Object.assign(g, { mode: 'goto', tx: x, tz: z, face, roll: 0, pitch: 0, legs: 0 });
    this.sun = crew.slice(0, 4).map((g, i) => {
      send(g, TOWELS[i].x, TOWELS[i].z, Math.PI / 2);
      return { g, side: i % 2 ? 1 : -1, turn: rand(6, 14), roll: 0, say: rand(3, 12), there: false };
    });
    this.swim = crew.slice(4, 8).map((g, i) => {
      // Wade out until the water is deep enough to float.
      const z = BEACH.z + SWIM_Z[i];
      let x = BEACH.x + 3;
      while (sampleHeight(x, z) > -1.7 && x < BEACH.x + 24) x += 0.5;
      send(g, x, z, Math.PI * 1.5);
      return { g, x, z, y: 0, vy: 0, leap: rand(1.5, 5), spin: rand(-0.6, 0.6), ph: rand(0, 6), there: false };
    });
    this.teams = [[], []];
    crew.slice(8, 12).forEach((g, i) => {
      const side = i < 2 ? -1 : 1;
      const x = COURT.x + side * 3.3;
      const z = COURT.z + (i % 2 ? 1.8 : -1.8);
      send(g, x, z, side < 0 ? -Math.PI / 2 : Math.PI / 2);
      this.teams[i < 2 ? 0 : 1].push({ g, x, z, hop: 0, hopV: 0, there: false });
    });
    this.flight = null;
  }

  stop() {
    this.on = false;
    this.ball.visible = false;
  }

  // fx: { particles, ui, sound }; sounds are made only when the player is close enough to hear.
  update(dt, time, player, fx) {
    if (!this.on) return;
    const near = (x, z, r) => Math.hypot(player.pos.x - x, player.pos.z - z) < r;
    const arrive = (m) => {
      if (!m.there && m.g.mode === 'stand') {
        m.there = true;
        m.g.mode = 'puppet';
      }
      return m.there;
    };

    // Sunbathers lie on their side and turn over now and then, to tan evenly.
    for (const m of this.sun) {
      if (!arrive(m)) continue;
      const g = m.g;
      m.turn -= dt;
      if (m.turn < 0) {
        m.turn = rand(9, 18);
        m.side = -m.side;
        if (near(g.x, g.z, 16)) fx.ui.bubble('Перевертаюсь!', g.pos, 1.6, 1.4);
      }
      m.roll += (m.side * Math.PI * 0.5 - m.roll) * (1 - Math.exp(-dt * 4));
      const flat = Math.abs(Math.sin(m.roll));
      g.roll = m.roll;
      g.heading = Math.PI / 2;
      g.legs = Math.sin(time * 1.3 + g.seed * 9) * 0.08;
      g.nod = 0;
      g.pos.set(g.x, sampleHeight(g.x, g.z) + 0.1 + flat * 0.3 * g.scale + Math.sin(time * 1.8 + g.seed * 20) * 0.015, g.z);
      m.say -= dt;
      if (m.say < 0) {
        m.say = rand(9, 20);
        if (near(g.x, g.z, 14)) fx.ui.bubble(pick(SAY_SUN), g.pos, 1.6, 1.8);
      }
    }

    // Swimmers bob in the shallows and now and then leap out and belly-flop back in.
    for (const m of this.swim) {
      if (!arrive(m)) continue;
      const g = m.g;
      m.leap -= dt;
      if (m.y <= 0 && m.leap < 0) {
        m.vy = rand(6, 8);
        m.y = 0.01;
      }
      if (m.y > 0) {
        m.vy -= 15 * dt;
        m.y += m.vy * dt;
        if (m.y <= 0) {
          m.y = 0;
          m.leap = rand(2.5, 6);
          fx.particles.burst(g.x, 0.2, g.z, 26, [0xffffff, 0xbfeef5, 0x7fd4e6], 3.2, 6, 0.8);
          if (near(g.x, g.z, 26)) {
            fx.sound.hiss(0.35, 1300, 0.09);
            if (Math.random() < 0.6) fx.ui.bubble(pick(SAY_SWIM), g.pos, 2.2, 1.3);
          }
        }
      }
      g.heading += m.spin * dt;
      g.x = m.x + Math.cos(time * 0.4 + m.ph) * 0.8;
      g.z = m.z + Math.sin(time * 0.5 + m.ph) * 0.8;
      g.pitch = m.y > 0 ? Math.max(-0.9, Math.min(0.9, m.vy * 0.1)) : 0;
      g.roll = 0;
      g.legs = Math.sin(time * 6 + m.ph) * 0.5;
      g.nod = 0.25;
      g.pos.set(g.x, -0.8 * g.scale + Math.sin(time * 2.2 + m.ph) * 0.12 + m.y, g.z);
    }

    // Volleyball: the ball goes from one pair of horns to another, over the net.
    const players = [...this.teams[0], ...this.teams[1]];
    const ready = players.length === 4 && players.every(arrive);
    for (const m of players) {
      if (!m.there) continue;
      const g = m.g;
      m.hopV -= 22 * dt;
      m.hop = Math.max(0, m.hop + m.hopV * dt);
      if (m.hop === 0) m.hopV = 0;
      g.heading = m.x < COURT.x ? -Math.PI / 2 : Math.PI / 2;
      g.roll = 0;
      g.pitch = 0;
      g.legs = m.hop > 0 ? 0.6 : Math.sin(time * 5 + g.seed * 30) * 0.25;
      g.nod += ((m.hop > 0 ? 0.55 : 0.1) - g.nod) * (1 - Math.exp(-dt * 12));
      g.x = m.x + Math.sin(time * 1.7 + g.seed * 12) * 0.25;
      g.z = m.z + Math.cos(time * 1.3 + g.seed * 7) * 0.25;
      g.pos.set(g.x, sampleHeight(g.x, g.z) + m.hop, g.z);
    }
    if (!ready) return;
    const head = (m, out) => out.set(m.g.x, sampleHeight(m.g.x, m.g.z) + 2.0 * m.g.scale, m.g.z);
    if (!this.flight) {
      const from = pick(players);
      this.flight = { from, to: pick(this.teams[this.teams[0].includes(from) ? 1 : 0]), u: 0, a: new THREE.Vector3(), b: new THREE.Vector3() };
      head(from, this.flight.a);
      this.ball.visible = true;
    }
    const f = this.flight;
    head(f.to, f.b);
    f.u += dt / 1.25;
    // The receiver jumps a little before the ball arrives.
    if (f.u > 0.82 && f.to.hop === 0 && !f.jumped) {
      f.jumped = true;
      f.to.hopV = 6.5;
      f.to.hop = 0.01;
    }
    if (f.u >= 1) {
      // Headed back: off it goes to the other side.
      const hitter = f.to;
      fx.particles.burst(f.b.x, f.b.y, f.b.z, 5, [0xffffff, 0xfff3a8], 1.5, 1.5, 0.3);
      if (near(COURT.x, COURT.z, 28)) {
        fx.sound.tone({ type: 'sine', from: 560, to: 280, dur: 0.11, gain: 0.07 });
        if (Math.random() < 0.3) fx.ui.bubble(pick(SAY_BALL), hitter.g.pos, 2.3, 1.1);
      }
      this.flight = { from: hitter, to: pick(this.teams[this.teams[0].includes(hitter) ? 1 : 0]), u: 0, a: f.b.clone(), b: new THREE.Vector3() };
      return;
    }
    const u = f.u;
    const peak = Math.max(f.a.y, f.b.y, this.netTop) + 2.2;
    const y = f.a.y + (f.b.y - f.a.y) * u + (peak - (f.a.y + f.b.y) / 2) * 4 * u * (1 - u);
    this.ball.position.set(f.a.x + (f.b.x - f.a.x) * u, y, f.a.z + (f.b.z - f.a.z) * u);
    this.ball.rotation.x += dt * 5;
    this.ball.rotation.z += dt * 3;
  }
}
