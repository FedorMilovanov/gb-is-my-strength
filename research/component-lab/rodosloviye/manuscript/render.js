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
import { geometry, swatch, random, nibScale } from './ink.js';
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
function batch(strokes, near) {
  // Allocate the final buffers once. A second JS copy of every coordinate
  // is especially expensive during a phone orientation change.
  const count = strokes.reduce((n, s) => n + s.list.length, 0);
  const p = new Float32Array(count * 6),
    f = new Float32Array(count * 6),
    e = new Float32Array(count * 6),
    u = new Float32Array(count * 4);
  const Index = count * 2 >= 65535 ? Uint32Array : Uint16Array;
  const ix = new Index(6 * (count - strokes.length));
  let j = 0,
    k = 0;
  for (const s of strokes) {
    let start = j;
    for (const t of s.list) {
      if (j !== start) {
        ix[k++] = j - 2;
        ix[k++] = j - 1;
        ix[k++] = j;
        ix[k++] = j;
        ix[k++] = j - 1;
        ix[k++] = j + 1;
      }
      for (let edge = 0; edge < 2; edge++, j++) {
        const d = t.width * (edge - 0.5),
          l = j * 3;
        p[l] = t.a[0];
        p[l + 1] = -t.a[1];
        f[l] = t.f[0];
        f[l + 1] = -t.f[1];
        e[l] = t.o[0] + t.tangent[0] * d;
        e[l + 1] = -t.o[1] - t.tangent[1] * d;
        u[j * 2] = t.u;
        u[j * 2 + 1] = edge;
      }
    }
  }
  const g = new T.BufferGeometry();
  for (const [name, a, size] of [
    ['position', p, 3],
    ['uv', u, 2],
    ['fold', f, 3],
    ['offsetInk', e, 3],
  ])
    g.setAttribute(name, new T.BufferAttribute(a, size));
  g.setAttribute('family', new T.BufferAttribute(new Float32Array(j).fill(near ? 1 : 0), 1));
  g.setIndex(new T.BufferAttribute(ix, 1));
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
  let local = null,
    localStrokes = [];
  const foreground = [],
    background = [];
  const backgroundInk = uniform(1),
    foregroundInk = uniform(0),
    branchScale = uniform(1);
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

  function loadMeshes(near = false) {
    const pool = near ? foreground : background,
      list = near ? localStrokes : strokes;
    for (const a of pool) {
      scene.remove(a);
      a.geometry.dispose();
    }
    pool.length = 0;
    for (const [pen, material] of mat) {
      const group = list.filter((x) => x.pen === pen);
      if (!group.length) continue;
      const obj = new T.Mesh(batch(group, near), material);
      obj.frustumCulled = false;
      obj.renderOrder = pens.indexOf(pen) + (near ? pens.length : 0);
      pool.push(obj);
      scene.add(obj);
    }
    // Mesh attributes now own the geometry. Keep only the centre lines
    // for navigation. If the device is lost, the seeded nib is reversible.
    if (near) localStrokes = null;
    else strokes = null;
  }
  function fallback() {
    if (medium === 'ink') return;
    medium = 'ink';
    strokes ??= geometry(m);
    if (local) localStrokes ??= geometry(local);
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
        const near = attribute('family', 'float');
        material.positionNode = mix(attribute('fold', 'vec3'), positionLocal, open).add(
          attribute('offsetInk', 'vec3').mul(mix(scale, branchScale, near)),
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
          const core = smoothstep(0.0, 0.041, beam).oneMinus();
          const flash = smoothstep(0.28, 0.92, face.add(grain)).mul(core);
          const flake = smoothstep(0.33, 0.56, grain).mul(smoothstep(0.115, 0.44, beam).oneMinus());
          const metal = smoothstep(0.08, 0.75, color.r);
          const light = metal.mul(face.mul(0.78).add(0.32).add(grain.mul(1.16))).add(0.43);
          // Torn edges along the beaten gold pick up a fine, intermittent
          // grazing highlight. Its width is measured across the nib.
          const seam = abs(
            beam
              .sub(0.083)
              .add(grain.mul(0.036))
              .add(sin(u.mul(63)).mul(0.014)),
          );
          const rim = smoothstep(0.002, 0.021, seam)
            .oneMinus()
            .mul(smoothstep(0.2, 0.87, face.add(grain)));
          const burnish = color
            .mul(light)
            .add(vec3(1, 0.74, 0.23).mul(flash.mul(1.86).add(flake.mul(1.75)).add(rim.mul(1.82))));
          const patina = vec3(0.039, 0.017, 0.005).mul(evening);
          material.colorNode = burnish.add(patina);
        } else {
          const tint = pen === 'thread' ? vec3(0.072, 0.032, 0.011) : vec3(0.107, 0.051, 0.018);
          const dark = color.mul(5.6).add(tint);
          const fleck = texture(foil, vec2(uv().x.mul(6), uv().y.mul(1.7))).r;
          const shadow = smoothstep(0.15, 0.83, uv().y).mul(0.46).add(0.44);
          const rough = fleck.sub(0.5).mul(0.6).add(shadow);
          material.colorNode = mix(color.mul(0.68), dark, evening).mul(rough);
        }
        material.opacityNode = base.a
          .mul(pen === 'thread' ? 0.76 : 1)
          .mul(mix(backgroundInk, foregroundInk, near));
        mat.set(pen, material);
      }
      loadMeshes();
      if (local) loadMeshes(true);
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
  function simple({ x, y, z, fit, night, W, H, family }, dpr, near = false) {
    const k = fit * z;
    if (canvas.width !== Math.ceil(W * dpr) || canvas.height !== Math.ceil(H * dpr)) {
      canvas.width = Math.ceil(W * dpr);
      canvas.height = Math.ceil(H * dpr);
    }
    ctx.resetTransform();
    if (!near) ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = near ? family.foreground : (family?.background ?? 1);
    ctx.setTransform(k * dpr, 0, 0, k * dpr, dpr * x, dpr * y);
    ctx.lineCap = ctx.lineJoin = 'round';
    const t = spread(z);
    const compensation = nibScale(z);
    for (const { list, pen } of near ? localStrokes : strokes) {
      const route = ['root', 'mt', 'lk'].includes(pen);
      if (pen === 'thread' && medium === 'starting') continue;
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
    const f = c.family;
    if (f && local !== f.sheet) {
      local = f.sheet;
      localStrokes = geometry(local);
      if (scene && mat.size === 5 && medium !== 'ink') loadMeshes(true);
    }
    const sz = W + ':' + H + ':' + dpr;
    if (medium === 'ink' || medium === 'starting') {
      simple(c, dpr);
      if (f?.foreground) simple({ ...c, x: f.x, y: f.y, fit: 1, z: f.scale }, dpr, true);
      return;
    }
    try {
      if (last !== sz) {
        engine.setPixelRatio(dpr);
        engine.setSize(W, H, false);
        last = sz;
      }
      const k = fit * z;
      foregroundInk.value = f?.foreground || 0;
      backgroundInk.value = f?.background ?? 1;
      for (const obj of foreground) {
        obj.visible = !!f?.foreground;
        if (!obj.visible) continue;
        obj.position.set((f.x - x) / k, (y - f.y) / k, 0);
        obj.scale.setScalar(f.scale / k);
      }
      branchScale.value = nibScale(f?.scale || 1);
      open.value = spread(z);
      scale.value = nibScale(z);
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
