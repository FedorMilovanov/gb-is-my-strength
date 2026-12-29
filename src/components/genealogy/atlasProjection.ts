import type { SpatialCamera } from './spatialScene';

type Size = { width: number; height: number };
type Point = { x: number; y: number };

export type AtlasView = { relief: boolean; yaw: number; tilt: number };

// Only accept the camera data written by this view. History may also have
// come from the original flat atlas, an older tab, or a previous release.
export function readAtlasView(saved: unknown, preferFlat: boolean): AtlasView {
  const view = saved as Partial<AtlasView> | null;
  const yaw = view?.yaw, tilt = view?.tilt;
  if (typeof view?.relief === 'boolean' &&
      typeof yaw === 'number' && Number.isInteger(yaw) && Math.abs(yaw) <= 32 &&
      typeof tilt === 'number' && Number.isInteger(tilt) && tilt >= 5 && tilt <= 35) {
    return { relief: view.relief, yaw, tilt };
  }
  return { relief: !preferFlat, yaw: 0, tilt: 16 };
}

// Orthographic camera. Rotate around Y, then X. The drawing plane (z = 0)
// carries the labels and links. The solid backs extend away from the reader.
// Limited angles keep the text upright and the inverse well-conditioned.
export function atlasProjection(yaw: number, tilt: number) {
  const turn = Math.max(-32, Math.min(32, yaw)) * Math.PI / 180;
  const pitch = Math.max(0, Math.min(35, tilt)) * Math.PI / 180;
  const a = Math.cos(turn), b = Math.sin(turn) * Math.sin(pitch);
  const d = Math.cos(pitch), u = Math.sin(turn), v = -a * Math.sin(pitch);
  const project = (x: number, y: number, z = 0): Point =>
    ({ x: a * x + u * z, y: b * x + d * y + v * z });
  const unproject = (x: number, y: number): Point =>
    ({ x: x / a, y: (y - b * x / a) / d });
  function screenPoint(x: number, y: number, size: Size) {
    const cx = size.width / 2, cy = size.height / 2;
    const point = unproject(x - cx, y - cy);
    return { x: cx + point.x, y: cy + point.y };
  }
  // Forward mapping for screen-sized annotations. screenPoint undoes the
  // projection for input events and has the opposite direction.
  function worldPoint(x: number, y: number, camera: SpatialCamera, size: Size) {
    const cx = size.width / 2, cy = size.height / 2;
    const p = project(camera.x + x * camera.zoom - cx, camera.y + y * camera.zoom - cy);
    return { x: cx + p.x, y: cy + p.y };
  }
  function transform(camera: SpatialCamera, size: Size, css = false) {
    const cx = size.width / 2, cy = size.height / 2;
    const point = project(camera.x - cx, camera.y - cy);
    const unit = css ? 'px' : '';
    return `translate(${(cx + point.x).toFixed(3)}${unit}, ${(cy + point.y).toFixed(3)}${unit}) ` +
      `matrix(${a},${b},0,${d},0,0) scale(${camera.zoom.toFixed(5)})`;
  }
  function mapWindow(camera: SpatialCamera, size: Size, map: { ox: number; oy: number; s: number }) {
    return [[0, 0], [size.width, 0], [size.width, size.height], [0, size.height]].map(([x, y]) => {
      const p = screenPoint(x, y, size);
      return `${map.ox + (p.x - camera.x) * map.s / camera.zoom},${map.oy + (p.y - camera.y) * map.s / camera.zoom}`;
    }).join(' ');
  }
  // Express one unit of depth in the drawing plane. The outer camera
  // projects it exactly once regardless of pan, zoom or input device.
  const back = unproject(-u, -v);
  return { project, unproject, screenPoint, worldPoint, transform, mapWindow, back };
}
