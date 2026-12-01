// Everything drawn with HTML: the rank card, the side journal, hints, speech bubbles,
// the lines of the greeting and the little effects around them.
import * as THREE from 'three';

const $ = (id) => document.getElementById(id);
const v = new THREE.Vector3();

export class UI {
  constructor(obstacleCount) {
    this.bubbles = [];
    this.pool = [];
    this.layer = $('bubbles');
    for (let i = 0; i < 12; i++) {
      const el = document.createElement('div');
      el.className = 'bubble hidden';
      this.layer.appendChild(el);
      this.pool.push(el);
    }
    this.pips = [];
    const pips = $('pips');
    for (let i = 0; i < obstacleCount; i++) {
      const p = document.createElement('div');
      p.className = 'pip';
      pips.appendChild(p);
      this.pips.push(p);
    }
    const goal = document.createElement('div');
    goal.className = 'goal';
    goal.textContent = '🎁';
    pips.appendChild(goal);
    this.hintTimer = 0;
  }

  // posRef is a live Vector3; the bubble follows it.
  bubble(text, posRef, height = 2, duration = 1.6, kind = '') {
    const el = this.pool.pop();
    if (!el) return;
    el.textContent = text;
    el.className = `bubble ${kind}`;
    el.style.opacity = '0';
    this.bubbles.push({ el, pos: posRef, height, t: duration, total: duration, rise: kind === 'emoji' ? 1.4 : 0 });
  }

  updateBubbles(dt, camera) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.t -= dt;
      if (b.t <= 0) {
        b.el.className = 'bubble hidden';
        this.pool.push(b.el);
        this.bubbles.splice(i, 1);
        continue;
      }
      const age = b.total - b.t;
      v.copy(b.pos);
      v.y += b.height + Math.min(age, 0.25) * 1.2 + age * b.rise;
      v.project(camera);
      const x = (v.x * 0.5 + 0.5) * w;
      const y = (-v.y * 0.5 + 0.5) * h;
      const scale = Math.min(1, age / 0.12);
      b.el.style.opacity = v.z > 1 ? '0' : String(Math.min(1, b.t / 0.25));
      b.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%) scale(${scale})`;
    }
  }

  toast(title, sub, up) {
    const feed = $('feed');
    const el = document.createElement('div');
    el.className = 'toast card';
    el.innerHTML = '<div class="t"></div><div class="s"></div><div class="u"></div>';
    el.children[0].textContent = title;
    el.children[1].textContent = sub;
    el.children[2].textContent = up;
    feed.appendChild(el);
    setTimeout(() => el.classList.add('small'), 6500);
  }

  hint(text, seconds = 4) {
    const el = $('hint');
    el.textContent = text;
    el.classList.add('show');
    this.hintTimer = seconds;
  }

  update(dt) {
    if (this.hintTimer > 0) {
      this.hintTimer -= dt;
      if (this.hintTimer <= 0) $('hint').classList.remove('show');
    }
  }

  setRank(name, percent, pop = true) {
    $('rankName').textContent = name;
    $('rankSub').textContent = `Стрибучість ${percent}%`;
    if (pop) {
      const el = $('rank');
      el.classList.remove('pop');
      void el.offsetWidth;
      el.classList.add('pop');
    }
  }

  setProgress(cleared) {
    let next = true;
    this.pips.forEach((p, i) => {
      p.classList.toggle('done', cleared[i]);
      p.classList.toggle('next', !cleared[i] && next);
      if (!cleared[i]) next = false;
    });
  }

  // A line of the greeting; an empty text takes the card away.
  caption(text, love = false) {
    const el = $('caption');
    if (!text) {
      el.classList.remove('show');
      return;
    }
    el.classList.remove('show');
    clearTimeout(this.captionTimer);
    this.captionTimer = setTimeout(() => {
      el.textContent = text;
      el.classList.toggle('love', love);
      el.classList.add('show');
    }, 260);
  }

  // Darkens everything but a circle around a point on the screen.
  spotlight(on, camera, pos) {
    const el = $('spot');
    el.classList.toggle('on', on);
    if (!on || !pos) return;
    v.copy(pos).project(camera);
    el.style.setProperty('--x', `${(v.x * 0.5 + 0.5) * 100}%`);
    el.style.setProperty('--y', `${(-v.y * 0.5 + 0.5) * 100}%`);
  }

  // A big number in the middle of the screen; null takes it away.
  countdown(n) {
    const el = $('count');
    el.classList.toggle('hidden', n === null);
    if (n === null) return;
    el.textContent = String(n);
    el.classList.remove('tick');
    void el.offsetWidth;
    el.classList.add('tick');
  }

  // Blackness over everything, 0..1.
  dark(opacity) {
    $('dark').style.opacity = String(opacity);
  }

  flash(opacity) {
    $('flash').style.opacity = String(opacity);
  }

  disco(on) {
    $('disco').classList.toggle('on', on);
  }

  showHud(on) {
    $('hud').classList.toggle('hidden', !on);
  }
  showRank(on) {
    $('rank').classList.toggle('hidden', !on);
    $('pips').classList.toggle('hidden', !on);
    $('feed').classList.toggle('out', !on);
    $('hint').classList.toggle('low', on);
  }
  showControls(on) {
    $('controls').classList.toggle('hidden', !on);
    $('muteBtn').classList.remove('hidden');
  }
  // The little button that puts the postcard away and brings it back.
  showCard(open) {
    const el = $('cardBtn');
    el.classList.remove('hidden');
    el.textContent = open ? '✕' : '💌';
    // Speech bubbles would float over the card.
    $('bubbles').classList.toggle('hidden', open);
  }
  showAgain() {
    $('againBtn').classList.remove('hidden');
  }
  showStart() {
    $('start').classList.remove('hidden', 'out');
  }
  hideStart() {
    $('start').classList.add('out');
  }
  hideLoading() {
    $('loading').classList.add('out');
  }
}
