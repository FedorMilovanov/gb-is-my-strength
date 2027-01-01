const icons = {
  compass: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM17 7l-3.2 6.8L7 17l3.2-6.8zM10.2 10.2l3.6 3.6',
  branch: 'M12 3v6M4 16v-4h16v4M12 12v4M9 3h6v5H9zM2 16h4v4H2zM10 16h4v4h-4zM18 16h4v4h-4z',
  cube: 'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10',
  search: 'M18 10.5A7.5 7.5 0 1 1 3 10.5a7.5 7.5 0 1 1 15 0M16 16l5 5',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  moon: 'M20 15.5A9 9 0 0 1 8.5 4 9 9 0 1 0 20 15.5Z',
  close: 'M6 6l12 12M6 18L18 6',
  back: 'M20 12H4m7-7-7 7 7 7',
  right: 'm9 6 6 6-6 6',
  print: 'M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6zM17 11.5h1',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M11 11h1v5m-1 0h2m-1-9v.4',
  book: 'M2 5Q7 3 12 6Q17 3 22 5v14q-5-2-10 1-5-3-10-1zM12 6v14m3-10 4-1M5 9l4 1',
  ring: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 3v6m0 6v6M3 12h6m6 0h6M6 6l4 4m4 4 4 4M6 18l4-4m4-4 4-4M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  path: 'M9 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0M9 6h9a3 3 0 1 1 0 6H6a3 3 0 1 0 0 6h9',
  list: 'M8 5h13M3 5h.3M8 12h13M3 12h.3M8 19h13M3 19h.3',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  reset: 'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  turn: 'M4 12C-1 6 18 4 21 10s-11 9-16 5m5-2-5 2 3 4',
  prev: 'M19 12H5m6-6-6 6 6 6',
  next: 'M5 12h14m-6-6 6 6-6 6',
  crown: 'M4 16 2 6l6 5 4-8 4 8 6-5-2 10H4zm1 3h14',
  tent: 'M3 19 12 4l9 15H3Zm9-15v15m-4 0 4-7 4 7M2 16l3 3m17-3-3 3',
  tree: 'M12 22v-9m0 0C7 13 5 9 7 5c2 0 4 1 5 3 1-2 3-3 5-3 2 4 0 8-5 8Zm-4 9h8',
};
function icon(k, size = 19) {
  return (
    '<svg aria-hidden="true" width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    icons[k] +
    '"/></svg>'
  );
}
function treeSeal() {
  let s =
    '<svg viewBox="-25 -26 50 52" width="42" height="46" aria-hidden="true" fill="currentColor"><circle cy="-3" r="20.5" stroke="currentColor" fill="none" stroke-width=".7"/>';
  const sprout = (x, y, a, l, n) => {
    let u = x + Math.sin(a) * l,
      v = y - Math.cos(a) * l;
    s +=
      '<path d="M' +
      x +
      ' ' +
      y +
      ' Q' +
      (x + Math.sin(a * 0.85) * l * 0.65) +
      ' ' +
      (y - Math.cos(a) * l * 0.64) +
      ' ' +
      u +
      ' ' +
      v +
      '" stroke="currentColor" fill="none" stroke-width="' +
      (0.45 + n * 0.43) +
      '"/>';
    if (n) for (let k of [-1, 1]) sprout(u, v, a + k * (0.46 + n * 0.055), l * 0.71, n - 1);
    else
      s +=
        '<ellipse cx="' +
        u +
        '" cy="' +
        v +
        '" rx="1.2" ry="2.55" transform="rotate(' +
        a * 57 +
        ' ' +
        u +
        ' ' +
        v +
        ')"/>';
  };
  for (let i of [-1, 0, 1]) sprout(0, 8, i * 0.82, 10.5, 3);
  return s + '<path d="M-1.5 3Q0 17-11 19Q-2 17 0 15Q3 18 11 19Q0 16 1.5 3Z"/></svg>';
}
const cameos = ['sarah', 'isaac', 'rebekah', 'leah', 'rachel', 'moses'];
const pictured = (id) => anchors.includes(id) || cameos.includes(id);
function portrait(id, d) {
  const additional = cameos.includes(id);
  const i = (additional ? cameos : anchors).indexOf(id);
  return (
    '<span aria-hidden="true" class="portrait ' +
    (i < 0 ? 'monogram' : additional ? 'second' : '') +
    '" style="--diameter:' +
    d +
    'px;--slot:' +
    (i % 3) * 50 +
    '% ' +
    (i >= 3 ? 100 : 0) +
    '%">' +
    (i < 0 ? short(id).slice(0, 1) : '') +
    '</span>'
  );
}
const reference = (id) => (id === 'jesus' ? 'Мф 1:16' : escapeHTML(book[id].first));
function seat(id, x, y, d, size, caption = true, era = '') {
  const p = book[id];
  return (
    '<button class="seat" data-person="' +
    id +
    '"' +
    (caption ? '' : ' aria-label="' + title(id) + ', ' + reference(id) + '"') +
    ' style="left:' +
    x +
    'px;top:' +
    y +
    'px;--size:' +
    size +
    'px">' +
    portrait(id, d) +
    (caption
      ? '<span class="caption"><strong>' +
        title(id) +
        '</strong> <b lang="he" dir="rtl" aria-hidden="true">' +
        escapeHTML(p.name.he) +
        '</b> <small>' +
        reference(id) +
        '</small>' + (era ? '<small class="epoch">' + era + '</small>' : '') + '</span>'
      : '') +
    '</button>'
  );
}
const svgOpen = (w, h) =>
  '<svg class="chart" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">';
const line = (d, c = 'var(--line)', cl = '') =>
  '<path class="wire ' + cl + '" style="color:' + c + '" d="' + d + '"/>';
const dot = (x, y, c, r = 3.1) =>
  '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" class="dot" style="color:' + c + '"/>';
const textAt = (x, y, t, cls = '', size, fit = 0) =>
  '<text class="' +
  cls +
  '" x="' +
  x +
  '" y="' +
  y +
  '" ' +
  (fit ? 'textLength="' + fit + '" lengthAdjust="spacingAndGlyphs" ' : '') +
  (size ? 'style="font-size:' + size + 'px"' : '') +
  '>' +
  t +
  '</text>';
const hit = (attrs, x, y, w, h, body, aria, inset = '') =>
  '<g aria-hidden="true">' +
  body +
  '</g><g role="button" tabindex="0" ' +
  attrs +
  ' aria-label="' +
  escapeHTML(aria) +
  '"><rect class="hit" rx="6" x="' +
  (x - w / 2) +
  '" y="' +
  (y - h / 2) +
  '" width="' +
  w +
  '" height="' +
  h +
  '"/>' + inset + '</g>';
// Keep the full cell tappable. On the first row, its upper edge can
// coincide with the mother's heading. Draw the focus inside the cell.
function cellOutline(x, y, w, h) {
  const width = w - 4;
  const height = Math.min(32, h - 4);
  return `<path class="cellOutline" pointer-events="none" d="M${x - width / 2 + 4} ${y - height / 2}
    h${width - 8} q4 0 4 4 v${height - 8} q0 4 -4 4 h-${width - 8} q-4 0 -4 -4 v-${height - 8} q0 -4 4 -4Z"/>`;
}
const kid = (id, x, y, w = 100, fs = 15, sub = '', color = 'var(--ink)', height = 34, fit = 0, cell = false) =>
  hit(
    'data-person="' + id + '"',
    x,
    y,
    w,
    height,
    '<g style="color:' +
      color +
      '">' +
      textAt(x, y - (sub ? 9 : 0), short(id), '', fs, fit) +
      (sub ? textAt(x, y + 13, escapeHTML(sub), 'note', 11) : '') +
      '</g>',
    book[id].name.ru + ' · ' + book[id].first,
    cell ? cellOutline(x, y, w, height) : '',
  );
const green = 'var(--green)',
  wine = 'var(--wine)',
  gold = 'var(--line)',
  purple = 'var(--purple)',
  blue = 'var(--blue)';
function connection(a, b) {
  const e = index.get(a).find((s) => s.id === b)?.e;
  return !e
    ? ''
    : e.kind === 'spouse'
      ? 'spouse' + (!verified(e) ? ' unconfirmed' : '')
      : e.kind === 'legal-parent'
        ? 'legal'
        : !verified(e) || interpretation(e)
          ? 'waiting'
          : '';
}
function overview(w, h) {
  const phone = h > w * 0.875;
  const low = !phone && h < 310;
  const pos = [0.082, 0.241, 0.395, 0.557, 0.72, 0.911];
  const dy = phone ? h / 6 : 0;
  const r = Math.min(
    phone ? Math.min(w * 0.085, dy * 0.292, Math.max(14, dy * 0.5 - 19)) : w * 0.037,
    h * 0.091,
    61,
  );
  const d = r * 2,
    cy = h * (low ? 0.54 : 0.465);
  let s = svgOpen(w, h),
    faces = '';
  const loc = (i) => (phone ? [w * 0.412, dy * (i + 0.5)] : [pos[i] * w, cy]);

  for (let i = 0; i < 6; i++) {
    const id = anchors[i],
      [x, y] = loc(i),
      [u, v] = loc(i + 1);
    const c = [wine, blue, green, green, purple, gold][i];
    const fs = phone ? Math.min(16, w * 0.038) : Math.max(11.5, Math.min(18, w * 0.0135));
    if (i < 4) {
      const mx = (x + u) / 2,
        my = (y + v) / 2;
      s += line('M' + x + ' ' + y + ' L' + u + ' ' + v, gold);
      const length = downward(id, anchors[i + 1]).length - 1;
      const badge = Math.min(16, w * 0.012);
      const badgeLabel = i === 2 ? 'Исаак' : '+' + length;
      s += hit(
        'data-run="' + i + '"',
        mx,
        my,
        phone ? 46 : Math.min(u - x - 2 * r - 4, i === 2 ? 62 : 50),
        phone ? Math.max(24, dy - 2 * r - 6) : low ? Math.min(42, h * 0.17) : 42,
        (phone || w < 840
          ? `<rect x="${mx - (i === 2 ? 21 : 13)}" y="${my - 8.5}" width="${i === 2 ? 42 : 26}" height="17" rx="8.5" fill="var(--surface)" stroke="var(--line)"/>`
          : i === 2
            ? '<rect x="' +
              (mx - 27) +
              '" y="' +
              (my - 13) +
              '" width="54" height="26" rx="13" fill="var(--surface)" stroke="var(--line)" stroke-width="1.35"/>'
            : dot(mx, my, gold, badge)) +
          textAt(mx, my + 0.6, badgeLabel, 'count', phone ? 11 : Math.max(10, Math.min(12.5, w * 0.0095))),
        'Раскрыть пропущенные имена, ' + length,
      );
    }
    // Keep the era in the same flow as the verse, including during font swaps.
    const eras = ['I · Творение', 'II · Потоп', 'III · Завет', 'IV · 12 колен', 'V · Царство', 'VI · Воплощение'];
    faces += seat(id, x, y, d, Math.min(w * 0.024, h * 0.071, 37) * (id === 'jesus' ? 0.83 : 1),
      !phone, h >= 420 ? eras[i] : '');
    if (phone) {
      let tx = (x - r - 9) * 0.5;
      let name = id === 'jesus' ? 'Иисус Христос' : short(id);
      s += hit(
        'data-person="' + id + '"',
        tx,
        y,
        tx * 1.94,
        dy * 0.83,
        textAt(tx, y - 6, name, '', Math.min(w * (i === 5 ? 0.033 : 0.043), 18)) +
          textAt(tx, y + 14, reference(id), 'note', Math.min(12, w * 0.03)),
        book[id].name.ru,
      );
      const branches = [
        ['cain', 'abel', 'seth'],
        ['shem', 'ham', 'japheth'],
        ['sarah', 'isaac'],
        ['judah', 'levi'],
        ['solomon', 'nathan_prince'],
        ['mary', 'joseph_nt'],
      ][i];
      if (i === 4) {
        for (const [sign, tone] of [
          [-1, purple],
          [1, blue],
        ])
          s += line(
            'M' + x + ' ' + y + ' Q' + (x + sign * dy * 0.52) + ' ' + (y + dy * 0.5) + ' ' + x + ' ' + v,
            tone,
          );
        s += hit(
          'data-act="gospel"',
          x,
          y + dy / 2,
          50,
          24,
          `<rect x="${x - 23}" y="${y + dy / 2 - 8.5}" width="46" height="17" rx="8.5" fill="var(--surface)" stroke="var(--line)"/>` +
            textAt(x, y + dy / 2, 'Мф · Лк', 'count', 10),
          'Сопоставить Евангелия',
        );
      }
      const mixed = i === 2 || i === 5;
      const stacked = !mixed && dy >= 79;
      const tx2 = w * (mixed || stacked ? 0.802 : 0.874);
      const stop = w * (mixed || stacked ? 0.64 : 0.601);
      const vStep = mixed
        ? Math.min(dy * 0.46, 42)
        : stacked
          ? Math.min((dy - 23) / 3, 32)
          : Math.min(dy * 0.304, 24);
      const baseline = stacked ? y + 8 : y;

      const totalSlots = i === 3 ? 3 : branches.length;
      branches.forEach((b, j) => {
        const c = [wine, blue, green, green, purple, b === 'mary' ? green : purple][i];
        const yy = baseline + (j - (totalSlots - 1) / 2) * vStep;
        s +=
          line(
            'M' +
              x +
              ' ' +
              y +
              'C' +
              (x + r + 16) +
              ' ' +
              y +
              ' ' +
              (stop - w * 0.049) +
              ' ' +
              yy +
              ' ' +
              stop +
              ' ' +
              yy,
            c,
            connection(id, b) + ' twig',
          ) + dot(stop, yy, c, 2.4);
        const e = index.get(id).find((t) => t.id === b)?.e;
        const role = e ? label(e, b) : '';
        const textSize = Math.min(Math.max(13, fs), vStep * 0.73);
        const description = [book[b].name.ru, role, e && status(e)].filter(Boolean).join(' · ');
        const offset = mixed ? Math.min(7, vStep * 0.215) : 0;
        s += hit(
          'data-person="' + b + '"',
          tx2,
          yy,
          w * (mixed || stacked ? 0.35 : 0.245),
          vStep,
          '<g style="color:' +
            c +
            '">' +
            textAt(tx2, yy - offset, short(b), '', textSize) +
            (mixed
              ? textAt(tx2, yy + offset + 1, role, 'note', Math.min(11.5, w * 0.032, vStep * 0.36))
              : '') +
            '</g>',
          description,
        );
      });
      if (!mixed) {
        const xTag = stacked ? tx2 : w * 0.7;
        const ry = stacked
          ? baseline - (vStep * (totalSlots - 1)) / 2 - vStep / 2 - 6
          : y + (i === 3 ? -vStep * 0.5 : 0);
        s += textAt(xTag, ry, stacked ? 'Сыновья' : 'сыновья', 'note', Math.min(11.5, w * 0.031));
      }
      if (i === 3) {
        const ringY = baseline + (2 - (totalSlots - 1) / 2) * vStep;
        s += hit(
          'data-act="ring"',
          w * 0.8,
          ringY,
          w * 0.37,
          vStep,
          textAt(w * 0.8, ringY, 'Все 12 сыновей ›', 'note', Math.min(13, w * 0.032, vStep * 0.55)),
          'Все 12 сыновей',
        );
      }
      continue;
    }
    if (i < 4) {
      const sets = [
        ['cain', 'abel', 'seth'],
        ['shem', 'ham', 'japheth'],
        ['sarah'],
        ['judah', 'levi', 'joseph'],
      ];
      const names = sets[i],
        top = low ? Math.max(12, h * 0.08) : h * 0.113,
        step = low ? Math.min(24, (cy - r - top - 11) / 3) : Math.min(39, h * 0.073),
        hitH = low ? step : Math.max(14, step - 2.5),
        a = x - w * 0.047,
        elbow = Math.min(12, step * 0.42, w * 0.012);
      const attach = top + step * (names.length - 0.5);
      const rise = cy - r - attach;
      const stem =
        'M' +
        x +
        ' ' +
        (cy - r) +
        ' C' +
        x +
        ' ' +
        (cy - r - rise * 0.54) +
        ' ' +
        a +
        ' ' +
        (attach + rise * 0.56) +
        ' ' +
        a +
        ' ' +
        (top + step * (names.length - 0.5));
      if (w >= 850 && h >= 390)
        s += textAt(x + w * 0.023, top - 25, i === 2 ? 'Жена' : 'Сыновья', 'note', Math.min(13, w * 0.012));
      s += line(stem, i === 2 ? blue : c, (i === 2 ? 'spouse ' : '') + 'twig');
      // A small engraved olive sprig distinguishes a side branch from the central line.
      const ax = a + (x - a) * 0.32,
        ay = (cy - r + top + step * (names.length - 0.5)) * 0.5;
      if (h > 430) {
        s +=
          '<g transform="translate(' +
          ax +
          ' ' +
          ay +
          ') scale(' +
          Math.min(1.05, w / 1280) +
          ')" style="color:' +
          c +
          ';opacity:.78">' +
          line('M10 1 Q-18 -9 -30 -40', c, 'twig');
        for (let k = 0; k < 4; k++) {
          const px = -6 - k * 6,
            py = -6 - k * 8;
          s +=
            '<path transform="translate(' +
            px +
            ' ' +
            py +
            ') rotate(' +
            (k % 2 ? 7 : -62) +
            ')" fill="currentColor" d="M0 0Q-16 0 -21 -7Q-8 -9 0 0 M-1 -1L-18 -6Q-8 -4 -1 -1" fill-rule="evenodd"/>';
        }
        s += '</g>';
      }
      if (names.length > 1)
        s += line('M' + a + ' ' + (top + step * (names.length - 0.5)) + 'V' + (top + elbow), c, 'twig');
      names.forEach((b, j) => {
        let yy = top + j * step,
          end = x - (w < 850 ? 0.026 : 0.017) * w;
        const bc = b === 'sarah' ? blue : c;
        s +=
          line(
            `M${a} ${yy + elbow} q0 ${-elbow} ${elbow} ${-elbow} H${end}`,
            bc,
            connection(id, b) + ' twig',
          ) + dot(end, yy, bc);
        s += kid(
          b,
          x + w * (w < 850 ? 0.03 : 0.023),
          yy,
          w * (w < 850 ? 0.1 : 0.077),
          Math.min(fs, hitH * 0.78),
          '',
          bc,
          hitH,
        );
      });
      if (i === 3)
        s += hit(
          'data-act="ring"',
          x + 0.05 * w,
          top + 3 * step,
          w * 0.103,
          hitH,
          textAt(
            x + 0.05 * w,
            top + 3 * step,
            w < 720 ? '12 сыновей ›' : 'Все 12 сыновей ›',
            'note',
            Math.min(Math.max(10, w * 0.011), 14, hitH * 0.72),
          ),
          'Все сыновья Иакова',
        );
    }
    if (i === 4) {
      for (const [sign, name, tone, k] of [
        [-1, 'solomon', purple, 'Матфей'],
        [1, 'nathan_prince', blue, 'Лука'],
      ]) {
        const center = (x + u) / 2,
          ty = y + sign * Math.min(h * (low && sign === 1 ? 0.18 : 0.252), w * 0.109);
        const shift = low ? Math.min(21, Math.round(h * 0.1)) : Math.min(37, h * 0.068);
        s += line(
          'M' +
            x +
            ' ' +
            y +
            ' C' +
            (x + w * (low ? 0.051 : 0.069)) +
            ' ' +
            y +
            ' ' +
            (x + w * (low ? 0.018 : 0.037)) +
            ' ' +
            ty +
            ' ' +
            center +
            ' ' +
            ty +
            ' S' +
            (u - w * (low ? 0.051 : 0.087)) +
            ' ' +
            y +
            ' ' +
            u +
            ' ' +
            y,
          tone,
        );
        s += dot(center, ty, tone, 4);
        s += hit(
          'data-act="gospel"',
          center,
          ty - shift,
          w * 0.115,
          shift * 1.45,
          textAt(center, ty - shift, k + ' · ' + (sign === 1 ? '3' : '1'), low ? 'compactBook' : '', fs + 1),
          'Сравнение родословий',
        );
        s += kid(
          name,
          center,
          ty + shift,
          w * (w >= 1320 ? 0.066 : 0.091),
          fs - 1,
          '',
          tone,
          Math.min(32, shift),
        );
        const endKid = sign === -1 ? 'joseph_nt' : 'mary';
        if (w >= 1320 && h >= 580 && book[endKid]) {
          // Keep the caption below Christ free of connectors. These links describe
          // parents and must not extend either Gospel's sequence by another entry.
          const side = sign === -1 ? -1 : 1;
          const ex = u + side * w * 0.03;
          const ey = Math.max(34, cy - r - 92);
          const tone2 = sign === -1 ? purple : green;
          s += line(
            'M' +
              (u + side * r * 0.35) +
              ' ' +
              (cy - r * 0.78) +
              ' Q' +
              ex +
              ' ' +
              (cy - r - 26) +
              ' ' +
              ex +
              ' ' +
              (ey + 17),
            tone2,
            connection('jesus', endKid) + ' twig',
          );
          s += dot(ex, ey + 17, tone2, 2.8);
          const link = index.get('jesus').find((t) => t.id === endKid);
          if (link) s += textAt(ex, ey - 23, label(link.e, endKid), 'note', Math.min(12, w * 0.0082));
          s += kid(endKid, ex, ey, w * 0.056, fs - 1, '', tone2, 28);
        }
      }
    }
  }
  return s + '</svg>' + faces;
}
function family(w, h, id, layer = null) {
  // Two rows on short landscape screens. Fit the ancestors and spouses
  // on a shared tier, leaving the full lower half for the twelve names.
  const shallow = id === 'jacob' && w >= 472 && h < 236;
  const mobile = w < 670,
    mid = w / 2,
    y = shallow ? h * 0.275 : h * (id === 'jacob' && mobile && h < 350 ? (h < 285 ? 0.338 : 0.366) : 0.435);
  let s = svgOpen(w, h),
    faces = '';
  const d = Math.min(w * 0.21, h * 0.205, 130);
  const related = index.get(id).filter((step) => !conflict(step.e));
  const parents = related.filter((t) => t.e.to === id && t.e.kind !== 'spouse');
  const mates = related.filter((t) => t.e.kind === 'spouse');
  let children = related.filter((t) => t.e.from === id && t.e.kind !== 'spouse');
  const groups = layersFor(id);
  const filtered = groups.size > 1 && groups.has(layer);
  if (filtered) children = children.filter((step) => otherParent(id, step) === layer);
  const multiMother = !filtered && children.length > 1 && groups.size > 1;
  if (multiMother) {
    const rankOrder = (t) => {
      const op = otherParent(id, t);
      return (
        (op === 'leah' ? 0 : op === 'unknown' ? 1 : 2) * 100 + (sons.includes(t.id) ? sons.indexOf(t.id) : 50)
      );
    };
    children.sort((a, b) => rankOrder(a) - rankOrder(b));
  } else if (children.length > 1 && children.every((t) => sons.includes(t.id))) {
    children.sort((a, b) => sons.indexOf(a.id) - sons.indexOf(b.id));
  }
  const fs = mobile ? Math.min(15, w * 0.04) : Math.min(18, w * 0.026);
  // Retrace the actual connector, including only this child's share of
  // a horizontal bus. Do not infer the path from label positions.
  const trace = (key, path) =>
    '<path class="wire kinStroke ' +
    connection(id, key) +
    '" aria-hidden="true" data-kin-trace="' +
    key +
    '" d="' +
    path +
    '"/>';
  function twig(t, xx, yy, ex, ey, c, width, from, sub) {
    let cl = connection(id, t.id),
      py = (y + ey) / 2;
    const join =
      from === 'mate'
        ? 'M' + mid + ' ' + y + ' H' + ex
        : 'M' + mid + ' ' + y + ' C' + mid + ' ' + py + ' ' + ex + ' ' + py + ' ' + ex + ' ' + ey;
    s += line(join, c, cl) + trace(t.id, join) + dot(ex, ey, c);
    if (t.e.kind === 'legal-parent') {
      const mx = (mid + ex) / 2;
      s +=
        '<rect x="' +
        (mx - 4) +
        '" y="' +
        (py - 4) +
        '" width="8" height="8" fill="var(--paper)" stroke="' +
        c +
        '" stroke-width="1.5"/>';
    } else if (interpretation(t.e)) {
      const mx = (mid + ex) / 2;
      s +=
        '<circle cx="' +
        mx +
        '" cy="' +
        py +
        '" r="6" fill="var(--paper)" stroke="' +
        c +
        '" stroke-width="1.2"/>' +
        textAt(mx, py + 0.5, '†', 'note', 10);
    } else if (t.e.role === 'mother' && from !== 'mate') {
      s +=
        '<polygon points="' +
        ex +
        ',' +
        (ey - 4) +
        ' ' +
        (ex + 4) +
        ',' +
        ey +
        ' ' +
        ex +
        ',' +
        (ey + 4) +
        ' ' +
        (ex - 4) +
        ',' +
        ey +
        '" fill="' +
        c +
        '"/>';
    }
    let caption = interpretation(t.e) ? 'Толкование' : label(t.e, t.id);
    if (mobile && width < 170) caption = caption.replace(' в перечне', '');
    s += kid(t.id, xx, yy, width, fs, sub ? caption : '', c, sub ? 47 : 32);
  }
  parents.forEach((t, i) => {
    let xx = mid + (i - (parents.length - 1) / 2) * Math.min(w * 0.46, 260),
      yy = h < 218 ? 21 : Math.max(32, h * 0.112);
    // A centred, single forebear collides with the central portrait on short screens.
    if (h < 218 && parents.length === 1) xx -= Math.min(w * .21, 100);
    const show = pictured(t.id) && h > 294 && w >= 356;
    const diameter = Math.min(w * 0.087, h * 0.109, 72);
    if (show && h > 445 && w > 630) {
      yy = h * 0.211;
      faces += seat(t.id, xx, yy - 28 - diameter * 0.61, diameter, 15, false);
    } else if (show) {
      const offset = Math.min(w * 0.12, 72);
      faces += seat(t.id, xx - offset, yy, Math.min(diameter, 48), 15, false);
      xx += Math.min(w * 0.052, 20);
    }
    if (shallow) {
      xx = mid + (i ? 1 : -1) * w * .157;
      twig(t, xx, 16, xx, 29, green, w * .215, 'up', false);
    } else twig(t, xx, yy, xx, yy + 28, green, Math.min(w * 0.34, 176), 'up', true);
  });
  mates.forEach((t, i) => {
    let sign = mates.length === 1 ? 1 : i ? 1 : -1,
      xx = mid + sign * Math.min(w * 0.34, 283);
    if (shallow) xx = mid + sign * w * .395;
    const sub = !shallow && (!mobile || h > 420);
    if (pictured(t.id) && h > 294 && w >= 356) {
      const size = Math.min(w * 0.084, h * 0.107, 73);
      faces += seat(t.id, xx, y - (sub ? 29 : 19) - size * 0.66, size, 15, false);
    }
    twig(t, xx, y, xx - sign * Math.min(w * 0.122, 86), y, blue,
      shallow ? w * .19 : Math.min(w * 0.24, 166), 'mate', sub);
  });
  const compactGrid = mobile && h < 224 && children.length >= 5 && !multiMother;
  const capacity = mobile ? (w < 350 && !compactGrid ? 3 : 4) : clamp(Math.floor(w / 116), 1, 6);
  // Never run the stem for one mother through the children of another.
  // A narrow full page can afford six rows. The short view splits Leah into two columns.
  const sortedGroups = new Map();
  for (const t of children) {
    const key = multiMother ? otherParent(id, t) : 'all';
    if (!sortedGroups.has(key)) sortedGroups.set(key, []);
    sortedGroups.get(key).push(t);
  }
  const splitFamily = id === 'jacob' && multiMother;
  const textMothers = filtered && id === 'jacob' && layer === 'unknown';
  // Three stems leave enough room for names on narrow portrait screens.
  // Reserve six rows only when each touch target can keep its own baseline.
  const shortPortrait = splitFamily && w < 380 && h >= 472 && h < 500;
  const perColumn = shallow || textMothers ? 2 : splitFamily
    ? capacity >= 6
      ? 2
      : h >= 500 || shortPortrait
        ? 6
        : 4
    : Math.max(1, Math.ceil(children.length / capacity));
  const stems = [];
  for (const group of sortedGroups.values()) {
    const n = Math.ceil(group.length / perColumn);
    const count = Math.ceil(group.length / n);
    for (let i = 0; i < group.length; i += count) stems.push(group.slice(i, i + count));
  }
  const columns = Math.max(1, stems.length);
  const rows = Math.max(1, ...stems.map((group) => group.length));
  // Short landscape families can borrow space from the gap above the
  // first child. Keep each row's hit area separate, including the last.
  const denseFamily = splitFamily && !shallow && rows === 4 && h >= 180 && h < 199;
  const slot = Math.min((w - 12) / columns, 196),
    // Fit the final half target inside the chart without stealing height
    // from all four rows on a short portrait phone.
    first = denseFamily ? h - 86 : shallow ? h * .65 : compactGrid ? h * .675 : splitFamily && mobile && h < 350
      ? Math.min(h * 0.595, Math.max(h * 0.565, h - 2 - 32.25 * (rows - 0.5)))
      : h * (shortPortrait ? 0.62 : rows > 3 ? 0.665 : 0.69),
    gap = denseFamily ? 24 : shallow ? Math.min(48, h * .22) : Math.min(48, rows > 3 ? Math.min((h * 0.96 - first) / (rows - 1),
      (h - first - 2) / (rows - 0.5)) : (h * 0.325) / rows);
  if (rows > 1) {
    const bus = y + d * 0.5 + (first - h * 0.02 - y - d * 0.5) * 0.32;
    s += line('M' + mid + ' ' + y + 'V' + bus, gold);
    const axes = stems.map((_, col) => mid + (col - (columns - 1) / 2 - 0.44) * slot);
    s += line('M' + Math.min(mid, ...axes) + ' ' + bus + 'H' + Math.max(mid, ...axes), gold);
    for (const [col, group] of stems.entries()) {
      const ax = axes[col],
        x = ax + slot * 0.44;
      const key = filtered ? layer : multiMother ? otherParent(id, group[0]) : null;
      const tone = key === 'leah' ? blue : key === 'rachel' ? green : gold;
      s += line('M' + ax + ' ' + bus + ' V' + (first + gap * (group.length - 1)), tone, 'twig');
      // At two children per stem the two text-only mothers have separate
      // columns. Keep one joint heading only when a stem actually spans both.
      const mother = (textMothers || (splitFamily && key === 'unknown')) &&
        families.find((f) => group.every((child) => f.ids.includes(child.id)));
      if ((h > 206 || (shallow && h >= 168)) &&
          (mother || (multiMother && (col === 0 || key !== otherParent(id, stems[col - 1][0]))))) {
        let span = 1;
        while (!mother && col + span < columns && otherParent(id, stems[col + span][0]) === key) span++;
        if (span > 1 && !textMothers)
          s += line('M' + ax + ' ' + bus + 'h' + ((span - 1) * slot), tone);
        const center = x + (slot < 96 ? 0 : 4) + Math.floor((span - 1) / 2) * slot;
        const caption = mother ? mother.name +
          (slot > 155 && h >= 350 ? ' · ' + sources.passages[mother.keyVerse][0] : '') :
          key === 'unknown'
            ? layerName(key, id)
            : short(key) + (span > 1 ? ' · ' + sortedGroups.get(key).length : '');
        const yy = first - Math.min(27, (first - bus) * 0.68);
        const fsHead = Math.min(
          13,
          (slot * 0.78) / (caption.length * 0.58),
          Math.max(9, (first - bus) * 0.4),
        );
        s +=
          '<g style="color:' +
          (key === 'unknown' ? 'var(--muted)' : tone) +
          '">' +
          textAt(center, yy, caption, 'lineage', fsHead) +
          '</g>';
      }
      for (const [row, t] of group.entries()) {
        const yy = first + gap * row;
        const motherKey = filtered ? layer : multiMother ? otherParent(id, t) : null;
        const wireTone = motherKey === 'leah' ? blue : motherKey === 'rachel' ? green : gold;
        s +=
          line('M' + ax + ' ' + yy + 'h' + Math.max(7, slot * 0.102), wireTone, connection(id, t.id)) +
          trace(
            t.id,
            'M' + mid + ' ' + y + 'V' + bus + 'H' + ax + 'V' + yy + 'h' + Math.max(7, slot * 0.102),
          ) +
          dot(ax, yy, wireTone, 2.4);
        s += kid(
          t.id,
          x + (splitFamily && mobile ? 3 : 5),
          yy,
          slot * 0.92,
          shallow ? Math.max(13, Math.min(16, slot * .145)) : splitFamily && mobile ? Math.max(13, Math.min(fs, slot * 0.146)) : Math.min(fs, slot * 0.13),
          '',
          t.id === 'judah'
            ? wine
            : motherKey === 'leah'
              ? blue
              : motherKey === 'unknown'
                ? 'var(--ink)'
                : green,
          gap,
          (splitFamily || shallow) && slot < 116 && ['naphtali', 'benjamin'].includes(t.id) ? slot - 16 : 0,
          true,
        );
      }
    }
  } else
    children.forEach((t, i) => {
      let xx = mid + (i - (columns - 1) / 2) * slot;
      const showRole = !mobile || columns < 3;
      const tone = !filtered ? wine : layer === 'leah' ? blue : layer === 'unknown' ? gold : green;
      twig(t, xx, h * 0.803, xx, h * 0.803 - (showRole ? 29 : 19), tone, slot, 'down', showRole);
    });
  if (!parents.length && h > 350) s += textAt(mid, h * 0.14, 'РОДИТЕЛИ В СРЕЗЕ НЕ УКАЗАНЫ', 'rubric', 10);
  if (!children.length && h > 205) {
    const gospel = id === 'jesus' || id === 'joseph_nt';
    const page = sheets.findIndex((s) => s.cells.has(id));
    const target = gospel ? 'data-act="gospel"' : 'data-sheet="' + page + '"';
    const name = gospel ? 'Матфей и Лука' : 'Лист ' + (page + 1) + ' · Ветвь семьи';
    s +=
      line('M' + mid + ' ' + (y + d * 0.5 + 8) + 'V' + h * 0.713, gold, 'twig') +
      dot(mid, h * 0.713, gold, 2.4);
    s += hit(
      target,
      mid,
      h * 0.833,
      Math.min(w - 18, 310),
      60,
      textAt(mid, h * 0.803, name + ' ›', '', mobile ? 15 : 19) +
        textAt(mid, h * 0.803 + 22, gospel ? 'Мф 1:1–17   ·   Лк 3:23–38' : sheets[page].name, 'note', 12),
      name,
    );
  }
  faces += seat(id, mid, y, d, 30, false);
  return s + '</svg>' + faces;
}
function fan(w, h) {
  const small = w < 640 || h < 340;
  const flat = h < 320;
  const cx = w / 2,
    cy = h / 2,
    ry = h * (flat ? 0.37 : 0.408),
    rx = Math.min(w * (flat ? 0.39 : small ? 0.365 : 0.37), ry * (flat ? 2.55 : 1.62));
  let s = svgOpen(w, h);
  const d = Math.min(h * (flat ? 0.22 : 0.27), w * 0.2);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6,
      dx = Math.sin(a),
      dy = -Math.cos(a);
    const x = cx + rx * dx,
      y = cy + ry * dy;
    const c = sons[i] === 'judah' ? wine : sons[i] === 'levi' ? purple : green;
    const tx = x - dx * (small ? Math.min(w * 0.115, flat ? 42 : 50) : 72),
      ty = y - dy * (flat ? 18 : small ? 30 : 50);
    s +=
      line(
        'M' +
          cx +
          ' ' +
          cy +
          ' Q' +
          (cx + (tx - cx) * 0.64 - dy * 12) +
          ' ' +
          (cy + (ty - cy) * 0.64 + dx * 12) +
          ' ' +
          tx +
          ' ' +
          ty,
        c,
        connection('jacob', sons[i]),
      ) + dot(tx, ty, c);
    const ultraNarrow = w < 370;
    const hitW = flat
      ? Math.min(w * 0.145, 92)
      : ultraNarrow
        ? Math.min(w * 0.172, 56)
        : small
          ? Math.min(w * 0.215, 114)
          : Math.min(w * 0.24, 135);
    const hitH = flat ? 22 : ultraNarrow ? Math.min(22, Math.floor(ry * 0.13)) : small ? 28 : 49;
    const fontSz = flat
      ? 12
      : ultraNarrow
        ? Math.min(11.5, w * 0.035)
        : small
          ? Math.min(13.5, w * 0.036)
          : 18;
    s += kid(sons[i], x, y, hitW, fontSz, small ? '' : book[sons[i]].first, c, hitH);
  }
  return s + '</svg>' + seat('jacob', cx, cy, d, 26, false);
}

// Authored spreads specify placement only. The runtime adapter owns every
// vertex and relationship. Sheet boundaries repeat a person as a catchword.
function makeSheets() {
  const spread = (name, caption, rows) => {
    const cells = new Map();
    rows.forEach((row, j) =>
      Object.entries(row).forEach(([col, id]) => {
        if (book[id]) cells.set(id, { x: 80 + 150 * +col, y: 46 + (j * 448) / (rows.length - 1) });
      }),
    );
    return { name, caption, cells };
  };
  function chain(a, b, companions = []) {
    const ids = [a, ...downward(a, b).map((t) => t.id)];
    const rows = [];
    const each = Math.min(6, Math.ceil(ids.length / Math.ceil(ids.length / 6)));
    ids.forEach((id, i) => {
      const j = Math.floor(i / each);
      if (!rows[j]) rows[j] = {};
      rows[j][((j % 2 ? each - 1 - (i % each) : i % each) * 6) / (each - 1)] = id;
    });
    return [...rows, ...companions];
  }
  return [
    spread('От Адама до Ноя', 'Бытие 4–5 · От Сифа к Ною', [
      { 2: 'adam', 4: 'eve' },
      { 1: 'cain', 3: 'abel', 5: 'seth' },
      { 5: 'enosh', 3: 'kenan_gen5', 1: 'mahalalel' },
      { 1: 'jared', 3: 'enoch', 5: 'methuselah' },
      { 5: 'lamech_gen5', 3: 'noah' },
    ]),
    spread('Сыновья Ноя', 'На схеме у Иафета 7 из 8 имён (Быт 10:2), у Сима 5 из 6 (Быт 10:22). Елиса назван также среди сыновей Иавана (Быт 10:4).', [
      { 3: 'noah' },
      { 1: 'shem', 3: 'ham', 5: 'japheth' },
      { 0: 'elam', 2.65: 'cush', 3.72: 'nimrod', 4.8: 'gomer', 6: 'magog' },
      { 0: 'asshur', 1.25: 'lud_shem', 2.65: 'mizraim', 4.8: 'madai', 6: 'javan' },
      { 0: 'aram', 1.25: 'arphaxad', 2.65: 'put', 4.8: 'tubal_jp', 6: 'meshech' },
      { 2.65: 'canaan', 4.8: 'tiras' },
    ]),
    spread('От Сима до Фарры', 'Быт 10:24 (Синодальный перевод) и Лк 3:35–36 · между Арфаксадом и Салой стоит Каинан. В масоретском тексте Быт 11:12 — прямая линия.', [
      { 1: 'shem', 3: 'arphaxad', 5: 'cainan_2' },
      { 3: 'shelah', 1: 'eber' },
      { 1: 'peleg', 3: 'reu', 5: 'serug' },
      { 5: 'nahor_serug', 3: 'terah' },
    ]),
    spread('Две ветви семьи Фарры', 'Бытие 11, 22, 24–25 · Ревекка из дома Нахора', [
      { 3: 'terah' },
      { 0.45: 'sarah', 2.15: 'abram', 5: 'nahor_haran' },
      { 5: 'bethuel' },
      { 1.3: 'isaac', 3.1: 'rebekah', 5.3: 'laban' },
      { 0.9: 'esau', 2.7: 'jacob', 4.4: 'leah', 6: 'rachel' },
    ]),
    spread('Семья Иакова', 'Быт 35:25–26 · Валла — мать Дана и Неффалима, Зелфа — мать Гада и Асира. В схеме показаны их сыновья.', [
      { 1: 'leah', 3: 'jacob', 5: 'rachel' },
      { 0: 'reuben', 1.25: 'simeon', 2.6: 'dan', 3.9: 'naphtali', 5.4: 'joseph' },
      { 0: 'levi', 1.25: 'judah', 2.6: 'gad', 3.9: 'asher', 5.4: 'benjamin' },
      { 0: 'issachar', 1.25: 'zebulun' },
    ]),
    spread('От Левия до Финееса', 'Исход 6 · Священническая ветвь', [
      { 3: 'levi' },
      { 1.5: 'kohath' },
      { 1.5: 'amram', 4.5: 'jochebed' },
      { 1: 'miriam', 3: 'aaron', 5: 'moses' },
      { 3: 'eleazar', 5: 'phinehas' },
    ]),
    spread('От Иуды до Давида', 'Руфь 4 · Семьи Фареса и Вооза', [
      { 1: 'judah', 3: 'tamar' },
      { 2: 'perez', 4: 'hezron', 6: 'ram' },
      { 2: 'salmon', 4: 'nahshon', 6: 'amminadab', 0: 'rahab' },
      { 1: 'boaz', 3: 'ruth' },
      { 2: 'obed', 4: 'jesse', 6: 'david' },
    ]),
    spread('Сыновья Давида', 'Вирсавия и две ветви, которые продолжают евангельские перечни', [
      { 2: 'david', 4: 'bathsheba' },
      { 1: 'solomon', 5: 'nathan_prince' },
      { 1: 'rehoboam', 5: 'mattatha' },
      { 1: 'abijah', 5: 'menna' },
      { 1: 'asa', 5: 'melea' },
    ]),
    spread(
      'Царская ветвь',
      'Мф 1:8 · Между Иорамом и Озией пропущено несколько поколений. Ср. 1 Пар 3:11–12',
      chain('solomon', 'jeconiah'),
    ),
    spread(
      'От Иехонии к Иосифу',
      'По родословной Матфея · Иосиф — муж Марии',
      chain('jeconiah', 'joseph_nt'),
    ),
    spread(
      'От Нафана до Нирия',
      'Лука 3 · От предков к потомкам в проекции семейных связей',
      chain('nathan_prince', 'neri'),
    ),
    spread('От Нирия до Илия', 'Лука 3 · Тёзки разделены по их месту в перечне', chain('neri', 'heli_lk')),
    spread('Рождение Иисуса Христа', 'Матфей 1 и Лука 3 · Связь Илия с Марией — толкование', [
      { 1: 'jacob_mt', 5: 'heli_lk' },
      { 1: 'joseph_nt', 5: 'mary' },
      { 3: 'jesus' },
    ]),
  ];
}
const sheets = makeSheets();
function sheetGraphic(sheet) {
  let wires = '',
    labels = '';
  const width = 1060,
    height = 540;
  const { cells } = sheet;
  // Shared planar collector helpers for couple-to-children & Jacob's 12 sons
  const coupleCollector = new Set();
  const couplePairs = [
    [sheets[0], 'adam', 'eve', ['cain', 'abel', 'seth']],
    [sheets[3], 'abram', 'sarah', ['isaac']],
    [sheets[3], 'isaac', 'rebekah', ['esau', 'jacob']],
    [sheets[5], 'amram', 'jochebed', ['miriam', 'aaron', 'moses']],
    [sheets[7], 'david', 'bathsheba', ['solomon', 'nathan_prince']],
  ];
  for (const [targetSheet, fId, mId, kids] of couplePairs) {
    if (sheet !== targetSheet) continue;
    const f = cells.get(fId),
      m = cells.get(mId);
    if (!f || !m) continue;
    const mx = (f.x + m.x) / 2,
      my = f.y;
    const validKids = kids.map((k) => cells.get(k)).filter(Boolean);
    if (validKids.length) {
      const busY = my + 56;
      if (validKids.length === 1) {
        const k = validKids[0];
        wires += line(
          'M' +
            mx +
            ' ' +
            my +
            'C' +
            mx +
            ' ' +
            (my + (k.y - my) * 0.5) +
            ' ' +
            k.x +
            ' ' +
            (my + (k.y - my) * 0.5) +
            ' ' +
            k.x +
            ' ' +
            k.y,
          gold,
        );
      } else {
        const minX = Math.min(...validKids.map((k) => k.x));
        const maxX = Math.max(...validKids.map((k) => k.x));
        wires += line('M' + mx + ' ' + my + 'V' + busY, gold);
        wires += line('M' + minX + ' ' + busY + 'H' + maxX, gold);
        for (const k of validKids) {
          const e = edges.find(
            (ed) => ed.from === fId && ed.to === kids[validKids.indexOf(k)] && !conflict(ed),
          );
          const shape = e ? connection(fId, e.to) : '';
          wires += line('M' + k.x + ' ' + busY + 'V' + k.y, gold, shape);
        }
      }
      wires += dot(mx, my, blue, 3.2);
      for (const k of kids) {
        coupleCollector.add(fId + '>' + k);
        coupleCollector.add(mId + '>' + k);
      }
    }
  }
  let jacobBusDrawn = false;
  let leahBusDrawn = false;
  let rachelBusDrawn = false;
  for (const { from, to, kind, evidence, ...other } of edges) {
    const a = cells.get(from),
      b = cells.get(to);
    if (!a || !b) continue;
    const e = { from, to, kind, evidence, ...other };
    if (conflict(e)) continue;
    if (coupleCollector.has(from + '>' + to)) continue;
    const tone =
      kind === 'spouse'
        ? blue
        : kind === 'legal-parent'
          ? purple
          : interpretation(e)
            ? wine
            : other.role === 'mother'
              ? green
              : gold;
    const shape = connection(from, to);
    const dx = b.x - a.x,
      dy = b.y - a.y;
    let d = 'M' + a.x + ' ' + a.y;
    if (from === 'jacob' && to === 'rachel' && sheet === sheets[3]) {
      d += 'v34H' + b.x + 'v-34';
    } else if (sheet === sheets[4] && kind === 'parent') {
      const gutter = other.role === 'mother' ? 74 : -74;
      const lane = b.x + gutter;
      if (from === 'jacob') {
        if (!jacobBusDrawn) {
          jacobBusDrawn = true;
          // Middle columns (unknown mother in slice): dan/gad (470), naphtali/asher (665)
          const midLanes = [470 - 74, 665 - 74];
          wires += line('M' + a.x + ' ' + a.y + 'V84', gold);
          wires += line('M' + midLanes[0] + ' 84H' + midLanes[1], gold);
          for (const lx of midLanes) wires += line('M' + lx + ' 84V345', gold);
          // Leah+Jacob shared branch from marital midpoint x=380 with typographic hop arc over x=230
          const leahMid = (230 + 530) / 2;
          const leahLanes = [80 - 74, 268 - 74];
          wires += dot(leahMid, 46, blue, 3.2);
          wires += line('M' + leahMid + ' 46V84', gold);
          wires += line('M' + leahLanes[0] + ' 84H223', gold);
          wires +=
            '<path class="wire hopMask" d="M223 84A7 7 0 0 1 237 84" stroke="var(--paper)" stroke-width="5.5" fill="none"/>';
          wires += line('M223 84A7 7 0 0 1 237 84', gold);
          wires += line('M237 84H' + leahMid, gold);
          wires += line('M' + leahLanes[0] + ' 84V494', gold);
          // Second column drop with hop arc at y=104 over Leah green bus
          wires += line('M' + leahLanes[1] + ' 84V97', gold);
          wires +=
            '<path class="wire hopMask" d="M' +
            leahLanes[1] +
            ' 97A7 7 0 0 1 ' +
            leahLanes[1] +
            ' 111" stroke="var(--paper)" stroke-width="5.5" fill="none"/>';
          wires += line('M' + leahLanes[1] + ' 97A7 7 0 0 1 ' + leahLanes[1] + ' 111', gold);
          wires += line('M' + leahLanes[1] + ' 111V494', gold);
          // Rachel+Jacob shared branch from marital midpoint x=680
          const rachelMid = (530 + 830) / 2;
          const rachelLane = 890 - 74;
          wires += dot(rachelMid, 46, blue, 3.2);
          wires += line('M' + rachelMid + ' 46V84', gold);
          wires += line('M' + rachelMid + ' 84H' + rachelLane + 'V345', gold);
        }
        d = 'M' + lane + ' ' + b.y + 'H' + b.x;
      } else if (from === 'leah') {
        if (!leahBusDrawn) {
          leahBusDrawn = true;
          const leahLanes = [80 + 74, 268 + 74];
          // Leah drops from her own card x=230 to y=104 (strictly between leahLanes 154 and 342 — zero crossings!)
          wires += line('M' + a.x + ' ' + a.y + 'V104', green);
          wires += line('M' + leahLanes[0] + ' 104H' + leahLanes[1], green);
          for (const lx of leahLanes) wires += line('M' + lx + ' 104V494', green);
        }
        d = 'M' + lane + ' ' + b.y + 'H' + b.x;
      } else if (from === 'rachel') {
        if (!rachelBusDrawn) {
          rachelBusDrawn = true;
          const rachelLane = 890 + 74;
          // Rachel drops from x=830 to y=104 and goes right to 964 — never touches gold lane 816!
          wires += line('M' + a.x + ' ' + a.y + 'V104H' + rachelLane + 'V345', green);
        }
        d = 'M' + lane + ' ' + b.y + 'H' + b.x;
      }
    } else if (!dy) {
      d += 'H' + b.x;
      if (kind === 'parent') {
        const x = (a.x + b.x) / 2;
        wires += line(
          'M' +
            (x - Math.sign(dx) * 4) +
            ' ' +
            (a.y - 4) +
            'l' +
            Math.sign(dx) * 6 +
            ' 4 l' +
            -Math.sign(dx) * 6 +
            ' 4',
          tone,
        );
      }
    } else if (sheet === sheets[1] && ['ham', 'shem', 'japheth'].includes(from)) {
      const gutter = -78;
      const lane = b.x + gutter,
        mid = a.y + (b.y > a.y ? 1 : -1) * 40;
      d += 'V' + mid + 'H' + lane + 'V' + b.y + 'H' + b.x;
    } else {
      const middle = a.y + dy * 0.5;
      d += 'C' + a.x + ' ' + middle + ' ' + b.x + ' ' + middle + ' ' + b.x + ' ' + b.y;
    }
    wires += line(d, tone, shape);
    // Monochrome-safe Bertin glyphs on non-standard genealogical edges
    if (kind === 'legal-parent') {
      const gx = (a.x + b.x) / 2,
        gy = (a.y + b.y) / 2;
      wires +=
        '<rect x="' +
        (gx - 4.5) +
        '" y="' +
        (gy - 4.5) +
        '" width="9" height="9" fill="var(--header)" stroke="var(--purple)" stroke-width="1.6"/>';
      labels += textAt(gx + 92, gy - 20, 'законное отцовство', 'note', 13);
    } else if (interpretation(e)) {
      const gx = (a.x + b.x) / 2,
        gy = (a.y + b.y) / 2;
      wires +=
        '<circle cx="' +
        gx +
        '" cy="' +
        gy +
        '" r="6.5" fill="var(--header)" stroke="var(--wine)" stroke-width="1.4"/>';
      wires += textAt(gx, gy + 0.5, '†', 'note', 11);
      labels += textAt(gx + 76, gy - 20, 'толкование', 'note', 13);
    } else if (kind === 'spouse') {
      const mx = (a.x + b.x) / 2,
        my = (a.y + b.y) / 2;
      if (Math.abs(dx) > 90 && Math.abs(dy) < 5) {
        wires +=
          '<circle cx="' +
          (mx - 3) +
          '" cy="' +
          my +
          '" r="3.5" fill="var(--header)" stroke="var(--blue)" stroke-width="1.2"/>';
        wires +=
          '<circle cx="' +
          (mx + 3) +
          '" cy="' +
          my +
          '" r="3.5" fill="var(--header)" stroke="var(--blue)" stroke-width="1.2"/>';
      }
    } else if (other.role === 'mother' && sheet !== sheets[4]) {
      const gx = b.x,
        gy = b.y - 31;
      wires +=
        '<polygon points="' +
        gx +
        ',' +
        (gy - 4) +
        ' ' +
        (gx + 4) +
        ',' +
        gy +
        ' ' +
        gx +
        ',' +
        (gy + 4) +
        ' ' +
        (gx - 4) +
        ',' +
        gy +
        '" fill="var(--green)"/>';
    }
    // Genealogical telescoping break marker (Matt 1:8 skips 3 kings after Joram)
    if (from === 'joram' && sheet === sheets[8]) {
      const gx = (a.x + b.x) / 2,
        gy = (a.y + b.y) / 2;
      wires +=
        '<rect x="' +
        (gx - 28) +
        '" y="' +
        (gy - 10) +
        '" width="56" height="20" rx="4" fill="var(--header)" stroke="var(--wine)" stroke-dasharray="2 2"/>';
      labels += textAt(gx, gy + 0.5, '// −3 царя', 'rubric', 10);
    }
  }
  if (sheet === sheets[7]) {
    const x = width / 2;
    labels += textAt(x, 175, 'ДВА ПЕРЕЧНЯ', 'rubric', 13);
    labels += textAt(x, 225, 'Матфей', '', 23) + textAt(x, 254, 'Мф 1:6–7 · через Соломона', 'note', 15);
    labels += line('M407 236H305', purple) + dot(305, 236, purple);
    labels += textAt(x, 310, 'Лука', '', 23) + textAt(x, 339, 'Лк 3:31 · через Нафана', 'note', 15);
    labels += line('M653 321H755', blue) + dot(755, 321, blue);
    labels += textAt(x, 411, 'Продолжение на листах 9 и 11', 'note', 14);
  }
  for (const [id, { x, y }] of cells) {
    const p = book[id],
      c = anchors.includes(id) ? 'var(--gold)' : p.gender === 'f' ? green : 'var(--ink)';
    const labelText =
      id === 'nahor_haran'
        ? 'Нахор, брат'
        : id === 'nahor_serug'
          ? 'Нахор, дед'
          : id === 'joshua_lk'
            ? 'Иисус (Лк)'
            : short(id);
    labels +=
      '<rect x="' +
      (x - 55) +
      '" y="' +
      (y - 28) +
      '" width="110" height="56" fill="var(--header)"/>' +
      hit(
        'data-person="' + id + '"',
        x,
        y,
        132,
        60,
        '<g style="color:' +
          c +
          '">' +
          textAt(x, y - 8, labelText, '', Math.min(18, (132 / labelText.length) * 1.65)) +
          textAt(x, y + 15, reference(id), 'note', 13) +
          '</g>',
        p.name.ru + ' · ' + p.first,
      );
  }
  const sIdx = sheets.indexOf(sheet);
  if (sIdx > 0) {
    const prevName = '‹ Лист ' + sIdx + ': ' + sheets[sIdx - 1].name;
    labels += hit(
      'data-sheet="' + (sIdx - 1) + '"',
      175,
      542,
      320,
      26,
      textAt(175, 542, prevName, 'note', 12),
      prevName,
    );
  }
  if (sIdx >= 0 && sIdx < sheets.length - 1) {
    const nextName = 'Лист ' + (sIdx + 2) + ': ' + sheets[sIdx + 1].name + ' ›';
    labels += hit(
      'data-sheet="' + (sIdx + 1) + '"',
      885,
      542,
      320,
      26,
      textAt(885, 542, nextName, 'note', 12),
      nextName,
    );
  }
  return (
    '<svg class="sheet chart" viewBox="0 0 ' + width + ' ' + (height + 24) + '">' + wires + labels + '</svg>'
  );
}
