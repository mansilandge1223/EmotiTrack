/* panel.js — right-hand detail panel for the selected node: properties, type-specific fields,
 * editable relationships + backlinks, notes, attachments and node actions. */
(function () {
  'use strict';
  const PP = window.PP;
  const S = PP.store;
  const P = (PP.panel = {});
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const MAX_ATTACH = 600 * 1024;
  // imported JSON is untrusted: never render javascript: or other active URL schemes
  const safeUrl = (u) => (/^(https?:|mailto:|file:|data:)/i.test(String(u || '').trim()) ? String(u).trim() : '#');

  function fieldHTML(n, f) {
    const v = n.props[f.key];
    const bind = `data-bind-id="${n.id}" data-bind="props.${f.key}"`;
    const lbl = `<span class="f-label">${esc(f.label)}</span>`;
    if (f.kind === 'select') {
      return `<label class="field">${lbl}<select data-set="${n.id}" data-field="props.${f.key}"><option value="">—</option>${f.options.map((o) => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
    }
    if (f.kind === 'textarea' || f.kind === 'code') {
      return `<label class="field">${lbl}<textarea ${bind} rows="${f.rows || 3}" class="${f.kind === 'code' || f.mono ? 'mono' : ''}" spellcheck="${f.kind !== 'code'}">${esc(v || '')}</textarea></label>`;
    }
    if (f.kind === 'links') return linkField(n, f);
    return `<label class="field">${lbl}<input ${bind} type="${f.kind === 'number' ? 'number' : 'text'}" value="${esc(v == null ? '' : v)}"></label>`;
  }
  function linkField(n, f) {
    const ids = (n.props[f.key] || []).filter((id) => S.get(id));
    const cands = S.all().filter((x) => f.targets.includes(x.type) && x.id !== n.id && !ids.includes(x.id));
    return `<div class="field link-field"><span class="f-label">${esc(f.label)}</span>
      <div class="chips">${ids.map((id) => { const t = S.get(id); return `<span class="chip link removable"><button class="link-btn" data-select="${id}">${esc(S.label(t))}</button><button class="x" data-unlink="${n.id}" data-field="${f.key}" data-target="${id}" title="Remove link">×</button></span>`; }).join('')}
      <select class="sm add-link" data-link="${n.id}" data-field="${f.key}"><option value="">+ link ${esc(f.targets.map((t) => PP.TYPES[t].label).join(' / '))}…</option>
        ${cands.map((c) => `<option value="${c.id}">${esc(S.label(c))}</option>`).join('')}</select></div></div>`;
  }

  P.render = function () {
    const host = document.getElementById('panel-body');
    const id = PP.app.selected;
    const n = id && S.get(id);
    if (!n) {
      host.innerHTML = `<div class="panel-empty"><div class="big-icon">◎</div><h3>Nothing selected</h3>
        <p>Click any node on the mind map, a row in a table, or a card to see and edit its details here.</p>
        <p class="muted small">Tip: double-click a node to rename it, <kbd>Tab</kbd> adds a child.</p></div>`;
      return;
    }
    const def = S.typeDef(n);
    const path = S.path(n.id);
    const isRoot = n === S.root;
    const back = S.backLinks(n.id);
    const childType = S.defaultChildType(n);
    const fields = def.fields || [];
    const plain = fields.filter((f) => f.kind !== 'links');
    const linkF = fields.filter((f) => f.kind === 'links');
    const prog = S.progress(n);
    host.innerHTML = `
      <nav class="crumbs">${path.map((p, i) => `<button class="crumb" data-select="${p.id}">${esc(i === 0 ? '◎' : p.title)}</button>`).join('<span class="sep">›</span>')}</nav>
      <div class="p-type"><span class="type-icon">${esc(def.icon)}</span>${esc(def.label)}${n.children.length ? ` · ${n.children.length} child${n.children.length === 1 ? '' : 'ren'}` : ''}${prog.count > 1 || n.children.length ? ` · ${prog.pct}% done` : ''}</div>
      <textarea id="p-title" class="p-title ${S.isPlaceholder(n) ? 'ph' : ''}" rows="1" data-bind-id="${n.id}" data-bind="title" placeholder="Title">${esc(n.title)}</textarea>
      ${n.type === 'story' ? `<p class="story-preview">${PP.views.cellHTML(n, 'story')}</p>` : ''}
      <div class="p-quick">
        ${def.tracked ? `<label>Status${PP.views.statusSelect(n)}</label>` : ''}
        ${def.priority ? `<label>Priority<select class="sm inline prio-${n.priority}" data-set="${n.id}" data-field="priority">${PP.PRIORITIES.map((p) => `<option ${p === n.priority ? 'selected' : ''}>${p}</option>`).join('')}</select></label>` : ''}
        ${n.type === 'group' ? `<label>Holds<select class="sm" data-set="${n.id}" data-field="props.childType">${Object.keys(PP.TYPES).filter((t) => !['project', 'section'].includes(t)).map((t) => `<option value="${t}" ${t === childType ? 'selected' : ''}>${PP.TYPES[t].label}</option>`).join('')}</select></label>` : ''}
      </div>
      <div class="p-section"><h4>Description</h4><textarea data-bind-id="${n.id}" data-bind="description" rows="3" placeholder="Describe this ${esc(def.label.toLowerCase())}…">${esc(n.description || '')}</textarea></div>
      ${plain.length ? `<div class="p-section"><h4>Properties</h4>${plain.map((f) => fieldHTML(n, f)).join('')}
        ${n.type === 'diagram' ? `<button class="btn sm" data-go-node="${n.id}">Open diagram editor ↗</button>` : ''}</div>` : ''}
      <div class="p-section"><h4>Relationships</h4>
        ${linkF.map((f) => linkField(n, f)).join('') || ''}
        <div class="field"><span class="f-label">Referenced by (${back.length})</span>
          <div class="chips">${back.map((b) => `<button class="chip link" data-select="${b.node.id}" title="via “${esc(b.field.label)}”">${esc(PP.TYPES[b.node.type].icon)} ${esc(S.label(b.node))}</button>`).join('') || '<span class="muted small">No other item links here yet.</span>'}</div></div>
        ${!linkF.length && !back.length ? '<p class="muted small">This item type has no relationship fields. Requirements, stories, modules, use cases, entities, screens and tests can be linked.</p>' : ''}
      </div>
      ${n.children.length ? `<div class="p-section"><h4>Children</h4><ul class="child-list">${n.children.map((c) => `<li><button class="link-btn" data-select="${c.id}">${esc(PP.TYPES[c.type].icon)} ${esc(S.label(c))}</button>${c.status ? `<span class="dot status-${c.status.replace(/\s/g, '')}" title="${c.status}"></span>` : ''}</li>`).join('')}</ul></div>` : ''}
      <div class="p-section"><h4>Notes</h4><textarea data-bind-id="${n.id}" data-bind="notes" rows="4" placeholder="Private notes, meeting points, guide feedback…">${esc(n.notes || '')}</textarea></div>
      <div class="p-section"><h4>Attachments</h4>
        <ul class="attach">${(n.attachments || []).map((a, i) => { const url = safeUrl(a.url); return `<li>${url.startsWith('data:image/') ? `<img src="${esc(url)}" alt="${esc(a.name)}">` : ''}<a href="${esc(url)}" target="_blank" rel="noopener" ${url.startsWith('data:') ? `download="${esc(a.name)}"` : ''}>${esc(a.name)}</a><button class="x" data-unattach="${i}" title="Remove">×</button></li>`; }).join('') || '<li class="muted small">No attachments. Add screenshots, links to demo videos, documents…</li>'}</ul>
        <div class="btn-row"><button class="btn sm" data-action="attach-link">+ Link</button><button class="btn sm" data-action="attach-file">+ Image / file (≤600 KB)</button></div></div>
      <div class="p-section p-actions">
        <div class="add-row"><select class="sm" id="p-child-type">${Object.keys(PP.TYPES).filter((t) => !['project', 'section'].includes(t)).map((t) => `<option value="${t}" ${t === childType ? 'selected' : ''}>${PP.TYPES[t].label}</option>`).join('')}</select>
          <button class="btn sm accent" data-action="add-child">+ Add child</button></div>
        <div class="btn-row">
          ${isRoot ? '' : `<button class="btn sm" data-action="duplicate">⧉ Duplicate</button><button class="btn sm" data-action="move-up">↑</button><button class="btn sm" data-action="move-down">↓</button>`}
          <button class="btn sm" data-action="reveal">◎ Show on map</button>
          ${isRoot ? '' : `<button class="btn sm danger" data-action="delete">🗑 Delete</button>`}
        </div>
        <p class="muted tiny">Updated ${n.updatedAt ? new Date(n.updatedAt).toLocaleString() : '—'} · id ${esc(n.id)}</p>
      </div>`;
    autosize(host.querySelector('#p-title'));
  };
  function autosize(ta) {
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = ta.scrollHeight + 'px';
  }
  P.autosize = autosize;

  /* actions that need the panel's selected node */
  P.handleAction = function (action, btn) {
    const id = PP.app.selected;
    const n = S.get(id);
    if (!n) return false;
    switch (action) {
      case 'add-child': {
        const type = document.getElementById('p-child-type').value;
        const c = S.addChild(id, type);
        PP.app.select(c.id, { reveal: true }); PP.app.focusTitle();
        return true;
      }
      case 'duplicate': { const c = S.duplicate(id); if (c) PP.app.select(c.id); return true; }
      case 'move-up': S.move(id, -1); return true;
      case 'move-down': S.move(id, 1); return true;
      case 'reveal': PP.app.go('mindmap'); setTimeout(() => PP.mindmap.reveal(id), 30); return true;
      case 'delete': PP.app.deleteNode(id); return true;
      case 'attach-link': {
        const url = prompt('Link URL (https://… — demo video, repo, document):');
        if (!url) return true;
        if (!/^(https?:|mailto:|file:)/i.test(url.trim())) { PP.app.toast('Use an http(s) URL', 'error'); return true; }
        const name = prompt('Display name:', url) || url;
        S.mutate(() => { n.attachments = (n.attachments || []).concat({ name, url: url.trim() }); S.touch(n); });
        return true;
      }
      case 'attach-file': {
        const inp = document.createElement('input');
        inp.type = 'file';
        inp.onchange = () => {
          const file = inp.files[0];
          if (!file) return;
          if (file.size > MAX_ATTACH) { PP.app.toast('File too large for browser storage (max 600 KB). Add a link instead.', 'error'); return; }
          const r = new FileReader();
          r.onload = () => S.mutate(() => { n.attachments = (n.attachments || []).concat({ name: file.name, url: r.result }); S.touch(n); });
          r.readAsDataURL(file);
        };
        inp.click();
        return true;
      }
      default: return false;
    }
  };
  P.unattach = function (i) {
    const n = S.get(PP.app.selected);
    if (!n || !confirm('Remove attachment “' + n.attachments[i].name + '”?')) return;
    S.mutate(() => { n.attachments.splice(i, 1); S.touch(n); });
  };
})();
