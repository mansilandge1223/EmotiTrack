/* io.js — downloads, JSON import/export, CSV export, bulk diagram export, print-friendly report. */
(function () {
  'use strict';
  const PP = window.PP;
  const S = PP.store;
  const IO = (PP.io = {});
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const stamp = () => new Date().toISOString().slice(0, 10);
  const base = () => PP.diagrams.slug(S.root.title.replace(/[[\]]/g, '')) || 'project';

  IO.download = function (name, data, mime) {
    const blob = data instanceof Blob ? data : new Blob([data], { type: mime || 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  };

  IO.exportJSON = () => IO.download(`${base()}-docmap-${stamp()}.json`, S.exportJSON(), 'application/json');
  IO.importJSON = function () {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.json,application/json';
    inp.onchange = () => {
      const file = inp.files[0];
      if (!file) return;
      const r = new FileReader();
      r.onload = () => {
        if (!confirm(`Replace the current “${S.settings.workspace === 'demo' ? 'Demo' : 'My Project'}” workspace with “${file.name}”?\n(You can undo with Ctrl+Z.)`)) return;
        try { S.importJSON(r.result); PP.app.toast('Imported ' + file.name, 'ok'); }
        catch (e) { PP.app.toast('Import failed: ' + e.message, 'error'); }
      };
      r.readAsText(file);
    };
    inp.click();
  };

  const csvCell = (v) => { const s = String(v == null ? '' : v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  IO.exportStoriesCSV = function () {
    const V = PP.views;
    const cols = [['Story ID', (n) => n.props.storyId], ['User Role / Actor', (n) => n.props.actor], ['Story Title', (n) => n.title],
      ['User Story', (n) => V.storySentence(n)], ['Business Value', (n) => n.props.businessValue], ['Priority', (n) => n.priority],
      ['Story Points', (n) => n.props.points], ['Acceptance Criteria', (n) => n.props.acceptance], ['Preconditions', (n) => n.props.preconditions],
      ['Postconditions', (n) => n.props.postconditions], ['Epic / Feature', (n) => V.cellText(n, 'l:feature')],
      ['Related Functional Requirements', (n) => V.cellText(n, 'l:requirements')], ['Related Module', (n) => V.cellText(n, 'l:modules')],
      ['Related Use Cases', (n) => V.cellText(n, 'l:useCases')], ['Depends On', (n) => V.cellText(n, 'l:dependsOn')],
      ['Status', (n) => n.status], ['Notes', (n) => n.notes]];
    const rows = [cols.map((c) => c[0])].concat(S.all('story').map((n) => cols.map((c) => c[1](n))));
    IO.download(`${base()}-user-stories-${stamp()}.csv`, '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n'), 'text/csv');
  };

  IO.exportMindmapSVG = () => IO.download(`${base()}-mindmap.svg`, PP.mindmap.exportSVGString(), 'image/svg+xml');
  IO.exportMindmapPNG = () => PP.mindmap.exportPNG((blob) => blob ? IO.download(`${base()}-mindmap.png`, blob) : PP.app.toast('PNG export failed', 'error'));

  IO.exportAllDiagrams = async function () {
    const ok = await PP.diagrams.ready();
    if (!ok) return PP.app.toast('Diagram renderer unavailable — cannot export SVG', 'error');
    const diags = S.all('diagram');
    const tmp = document.createElement('div');
    tmp.style.cssText = 'position:fixed;left:-9999px;top:0;width:1200px';
    document.body.appendChild(tmp);
    let n = 0;
    for (const d of diags) {
      const svg = await PP.diagrams.render(tmp, d.props.source);
      if (svg) { IO.download(`${PP.diagrams.slug(d.title)}.svg`, svg, 'image/svg+xml'); n++; await new Promise((r) => setTimeout(r, 250)); }
    }
    tmp.remove();
    PP.app.toast(`Exported ${n} of ${diags.length} diagrams`, n === diags.length ? 'ok' : 'error');
  };

  /* ---------- print-friendly report ---------- */
  const para = (s) => s ? `<p>${esc(s).replace(/\n/g, '<br>')}</p>` : '';
  function recordsTable(group) {
    const type = S.defaultChildType(group);
    const cols = (PP.views.COLS[type] || PP.views.COLS.topic).filter((c) => c !== 'priority' || PP.TYPES[type].priority);
    if (!group.children.length) return '<p class="r-empty">None recorded.</p>';
    return `<table class="r-table"><thead><tr>${cols.map((c) => `<th>${esc(PP.views.colLabel(type, c))}</th>`).join('')}</tr></thead><tbody>
      ${group.children.map((n) => `<tr>${cols.map((c) => `<td>${esc(PP.views.cellText(n, c))}</td>`).join('')}</tr>`).join('')}</tbody></table>
      ${group.children.map((n) => detailBlock(n)).join('')}`;
  }
  function detailBlock(n) {
    // long-form fields that do not fit the summary table
    const longF = (PP.TYPES[n.type].fields || []).filter((f) => (f.kind === 'textarea' || f.kind === 'code') && n.props[f.key] && !['content'].includes(f.key));
    if (!longF.length && !n.description) return '';
    return `<div class="r-detail"><h5>${esc(S.label(n))}</h5>${para(n.description)}${longF.map((f) => `<div><b>${esc(f.label.replace(/\s*\(.*\)$/, '').replace(/ —.*$/, ''))}:</b>${f.kind === 'code' ? `<pre>${esc(n.props[f.key])}</pre>` : para(n.props[f.key])}</div>`).join('')}</div>`;
  }
  function itemHTML(n, level) {
    const h = 'h' + Math.min(6, level);
    if (n.type === 'group') return `<${h}>${esc(n.title)}</${h}>${para(n.description)}${recordsTable(n)}`;
    if (n.type === 'diagram') return `<${h}>${esc(n.title)}</${h}><div class="r-diagram" data-src-id="${n.id}"></div>${para(n.props.explanation)}${para(n.description)}`;
    if (n.type === 'comparison') {
      const rows = String(n.props.rows || '').split('\n').filter((l) => l.trim()).map((l) => l.split('|').map((x) => x.trim()));
      return `<${h}>${esc(n.title)}</${h}><table class="r-table"><thead><tr><th>Aspect</th><th>Existing</th><th>Proposed</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td>${esc(r[2])}</td></tr>`).join('')}</tbody></table>`;
    }
    const body = n.type === 'topic' ? para(n.props.content) : detailBlock(n);
    return `<${h}>${esc(n.title)}${n.status ? ` <span class="r-status">[${esc(n.status)}]</span>` : ''}</${h}>${n.type === 'topic' ? para(n.description) : ''}${body}${n.children.map((c) => itemHTML(c, level + 1)).join('')}`;
  }
  IO.renderReport = function (el) {
    const r = S.root, p = S.progress(r);
    const toc = r.children.map((s) => `<li>${esc(s.props.key || '')}. ${esc(s.title)} — ${S.progress(s).pct}%</li>`).join('');
    el.innerHTML = `<div class="page report-page">
      <div class="report-toolbar no-print"><button class="btn accent" data-action="print">🖶 Print / Save as PDF</button><span class="muted small">Diagrams are rendered below; use your browser’s “Save as PDF” to hand in.</span></div>
      <article class="report">
        <header class="r-cover">${S.settings.workspace === 'demo' ? '<div class="r-demo">DEMO DATA — NOT A REAL PROJECT</div>' : ''}
          <div class="r-eyebrow">Project Documentation</div><h1>${esc(r.title)}</h1>${para(r.description)}
          <table class="r-meta"><tbody>
            <tr><th>Domain</th><td>${esc(r.props.domain || '—')}</td></tr><tr><th>Team</th><td>${esc(r.props.team || '—').replace(/\n/g, ', ')}</td></tr>
            <tr><th>Guide</th><td>${esc(r.props.guide || '—')}</td></tr><tr><th>Institute</th><td>${esc(r.props.institute || '—')}</td></tr>
            <tr><th>Academic Year</th><td>${esc(r.props.year || '—')}</td></tr><tr><th>Overall completion</th><td>${p.pct}% (${p.count} tracked items)</td></tr>
            <tr><th>Generated</th><td>${new Date().toLocaleString()}</td></tr></tbody></table>
          <h3>Contents</h3><ol class="r-toc">${toc}</ol></header>
        ${r.children.map((s) => `<section class="r-section"><h2>${esc(s.props.key || '')}. ${esc(s.title)}</h2>${para(s.description)}${s.children.map((c) => itemHTML(c, 3)).join('')}</section>`).join('')}
      </article></div>`;
    // render diagrams with Mermaid's light theme so they print well on white paper
    (async () => {
      const ok = await PP.diagrams.ready();
      if (ok) window.mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'default', flowchart: { htmlLabels: false } });
      for (const d of el.querySelectorAll('.r-diagram')) {
        const n = S.get(d.dataset.srcId);
        if (n) await PP.diagrams.render(d, n.props.source);
      }
      PP.diagrams.configure();
    })();
  };
})();
