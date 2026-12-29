import type { atlasProjection } from './atlasProjection';
import type { sceneStops, SpatialCamera } from './spatialScene';

type Size = { width: number; height: number };
type Point = { x: number; y: number };
type Box = Point & Size;
type Name = { id: string; name: string; cx: number; cy: number; width: number };
type Projected = { name: Name; dot: Point; star: Box };
type Side = 'center' | 'left' | 'right' | 'above' | 'below' | 'farLeft' | 'farRight';
export type StarLabel = Name & Box & { side: Side; active: boolean; dot: Point };

export const MAX_LABELS = 20;
export const LABEL_HEIGHT = 24;
export const LABEL_FONT = 'bold 14px Georgia, "Times New Roman", serif';

function touches(a: Box, b: Box, gap = 3) {
  return a.x < b.x + b.width + gap && b.x < a.x + a.width + gap &&
    a.y < b.y + b.height + gap && b.y < a.y + a.height + gap;
}

// One screen grid per painter. A star occupies one cell by its centre.
// Expand the lookup by the radius, then test the exact bounds as before.
// Small family scenes are cheap to scan without a grid.
function starGrid(size: Size, count: number) {
  if (count < 64) return;
  const cell = 48;
  const columns = Math.max(1, Math.ceil(size.width / cell)), rows = Math.max(1, Math.ceil(size.height / cell));
  const head = new Int32Array(columns * rows), next = new Int32Array(count);
  const col = (x: number) => Math.min(columns - 1, Math.max(0, Math.floor(x / cell)));
  const row = (y: number) => Math.min(rows - 1, Math.max(0, Math.floor(y / cell)));
  return {
    reset() { head.fill(-1); },
    add(dot: Point, index: number) {
      const bin = row(dot.y) * columns + col(dot.x);
      next[index] = head[bin];
      head[bin] = index;
    },
    overlaps(box: Box, margin: number, test: (i: number) => boolean) {
      const left = col(box.x - margin), right = col(box.x + box.width + margin);
      const bottom = row(box.y + box.height + margin);
      for (let y = row(box.y - margin); y <= bottom; y++) {
        for (let x = left; x <= right; x++) {
          for (let i = head[y * columns + x]; i >= 0; i = next[i]) if (test(i)) return true;
        }
      }
      return false;
    },
  };
}

// Labels are a camera aid. They never add a person or infer a relationship.
// Prefer the current person, then names already visible, then scene order.
// Reserve every other star before placing *any* text, including at the edges.
export function placeStarLabels(
  names: readonly Name[], obstacles: readonly { x: number; y: number; w: number; h: number }[],
  view: ReturnType<typeof atlasProjection>, camera: SpatialCamera, size: Size,
  activeId: string | undefined, previous: readonly StarLabel[],
  grid = starGrid(size, names.length),
): StarLabel[] {
  const project = (x: number, y: number) => view.worldPoint(x, y, camera, size);
  const regions = obstacles.map(rect => {
    const a = project(rect.x, rect.y), b = project(rect.x + rect.w, rect.y);
    const bottom = project(rect.x, rect.y + rect.h);
    return { x: a.x, y: Math.min(a.y, b.y), width: b.x - a.x, height: bottom.y - a.y + Math.abs(a.y - b.y) };
  });
  const prior = new Map(previous.map(label => [label.id, label.side]));
  const points: Projected[] = [];
  const current: Projected[] = [], retained: Projected[] = [], remaining: Projected[] = [];
  const radius = Math.max(6, camera.zoom * 17);
  grid?.reset();
  for (const name of names) {
    const dot = project(name.cx, name.cy);
    if (!(dot.x >= -8 && dot.y >= -8 && dot.x <= size.width + 8 && dot.y <= size.height + 8)) continue;
    const star = { x: dot.x - radius, y: dot.y - radius, width: radius * 2, height: radius * 2 };
    const point = { name, dot, star };
    grid?.add(dot, points.length);
    points.push(point);
    const bucket = name.id === activeId ? current : prior.has(name.id) ? retained : remaining;
    bucket.push(point);
  }
  function blocked(box: Box, self: Projected, gap: number) {
    const test = (i: number) => points[i] !== self && touches(box, points[i].star, gap);
    if (grid) return grid.overlaps(box, radius + gap, test);
    for (let i = 0; i < points.length; i++) if (test(i)) return true;
    return false;
  }
  const labels: StarLabel[] = [];
  // Limit accepted labels, never candidates. A long crowded run may
  // precede the only unoccupied location in an extended branch.
  for (const point of current.concat(retained, remaining)) {
    const { dot, name } = point;
    if (dot.x < 7 || dot.y < 7 || dot.x > size.width - 7 || dot.y > size.height - 7) continue;
    const right = dot.x > size.width / 2;
    const sides = new Set<Side>([prior.get(name.id) ?? 'center', 'center', right ? 'right' : 'left',
      right ? 'left' : 'right', 'below', 'above']);
    if (regions.length) {
      sides.add(right ? 'farRight' : 'farLeft');
      sides.add(right ? 'farLeft' : 'farRight');
    }
    place: for (const side of sides) {
      const gap = side === 'farLeft' || side === 'farRight' ? 50 : 13;
      const start = side === 'left' || side === 'farLeft' ? dot.x - gap - name.width
        : side === 'right' || side === 'farRight' ? dot.x + gap : dot.x - name.width / 2;
      const y = side === 'above' ? dot.y - gap - LABEL_HEIGHT : side === 'below' ? dot.y + gap : dot.y - LABEL_HEIGHT / 2;
      if (gap === 50) {
        const leader = { x: Math.min(dot.x, start + name.width), y: dot.y - 1, width: gap, height: 2 };
        if (regions.some(r => touches(leader, r, 0)) || labels.some(l => touches(leader, l)) ||
            blocked(leader, point, 3)) continue;
      }
      // Stagger a long name between two adjacent columns. Keep the leader
      // directly on the star's axis and inside the straight part of the rim.
      const slide = Math.min(16, name.width / 2 - 12);
      for (const offset of side === 'above' || side === 'below' ? [0, slide, -slide] : [0]) {
        const x = start + offset;
        const box = { x, y, width: name.width, height: LABEL_HEIGHT };
        if (x < 5 || box.y < 5 || x + box.width > size.width - 5 || box.y + box.height > size.height - 5) continue;
        if (regions.some(r => touches(box, r, 1)) || labels.some(other => touches(box, other, 4)) ||
            blocked(box, point, 1)) continue;
        labels.push({ ...name, ...box, side, dot, active: name.id === activeId });
        break place;
      }
    }
    if (labels.length === MAX_LABELS) break;
  }
  return labels;
}

// Use a small SVG pool outside the camera transform. Allocate and measure
// only on entry into the distant view. No layout reads during a gesture.
export function starPainter(layer: SVGGElement, stops: ReturnType<typeof sceneStops>,
  obstacles: Parameters<typeof placeStarLabels>[1], size: Size) {
  const slots: ReturnType<typeof addSlot>[] = [];
  const grid = starGrid(size, stops.length);
  let names: Name[] | undefined;
  let visible: StarLabel[] = [];
  function addSlot() {
    const svg = 'http://www.w3.org/2000/svg';
    const group = document.createElementNS(svg, 'g');
    const stem = document.createElementNS(svg, 'path');
    const plate = document.createElementNS(svg, 'rect');
    const text = document.createElementNS(svg, 'text');
    plate.setAttribute('rx', '12');
    plate.setAttribute('height', String(LABEL_HEIGHT));
    text.setAttribute('text-anchor', 'middle');
    text.setAttribute('y', '17');
    text.style.font = LABEL_FONT;
    group.append(stem, plate, text);
    layer.append(group);
    return { group, stem, plate, text };
  }
  function paint(view: ReturnType<typeof atlasProjection>, camera: SpatialCamera, active?: string) {
    if (!names) {
      const pen = document.createElement('canvas').getContext('2d');
      if (pen) pen.font = LABEL_FONT;
      names = stops.map(({ person, cx, cy }) => {
        const name = person.name.ru;
        const measured = pen?.measureText(name).width ?? name.length * 11;
        return { id: person.id, name, cx, cy, width: Math.ceil(measured) + 22 };
      });
    }
    visible = placeStarLabels(names, obstacles, view, camera, size, active, visible, grid);
    while (slots.length < visible.length) slots.push(addSlot());
    slots.forEach(({ group, plate, text, stem }, i) => {
      const label = visible[i];
      if (!label) {
        group.setAttribute('display', 'none');
        group.removeAttribute('data-g09-label');
        return;
      }
      const { id, name, x, y, width, side } = label;
      group.removeAttribute('display');
      group.setAttribute('transform', `translate(${x},${y})`);
      group.toggleAttribute('data-emphasis', label.active);
      if (group.dataset.g09Label !== id) {
        group.dataset.g09Label = id;
        text.textContent = name;
        text.setAttribute('x', String(width / 2));
        plate.setAttribute('width', String(width));
      }
      const tail = side === 'farLeft' || side === 'farRight' ? 44 : 7;
      const path = side === 'center' ? '' : side === 'above' ? `M${label.dot.x - x} 24v7`
        : side === 'below' ? `M${label.dot.x - x} 0v-7`
        : side === 'right' || side === 'farRight' ? `M-${tail} 12H0` : `M${width} 12h${tail}`;
      stem.setAttribute('d', path);
    });
  }
  return { paint };
}
