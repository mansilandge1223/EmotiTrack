/* mindmap.js — dependency-free SVG mind map: two-sided tidy tree layout, pan / zoom,
 * drag-to-reposition subtrees, collapse / expand, relationship curves and SVG/PNG export. */
(function () {
  'use strict';
  const PP = window.PP;
  const S = PP.store;
  const NS = 'http://www.w3.org/2000/svg';
  const HGAP = 46, VGAP = 10, SECTION_VGAP = 18, MAXCH = 38;

  const MM = (PP.mindmap = {
    svg: null, vp: null,
    view: { x: 0, y: 0, k: 0.8 },
    selected: null,
    matches: null, // Set of ids matching search (null = no filter)
    laid: [],      // positioned visible nodes
  });

  const ctx = document.createElement('canvas').getContext('2d');
  const FONTS = {
    0: { font: '700 17px Inter, "Segoe UI", system-ui, sans-serif', h: 50, px: 22 },
    1: { font: '600 14px Inter, "Segoe UI", system-ui, sans-serif', h: 40, px: 16 },
    2: { font: '500 12.5px Inter, "Segoe UI", system-ui, sans-serif', h: 30, px: 12 },
  };
  const fontFor = (d) => FONTS[Math.min(d, 2)];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
  const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  function displayTitle(n, depth) {
    let t = n.title || '(untitled)';
    if (depth === 1 && n.props.key) t = n.props.key + '. ' + t;
    return clip(t, depth === 0 ? 48 : MAXCH);
  }

  /* ---------- layout ---------- */
  function measure(n, depth) {
    const F = fontFor(depth);
    ctx.font = F.font;
    n._label = displayTitle(n, depth);
    n._w = Math.ceil(ctx.measureText(n._label).width) + F.px * 2 + (depth >= 1 ? 16 : 0);
    n._h = F.h;
    n._d = depth;
  }
  function subH(n) {
    if (n._sub != null) return n._sub;
    let h = n._h;
    if (!n.collapsed && n.children.length) {
      const gap = n._d === 0 ? SECTION_VGAP : VGAP;
      const sum = n.children.reduce((a, c) => a + subH(c), 0) + gap * (n.children.length - 1);
      h = Math.max(h, sum);
    }
    return (n._sub = h);
  }
  function place(n, cx, top, dir, color, ox, oy, out) {
    const off = n.off || { x: 0, y: 0 };
    ox += off.x; oy += off.y;
    const h = subH(n);
    n._cx = cx + ox; n._cy = top + h / 2 + oy; n._dir = dir; n._color = color;
    out.push(n);
    if (n.collapsed || !n.children.length) return;
    const gap = VGAP;
    const total = n.children.reduce((a, c) => a + subH(c), 0) + gap * (n.children.length - 1);
    let y = top + (h - total) / 2;
    n.children.forEach((c) => {
      place(c, cx + dir * (n._w / 2 + HGAP + c._w / 2), y, dir, color, ox, oy, out);
      y += subH(c) + gap;
    });
  }
  MM.layout = function () {
    const root = S.root;
    S.walk((n, d) => { measure(n, d); n._sub = null; });
    const out = [];
    const off = root.off || { x: 0, y: 0 };
    root._cx = off.x; root._cy = off.y; root._dir = 0; root._color = cssVar('--accent') || '#7c8cff';
    out.push(root);
    if (!root.collapsed) {
      const secs = root.children;
      const half = Math.ceil(secs.length / 2);
      [[secs.slice(0, half), 1], [secs.slice(half), -1]].forEach(([list, dir]) => {
        const total = list.reduce((a, c) => a + subH(c), 0) + SECTION_VGAP * Math.max(0, list.length - 1);
        let y = -total / 2;
        list.forEach((c) => {
          const color = PP.BRANCH_COLORS[secs.indexOf(c) % PP.BRANCH_COLORS.length];
          place(c, dir * (root._w / 2 + HGAP * 1.6 + c._w / 2), y, dir, color, off.x, off.y, out);
          y += subH(c) + SECTION_VGAP;
        });
      });
    }
    MM.laid = out;
    return out;
  };

  /* ---------- rendering ---------- */
  function edgePath(p, c) {
    const dir = c._dir;
    const x1 = p._d === 0 ? p._cx + dir * (p._w / 2 - 6) : p._cx + dir * p._w / 2;
    const y1 = p._cy;
    const x2 = c._cx - dir * c._w / 2, y2 = c._cy;
    const mx = (x1 + x2) / 2;
    return `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`;
  }
  function visibleAncestor(id, visible) {
    let n = S.get(id);
    while (n && !visible.has(n.id)) n = S.parentOf(n.id);
    return n;
  }

  MM.markup = function (opts = {}) {
    const nodes = MM.layout();
    const visible = new Set(nodes.map((n) => n.id));
    const C = {
      surface: cssVar('--node-bg') || '#1a1d26', border: cssVar('--border-strong') || '#343a4a',
      text: cssVar('--text') || '#e7e9f0', dim: cssVar('--text-dim') || '#8a90a2', accent: cssVar('--accent') || '#7c8cff',
      done: cssVar('--ok') || '#3fbf7f', prog: cssVar('--warn') || '#e0a43a', todo: cssVar('--muted-dot') || '#5b6275',
    };
    const sel = opts.export ? null : MM.selected;
    const related = new Set();
    const links = [];
    if (sel && S.get(sel)) {
      const sn = S.get(sel);
      S.outLinks(sn).forEach((l) => { related.add(l.node.id); links.push({ from: sel, to: l.node.id, label: l.field.label }); });
      S.backLinks(sel).forEach((l) => { related.add(l.node.id); links.push({ from: l.node.id, to: sel, label: l.field.label }); });
    }
    if (S.settings.showAllLinks || opts.allLinks) S.allLinks().forEach((l) => links.push(l));

    let edges = '', crosses = '', body = '';
    nodes.forEach((n) => {
      const p = S.parentOf(n.id);
      if (p && visible.has(p.id)) {
        const w = n._d === 1 ? 3.2 : n._d === 2 ? 2 : 1.4;
        edges += `<path d="${edgePath(p, n)}" fill="none" stroke="${n._color}" stroke-opacity="${n._d === 1 ? 0.85 : 0.55}" stroke-width="${w}" stroke-linecap="round"/>`;
      }
    });
    const seen = new Set();
    links.forEach((l) => {
      const a = visibleAncestor(l.from, visible), b = visibleAncestor(l.to, visible);
      if (!a || !b || a.id === b.id) return;
      const key = a.id + '>' + b.id;
      if (seen.has(key)) return;
      seen.add(key);
      const direct = a.id === l.from && b.id === l.to;
      const x1 = a._cx, y1 = a._cy + a._h / 2, x2 = b._cx, y2 = b._cy + b._h / 2;
      const bend = Math.max(60, Math.abs(x2 - x1) * 0.25);
      crosses += `<path d="M${x1},${y1} C${x1},${y1 + bend} ${x2},${y2 + bend} ${x2},${y2}" fill="none" stroke="${C.accent}" stroke-width="1.6" stroke-dasharray="${direct ? '6 5' : '2 5'}" opacity="${direct ? 0.9 : 0.5}" marker-end="url(#mm-arrow)"><title>${esc(l.label)}</title></path>`;
    });

    nodes.forEach((n) => {
      const d = n._d, F = fontFor(d);
      const x = n._cx - n._w / 2, y = n._cy - n._h / 2;
      const dimmed = MM.matches && !MM.matches.has(n.id);
      const isSel = n.id === sel, isRel = related.has(n.id);
      const ph = S.isPlaceholder(n);
      let fill = C.surface, stroke = C.border, sw = 1, txt = ph ? C.dim : C.text;
      if (d === 0) { fill = C.accent; stroke = C.accent; txt = '#fff'; }
      else if (d === 1) { fill = n._color + '26'; stroke = n._color; sw = 1.5; }
      else { stroke = n._color + '88'; }
      if (isSel) { stroke = d === 0 ? '#fff' : C.accent; sw = 2.5; }
      else if (isRel) { stroke = C.accent; sw = 2; }
      let g = `<g class="mm-node" data-id="${n.id}" opacity="${dimmed ? 0.22 : 1}" style="cursor:pointer">`;
      if (isSel && !opts.export) g += `<rect x="${x - 5}" y="${y - 5}" width="${n._w + 10}" height="${n._h + 10}" rx="${d === 0 ? 16 : 11}" fill="none" stroke="${C.accent}" stroke-opacity="0.35" stroke-width="5"/>`;
      g += `<rect x="${x}" y="${y}" width="${n._w}" height="${n._h}" rx="${d === 0 ? 13 : 8}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" ${isRel && !isSel ? 'stroke-dasharray="4 3"' : ''}/>`;
      let tx = x + F.px;
      if (d >= 1) {
        const tracked = S.typeDef(n).tracked;
        if (tracked) {
          const col = n.status === 'Completed' ? C.done : n.status === 'In Progress' ? C.prog : C.todo;
          g += `<circle cx="${x + F.px - 2}" cy="${n._cy}" r="4.5" fill="${col}"><title>${esc(n.status)}</title></circle>`;
        } else {
          g += `<text x="${x + F.px - 2}" y="${n._cy + 4}" font-size="11" text-anchor="middle" fill="${d === 1 ? n._color : C.dim}" font-family="system-ui">${esc(S.typeDef(n).icon)}</text>`;
        }
        tx += 12;
      }
      g += `<text x="${tx}" y="${n._cy + (d === 0 ? 6 : d === 1 ? 4.5 : 4.3)}" fill="${txt}" style="font:${F.font};${ph ? 'font-style:italic' : ''}">${esc(n._label)}</text>`;
      if (d === 1) {
        const pr = S.progress(n).pct;
        const bw = n._w - 16;
        g += `<rect x="${x + 8}" y="${y + n._h - 6}" width="${bw}" height="2.5" rx="1.25" fill="${n._color}" opacity="0.18"/>`;
        g += `<rect x="${x + 8}" y="${y + n._h - 6}" width="${(bw * pr) / 100}" height="2.5" rx="1.25" fill="${n._color}"><title>${pr}% complete</title></rect>`;
      }
      if (n.children.length && d > 0) {
        const bx = n._cx + n._dir * (n._w / 2 + 10);
        const label = n.collapsed ? String(n.children.length) : '−';
        g += `<g class="mm-toggle" data-toggle="${n.id}"><circle cx="${bx}" cy="${n._cy}" r="8.5" fill="${n.collapsed ? n._color : C.surface}" stroke="${n._color}" stroke-width="1.3"/>` +
             `<text x="${bx}" y="${n._cy + 3.6}" text-anchor="middle" font-size="${label.length > 1 ? 8.5 : 10.5}" font-weight="700" fill="${n.collapsed ? '#10131a' : n._color}" font-family="system-ui">${label}</text>` +
             `<title>${n.collapsed ? 'Expand' : 'Collapse'} (${n.children.length})</title></g>`;
      } else if (n.children.length && d === 0) {
        // root toggles all sections
      }
      g += '</g>';
      body += g;
    });
    const defs = `<defs><marker id="mm-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${C.accent}"/></marker></defs>`;
    return { defs, inner: `<g>${edges}</g><g>${crosses}</g><g>${body}</g>`, nodes };
  };

  MM.render = function () {
    if (!MM.svg) return;
    const m = MM.markup();
    MM.vp.innerHTML = m.defs + m.inner;
    applyView();
    const empty = document.getElementById('mm-matchinfo');
    if (empty) empty.textContent = MM.matches ? MM.matches.size + ' match' + (MM.matches.size === 1 ? '' : 'es') : '';
  };
  function applyView() {
    const v = MM.view;
    MM.vp.setAttribute('transform', `translate(${v.x},${v.y}) scale(${v.k})`);
    const z = document.getElementById('zoom-level');
    if (z) z.textContent = Math.round(v.k * 100) + '%';
  }

  /* ---------- view helpers ---------- */
  let anim = null;
  function animateTo(target, ms = 380) {
    cancelAnimationFrame(anim);
    const from = Object.assign({}, MM.view), t0 = performance.now();
    const ease = (t) => 1 - Math.pow(1 - t, 3);
    (function step(now) {
      const t = Math.min(1, (now - t0) / ms), e = ease(t);
      MM.view.x = from.x + (target.x - from.x) * e;
      MM.view.y = from.y + (target.y - from.y) * e;
      MM.view.k = from.k + (target.k - from.k) * e;
      applyView();
      if (t < 1) anim = requestAnimationFrame(step);
    })(t0);
  }
  MM.zoomBy = function (factor, cx, cy) {
    const r = MM.svg.getBoundingClientRect();
    cx = cx == null ? r.width / 2 : cx; cy = cy == null ? r.height / 2 : cy;
    const v = MM.view, k = Math.max(0.15, Math.min(3, v.k * factor));
    MM.view = { x: cx - ((cx - v.x) * k) / v.k, y: cy - ((cy - v.y) * k) / v.k, k };
    applyView();
  };
  MM.fit = function (animate = true) {
    if (!MM.svg || !MM.laid.length) return;
    const r = MM.svg.getBoundingClientRect();
    if (!r.width) return;
    const b = bounds(MM.laid);
    const TOP = 58, BOTTOM = 34; // keep clear of the floating toolbar and legend
    const availH = Math.max(100, r.height - TOP - BOTTOM);
    const k = Math.max(0.15, Math.min(1.1, Math.min(r.width / (b.w + 60), availH / (b.h + 20))));
    const t = { k, x: r.width / 2 - (b.x + b.w / 2) * k, y: TOP + availH / 2 - (b.y + b.h / 2) * k };
    animate ? animateTo(t) : ((MM.view = t), applyView());
  };
  function bounds(nodes) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    nodes.forEach((n) => {
      x0 = Math.min(x0, n._cx - n._w / 2 - 24); x1 = Math.max(x1, n._cx + n._w / 2 + 24);
      y0 = Math.min(y0, n._cy - n._h / 2); y1 = Math.max(y1, n._cy + n._h / 2 + 40);
    });
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  /* Expand ancestors so `id` is visible, then pan to it. */
  MM.reveal = function (id, animate = true) {
    let changed = false;
    S.path(id).slice(0, -1).forEach((n) => { if (n.collapsed) { n.collapsed = false; changed = true; } });
    if (changed) S.scheduleSave();
    MM.render();
    const n = S.get(id);
    if (!n || n._cx == null || !MM.svg) return;
    const r = MM.svg.getBoundingClientRect();
    const k = Math.max(MM.view.k, 0.7);
    const t = { k, x: r.width / 2 - n._cx * k, y: r.height / 2 - n._cy * k };
    animate ? animateTo(t) : ((MM.view = t), applyView());
  };

  /* ---------- interaction ---------- */
  MM.mount = function (svg) {
    MM.svg = svg;
    MM.vp = document.createElementNS(NS, 'g');
    svg.appendChild(MM.vp);
    let drag = null;

    svg.addEventListener('wheel', (e) => {
      e.preventDefault();
      const r = svg.getBoundingClientRect();
      MM.zoomBy(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });

    svg.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const tog = e.target.closest('[data-toggle]');
      const nodeEl = e.target.closest('[data-id]');
      drag = { sx: e.clientX, sy: e.clientY, moved: false, toggle: tog && tog.dataset.toggle, id: nodeEl && nodeEl.dataset.id, vx: MM.view.x, vy: MM.view.y };
      svg.setPointerCapture(e.pointerId);
    });
    svg.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      if (!drag.moved) {
        drag.moved = true;
        if (drag.id && !drag.toggle) {
          S.undoStack.push(JSON.stringify(S.root)); S.redoStack = [];
          const n = S.get(drag.id);
          drag.off0 = Object.assign({ x: 0, y: 0 }, n.off || {});
          svg.classList.add('dragging-node');
        } else svg.classList.add('panning');
      }
      if (drag.id && !drag.toggle) {
        const n = S.get(drag.id);
        n.off = { x: drag.off0.x + dx / MM.view.k, y: drag.off0.y + dy / MM.view.k };
        MM.render();
      } else {
        MM.view.x = drag.vx + dx; MM.view.y = drag.vy + dy;
        applyView();
      }
    });
    const end = () => {
      if (!drag) return;
      svg.classList.remove('panning', 'dragging-node');
      const d = drag; drag = null;
      if (d.moved) {
        if (d.id && !d.toggle) { S.scheduleSave(); S.emit('layout'); }
        return;
      }
      if (d.toggle) {
        const n = S.get(d.toggle);
        S.mutate(() => { n.collapsed = !n.collapsed; });
      } else if (d.id) {
        // pointer capture retargets native dblclick to the <svg>, so detect double clicks here
        const now = Date.now();
        const dbl = lastClick && lastClick.id === d.id && now - lastClick.t < 380;
        lastClick = { id: d.id, t: now };
        PP.app.select(d.id, { from: 'map' });
        if (dbl) PP.app.focusTitle();
      } else PP.app.select(null);
    };
    let lastClick = null;
    svg.addEventListener('pointerup', end);
    svg.addEventListener('pointercancel', end);
  };

  MM.resetPositions = function () {
    S.mutate(() => S.walk((n) => { n.off = null; }));
  };

  /* ---------- export ---------- */
  MM.exportSVGString = function () {
    const m = MM.markup({ export: true });
    const b = bounds(m.nodes);
    const bg = cssVar('--bg') || '#0f1117';
    return `<svg xmlns="${NS}" width="${Math.ceil(b.w)}" height="${Math.ceil(b.h)}" viewBox="${b.x} ${b.y} ${b.w} ${b.h}">` +
      `${m.defs}<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="${bg}"/>${m.inner}</svg>`;
  };
  MM.exportPNG = function (cb) {
    const svgText = MM.exportSVGString();
    const img = new Image();
    const scale = 2;
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.width * scale; c.height = img.height * scale;
      const g = c.getContext('2d');
      g.scale(scale, scale); g.drawImage(img, 0, 0);
      c.toBlob((blob) => cb(blob), 'image/png');
    };
    img.onerror = () => cb(null);
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgText);
  };
})();
