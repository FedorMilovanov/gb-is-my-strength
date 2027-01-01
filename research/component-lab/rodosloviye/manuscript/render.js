import * as T from 'three/webgpu';
import {
  attribute,
  mix,
  uniform,
  texture,
  uv,
  vec2,
  vec3,
  positionLocal,
  sin,
  smoothstep,
  abs,
} from 'three/tsl';
import { geometry, swatch, random } from './ink.js';
import { spread } from './map.js';
const pens = ['thread', 'ink', 'root', 'mt', 'lk'];
// Burnishing leaves patches of polished metal separated by crumpled leaf.
// Keep the relief fixed in nib coordinates; the view can move without fizz.
function granulation() {
  const c = document.createElement('canvas'),
    ctx = c.getContext('2d');
  c.width = c.height = 256;
  const pixels = ctx.createImageData(256, 256),
    seed = random(733);
  const field = Float32Array.from({ length: 65536 }, () => seed());
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      const i = y * 256 + x;
      const at = (a, b) => field[((b & 255) << 8) + (a & 255)];
      const grain = (n) => {
        const u = x / n,
          v = y / n,
          a = Math.floor(u),
          b = Math.floor(v);
        const f = u - a,
          g = v - b;
        return (
          (1 - g) * ((1 - f) * at(a, b) + f * at(a + 1, b)) +
          g * ((1 - f) * at(a, b + 1) + f * at(a + 1, b + 1))
        );
      };
      const value = 0.43 * grain(4) + 0.26 * grain(8) + 0.31 * grain(2);
      pixels.data.set([value * 255, field[i] * 255, grain(16) * 255, 255], i * 4);
    }
  ctx.putImageData(pixels, 0, 0);
  const tex = new T.CanvasTexture(c);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  return tex;
}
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
    close = uniform(0),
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
      const foil = granulation();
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
        if (gold) {
          const u = uv().x,
            v = uv().y;
          const ridge = v
            .sub(0.5)
            .add(sin(u.mul(6.2831853)).mul(0.048))
            .add(sin(u.mul(31.4159265).add(1.5708)).mul(0.011));
          const flakes = texture(foil, vec2(u.mul(4), v));
          const micro = texture(foil, vec2(u.mul(16).add(0.2), v.mul(4))).g;
          const spec = flakes.r
            .sub(0.5)
            .mul(1.74)
            .add(flakes.g.sub(0.5).mul(0.46))
            .add(flakes.b.sub(0.5).mul(0.52));
          const grain = spec.add(micro.sub(0.5).mul(close).mul(0.7));
          const face = sin(u.mul(16.37).add(ridge.mul(21)))
            .mul(0.42)
            .add(sin(u.mul(34.1)).mul(0.17))
            .add(0.43);
          const beam = abs(ridge.add(grain.mul(0.036)));
          const core = smoothstep(0.0, 0.051, beam).oneMinus();
          const flash = smoothstep(0.28, 0.92, face.add(grain)).mul(core);
          const flake = smoothstep(0.33, 0.56, grain).mul(smoothstep(0.115, 0.44, beam).oneMinus());
          const metal = smoothstep(0.08, 0.75, color.r);
          const light = metal.mul(face.mul(0.68).add(0.46).add(grain.mul(0.89))).add(0.43);
          const burnish = color.mul(light).add(vec3(1, 0.71, 0.22).mul(flash.mul(1.32).add(flake.mul(1.34))));
          const patina = vec3(0.039, 0.017, 0.005).mul(evening);
          material.colorNode = burnish.add(patina);
        } else {
          const tint = pen === 'thread' ? vec3(0.072, 0.032, 0.011) : vec3(0.107, 0.051, 0.018);
          const dark = color.mul(5.6).add(tint);
          material.colorNode = mix(color.mul(0.68), dark, evening);
        }
        material.opacityNode = base.a.mul(pen === 'thread' ? 0.76 : 1);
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
      const compensation = z ** -0.487;
      const points = list.map((p) => [
        p.f[0] + (p.a[0] - p.f[0]) * t + p.o[0] * compensation,
        p.f[1] + (p.a[1] - p.f[1]) * t + p.o[1] * compensation,
      ]);
      function band(c, width, offset = 0) {
        ctx.fillStyle = c;
        ctx.beginPath();
        for (const side of [-0.5, 0.5]) {
          for (let j = 0; j < points.length; j++) {
            const i = side < 0 ? j : points.length - 1 - j;
            const p = list[i],
              d = p.width * compensation * (side * width + offset);
            ctx.lineTo(points[i][0] + p.tangent[0] * d, points[i][1] + p.tangent[1] * d);
          }
        }
        ctx.closePath();
        ctx.fill();
      }
      if (pen === 'thread') {
        band(night ? '#dea95a90' : '#24150bbc', 0.67);
        continue;
      }
      band(night ? '#cd974d' : '#391c10ab', 0.74);
      band(night ? '#53331f' : '#1f120b', 0.57);
      if (route) {
        band('#71330d', 0.31);
        band('#e69619', 0.19);
        band('#ffeb84', 0.075);
        band('#fffcd1', 0.027, -0.015);
        band('#fce0a7', 0.011, 0.125);
      }
    }
  }
  function draw(c) {
    const { x, y, z, fit, W, H, night } = c;
    const dpr = Math.min(Math.max(1.25, devicePixelRatio || 1), 2.5, Math.sqrt(2950000 / (W * H)));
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
      scale.value = z ** -0.487;
      close.value = Math.min(1, Math.log2(z) / 3);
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
