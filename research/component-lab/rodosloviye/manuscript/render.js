import * as T from 'three/webgpu';
import { attribute, mix, uniform, texture, uv, vec3, positionLocal } from 'three/tsl';
import { geometry, swatch } from './ink.js';
import { spread, pair } from './map.js';
const pens = ['thread', 'ink', 'root', 'mt', 'lk'];
// Store folded and open positions once. Ink width is screen-compensated
// independently of the distance between people.
function batch(strokes) {
  let p = [],
    f = [],
    e = [],
    u = [],
    ix = [];
  for (const s of strokes) {
    for (const [i, t] of s.list.entries()) {
      const j = p.length / 3;
      for (const side of [-0.5, 0.5]) {
        p.push(t.a[0], -t.a[1], 0);
        f.push(t.f[0], -t.f[1], 0);
        e.push(t.o[0] + t.tangent[0] * t.width * side, -t.o[1] - t.tangent[1] * t.width * side, 0);
        u.push(t.u, side + 0.5);
      }
      if (i) ix.push(j - 2, j - 1, j, j, j - 1, j + 1);
    }
  }
  const g = new T.BufferGeometry();
  for (const [name, a, size] of [
    ['position', p, 3],
    ['uv', u, 2],
    ['fold', f, 3],
    ['offsetInk', e, 3],
  ])
    g.setAttribute(name, new T.Float32BufferAttribute(a, size));
  g.setIndex(ix);
  return g;
}
export function artist(holder, first, redraw, force) {
  let canvas,
    engine,
    scene,
    camera,
    medium = 'starting',
    m = first,
    strokes = geometry(m),
    last,
    ctx,
    queued = 0;
  const open = uniform(0),
    scale = uniform(1),
    evening = uniform(0),
    mat = new Map();
  const ask = () => {
    if (!queued)
      queued = requestAnimationFrame(() => {
        queued = 0;
        redraw();
      });
  };
  const install = () => {
    canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    holder.replaceChildren(canvas);
  };
  function loadMeshes() {
    for (const a of scene.children.slice()) {
      scene.remove(a);
      a.geometry.dispose();
    }
    for (const [pen, material] of mat) {
      const obj = new T.Mesh(batch(strokes.filter((x) => x.pen === pen)), material);
      obj.frustumCulled = false;
      obj.renderOrder = pens.indexOf(pen);
      scene.add(obj);
    }
  }
  function fallback() {
    if (medium === 'ink') return;
    medium = 'ink';
    holder.dataset.graphics = 'canvas';
    install();
    ctx = canvas.getContext('2d', { willReadFrequently: true });
    last = null;
    ask();
  }
  async function start() {
    if (force === 'canvas') return fallback();
    try {
      // GPU initialisation may take longer than the first frame. Keep an
      // interactive ink drawing until the device can actually paint.
      install();
      ctx = canvas.getContext('2d', { willReadFrequently: true });
      const readyCanvas = document.createElement('canvas');
      readyCanvas.setAttribute('aria-hidden', 'true');
      engine = new T.WebGPURenderer({
        canvas: readyCanvas,
        alpha: true,
        antialias: false,
        forceWebGL: force === 'gl',
        powerPreference: 'low-power',
      });
      await engine.init();
      scene = new T.Scene();
      camera = new T.OrthographicCamera(0, 1, 0, -1, 0.1, 10);
      camera.position.z = 3;
      for (const pen of pens) {
        const sheet = new T.CanvasTexture(swatch(pen));
        sheet.wrapS = T.RepeatWrapping;
        sheet.colorSpace = T.SRGBColorSpace;
        sheet.anisotropy = 2;
        const base = texture(sheet, uv());
        const material = new T.MeshBasicNodeMaterial({
          side: T.DoubleSide,
          transparent: true,
          depthTest: false,
          depthWrite: false,
          forceSinglePass: true,
        });
        material.positionNode = mix(attribute('fold', 'vec3'), positionLocal, open).add(
          attribute('offsetInk', 'vec3').mul(scale),
        );
        const color = base.rgb;
        const gold = ['root', 'mt', 'lk'].includes(pen);
        const dark = gold ? color.add(vec3(0.045, 0.018, 0.003)) : color.mul(3.1).add(vec3(0.24, 0.114, 0.032));
        material.colorNode = mix(color, dark, evening);
        material.opacityNode = base.a.mul(pen === 'thread' ? 0.79 : 1);
        mat.set(pen, material);
      }
      loadMeshes();
      const gpu = engine.backend.isWebGPUBackend;
      canvas = readyCanvas;
      holder.replaceChildren(canvas);
      ctx = null;
      medium = gpu ? 'WebGPU' : 'WebGL2';
      if (gpu) engine.backend.device.lost.then(fallback);
      else
        canvas.addEventListener('webglcontextlost', (event) => {
          event.preventDefault();
          fallback();
        });
      holder.dataset.graphics = medium;
      last = null;
      ask();
    } catch (e) {
      console.warn('Switching to pen strokes', e);
      fallback();
    }
  }
  function simple({ x, y, z, fit, night, W, H }, dpr) {
    const k = fit * z;
    if (canvas.width !== Math.ceil(W * dpr) || canvas.height !== Math.ceil(H * dpr)) {
      canvas.width = Math.ceil(W * dpr);
      canvas.height = Math.ceil(H * dpr);
    }
    ctx.resetTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(k * dpr, 0, 0, k * dpr, dpr * x, dpr * y);
    ctx.lineCap = ctx.lineJoin = 'round';
    const t = spread(z);
    for (const { list, pen } of strokes) {
      const route = ['root', 'mt', 'lk'].includes(pen);
      if (pen === 'thread' && medium === 'starting') continue;
      const compensation = z ** -0.62;
      const points = list.map((p) => pair(p.f, p.a, t).map((a, i) => a + p.o[i] * compensation));
      const base = list[Math.floor(list.length / 2)].width * compensation;
      function line(c, w) {
        ctx.strokeStyle = c;
        ctx.lineWidth = Math.max(0.08, w * base);
        ctx.beginPath();
        for (const [x, y] of points) ctx.lineTo(x, y);
        ctx.stroke();
      }
      line(night ? '#cf974f' : '#381b0dad', 0.72);
      line(night ? '#301905' : '#251507', 0.48);
      if (route) {
        line('#9e4709', 0.32);
        line('#d99720', 0.2);
        line('#ffe186', 0.095);
        line('#fff7b2', 0.025);
      }
    }
  }
  function draw(c) {
    const { x, y, z, fit, W, H, night } = c;
    const dpr = Math.min(devicePixelRatio || 1, 2.25, Math.sqrt(2350000 / (W * H)));
    const sz = W + ':' + H + ':' + dpr;
    if (medium === 'ink' || medium === 'starting') {
      simple(c, dpr);
      return;
    }
    try {
      if (last !== sz) {
        engine.setPixelRatio(dpr);
        engine.setSize(W, H, false);
        last = sz;
      }
      const k = fit * z;
      open.value = spread(z);
      scale.value = z ** -0.618;
      evening.value = night ? 1 : 0;
      Object.assign(camera, { left: -x / k, right: (W - x) / k, top: y / k, bottom: (y - H) / k });
      camera.updateProjectionMatrix();
      engine.render(scene, camera);
    } catch (e) {
      console.warn(e);
      fallback();
    }
  }
  start();
  return {
    draw,
    reset(n) {
      m = n;
      strokes = geometry(m);
      if (scene && mat.size === 5 && medium !== 'ink') loadMeshes();
    },
  };
}
