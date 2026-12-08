/* app.js — application shell: navigation, selection, search, keyboard shortcuts,
 * delegated event handling and re-render scheduling. Loaded last. */
(function () {
  'use strict';
  const PP = window.PP;
  const S = PP.store, MM = PP.mindmap, V = PP.views;
  const $ = (s) => document.querySelector(s);
  const esc = V.esc;

  const NAV = [
    { view: 'dashboard', label: 'Project Dashboard', icon: '▦' },
    { view: 'mindmap', label: 'Mind Map', icon: '◎' },
    { view: 'overview', label: 'Project Overview', icon: 'A' },
    { view: 'stories', label: 'User Stories', icon: 'D' },
    { view: 'requirements', label: 'Requirements', icon: 'C' },
    { view: 'architecture', label: 'Architecture', icon: 'E' },
    { view: 'uml', label: 'UML Diagrams', icon: 'G' },
    { view: 'database', label: 'Database Design', icon: 'H' },
    { view: 'dfd', label: 'DFD', icon: 'I' },
    { view: 'uiux', label: 'UI/UX Design', icon: 'K' },
    { view: 'development', label: 'Development', icon: 'L' },
    { view: 'testing', label: 'Testing', icon: 'N' },
    { view: 'challenges', label: 'Challenges', icon: 'O' },
    { divider: true },
    { view: 'report', label: 'Report / Print', icon: '🖶' },
    { view: 'settings', label: 'Settings', icon: '⚙' },
  ];
  const VIEW_LABEL = Object.fromEntries(NAV.filter((n) => n.view).map((n) => [n.view, n.label]));

  const A = (PP.app = { view: 'mindmap', selected: null });

  /* ---------- toasts ---------- */
  A.toast = function (msg, tone) {
    const t = document.createElement('div');
    t.className = 'toast ' + (tone || '');
    t.textContent = msg;
    $('#toasts').appendChild(t);
    setTimeout(() => t.classList.add('out'), 2600);
    setTimeout(() => t.remove(), 3000);
  };

  /* ---------- rendering ---------- */
  function renderSidebar() {
    const html = NAV.map((n) => {
      if (n.divider) return '<div class="nav-divider"></div>';
      const secs = PP.SECTIONS.filter((s) => s.view === n.view).map((s) => S.sectionByKey(s.key)).filter(Boolean);
      let pct = '';
      if (secs.length) {
        let c = 0, t = 0;
        secs.forEach((s) => { const p = S.progress(s); c += p.count * p.pct; t += p.count; });
        pct = `<span class="nav-pct" title="completion">${t ? Math.round(c / t) : 0}%</span>`;
      }
      return `<button class="nav-item ${A.view === n.view ? 'active' : ''}" data-nav="${n.view}" title="${esc(n.label)}"><span class="nav-icon">${n.icon}</span><span class="nav-label">${esc(n.label)}</span>${pct}</button>`;
    }).join('');
    $('#nav').innerHTML = html;
    const ws = S.settings.workspace;
    $('#ws-badge').innerHTML = ws === 'demo' ? '<span class="demo-tag" title="You are viewing the separate demo dataset">DEMO DATA</span>' : '<span class="ws-tag">My Project</span>';
  }
  function renderTopbar() {
    $('#project-name').textContent = S.root.title;
    $('#project-name').classList.toggle('ph', S.isPlaceholder(S.root));
    $('#btn-undo').disabled = !S.undoStack.length;
    $('#btn-redo').disabled = !S.redoStack.length;
    renderSave();
  }
  function renderSave() {
    const el = $('#save-status');
    el.className = 'save-status ' + S.saveState;
    el.textContent = S.saveState === 'saving' ? 'Saving…' : S.saveState === 'error' ? '⚠ ' + (S.saveError || 'Save failed') : 'Saved' + (S.lastSaved ? ' ' + S.lastSaved.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '');
  }
  function renderCrumbs() {
    const n = A.selected && S.get(A.selected);
    const parts = [`<span class="crumb-view">${esc(VIEW_LABEL[A.view] || '')}</span>`];
    if (n) S.path(n.id).forEach((p, i) => parts.push(`<button class="crumb" data-select="${p.id}">${esc(i === 0 ? p.title : p.title)}</button>`));
    $('#crumbbar').innerHTML = parts.join('<span class="sep">›</span>');
  }
  function renderView() {
    const isMap = A.view === 'mindmap';
    document.body.classList.toggle('view-map', isMap);
    if (isMap) { MM.render(); return; }
    const el = $('#view');
    const top = el.scrollTop;
    (V[A.view] || V.dashboard)(el);
    el.querySelectorAll('textarea.inline-edit').forEach(PP.panel.autosize);
    el.scrollTop = top;
    markSelected();
  }
  function markSelected() {
    document.querySelectorAll('#view .is-selected').forEach((e) => e.classList.remove('is-selected'));
    if (A.selected) document.querySelectorAll(`#view [data-node="${A.selected}"]`).forEach((e) => e.classList.add('is-selected'));
  }
  A.renderAll = function () {
    renderSidebar(); renderTopbar(); renderCrumbs(); renderView(); PP.panel.render();
  };

  /* Text edits fire often: refresh whatever the user is not typing in, debounced. */
  let editTimer = null, mapRAF = null;
  function onEdit() {
    renderTopbar();
    if (A.view === 'mindmap') { cancelAnimationFrame(mapRAF); mapRAF = requestAnimationFrame(() => MM.render()); }
    clearTimeout(editTimer);
    editTimer = setTimeout(() => {
      const active = document.activeElement;
      if (A.view !== 'mindmap' && !$('#view').contains(active)) renderView();
      if (!$('#panel').contains(active)) PP.panel.render();
      renderSidebar(); renderCrumbs();
    }, 450);
  }

  /* ---------- navigation & selection ---------- */
  A.go = function (view) {
    if (!VIEW_LABEL[view]) view = 'dashboard';
    if (location.hash !== '#/' + view) location.hash = '#/' + view;
    else showView(view);
  };
  function showView(view) {
    const changed = A.view !== view;
    A.view = VIEW_LABEL[view] ? view : 'dashboard';
    $('#view').scrollTop = 0;
    renderSidebar(); renderCrumbs(); renderView();
    if (A.view === 'mindmap' && changed) setTimeout(() => (A.selected ? MM.reveal(A.selected, false) : MM.fit(false)), 0);
    document.body.classList.remove('nav-open');
  }
  A.select = function (id, opts = {}) {
    A.selected = id && S.get(id) ? id : null;
    MM.selected = A.selected;
    PP.panel.render();
    renderCrumbs();
    if (A.view === 'mindmap') { if (opts.reveal && A.selected) MM.reveal(A.selected); else MM.render(); }
    else markSelected();
    if (A.selected && window.innerWidth < 1100) document.body.classList.add('panel-open');
  };
  A.focusTitle = function () {
    document.body.classList.remove('panel-collapsed');
    S.settings.panelOpen = true;
    setTimeout(() => { const t = $('#p-title'); if (t) { t.focus(); t.select(); } }, 20);
  };
  /* Open the page that documents `id` and scroll to it. */
  A.goToNode = function (id) {
    const sec = S.sectionOf(id);
    const meta = sec && PP.SECTIONS.find((s) => s.key === sec.props.key);
    const view = meta ? meta.view : 'overview';
    A.select(id);
    if (A.view === 'mindmap') { MM.reveal(id); return; }
    if (A.view !== view) A.go(view);
    setTimeout(() => {
      const path = S.path(id).reverse();
      for (const p of path) {
        const el = document.querySelector(`#view [data-node="${p.id}"], #view [data-diagram="${p.id}"]`);
        if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1400); break; }
      }
    }, 80);
  };
  A.deleteNode = function (id) {
    const n = S.get(id);
    if (!n || n === S.root) return;
    let count = 0; S.walk(() => count++, n);
    const refs = S.backLinks(id).length;
    const msg = `Delete “${n.title}”${count > 1 ? ` and its ${count - 1} child item${count > 2 ? 's' : ''}` : ''}?` + (refs ? `\n${refs} link${refs > 1 ? 's' : ''} pointing to it will be removed.` : '') + '\n\nYou can undo with Ctrl+Z.';
    if (!confirm(msg)) return;
    const parent = S.parentOf(id);
    S.remove(id);
    A.select(parent ? parent.id : null);
    A.toast('Deleted “' + n.title + '”');
  };
  function addAndEdit(parentId, type) {
    const c = S.addChild(parentId, type);
    if (!c) return;
    A.select(c.id, { reveal: true });
    A.focusTitle();
  }

  /* ---------- search ---------- */
  function searchNodes(q) {
    q = q.trim().toLowerCase();
    if (!q) return [];
    const out = [];
    S.walk((n) => {
      const title = (n.title || '').toLowerCase();
      const hay = title + ' ' + (n.description || '') + ' ' + (n.notes || '') + ' ' + Object.values(n.props || {}).filter((v) => typeof v === 'string').join(' ');
      if (hay.toLowerCase().includes(q)) out.push({ n, score: title.startsWith(q) ? 0 : title.includes(q) ? 1 : 2 });
    });
    return out.sort((a, b) => a.score - b.score).map((x) => x.n);
  }
  function runSearch() {
    const q = $('#search').value;
    const res = searchNodes(q);
    const box = $('#search-results');
    MM.matches = q.trim() ? new Set(res.map((n) => n.id)) : null;
    if (A.view === 'mindmap') MM.render();
    if (!q.trim()) { box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = res.slice(0, 40).map((n, i) => `<button class="sr ${i === 0 ? 'active' : ''}" data-sr="${n.id}"><span class="sr-icon">${esc(PP.TYPES[n.type].icon)}</span><span class="sr-main"><b>${esc(S.label(n))}</b><small>${esc(S.path(n.id).slice(1, -1).map((p) => p.title).join(' › ') || PP.TYPES[n.type].label)}</small></span>${n.status ? `<i class="dot status-${n.status.replace(/\s/g, '')}"></i>` : ''}</button>`).join('') ||
      '<div class="sr-empty">No matches</div>';
    if (res.length > 40) box.innerHTML += `<div class="sr-empty">+${res.length - 40} more — refine your search</div>`;
  }
  function closeSearch(clear) {
    $('#search-results').hidden = true;
    if (clear) { $('#search').value = ''; MM.matches = null; if (A.view === 'mindmap') MM.render(); }
  }

  /* ---------- menus ---------- */
  function toggleMenu(id, force) {
    document.querySelectorAll('.menu').forEach((m) => { if (m.id !== id) m.hidden = true; });
    const m = document.getElementById(id);
    if (m) m.hidden = force != null ? !force : !m.hidden;
  }

  /* ---------- global actions ---------- */
  const ACTIONS = {
    'export-json': () => PP.io.exportJSON(),
    'import-json': () => PP.io.importJSON(),
    'export-stories-csv': () => PP.io.exportStoriesCSV(),
    'export-svg': () => PP.io.exportMindmapSVG(),
    'export-png': () => PP.io.exportMindmapPNG(),
    'export-diagrams': () => PP.io.exportAllDiagrams(),
    'print': () => window.print(),
    'report': () => A.go('report'),
    'ws-project': () => switchWs('project'),
    'ws-demo': () => switchWs('demo'),
    'load-emotitrack': () => {
      if (!confirm('Replace “My Project” with the EmotiTrack documentation compiled from PLAN.md, README.md and the code?\nAny edits you made in My Project will be replaced (Ctrl+Z undoes this until you reload).')) return;
      if (S.settings.workspace !== 'project') switchWs('project');
      S.loadSeed(true); A.select(null); A.toast('EmotiTrack documentation loaded', 'ok');
    },
    'reset-ws': () => {
      if (confirm(`Reset the “${S.settings.workspace === 'demo' ? 'Demo' : 'My Project'}” workspace to its starting template?\nExport JSON first if you want a backup. (Undo is available until you reload.)`)) { S.resetWorkspace(); A.select(null); A.toast('Workspace reset'); }
    },
    'copy-sql': () => navigator.clipboard.writeText(PP.diagrams.generateSQL()).then(() => A.toast('SQL copied', 'ok'), () => A.toast('Clipboard blocked by browser', 'error')),
    'download-sql': () => PP.io.download('schema.sql', PP.diagrams.generateSQL(), 'text/plain'),
    'expand-all': () => { S.setCollapsedAll(false, 0); MM.fit(); },
    'collapse-all': () => { S.setCollapsedAll(true, 1); MM.fit(); },
    'fit': () => { if (A.view !== 'mindmap') A.go('mindmap'); else MM.fit(); },
    'reset-layout': () => { MM.resetPositions(); A.toast('Manual node positions cleared'); },
    'zoom-in': () => { if (A.view !== 'mindmap') A.go('mindmap'); MM.zoomBy(1.2); },
    'zoom-out': () => { if (A.view !== 'mindmap') A.go('mindmap'); MM.zoomBy(1 / 1.2); },
    'undo': () => { if (S.undo()) A.toast('Undone'); },
    'redo': () => { if (S.redo()) A.toast('Redone'); },
    'toggle-sidebar': () => {
      if (window.innerWidth < 800) { document.body.classList.toggle('nav-open'); return; }
      S.settings.sidebarCollapsed = !S.settings.sidebarCollapsed; S.saveSettings();
      document.body.classList.toggle('sidebar-collapsed', S.settings.sidebarCollapsed);
      setTimeout(() => MM.render(), 220);
    },
    'toggle-panel': () => {
      if (window.innerWidth < 1100) { document.body.classList.toggle('panel-open'); return; }
      S.settings.panelOpen = !S.settings.panelOpen; S.saveSettings();
      document.body.classList.toggle('panel-collapsed', !S.settings.panelOpen);
    },
    'close-panel': () => { document.body.classList.remove('panel-open'); },
    'menu-export': () => toggleMenu('menu-export'),
  };
  function switchWs(ws) {
    if (ws === S.settings.workspace) return;
    S.saveNow();
    S.loadWorkspace(ws);
    A.select(null);
    A.toast(ws === 'demo' ? 'Switched to the DEMO dataset (separate from your project)' : 'Switched to My Project', 'ok');
    if (A.view === 'mindmap') setTimeout(() => MM.fit(false), 0);
  }
  function applyTheme() {
    document.documentElement.dataset.theme = S.settings.theme === 'light' ? 'light' : 'dark';
    PP.diagrams.configure();
  }

  /* ---------- delegated events ---------- */
  function wire() {
    document.addEventListener('click', (e) => {
      const t = e.target;
      if (!t.closest('.menu') && !t.closest('[data-action="menu-export"]')) toggleMenu(null, false);
      if (!t.closest('.search')) closeSearch(false);
      if (t.matches('input[type=checkbox]')) return;
      const el = t.closest('[data-nav],[data-go],[data-select],[data-add],[data-reveal],[data-action],[data-unlink],[data-unattach],[data-story-mode],[data-sr],[data-go-node]');
      if (!el) return;
      if (el.tagName === 'SELECT' || el.closest('select')) return;
      const d = el.dataset;
      if (d.nav) return A.go(d.nav);
      if (d.sr) { closeSearch(false); return A.goToNode(d.sr); }
      if (d.goNode) return A.goToNode(d.goNode);
      if (d.go) { A.go(d.go); if (d.select) A.select(d.select); return; }
      if (d.add) return addAndEdit(d.add, d.type);
      if (d.reveal) { A.select(d.reveal); A.go('mindmap'); return setTimeout(() => MM.reveal(d.reveal), 30); }
      if (d.unlink) {
        const n = S.get(d.unlink);
        return S.update(n.id, { ['props.' + d.field]: (n.props[d.field] || []).filter((x) => x !== d.target) });
      }
      if (d.unattach != null) return PP.panel.unattach(+d.unattach);
      if (d.storyMode) { V.ui.storyMode = d.storyMode; return renderView(); }
      if (d.action) {
        if (d.action !== 'menu-export') toggleMenu(null, false);
        if (ACTIONS[d.action]) return ACTIONS[d.action]();
        return PP.panel.handleAction(d.action, el);
      }
      if (d.select) return A.select(d.select);
    });
    document.addEventListener('change', (e) => {
      const t = e.target;
      if (t.dataset.set) return S.update(t.dataset.set, { [t.dataset.field]: t.value });
      if (t.dataset.link) {
        if (!t.value) return;
        const n = S.get(t.dataset.link);
        return S.update(n.id, { ['props.' + t.dataset.field]: (n.props[t.dataset.field] || []).concat(t.value) });
      }
      if (t.dataset.action === 'toggle-theme') { S.settings.theme = t.checked ? 'light' : 'dark'; S.saveSettings(); applyTheme(); return A.renderAll(); }
      if (t.dataset.action === 'toggle-links') { S.settings.showAllLinks = t.checked; S.saveSettings(); $('#btn-links').classList.toggle('on', t.checked); return; }
      if (t.dataset.filter && t.tagName === 'SELECT') return setFilter(t);
    });
    document.addEventListener('input', (e) => {
      const t = e.target;
      if (t.dataset.bind) {
        if (t.tagName === 'TEXTAREA') PP.panel.autosize(t);
        return S.update(t.dataset.bindId, { [t.dataset.bind]: t.value }, t.dataset.bindId + ':' + t.dataset.bind);
      }
      if (t.dataset.filter && t.tagName === 'INPUT') return setFilter(t);
      if (t.id === 'search') return runSearch();
    });
    document.addEventListener('focusin', (e) => { if (e.target.matches('textarea.inline-edit')) PP.panel.autosize(e.target); });

    // kanban drag & drop
    document.addEventListener('dragstart', (e) => { const c = e.target.closest && e.target.closest('[data-drag]'); if (c) { e.dataTransfer.setData('text/plain', c.dataset.drag); c.classList.add('dragging'); } });
    document.addEventListener('dragend', (e) => { const c = e.target.closest && e.target.closest('[data-drag]'); if (c) c.classList.remove('dragging'); });
    document.addEventListener('dragover', (e) => { const col = e.target.closest('[data-drop-status]'); if (col) { e.preventDefault(); col.classList.add('drop-over'); } });
    document.addEventListener('dragleave', (e) => { const col = e.target.closest('[data-drop-status]'); if (col && !col.contains(e.relatedTarget)) col.classList.remove('drop-over'); });
    document.addEventListener('drop', (e) => {
      const col = e.target.closest('[data-drop-status]');
      if (!col) return;
      e.preventDefault();
      const id = e.dataTransfer.getData('text/plain');
      if (S.get(id)) { S.update(id, { status: col.dataset.dropStatus }); A.toast(`“${S.get(id).title}” → ${col.dataset.dropStatus}`, 'ok'); }
    });

    $('#search').addEventListener('keydown', (e) => {
      const items = [...document.querySelectorAll('#search-results .sr')];
      const i = items.findIndex((x) => x.classList.contains('active'));
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!items.length) return;
        const j = (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        items.forEach((x) => x.classList.remove('active')); items[j].classList.add('active'); items[j].scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter' && items[Math.max(0, i)]) { closeSearch(false); A.goToNode(items[Math.max(0, i)].dataset.sr); $('#search').blur(); }
      else if (e.key === 'Escape') { closeSearch(true); $('#search').blur(); }
    });
    $('#search').addEventListener('focus', () => { if ($('#search').value.trim()) runSearch(); });

    document.addEventListener('keydown', (e) => {
      const tag = (e.target.tagName || '').toLowerCase();
      const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); $('#search').focus(); $('#search').select(); return; }
      if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); S.saveNow(); A.toast('Saved', 'ok'); return; }
      if (typing) { if (e.key === 'Escape') e.target.blur(); return; }
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); return ACTIONS.undo(); }
      if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); return ACTIONS.redo(); }
      if (mod) return;
      if (e.key === '/') { e.preventDefault(); $('#search').focus(); return; }
      if (e.key === 'Escape') { toggleMenu(null, false); closeSearch(true); return A.select(null); }
      if (A.view === 'mindmap') {
        if (e.key === '+' || e.key === '=') return MM.zoomBy(1.2);
        if (e.key === '-') return MM.zoomBy(1 / 1.2);
        if (e.key === '0') return MM.fit();
      }
      const n = A.selected && S.get(A.selected);
      if (!n) return;
      if (e.key === 'Tab') { e.preventDefault(); return addAndEdit(n.id); }
      if (e.key === 'Enter') { const p = S.parentOf(n.id); if (p) { e.preventDefault(); addAndEdit(p.id, n.type); } return; }
      if (e.key === 'F2') { e.preventDefault(); return A.focusTitle(); }
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); return A.deleteNode(n.id); }
      if (e.key === ' ' && n.children.length) { e.preventDefault(); S.mutate(() => { n.collapsed = !n.collapsed; }); }
    });
    window.addEventListener('hashchange', () => showView(location.hash.replace(/^#\/?/, '') || 'mindmap'));
    window.addEventListener('resize', () => { if (A.view === 'mindmap') MM.render(); });
    window.addEventListener('beforeunload', () => S.saveNow());
  }
  function setFilter(t) {
    const g = t.closest('[data-filter-group]').dataset.filterGroup;
    V.ui.filters[g] = Object.assign({}, V.ui.filters[g], { [t.dataset.filter]: t.value });
    const caret = t.selectionStart;
    renderView();
    if (t.tagName === 'INPUT') {
      const again = document.querySelector(`[data-filter-group="${g}"] [data-filter="${t.dataset.filter}"]`);
      if (again) { again.focus(); try { again.setSelectionRange(caret, caret); } catch (e) { /* ignore */ } }
    }
  }

  /* ---------- boot ---------- */
  function boot() {
    S.on((what) => {
      if (what === 'save') return renderSave();
      if (what === 'layout') return;
      if (what === 'edit') return onEdit();
      if (what === 'workspace') { MM.selected = A.selected = null; }
      if (A.selected && !S.get(A.selected)) A.selected = MM.selected = null;
      A.renderAll();
    });
    S.init();
    applyTheme();
    document.body.classList.toggle('sidebar-collapsed', !!S.settings.sidebarCollapsed);
    document.body.classList.toggle('panel-collapsed', S.settings.panelOpen === false);
    $('#btn-links').classList.toggle('on', !!S.settings.showAllLinks);
    $('#btn-links').addEventListener('click', () => {
      S.settings.showAllLinks = !S.settings.showAllLinks; S.saveSettings();
      $('#btn-links').classList.toggle('on', S.settings.showAllLinks); MM.render();
    });
    MM.mount($('#mm-svg'));
    wire();
    const initial = location.hash.replace(/^#\/?/, '') || 'mindmap';
    A.view = null;
    showView(initial);
    A.renderAll();
    if (A.view === 'mindmap') setTimeout(() => MM.fit(false), 30);
    if (S.justSeeded) A.toast('Loaded the EmotiTrack project documentation into My Project', 'ok');
    PP.diagrams.ready().then((ok) => { if (!ok) A.toast('Diagram renderer could not load — diagrams show as source text', 'error'); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
