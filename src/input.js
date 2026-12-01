// Phone-style controls: a round joystick, a jump button, a bleat button. Keyboard works too.

export class Input {
  constructor() {
    this.move = { x: 0, y: 0 };
    this.stick = { x: 0, y: 0 };
    this.keys = new Set();
    this.jumpQueued = false;
    this.bleatQueued = false;
    this.enabled = false;

    this.zone = document.getElementById('joyZone');
    this.base = document.getElementById('joyBase');
    this.knob = document.getElementById('joyKnob');
    this.pointer = null;
    this.origin = { x: 0, y: 0 };

    const radius = () => this.base.offsetWidth / 2;
    const place = (x, y) => {
      this.base.style.left = `${x}px`;
      this.base.style.top = `${y}px`;
      this.base.style.bottom = 'auto';
    };
    const rest = () => {
      this.base.style.left = '';
      this.base.style.top = '';
      this.base.style.bottom = '';
      this.knob.style.transform = 'translate(-50%, -50%)';
      this.base.classList.remove('active');
      this.stick.x = this.stick.y = 0;
    };
    const drag = (e) => {
      const r = radius();
      let dx = (e.clientX - this.origin.x) / r;
      let dy = (e.clientY - this.origin.y) / r;
      const len = Math.hypot(dx, dy);
      if (len > 1) {
        dx /= len;
        dy /= len;
      }
      this.stick.x = dx;
      this.stick.y = dy;
      this.knob.style.transform = `translate(calc(-50% + ${dx * r * 0.62}px), calc(-50% + ${dy * r * 0.62}px))`;
    };

    // A tap on something in the world (a cat, a candle) is not a grab of the stick.
    this.onTap = null;
    document.getElementById('c').addEventListener('pointerdown', (e) => this.onTap?.(e.clientX, e.clientY));

    this.zone.addEventListener('pointerdown', (e) => {
      if (this.pointer !== null) return;
      if (this.onTap?.(e.clientX, e.clientY)) return;
      this.pointer = e.pointerId;
      this.zone.setPointerCapture(e.pointerId);
      const rect = this.base.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      // Grab the stick where it rests if the touch lands on it, otherwise it jumps under the thumb.
      if (Math.hypot(e.clientX - cx, e.clientY - cy) > rect.width * 0.55) {
        const zr = this.zone.getBoundingClientRect();
        place(e.clientX - zr.left - rect.width / 2, e.clientY - zr.top - rect.height / 2);
        this.origin = { x: e.clientX, y: e.clientY };
      } else {
        this.origin = { x: cx, y: cy };
      }
      this.base.classList.add('active');
      drag(e);
      e.preventDefault();
    });
    this.zone.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.pointer) drag(e);
    });
    const release = (e) => {
      if (e.pointerId !== this.pointer) return;
      this.pointer = null;
      rest();
    };
    this.zone.addEventListener('pointerup', release);
    this.zone.addEventListener('pointercancel', release);

    const press = (id, fn) => {
      const el = document.getElementById(id);
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        el.classList.add('down');
        fn();
      });
      const up = () => el.classList.remove('down');
      el.addEventListener('pointerup', up);
      el.addEventListener('pointerleave', up);
      el.addEventListener('pointercancel', up);
    };
    press('jumpBtn', () => (this.jumpQueued = true));
    press('bleatBtn', () => (this.bleatQueued = true));

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Space') {
        this.jumpQueued = true;
        e.preventDefault();
      }
      if (e.code === 'KeyE' || e.code === 'KeyM') this.bleatQueued = true;
      if (e.code.startsWith('Arrow')) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    window.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // Call once per frame: fills move and returns the buttons pressed since the last call.
  poll() {
    const k = this.keys;
    let x = this.stick.x;
    let y = this.stick.y;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    if (k.has('KeyW') || k.has('ArrowUp')) y -= 1;
    if (k.has('KeyS') || k.has('ArrowDown')) y += 1;
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    if (len < 0.12) x = y = 0;
    const out = { jump: this.jumpQueued, bleat: this.bleatQueued };
    this.jumpQueued = this.bleatQueued = false;
    if (!this.enabled) {
      this.move.x = this.move.y = 0;
      return { jump: false, bleat: false };
    }
    this.move.x = x;
    this.move.y = y;
    return out;
  }
}
