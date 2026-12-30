// The guide shares the folio's GPU buffers, lighting, depth testing and Canvas fallback.
// The four arms are a commentary on Gen 35, separate from the admitted family graph.
function familyGrove() {
  const m = {
    limbs: [],
    leaves: [],
    blossoms: [],
    rings: [
      [-2.75, 1.3],
      [-2.79, 1.36],
    ],
    points: [],
  };
  const polar = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r];
  const bud = (name, p, mat, size, rank) => m.points.push({ name, p, mat, size, rank });
  let seed = 903;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  function bough(a, b, c, d, mat, width, end = 0.009, n = 24) {
    const arr = Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n,
        u = 1 - t;
      return a.map((v, j) => u ** 3 * v + 3 * t * u * u * b[j] + 3 * u * t * t * c[j] + t ** 3 * d[j]);
    });
    m.limbs.push({ arr, width, end, mat, detail: width > 0.06 ? 12 : 6 });
    return arr;
  }
  const foot = [0, -2.72, 0],
    center = [0, -2.25, 0];
  for (let k = 0; k < 18; k++) {
    const a = (k * Math.PI) / 9;
    bough(
      [0, -2.44, 0],
      polar(a - 0.35, 0.4, -2.7),
      polar(a, 0.52, -2.64),
      polar(a + 0.05, 0.86 + rand() * 0.4, -2.72),
      k % 2,
      0.095,
    );
  }
  for (let k = 0; k < 7; k++) {
    const a = (k * 2 * Math.PI) / 7;
    bough(foot, polar(a, 0.23, -2.48), polar(a + 1.62, 0.18, -2.35), center, k % 2, 0.135, 0.066);
  }
  bud('jacob', center, 1, 0.2, 10);
  families.forEach(({ name, ids, mat }, g) => {
    const a = (g * Math.PI) / 2,
      neck = polar(a, 1.55, -1.87);
    bough(center, polar(a - 0.33, 0.78, -2.23), polar(a + 0.16, 1.23, -2.15), neck, mat, 0.158, 0.092);
    bud(name, neck, mat, 0.143, 8);
    ids.forEach((v, i) => {
      const dx = i / (ids.length - 1) - 0.5,
        b = a + dx * (ids.length > 2 ? 1.27 : 0.66);
      const length = 3.12 + (i % 2 ? 0.28 : 0);
      // Only ordinal rank is encoded. Nothing here implies dates or spacing between births.
      const elevation = -1.3 + sons.indexOf(v) * 0.39;
      const tip = polar(b, length, elevation);
      const stem = bough(
        neck,
        polar(b, 2.24, -1.86),
        polar(b - 0.025, 2.89, elevation * 0.68 - 0.3),
        tip,
        mat,
        0.073,
        0.025,
      );
      bud(v, tip, mat, 0.109, 5);
      for (let j = 0; j < 8; j++) {
        const side = j % 2 ? -1 : 1,
          base = stem[7 + j * 2],
          angle = b + side * (0.66 + rand() * 0.49),
          size = 0.47 + rand() * 0.27;
        const add = (p, r, dy, t) => [p[0] + Math.sin(t) * r, p[1] + dy, p[2] + Math.cos(t) * r];
        const end = add(base, size, 0.32 + rand() * 0.35, angle);
        const twig = bough(
          base,
          add(base, 0.24, 0.02, angle),
          add(base, 0.4, 0.14, angle),
          end,
          mat,
          0.021,
          0.004,
          9,
        );
        for (let n = 1; n < 9; n++) {
          const az = angle + (n % 2 ? 1 : -1) * (0.62 + rand() * 0.88),
            s = 0.2 + rand() * 0.17;
          m.leaves.push({
            p: twig[n],
            delta: polar(az, s, 0.1 + rand() * 0.17),
            scale: s,
            a: az,
            mat: rand() < 0.22 ? 1 : mat,
          });
        }
        if (j % 2 || j === 6) m.blossoms.push({ p: end, a: angle, scale: 0.095, mat: j === 3 ? 6 : 8 });
      }
    });
  });
  return m;
}
function asMesh(model) {
  const [
    verts,
    indices,
    leafInst,
    sphereInst,
    leafCount,
    sphereCount,
    crownInst,
    crownCount,
    blossomInst,
    blossomCount,
    moteInst,
    moteCount,
  ] = tessellate(model);
  return {
    model,
    verts,
    indices,
    leafInst,
    sphereInst,
    leafCount,
    sphereCount,
    crownInst,
    crownCount,
    blossomInst,
    blossomCount,
    moteInst,
    moteCount,
  };
}
function meridian() {
  const ticks = Array.from(
    { length: 144 },
    (_, k) => `<path transform="rotate(${k * 2.5})" d="M0 -244v${k % 12 === 0 ? 10 : k % 3 === 0 ? 5 : 2}"/>`,
  ).join('');
  return `<svg class="meridian" viewBox="-250 -250 500 500" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width=".58"><circle r="245"/><circle r="234"/><circle r="181" opacity=".48"/>${ticks}<path d="M-250 0H250M0-250V250" stroke-dasharray="1 5"/></g></svg>`;
}
function orbitMount(node, kind, position) {
  const intro = kind === 'book';
  const mesh = intro ? getTessellatedCached(null, { chapter: 0 }) : asMesh(familyGrove());
  const labels = intro ? anchors : families.map((f) => f.name);
  const controls = labels.map((v, i) => {
    const b = document.createElement('button');
    b.className = 'orbitNode';
    if (intro) b.dataset.enter = v;
    else b.dataset.group = i;
    b.innerHTML = intro ? short(v) : v + ' <small>' + families[i].ids.length + '</small>';
    node.append(b);
    return [b, mesh.model.points.find((m) => m.name === v).p, i];
  });
  const focusLine = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const tipList = document.createElement('div'),
    buds = mesh.model.points;
  if (!intro) {
    focusLine.setAttribute('class', 'orbitLeaders');
    focusLine.setAttribute('aria-hidden', 'true');
    tipList.className = 'tips';
    tipList.setAttribute('role', 'group');
    node.append(focusLine, tipList);
  }
  let displayed = -1,
    pins = [];
  function pointSons(project) {
    if (displayed !== position.group) {
      displayed = position.group;
      const mother = families[displayed];
      tipList.setAttribute('aria-label', 'Сыновья. Мать — ' + mother.name);
      tipList.className = 'tips shade' + displayed;
      tipList.innerHTML = mother.ids
        .map(
          (id) =>
            `<button data-enter="${id}" data-dimension="3d"><small>${sons.indexOf(id) + 1}</small>${short(id)}</button>`,
        )
        .join('');
      focusLine.innerHTML = mother.ids.map(() => '<g><path/><circle r="7"/><circle r="10"/></g>').join('');
      pins = mother.ids.map((id, i) => ({
        point: buds.find((m) => m.name === id).p,
        label: tipList.children[i],
        wire: focusLine.children[i],
      }));
    }
    const front = project(buds.find((v) => v.name === families[displayed].name).p);
    const turned = front.y < oyForLabels() - 23;
    focusLine.style.opacity = turned ? '.16' : '1';
    const ordered = pins.map((pin) => ({ ...pin, v: project(pin.point) })).sort((a, b) => a.v.x - b.v.x);
    for (const [i, pin] of ordered.entries()) pin.label.style.order = i;
    const tx = (w - tipList.offsetWidth) / 2,
      ty = tipList.offsetTop;
    for (const { v, label, wire } of ordered) {
      const x = tx + label.offsetLeft + label.offsetWidth / 2,
        y = ty + label.offsetTop;
      wire.setAttribute('transform', `translate(${v.x} ${v.y})`);
      wire.firstElementChild.setAttribute(
        'd',
        `M0 10 C0 ${(y - v.y) * 0.45} ${x - v.x} ${(y - v.y) * 0.53} ${x - v.x} ${y - v.y}`,
      );
    }
  }
  function oyForLabels() {
    return (h - 49) * 0.519;
  }
  const scaleBox = document.createElement('div');
  const pointer = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  if (!intro) {
    scaleBox.className = 'orderScale';
    scaleBox.setAttribute('role', 'group');
    scaleBox.setAttribute('aria-label', 'Порядок рождения снизу вверх');
    scaleBox.innerHTML = sons
      .map((id, i) => `<button data-birth="${i}" aria-label="${i + 1} · ${short(id)}">${i + 1}</button>`)
      .join('');
    pointer.setAttribute('class', 'orbitLeaders readingRay');
    pointer.setAttribute('aria-hidden', 'true');
    pointer.innerHTML = '<path/><circle r="12"/><circle r="15"/>';
    node.append(scaleBox, pointer);
  }
  function markBirth(project) {
    const key = position.birth;
    const location = project(buds.find((v) => v.name === sons[key]).p);
    const pin = scaleBox.children[key];
    for (const [i, item] of Array.from(scaleBox.children).entries())
      item.setAttribute('aria-pressed', String(i === key));
    const x = scaleBox.offsetLeft + scaleBox.offsetWidth,
      y = pin.offsetTop + scaleBox.offsetTop + pin.offsetHeight / 2;
    const target = Math.max(x + 14, location.x - 14);
    pointer.children[0].setAttribute(
      'd',
      `M${x} ${y}H${x + 6} C${x + 26} ${y} ${target - 20} ${location.y} ${target} ${location.y}`,
    );
    for (const circle of pointer.querySelectorAll('circle')) {
      circle.setAttribute('cx', location.x);
      circle.setAttribute('cy', location.y);
    }
    return location;
  }

  const beam = document.createElement('span');
  beam.className = 'beacon';
  node.append(beam);
  let w = 0,
    h = 0,
    gl,
    frame = 0,
    drag = null,
    stopped = false,
    tilt = position.tilt,
    yaw = position.yaw;
  const dark = document.documentElement.dataset.theme === 'dark';
  function paint(labelsOnly = false) {
    const ca = Math.cos(yaw),
      sa = Math.sin(yaw),
      ct = Math.cos(tilt),
      st = Math.sin(tilt);
    const lateral = !intro && position.lateral;
    const scale = intro
      ? Math.min(w / 10.25, h / 7.96)
      : lateral
        ? Math.min((w - 46) / 8.15, (h - 42) / 7.46)
        : Math.min(w / 8.35, (h - 49) / 8.51);
    const ox = w / 2 + (lateral ? 19 : 0),
      oy = intro ? h * 0.528 : lateral ? (h - 42) * 0.55 : oyForLabels();
    function project([x, y, z]) {
      const depth = z * ca + x * sa,
        zz = depth * ct + y * st,
        k = scale / (1 - zz / 23);
      return { x: ox + (x * ca - z * sa) * k, y: oy - (y * ct - depth * st) * k, z: zz };
    }
    if (!labelsOnly) gl.draw({ ca, sa, ct, st, scale, ox, oy, project });
    if (!intro) {
      node.classList.toggle('lateral', lateral);
      scaleBox.hidden = !lateral;
      if (!lateral) pointSons(project);
    }
    const focus = lateral
      ? markBirth(project)
      : project(mesh.model.points.find((x) => x.name === (intro ? 'jesus' : 'jacob')).p);
    beam.style.left = focus.x + 'px';
    beam.style.top = focus.y + 'px';
    if (lateral) return;
    const boxes = [];
    for (const [b, p, i] of controls) {
      const v = project(p);
      const sign = intro ? [-1, 1, -1, 1, -1, 1][i] : v.x >= ox ? 1 : -1;
      const tw = b.offsetWidth,
        th = b.offsetHeight;
      const near = intro ? 15 : 7;
      let x = clamp(v.x + (sign === 1 ? near : -tw - near), 3, w - tw - 3),
        y = clamp(v.y - th / 2, 2, h - th - 2);
      for (
        let tries = 0;
        tries < 5 && boxes.some((r) => r.x < x + tw && x < r.x + r.w && r.y < y + th && y < r.y + r.h);
        tries++
      )
        y = clamp(y + (v.y > oy ? 1 : -1) * (th + 2), 1, h - th - 1);
      b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      b.style.zIndex = Math.round(12 + v.z);
      if (!intro) b.setAttribute('aria-pressed', String(i === position.group));
      boxes.push({ x, y, w: tw, h: th });
    }
  }
  function size() {
    if (stopped || !node.clientWidth || !node.clientHeight) return;
    if (gl && w === node.clientWidth && h === node.clientHeight) return;
    if (gl) {
      gl.destroy();
      node.querySelector('canvas')?.remove();
    }
    w = node.clientWidth;
    h = node.clientHeight;
    gl = renderer(node, mesh, w, h, dark, 1);
    paint();
  }
  function fly(a, t) {
    cancelAnimationFrame(frame);
    const old = yaw,
      start = performance.now(),
      delta = Math.atan2(Math.sin(a - yaw), Math.cos(a - yaw)),
      pitch = tilt;
    position.yaw = a;
    position.tilt = t;
    function step(now) {
      if (stopped) return;
      const k = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : clamp((now - start) / 650, 0, 1);
      const u = k * k * (3 - 2 * k);
      yaw = old + delta * u;
      tilt = pitch + (t - pitch) * u;
      paint();
      if (k < 1) frame = requestAnimationFrame(step);
    }
    step(start);
  }
  const observe = new ResizeObserver(size);
  observe.observe(node);
  size();
  document.fonts.ready.then(() => {
    if (!stopped && gl) paint(true);
  });
  node.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button') || e.button !== 0) return;
    cancelAnimationFrame(frame);
    drag = [e.clientX, e.clientY, yaw, tilt];
    node.setPointerCapture(e.pointerId);
  });
  node.addEventListener('pointermove', (e) => {
    if (!drag || !node.hasPointerCapture(e.pointerId)) return;
    yaw = position.yaw = drag[2] + (e.clientX - drag[0]) * 0.009;
    tilt = position.tilt = clamp(
      drag[3] + (e.clientY - drag[1]) * 0.006,
      intro ? -0.2 : position.lateral ? -0.16 : 0.87,
      intro ? 0.35 : position.lateral ? 0.31 : 1.56,
    );

    paint();
  });
  node.addEventListener('lostpointercapture', () => {
    drag = null;
    savePlace();
  });
  node.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.stopPropagation();
    e.preventDefault();
    const a = e.key;
    if (!intro && ['ArrowUp', 'ArrowDown'].includes(a)) {
      if (position.lateral) selectBirth(clamp(position.birth + (a === 'ArrowUp' ? 1 : -1), 0, 11));
      else updateGroup((position.group + (a === 'ArrowUp' ? 1 : 3)) % 4);
      return;
    }
    const t = position.tilt;
    fly(position.yaw + (a === 'ArrowLeft' ? -0.46 : a === 'ArrowRight' ? 0.46 : 0), t);
    savePlace();
  });
  return {
    fly,
    destroy() {
      stopped = true;
      observe.disconnect();
      cancelAnimationFrame(frame);
      gl?.destroy();
    },
  };
}
