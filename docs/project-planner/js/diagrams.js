/* diagrams.js — Mermaid rendering (bundled in vendor/, CDN fallback, plain-source fallback),
 * generators that turn structured data into diagrams (ER, DFD) and SQL, and the diagram editor widget. */
(function () {
  'use strict';
  const PP = window.PP;
  const S = PP.store;
  const D = (PP.diagrams = { available: false, status: 'loading' });
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const q = (s) => '"' + String(s || '').replace(/"/g, '#quot;') + '"';
  let counter = 0;

  /* ---------- loading ---------- */
  let readyPromise = null;
  D.ready = function () {
    if (readyPromise) return readyPromise;
    readyPromise = new Promise((resolve) => {
      if (window.mermaid) return resolve(true);
      // vendor copy failed to load: try the CDN once
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/mermaid@10.9.1/dist/mermaid.min.js';
      s.onload = () => resolve(!!window.mermaid);
      s.onerror = () => resolve(false);
      document.head.appendChild(s);
      setTimeout(() => resolve(!!window.mermaid), 8000);
    }).then((ok) => {
      D.available = ok;
      D.status = ok ? 'ready' : 'offline';
      if (ok) D.configure();
      return ok;
    });
    return readyPromise;
  };
  D.configure = function () {
    if (!window.mermaid) return;
    const dark = S.settings.theme !== 'light';
    window.mermaid.initialize({
      startOnLoad: false, securityLevel: 'strict', theme: dark ? 'dark' : 'default',
      fontFamily: 'Inter, "Segoe UI", system-ui, sans-serif',
      themeVariables: dark ? { background: '#151821', primaryColor: '#232838', primaryBorderColor: '#7c8cff', lineColor: '#8a90a2', primaryTextColor: '#e7e9f0',
        clusterBkg: '#1a1f2d', clusterBorder: '#4a5372', edgeLabelBackground: '#151821', secondaryColor: '#1f2433', tertiaryColor: '#1a1f2d' } : {},
      flowchart: { htmlLabels: false, curve: 'basis' },
    });
  };

  /* Render mermaid `source` into `el`. Resolves with the SVG string or null. */
  D.render = async function (el, source) {
    if (!source || !source.trim()) { el.innerHTML = '<div class="diag-empty">Empty diagram — write Mermaid source or insert a template.</div>'; return null; }
    const ok = await D.ready();
    if (!ok) {
      el.innerHTML = `<div class="diag-offline"><b>Diagram renderer unavailable.</b> vendor/mermaid.min.js is missing and the CDN is unreachable. Your source is safe and shown below.</div><pre class="diag-src">${esc(source)}</pre>`;
      return null;
    }
    const id = 'mmd-' + ++counter;
    try {
      const { svg } = await window.mermaid.render(id, source);
      el.innerHTML = svg;
      return svg;
    } catch (err) {
      ['d' + id, id].forEach((x) => { const junk = document.getElementById(x); if (junk) junk.remove(); });
      el.innerHTML = `<div class="diag-error"><b>Syntax error</b><pre>${esc((err && err.message) || err)}</pre></div>`;
      return null;
    }
  };

  /* ---------- generators ---------- */
  const ident = (s, fallback) => (String(s || '').replace(/\[|\]/g, '').trim().replace(/[^A-Za-z0-9_]+/g, '_').replace(/^_+|_+$/g, '') || fallback).toUpperCase();
  D.parseAttributes = function (text) {
    return String(text || '').split('\n').map((l) => l.trim()).filter(Boolean).map((line) => {
      const parts = line.split(/\s+/);
      const name = parts[0];
      const type = parts[1] && !/^(PK|FK|UNIQUE|NOT)/i.test(parts[1]) ? parts[1] : 'VARCHAR(255)';
      const rest = line.slice(line.indexOf(parts[0]) + parts[0].length);
      const fk = /FK>([\w]+)\.([\w]+)/i.exec(rest);
      return { name, type, pk: /\bPK\b/i.test(rest), fk: fk ? { table: fk[1], col: fk[2] } : (/\bFK\b/i.test(rest) ? {} : null),
               unique: /\bUNIQUE\b/i.test(rest), notNull: /\bNOT\s+NULL\b/i.test(rest) || /\bPK\b/i.test(rest) };
    });
  };
  const entityName = (e) => ident(e.props.tableName || e.title, 'ENTITY');

  D.generateER = function () {
    const ents = S.all('entity');
    if (!ents.length) return 'erDiagram\n  %% add entities in Database Design → Entities';
    const card = { '1:1': '||--||', '1:N': '||--o{', 'N:1': '}o--||', 'N:M': '}o--o{' };
    const lines = ['erDiagram'];
    const pairs = new Set();
    S.all('relation').forEach((r) => {
      const a = S.get((r.props.from || [])[0]), b = S.get((r.props.to || [])[0]);
      if (!a || !b) return;
      pairs.add(entityName(a) + '|' + entityName(b)); pairs.add(entityName(b) + '|' + entityName(a));
      lines.push(`  ${entityName(a)} ${card[r.props.cardinality] || '||--o{'} ${entityName(b)} : ${q(r.props.label || 'relates')}`);
    });
    const byTable = {};
    ents.forEach((e) => { byTable[(e.props.tableName || '').toLowerCase()] = e; });
    ents.forEach((e) => {
      D.parseAttributes(e.props.attributes).forEach((a) => {
        if (a.fk && a.fk.table) {
          const target = byTable[a.fk.table.toLowerCase()];
          if (target && !pairs.has(entityName(target) + '|' + entityName(e))) {
            pairs.add(entityName(target) + '|' + entityName(e));
            lines.push(`  ${entityName(target)} ||--o{ ${entityName(e)} : ${q('FK ' + a.name)}`);
          }
        }
      });
    });
    ents.forEach((e) => {
      lines.push(`  ${entityName(e)} {`);
      const attrs = D.parseAttributes(e.props.attributes);
      if (!attrs.length) lines.push('    string placeholder');
      attrs.forEach((a) => {
        const keys = [a.pk && 'PK', a.fk && 'FK', a.unique && !a.pk && 'UK'].filter(Boolean).join(',');
        lines.push(`    ${a.type.replace(/[^A-Za-z0-9_]/g, '_').replace(/_+$/, '')} ${a.name.replace(/[^A-Za-z0-9_]/g, '_')}${keys ? ' ' + keys : ''}`);
      });
      lines.push('  }');
    });
    return lines.join('\n');
  };

  D.generateDFD = function (level) {
    const L = String(level);
    const all = S.all('dfd');
    const inLevel = (n) => (n.props.level || '0 and 1').split(' and ').includes(L);
    const els = all.filter((n) => n.props.kind !== 'Data Flow' && inLevel(n));
    const flows = all.filter((n) => n.props.kind === 'Data Flow' && inLevel(n));
    const ids = new Map(els.map((n, i) => [n.id, (n.props.kind === 'Process' ? 'P' : n.props.kind === 'Data Store' ? 'D' : 'E') + (i + 1)]));
    const lines = [L === '0' ? 'flowchart LR' : 'flowchart TB'];
    let pn = 0, dn = 0;
    els.forEach((n) => {
      const id = ids.get(n.id);
      if (n.props.kind === 'Process') lines.push(`  ${id}((${q((L === '0' ? '0' : ++pn + '.0') + ' ' + n.title)}))`);
      else if (n.props.kind === 'Data Store') lines.push(`  ${id}[(${q('D' + ++dn + ' ' + n.title)})]`);
      else lines.push(`  ${id}[${q(n.title)}]`);
    });
    flows.forEach((f) => {
      const a = ids.get((f.props.from || [])[0]), b = ids.get((f.props.to || [])[0]);
      if (a && b) lines.push(`  ${a} -->|${q(f.title)}| ${b}`);
    });
    if (lines.length === 1) lines.push('  %% add DFD components (level ' + L + ') in Data Flow Diagram → DFD Components');
    return lines.join('\n');
  };

  D.generateSQL = function () {
    const ents = S.all('entity');
    const out = ['-- Generated from Database Design → Entities', ''];
    ents.forEach((e) => {
      const t = (e.props.tableName || ident(e.title, 'table')).toLowerCase();
      const attrs = D.parseAttributes(e.props.attributes);
      const cols = attrs.map((a) => `  ${a.name} ${a.type.toUpperCase()}${a.notNull && !a.pk ? ' NOT NULL' : ''}${a.unique && !a.pk ? ' UNIQUE' : ''}`);
      const pks = attrs.filter((a) => a.pk).map((a) => a.name);
      if (pks.length) cols.push(`  PRIMARY KEY (${pks.join(', ')})`);
      attrs.filter((a) => a.fk && a.fk.table).forEach((a) => cols.push(`  FOREIGN KEY (${a.name}) REFERENCES ${a.fk.table}(${a.fk.col})`));
      String(e.props.constraints || '').split('\n').map((s) => s.trim()).filter((s) => /^(CHECK|CONSTRAINT|UNIQUE)/i.test(s)).forEach((s) => cols.push('  ' + s));
      out.push(`CREATE TABLE ${t} (\n${cols.join(',\n') || '  -- no attributes yet'}\n);`);
      String(e.props.indexes || '').split('\n').map((s) => s.trim()).filter(Boolean).forEach((ix) => {
        const m = /^(\w+)\s*\(([^)]+)\)/.exec(ix);
        if (m) out.push(`CREATE INDEX ${m[1]} ON ${t} (${m[2]});`);
        else out.push(`-- index: ${ix}`);
      });
      out.push('');
    });
    return out.join('\n');
  };

  /* ---------- diagram editor widget ---------- */
  D.editor = function (host, node, opts = {}) {
    const kinds = PP.TYPES.diagram.fields.find((f) => f.key === 'kind').options;
    const gen = node.props.generated;
    host.innerHTML = `
      <div class="diag-card" data-diagram="${node.id}">
        <div class="diag-head">
          <button class="link-btn diag-title" data-select="${node.id}" title="Show details">${esc(node.title)}</button>
          <span class="chip status-${(node.status || '').replace(/\s/g, '')}">${esc(node.status || '')}</span>
          <div class="spacer"></div>
          <select class="sm diag-kind" title="Diagram kind">${kinds.map((k) => `<option ${k === node.props.kind ? 'selected' : ''}>${k}</option>`).join('')}</select>
          <button class="btn sm diag-tpl" title="Replace source with a starter template for this kind">Template</button>
          ${gen ? `<button class="btn sm accent diag-gen" title="Build diagram from the structured data you entered">⟳ Generate from data</button>` : ''}
          <button class="btn sm diag-toggle-src" title="Show / hide source">{ } Source</button>
          <button class="btn sm diag-export" title="Download rendered SVG">⬇ SVG</button>
        </div>
        <div class="diag-body ${opts.collapsedSource ? 'src-hidden' : ''}">
          <textarea class="diag-code" spellcheck="false">${esc(node.props.source || '')}</textarea>
          <div class="diag-preview"><div class="diag-loading">Rendering…</div></div>
        </div>
        ${node.props.explanation != null ? `<details class="diag-explain"><summary>Component explanations</summary><div class="md">${esc(node.props.explanation).replace(/\n/g, '<br>')}</div></details>` : ''}
      </div>`;
    const card = host.firstElementChild;
    const ta = card.querySelector('.diag-code');
    const pv = card.querySelector('.diag-preview');
    let lastSvg = null, timer = null;
    const draw = async () => { lastSvg = await D.render(pv, ta.value); };
    draw();
    ta.addEventListener('input', () => {
      S.update(node.id, { 'props.source': ta.value }, 'src:' + node.id);
      clearTimeout(timer); timer = setTimeout(draw, 550);
    });
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') { e.preventDefault(); const p = ta.selectionStart; ta.setRangeText('  ', p, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input')); }
    });
    card.querySelector('.diag-kind').addEventListener('change', (e) => S.update(node.id, { 'props.kind': e.target.value }));
    card.querySelector('.diag-tpl').addEventListener('click', () => {
      const k = card.querySelector('.diag-kind').value;
      if (ta.value.trim() && !confirm('Replace the current source with the ' + k + ' template?')) return;
      ta.value = PP.DIAGRAM_TEMPLATES[k] || ''; S.update(node.id, { 'props.source': ta.value }); draw();
    });
    const g = card.querySelector('.diag-gen');
    if (g) g.addEventListener('click', () => {
      const src = gen === 'er' ? D.generateER() : D.generateDFD(gen === 'dfd0' ? 0 : 1);
      if (ta.value.trim() && ta.value !== src && !confirm('Overwrite the current source with a diagram generated from your data?')) return;
      ta.value = src; S.update(node.id, { 'props.source': src }); draw();
    });
    card.querySelector('.diag-toggle-src').addEventListener('click', () => card.querySelector('.diag-body').classList.toggle('src-hidden'));
    card.querySelector('.diag-export').addEventListener('click', async () => {
      if (!lastSvg) await draw();
      if (!lastSvg) return PP.app.toast('Nothing to export — fix the diagram first', 'error');
      PP.io.download(slug(node.title) + '.svg', lastSvg, 'image/svg+xml');
    });
    card.querySelector('[data-select]').addEventListener('click', () => PP.app.select(node.id));
    return card;
  };
  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'diagram';
  D.slug = slug;
})();
