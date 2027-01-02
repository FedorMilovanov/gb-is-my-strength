// A cut-paper horizon, drawn once at build time. The slopes are scenery, not part of the atlas.
export function valley() {
  let seed = 381;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const sheets = ['far', 'middle', 'close'].map((plane, i) => {
    const points = [];
    const subdivide = (x, y, u, v, r) => {
      if (u - x < 5) {
        points.push([Math.round(x), Math.round(y)]);
        return;
      }
      const k = 0.38 + 0.25 * rand(),
        m = x + (u - x) * k,
        n = y + (v - y) * k + (rand() - 0.5) * r;
      subdivide(x, y, m, n, r * 0.57);
      subdivide(m, n, u, v, r * 0.57);
    };
    const contour = [
      [99, 132, 89, 164, 143, 199, 164, 189, 204, 167, 151, 82, 138, 88, 103],
      [183, 162, 183, 216, 198, 239, 231, 259, 227, 233, 193, 201, 146, 181, 125],
      [205, 237, 221, 266, 259, 292, 302, 291, 286, 267, 255, 214, 220, 202, 182],
    ][i];
    for (let n = 0; n < 14; n++)
      subdivide(n * 100, contour[n], (n + 1) * 100, contour[n + 1], i === 0 ? 36 : 20);
    const edge = 'M' + points.join(' ') + ' 1400,' + contour.at(-1);
    let folds = '';
    for (let n = 1; n < points.length; n += 2) {
      const [x, y] = points[n],
        d = Math.round(12 + rand() * 53),
        l = Math.round(5 + rand() * 16);
      folds += 'M' + x + ' ' + y + 'l' + l + ' ' + d + ' -' + (l + 4) + ' -' + (d - 10) + 'Z';
    }
    return `<svg class="slope ${plane}" viewBox="0 0 1400 440" preserveAspectRatio="none">
       <defs><linearGradient id="haze${i}" x2="0" y2="1"><stop stop-color="currentColor"/><stop offset="1" stop-color="currentColor" stop-opacity=".04"/></linearGradient></defs>
       <path fill="url(#haze${i})" d="${edge}V440H0Z"/>
       <path d="${folds}" fill="currentColor" opacity=".18"/>
       <path d="${edge}" fill="none" stroke="var(--ridge)" stroke-width="1.1"/></svg>`;
  });
  let sky = '';
  for (let n = 0; n < 134; n++) {
    const x = Math.floor(rand() * 1398),
      y = Math.floor(rand() * 536),
      r = n % 23 === 0 ? 2 : rand() + 0.32;
    sky +=
      n % 23 === 0
        ? `<path d="M${x} ${y}l1 5 4 1 -4 1 -1 5 -1 -5 -4 -1 4 -1Z"/>`
        : `<circle cx="${x}" cy="${y}" r="${r.toFixed(1)}"/>`;
  }
  return `<div class="depth" aria-hidden="true"><svg class="firmament" viewBox="0 0 1400 600" preserveAspectRatio="xMidYMin slice">${sky}</svg>${sheets.join('')}<div class="air"></div></div>`;
}
