// All sound is synthesised: wind, surf, bleats, hops and a sleepy kalimba.

// "Happy Birthday" laid over eight bars of four: sixteenth-note step -> [frequency, beats].
const N = { G4: 392.0, A4: 440.0, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99 };
const MELODY = {};
[
  [0, 'C5', 2],
  [3, 'G4', 0.75], [3.75, 'G4', 0.25], [4, 'A4', 1], [5, 'G4', 1], [6, 'C5', 2], [8, 'B4', 2.5],
  [11, 'G4', 0.75], [11.75, 'G4', 0.25], [12, 'A4', 1], [13, 'G4', 1], [14, 'D5', 2], [16, 'C5', 2.5],
  [19, 'G4', 0.75], [19.75, 'G4', 0.25], [20, 'G5', 1], [21, 'E5', 1], [22, 'C5', 1], [23, 'B4', 1], [24, 'A4', 2.5],
  [27, 'F5', 0.75], [27.75, 'F5', 0.25], [28, 'E5', 1], [29, 'C5', 1], [30, 'D5', 2],
].forEach(([beat, name, len]) => (MELODY[Math.round(beat * 4)] = [N[name], len]));

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.nextNote = 1;
    this.step = 0;
  }

  // Phones are stricter than desktops. An iPhone with its ringer switched to silent mutes
  // everything a page synthesises unless the page is also playing "media", so a silent,
  // looping <audio> element is kept running; and any context may be found suspended after
  // the screen was locked or another app took the sound. Call from inside a tap.
  wake() {
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
    } catch {
      // Older Safari: the silent track below does the same job.
    }
    if (!this.silent) {
      // Half a second of silence as a WAV file, built here so nothing has to be downloaded.
      const rate = 8000;
      const n = rate / 2;
      const wav = new DataView(new ArrayBuffer(44 + n));
      const text = (at, str) => [...str].forEach((ch, i) => wav.setUint8(at + i, ch.charCodeAt(0)));
      text(0, 'RIFF');
      wav.setUint32(4, 36 + n, true);
      text(8, 'WAVEfmt ');
      wav.setUint32(16, 16, true);
      wav.setUint16(20, 1, true);
      wav.setUint16(22, 1, true);
      wav.setUint32(24, rate, true);
      wav.setUint32(28, rate, true);
      wav.setUint16(32, 1, true);
      wav.setUint16(34, 8, true);
      text(36, 'data');
      wav.setUint32(40, n, true);
      for (let i = 0; i < n; i++) wav.setUint8(44 + i, 128);
      this.silent = new Audio(URL.createObjectURL(new Blob([wav.buffer], { type: 'audio/wav' })));
      this.silent.loop = true;
      this.silent.setAttribute('playsinline', '');
      this.silent.setAttribute('x-webkit-airplay', 'deny');
    }
    if (this.silent.paused) this.silent.play().catch(() => {});
    if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  // Browsers allow audio only after a tap.
  start() {
    this.wake();
    if (this.ctx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = (this.ctx = new Ctx());
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(ctx.destination);

    // Echo for the music.
    this.echo = ctx.createDelay(1);
    this.echo.delayTime.value = 0.33;
    const fb = ctx.createGain();
    fb.gain.value = 0.32;
    this.echo.connect(fb).connect(this.echo);
    this.echo.connect(this.master);

    const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noise = noise;

    const loop = (freq, q, gain) => {
      const src = ctx.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = gain;
      src.connect(f).connect(g).connect(this.master);
      src.start();
      return { f, g };
    };
    this.wind = loop(520, 0.7, 0.05);
    this.surf = loop(180, 0.5, 0.06);
    this.rumble = loop(75, 0.9, 0);
    this.rumbleLevel = 0;
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.9;
  }

  tone({ type = 'sine', from, to = from, dur = 0.2, gain = 0.2, at = 0, echo = false, vibrato = 0, vibRate = 9 }) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(to, 1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (vibrato) {
      const l = ctx.createOscillator();
      l.frequency.value = vibRate;
      const lg = ctx.createGain();
      lg.gain.value = vibrato;
      l.connect(lg).connect(o.frequency);
      l.start(t);
      l.stop(t + dur);
    }
    o.connect(g);
    g.connect(this.master);
    if (echo) g.connect(this.echo);
    o.start(t);
    o.stop(t + dur + 0.02);
    return g;
  }

  hiss(dur, freq, gain, at = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + at;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random() * 2);
    src.stop(t + dur);
  }

  // "Ме-е-е": a nasal saw with a shaky throat.
  bleat(pitch = 1, gain = 0.16, at = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + at;
    const dur = 0.55;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(470 * pitch, t);
    o.frequency.linearRampToValueAtTime(520 * pitch, t + 0.08);
    o.frequency.linearRampToValueAtTime(400 * pitch, t + dur);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1500 * pitch;
    f.Q.value = 2.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.04);
    g.gain.setValueAtTime(gain, t + dur - 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const trem = ctx.createOscillator();
    trem.frequency.value = 13;
    const tg = ctx.createGain();
    tg.gain.value = gain * 0.6;
    trem.connect(tg).connect(g.gain);
    o.connect(f).connect(g).connect(this.master);
    o.start(t);
    trem.start(t);
    o.stop(t + dur + 0.02);
    trem.stop(t + dur + 0.02);
  }

  baa() {
    this.bleat(0.72 + Math.random() * 0.5, 0.08);
  }

  // "Мяу": a voice that slides up and back down through a narrow mouth.
  meow(pitch = 1, gain = 0.1) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const dur = 0.42 + Math.random() * 0.2;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(520 * pitch, t);
    o.frequency.exponentialRampToValueAtTime(880 * pitch, t + dur * 0.35);
    o.frequency.exponentialRampToValueAtTime(560 * pitch, t + dur);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 5;
    f.frequency.setValueAtTime(900, t);
    f.frequency.exponentialRampToValueAtTime(2600, t + dur * 0.4);
    f.frequency.exponentialRampToValueAtTime(1100, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  // A happy cat: a little rising "mrrp", then two soft breaths of purring.
  // Only sines and hushed noise, so it stays round and quiet.
  purr() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const pitch = 0.9 + Math.random() * 0.35;

    // The trill.
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(430 * pitch, t);
    o.frequency.exponentialRampToValueAtTime(720 * pitch, t + 0.2);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, t);
    og.gain.exponentialRampToValueAtTime(0.07, t + 0.05);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    const roll = ctx.createOscillator();
    roll.frequency.value = 30;
    const rg = ctx.createGain();
    rg.gain.value = 0.03;
    roll.connect(rg).connect(og.gain);
    o.connect(og).connect(this.master);
    og.connect(this.echo);
    o.start(t);
    roll.start(t);
    o.stop(t + 0.3);
    roll.stop(t + 0.3);

    // The purr: breath in, breath out.
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 240;
    lp.Q.value = 0.4;
    const hum = ctx.createOscillator();
    hum.type = 'sine';
    hum.frequency.value = 96 * pitch;
    const hg = ctx.createGain();
    hg.gain.value = 0.05;
    const body = ctx.createGain();
    body.gain.value = 0;
    const flutter = ctx.createOscillator();
    flutter.type = 'sine';
    flutter.frequency.value = 23;
    const fg = ctx.createGain();
    fg.gain.value = 0;
    flutter.connect(fg).connect(body.gain);
    const start = t + 0.2;
    for (const [at, level] of [[0, 0.11], [0.55, 0.08]]) {
      const b0 = start + at;
      body.gain.setValueAtTime(0.0001, b0);
      body.gain.linearRampToValueAtTime(level, b0 + 0.16);
      body.gain.linearRampToValueAtTime(0.0001, b0 + 0.48);
      fg.gain.setValueAtTime(0, b0);
      fg.gain.linearRampToValueAtTime(level * 0.7, b0 + 0.16);
      fg.gain.linearRampToValueAtTime(0, b0 + 0.48);
    }
    src.connect(lp).connect(body);
    hum.connect(hg).connect(body);
    body.connect(this.master);
    src.start(start, Math.random() * 2);
    hum.start(start);
    flutter.start(start);
    src.stop(start + 1.1);
    hum.stop(start + 1.1);
    flutter.stop(start + 1.1);
  }
  blow() {
    this.hiss(0.32, 1100, 0.2);
    this.hiss(0.2, 3000, 0.07, 0.05);
  }
  crunch() {
    this.hiss(0.07, 2400, 0.16);
    this.hiss(0.06, 1800, 0.12, 0.09);
  }
  firework() {
    this.hiss(0.5, 700 + Math.random() * 900, 0.16);
    this.tone({ type: 'sine', from: 900 + Math.random() * 500, to: 200, dur: 0.35, gain: 0.07 });
  }

  // "Ме-хе-хе-хе": a string of short bleats, each a little lower than the last.
  laugh() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const base = 1.25 + Math.random() * 0.15;
    for (let i = 0; i < 6; i++) {
      const t = ctx.currentTime + 0.05 + i * 0.115;
      const pitch = base * (1 - i * 0.045);
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(520 * pitch, t);
      o.frequency.linearRampToValueAtTime(430 * pitch, t + 0.09);
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 1500 * pitch;
      f.Q.value = 2.5;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.13 * (1 - i * 0.08), t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.095);
      o.connect(f).connect(g).connect(this.master);
      o.start(t);
      o.stop(t + 0.11);
    }
  }

  setRumble(level) {
    this.rumbleLevel = level;
  }
  pop() {
    this.tone({ type: 'triangle', from: 500 + Math.random() * 500, to: 300, dur: 0.07, gain: 0.07 });
  }
  chew() {
    for (let i = 0; i < 5; i++) this.hiss(0.07, 2600, 0.12, i * 0.22 + Math.random() * 0.04);
  }
  thud() {
    this.tone({ type: 'sine', from: 120, to: 35, dur: 0.5, gain: 0.5 });
    this.hiss(0.3, 300, 0.25);
  }
  poof() {
    [392, 523, 659, 784, 1047].forEach((f, i) => this.tone({ type: 'triangle', from: f, dur: 0.22, gain: 0.1, at: i * 0.05, echo: true }));
  }
  heart() {
    [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => this.tone({ type: 'sine', from: f, dur: 0.7, gain: 0.09, at: i * 0.11, echo: true }));
  }
  // "Boing" and a whoosh: the spring lets go.
  spring() {
    this.tone({ type: 'sine', from: 180, to: 900, dur: 0.5, gain: 0.2, vibrato: 60, vibRate: 28 });
    this.tone({ type: 'triangle', from: 300, to: 1400, dur: 0.9, gain: 0.1, at: 0.05, echo: true });
    this.hiss(1.3, 1800, 0.16, 0.05);
  }

  // One tick of the countdown; the last one is higher and longer.
  beep(last) {
    this.tone({ type: 'square', from: last ? 880 : 520, dur: last ? 0.5 : 0.18, gain: 0.1, echo: true });
    this.tone({ type: 'sine', from: last ? 440 : 260, dur: last ? 0.6 : 0.25, gain: 0.12 });
  }

  // --- disco "Happy Birthday" ---------------------------------------------------

  startDisco() {
    if (!this.ctx || this.disco) return;
    this.disco = { t0: this.ctx.currentTime + 0.15, step: 0 };
  }

  // Beats since the disco began (120 per minute); null while it is not playing.
  get beat() {
    if (!this.disco) return null;
    return Math.max(0, (this.ctx.currentTime - this.disco.t0) / 0.5);
  }

  discoStep(step, when) {
    const at = Math.max(0, when - this.ctx.currentTime);
    const s = step % 128;
    const bar = Math.floor(s / 16);
    const C = [261.63, 329.63, 392.0];
    const G = [246.94, 293.66, 392.0];
    const F = [220.0, 261.63, 349.23];
    const chord = bar === 2 || bar === 3 ? G : bar === 6 ? F : bar === 7 && s % 16 >= 8 ? G : C;
    const root = chord === C ? 65.41 : chord === G ? 49.0 : 43.65;
    if (s % 4 === 0) this.tone({ type: 'sine', from: 150, to: 42, dur: 0.2, gain: 0.5, at });
    if (s % 4 === 2) this.hiss(0.06, 7500, 0.14, at);
    else if (s % 2 === 1) this.hiss(0.03, 9000, 0.04, at);
    if (s % 8 === 4) this.hiss(0.13, 1500, 0.22, at);
    if (s % 2 === 0) {
      const high = s % 4 === 2;
      this.tone({ type: 'sawtooth', from: root * (high ? 4 : 2), dur: 0.12, gain: high ? 0.1 : 0.14, at });
    }
    if (s % 4 === 2) for (const f of chord) this.tone({ type: 'square', from: f, dur: 0.09, gain: 0.022, at });
    const note = MELODY[s];
    if (note && (step >= 128 || s > 0)) {
      const dur = note[1] * 0.5 * 0.92;
      this.tone({ type: 'square', from: note[0], dur, gain: 0.085, at, echo: true, vibrato: 5, vibRate: 6 });
      this.tone({ type: 'sawtooth', from: note[0] * 2.005, dur: dur * 0.7, gain: 0.03, at });
    }
    if (s === 62 || s === 126) this.bleat(1.2, 0.09, at);
  }

  jump() {
    this.tone({ type: 'triangle', from: 300, to: 620, dur: 0.16, gain: 0.14 });
  }
  land() {
    this.tone({ type: 'sine', from: 150, to: 70, dur: 0.12, gain: 0.2 });
    this.hiss(0.1, 900, 0.05);
  }
  bonk() {
    this.tone({ type: 'square', from: 190, to: 80, dur: 0.18, gain: 0.12 });
    this.tone({ type: 'sine', from: 900, to: 500, dur: 0.25, gain: 0.05, at: 0.05, vibrato: 60, vibRate: 22 });
  }
  splash() {
    this.hiss(0.5, 1400, 0.22);
    this.tone({ type: 'sine', from: 500, to: 120, dur: 0.3, gain: 0.12 });
  }
  levelUp() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone({ type: 'triangle', from: f, dur: 0.3, gain: 0.13, at: i * 0.09, echo: true }));
  }
  win() {
    [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) =>
      this.tone({ type: 'triangle', from: f, dur: 0.45, gain: 0.14, at: i * 0.14, echo: true })
    );
  }

  // Ambient layers follow the wind gusts; the kalimba plays a slow pentatonic walk.
  update(dt, gust) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.rumble.g.gain.setTargetAtTime(this.rumbleLevel * 0.55, t, 0.15);
    if (this.disco) {
      while (this.disco.t0 + this.disco.step * 0.125 < t + 0.2) {
        this.discoStep(this.disco.step, this.disco.t0 + this.disco.step * 0.125);
        this.disco.step++;
      }
      return;
    }
    this.wind.g.gain.setTargetAtTime(0.03 + gust * 0.07, t, 0.4);
    this.wind.f.frequency.setTargetAtTime(380 + gust * 420, t, 0.5);
    this.surf.g.gain.setTargetAtTime(0.04 + 0.03 * Math.sin(t * 0.7), t, 0.5);
    this.nextNote -= dt;
    if (this.nextNote <= 0) {
      const scale = [392, 440, 523.25, 587.33, 659.25, 783.99, 880];
      this.step += Math.random() < 0.5 ? 1 : Math.random() < 0.5 ? -1 : 2;
      const f = scale[((this.step % scale.length) + scale.length) % scale.length];
      this.tone({ type: 'sine', from: f, dur: 0.9, gain: 0.05, echo: true });
      if (Math.random() < 0.3) this.tone({ type: 'sine', from: f / 2, dur: 1.2, gain: 0.035, echo: true });
      this.nextNote = [0.4, 0.4, 0.8, 0.8, 1.2, 1.6][Math.floor(Math.random() * 6)];
    }
  }
}
