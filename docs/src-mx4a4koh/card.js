// The postcard at the very end: a real card of glossy board that she can turn
// over with a finger. It lives in its own little scene drawn over the game.
import * as THREE from 'three';

const SIZE = 3.4;

// Fine paper grain: used to roughen the gloss and to give the board a tooth.
function grainTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const img = g.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 150 + Math.random() * 70;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  // A few long fibres.
  g.strokeStyle = 'rgba(255,255,255,0.25)';
  for (let i = 0; i < 60; i++) {
    g.beginPath();
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    g.moveTo(x, y);
    g.lineTo(x + (Math.random() - 0.5) * 40, y + (Math.random() - 0.5) * 40);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function heartPath(g, x, y, s) {
  g.beginPath();
  g.moveTo(x, y + s * 0.62);
  g.bezierCurveTo(x - s * 1.05, y - s * 0.1, x - s * 0.55, y - s * 0.95, x, y - s * 0.38);
  g.bezierCurveTo(x + s * 0.55, y - s * 0.95, x + s * 1.05, y - s * 0.1, x, y + s * 0.62);
  g.closePath();
}

// The back: plain board, and a few handwritten words in the bottom right corner.
function backTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = '#f5ecdb';
  g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(150,120,80,0.07)';
    g.fillRect(Math.random() * 1024, Math.random() * 1024, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
  g.strokeStyle = 'rgba(120,90,60,0.25)';
  g.lineWidth = 3;
  g.strokeRect(34, 34, 956, 956);

  g.fillStyle = '#141210';
  g.textAlign = 'right';
  g.textBaseline = 'alphabetic';
  const font = '"Marck Script", "Segoe Script", "Comic Sans MS", cursive';
  g.font = `92px ${font}`;
  const right = 930;
  // "love u" and a red heart after it.
  g.fillText('love u', right - 96, 820);
  heartPath(g, right - 40, 792, 38);
  g.fillStyle = '#e0243e';
  g.fill();
  g.fillStyle = '#141210';
  g.font = `104px ${font}`;
  g.fillText('твій Андрійко', right, 938);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export class Postcard {
  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.1, 60);
    this.camera.position.z = 7;
    this.shown = false;
    this.t = 0;
    this.rotY = 0;
    this.rotX = 0;
    this.velY = 0;
    this.velX = 0;
    this.dragging = false;
    this.idle = 0;

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xffe2c8, 1.55));
    const key = new THREE.DirectionalLight(0xffffff, 1.0);
    key.position.set(-2.5, 3, 5);
    // A small warm lamp close to the card: its glint slides over the gloss as she turns it.
    this.lamp = new THREE.PointLight(0xfff0d8, 13, 0, 2);
    this.lamp.position.set(2.2, 1.6, 3.2);
    this.scene.add(key, this.lamp);

    // Everything behind the card goes dim.
    this.veil = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 80),
      new THREE.MeshBasicMaterial({ color: 0x1a0f1c, transparent: true, opacity: 0, depthWrite: false })
    );
    this.veil.position.z = -6;
    this.scene.add(this.veil);

    const grain = grainTexture();
    const board = { roughness: 0.5, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.22, roughnessMap: grain, bumpMap: grain, bumpScale: 0.35 };
    const edge = new THREE.MeshPhysicalMaterial({ color: 0xf1e6d2, roughness: 0.8 });
    this.front = new THREE.MeshPhysicalMaterial({ ...board, color: 0xffffff });
    this.back = new THREE.MeshPhysicalMaterial({ ...board, color: 0xffffff, clearcoat: 0.35 });
    this.card = new THREE.Mesh(new THREE.BoxGeometry(SIZE, SIZE, 0.05), [edge, edge, edge, edge, this.front, this.back]);
    this.scene.add(this.card);
    this.card.visible = false;
  }

  // Loads the picture and the handwriting; call once at boot.
  async load(url) {
    const tex = await new THREE.TextureLoader().loadAsync(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    this.front.map = tex;
    try {
      await document.fonts.load('92px "Marck Script"', 'love u твій Андрійко');
    } catch {
      // The system's own script font will do.
    }
    this.back.map = backTexture();
    this.front.needsUpdate = this.back.needsUpdate = true;
  }

  show() {
    this.shown = true;
    this.card.visible = true;
    this.t = 0;
    this.rotY = -Math.PI * 4;
    this.rotX = 0;
    this.velY = this.velX = 0;
  }

  hide() {
    this.shown = false;
    this.card.visible = false;
  }

  // Dragging turns the card; listeners are added once.
  bind(el) {
    let last = null;
    el.addEventListener('pointerdown', (e) => {
      if (!this.shown) return;
      this.dragging = true;
      last = { x: e.clientX, y: e.clientY };
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (!this.dragging || !last) return;
      const dx = e.clientX - last.x;
      const dy = e.clientY - last.y;
      last = { x: e.clientX, y: e.clientY };
      this.rotY += dx * 0.011;
      this.rotX = Math.max(-0.7, Math.min(0.7, this.rotX + dy * 0.006));
      this.velY = dx * 0.011 * 60;
      this.velX = 0;
      this.idle = 0;
    });
    const up = () => {
      this.dragging = false;
      last = null;
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }

  update(dt, time, aspect) {
    if (!this.shown) return;
    this.t += dt;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    // Flies in spinning, then rests facing her.
    const k = Math.min(1, this.t / 1.3);
    const ease = 1 - Math.pow(1 - k, 3);
    if (k < 1) this.rotY = -Math.PI * 4 * (1 - ease);
    if (!this.dragging && k >= 1) {
      // It keeps turning a little after she lets go, then sways on its own.
      this.rotY += this.velY * dt;
      this.velY *= Math.exp(-dt * 2.5);
      this.rotX *= Math.exp(-dt * 1.5);
      this.idle += dt;
    }
    const sway = this.idle > 1.5 && !this.dragging ? Math.min(1, (this.idle - 1.5) / 2) : 0;
    // Fits a narrow phone screen as well as a wide one.
    const visibleW = 2 * 7 * Math.tan((35 * Math.PI) / 360) * aspect;
    const fit = Math.min(1, (visibleW * 0.86) / SIZE) * (aspect > 1 ? 0.86 : 1);
    this.card.scale.setScalar(fit * (0.2 + 0.8 * ease));
    this.card.position.y = -6 * (1 - ease) - 0.3 + Math.sin(time * 1.2) * 0.05;
    this.card.rotation.set(this.rotX + Math.sin(time * 0.9) * 0.05 * sway, this.rotY + Math.sin(time * 0.6) * 0.22 * sway, 0);
    this.veil.material.opacity = 0.5 * ease;
    this.lamp.position.x = 2.2 + Math.sin(time * 0.7) * 0.6;
  }

  // Draws over whatever the renderer has just drawn.
  render(renderer) {
    if (!this.shown) return;
    const tone = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
    renderer.autoClear = true;
    renderer.toneMapping = tone;
  }
}
