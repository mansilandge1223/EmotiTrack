/* store.js — single source of truth: the project tree, persistence (localStorage),
 * workspaces (your project vs. demo), undo/redo history and derived statistics. */
(function () {
  'use strict';
  const PP = window.PP;
  const KEY_WS = (ws) => 'ppdoc:v1:ws:' + ws;
  const KEY_SETTINGS = 'ppdoc:v1:settings';
  const HISTORY_LIMIT = 80;

  const S = (PP.store = {
    root: null,
    index: new Map(), // id -> { node, parent }
    undoStack: [],
    redoStack: [],
    settings: { workspace: 'project', theme: 'dark', sidebarCollapsed: false, showAllLinks: false, panelOpen: true },
    listeners: [],
    saveState: 'saved',
    lastSaved: null,
    _lastCoalesce: null,
    _saveTimer: null,
  });

  /* ---------- events ---------- */
  S.on = (fn) => S.listeners.push(fn);
  S.emit = (what) => S.listeners.forEach((fn) => fn(what));

  /* ---------- index & traversal ---------- */
  S.reindex = function () {
    S.index.clear();
    (function rec(node, parent) {
      S.index.set(node.id, { node, parent });
      if (!node.props) node.props = {};
      if (!node.children) node.children = [];
      if (!node.attachments) node.attachments = [];
      node.children.forEach((c) => rec(c, node));
    })(S.root, null);
  };
  S.get = (id) => (S.index.get(id) || {}).node || null;
  S.parentOf = (id) => (S.index.get(id) || {}).parent || null;
  S.path = function (id) {
    const out = [];
    let n = S.get(id);
    while (n) { out.unshift(n); n = S.parentOf(n.id); }
    return out;
  };
  S.walk = function (fn, node = S.root, depth = 0) {
    fn(node, depth);
    node.children.forEach((c) => S.walk(fn, c, depth + 1));
  };
  S.all = function (type) {
    const out = [];
    S.walk((n) => { if (!type || n.type === type) out.push(n); });
    return out;
  };
  S.sectionOf = function (id) {
    const p = S.path(id);
    return p.length > 1 ? p[1] : null;
  };
  S.sectionByKey = (k) => S.root.children.find((c) => c.props && c.props.key === k) || null;
  S.findGroup = (sectionKey, title) => {
    const s = S.sectionByKey(sectionKey);
    return s ? s.children.find((c) => c.title === title) || null : null;
  };
  S.isPlaceholder = (n) => /^\s*\[.*\]\s*$/.test(n.title || '');
  S.typeDef = (n) => PP.TYPES[n.type] || PP.TYPES.topic;
  S.label = function (n) {
    if (!n) return '(missing)';
    const p = n.props || {};
    const id = p.storyId || p.reqId || p.ucId || p.tcId || p.challengeId || p.defectId || p.scenarioId || p.epicId || p.featureId;
    return (id ? id + ' · ' : '') + n.title;
  };

  /* ---------- relationships ---------- */
  S.linkFields = function (n) {
    return (S.typeDef(n).fields || []).filter((f) => f.kind === 'links')
      .map((f) => ({ field: f, ids: (n.props[f.key] || []).filter((id) => S.get(id)) }));
  };
  S.outLinks = function (n) {
    const out = [];
    S.linkFields(n).forEach(({ field, ids }) => ids.forEach((id) => out.push({ node: S.get(id), field })));
    return out;
  };
  S.backLinks = function (id) {
    const out = [];
    S.walk((n) => {
      S.linkFields(n).forEach(({ field, ids }) => { if (ids.includes(id)) out.push({ node: n, field }); });
    });
    return out;
  };
  S.allLinks = function () {
    const out = [];
    S.walk((n) => S.linkFields(n).forEach(({ field, ids }) => ids.forEach((to) => out.push({ from: n.id, to, label: field.label }))));
    return out;
  };

  /* ---------- statistics ---------- */
  const WEIGHT = { Completed: 1, 'In Progress': 0.5, 'Not Started': 0 };
  S.progress = function (node) {
    let total = 0, done = 0, count = 0;
    S.walk((n) => {
      if (S.typeDef(n).tracked) { count++; total += 1; done += WEIGHT[n.status] || 0; }
    }, node);
    return { count, pct: total ? Math.round((done / total) * 100) : 0 };
  };
  S.countBy = function (type) {
    const nodes = S.all(type).filter((n) => !S.isPlaceholder(n));
    const c = { total: nodes.length, 'Not Started': 0, 'In Progress': 0, Completed: 0 };
    nodes.forEach((n) => { c[n.status || 'Not Started'] = (c[n.status || 'Not Started'] || 0) + 1; });
    return c;
  };
  S.testStats = function () {
    const t = S.all('testcase').filter((n) => !S.isPlaceholder(n));
    const r = { total: t.length, Pass: 0, Fail: 0, Blocked: 0, 'Not Run': 0 };
    t.forEach((n) => { r[n.props.result || 'Not Run']++; });
    r.executed = r.Pass + r.Fail + r.Blocked;
    return r;
  };
  S.placeholderCount = () => S.all().filter((n) => S.isPlaceholder(n) || /^\s*\[.*\]\s*$/.test(n.props.content || '')).length;

  /* ---------- history ---------- */
  function snapshot() { return JSON.stringify(S.root); }
  /* Run a mutation. `coalesce` groups rapid edits to the same field into one undo step. */
  S.mutate = function (fn, coalesce) {
    const now = Date.now();
    const same = coalesce && S._lastCoalesce && S._lastCoalesce.key === coalesce && now - S._lastCoalesce.t < 1500;
    if (!same) {
      S.undoStack.push(snapshot());
      if (S.undoStack.length > HISTORY_LIMIT) S.undoStack.shift();
      S.redoStack = [];
    }
    S._lastCoalesce = coalesce ? { key: coalesce, t: now } : null;
    fn();
    S.reindex();
    S.scheduleSave();
    S.emit(coalesce ? 'edit' : 'structure');
  };
  S.touch = (n) => { n.updatedAt = Date.now(); };
  S.undo = function () {
    if (!S.undoStack.length) return false;
    S.redoStack.push(snapshot());
    S.root = JSON.parse(S.undoStack.pop());
    S._lastCoalesce = null;
    S.reindex(); S.scheduleSave(); S.emit('structure');
    return true;
  };
  S.redo = function () {
    if (!S.redoStack.length) return false;
    S.undoStack.push(snapshot());
    S.root = JSON.parse(S.redoStack.pop());
    S._lastCoalesce = null;
    S.reindex(); S.scheduleSave(); S.emit('structure');
    return true;
  };

  /* ---------- tree operations ---------- */
  S.defaultChildType = function (parent) {
    return (parent.props && parent.props.childType) || S.typeDef(parent).child || 'topic';
  };
  S.addChild = function (parentId, type, title, props) {
    const parent = S.get(parentId);
    if (!parent) return null;
    type = type || S.defaultChildType(parent);
    const def = PP.TYPES[type];
    const node = PP.makeNode(type, title || '[New ' + def.label + ']', props || {});
    if (type === 'testcase' && !node.props.result) node.props.result = 'Not Run';
    if (type === 'requirement' && !node.props.category) {
      const m = /^(Functional|Non-Functional|Hardware|Software)/.exec(parent.title);
      if (m) node.props.category = m[1];
    }
    if (type === 'diagram' && !node.props.source) { node.props.kind = 'Flowchart'; node.props.source = PP.DIAGRAM_TEMPLATES.Flowchart; }
    S.mutate(() => { parent.children.push(node); parent.collapsed = false; S.touch(parent); });
    return node;
  };
  S.update = function (id, changes, coalesceKey) {
    const n = S.get(id);
    if (!n) return;
    S.mutate(() => {
      Object.keys(changes).forEach((k) => {
        if (k.startsWith('props.')) n.props[k.slice(6)] = changes[k];
        else n[k] = changes[k];
      });
      S.touch(n);
    }, coalesceKey);
  };
  S.remove = function (id) {
    const parent = S.parentOf(id);
    if (!parent) return false; // root cannot be deleted
    const gone = new Set();
    S.walk((n) => gone.add(n.id), S.get(id));
    S.mutate(() => {
      parent.children = parent.children.filter((c) => c.id !== id);
      // drop dangling references to anything deleted
      S.walk((n) => {
        S.linkFields(n).forEach(({ field }) => {
          if (Array.isArray(n.props[field.key])) n.props[field.key] = n.props[field.key].filter((x) => !gone.has(x));
        });
      });
    });
    return true;
  };
  S.duplicate = function (id) {
    const parent = S.parentOf(id);
    const src = S.get(id);
    if (!parent || !src) return null;
    const map = {};
    const clone = JSON.parse(JSON.stringify(src));
    (function reid(n) { const old = n.id; n.id = PP.uid(); map[old] = n.id; n.children.forEach(reid); })(clone);
    (function relink(n) {
      Object.keys(n.props).forEach((k) => { if (Array.isArray(n.props[k])) n.props[k] = n.props[k].map((x) => map[x] || x); });
      n.children.forEach(relink);
    })(clone);
    clone.title = src.title + ' (copy)';
    clone.off = null;
    S.mutate(() => { parent.children.splice(parent.children.indexOf(src) + 1, 0, clone); });
    return clone;
  };
  S.move = function (id, dir) {
    const parent = S.parentOf(id);
    if (!parent) return;
    const i = parent.children.findIndex((c) => c.id === id);
    const j = i + dir;
    if (j < 0 || j >= parent.children.length) return;
    S.mutate(() => { const a = parent.children; [a[i], a[j]] = [a[j], a[i]]; });
  };
  S.setCollapsedAll = function (collapsed, depthFrom = 1) {
    S.mutate(() => S.walk((n, d) => { if (d >= depthFrom && n.children.length) n.collapsed = collapsed; }));
  };

  /* ---------- persistence ---------- */
  S.scheduleSave = function () {
    S.saveState = 'saving';
    S.emit('save');
    clearTimeout(S._saveTimer);
    S._saveTimer = setTimeout(S.saveNow, 350);
  };
  S.saveNow = function () {
    clearTimeout(S._saveTimer);
    try {
      localStorage.setItem(KEY_WS(S.settings.workspace), JSON.stringify({ version: 1, savedAt: Date.now(), root: S.root }));
      S.saveState = 'saved';
      S.lastSaved = new Date();
    } catch (e) {
      S.saveState = 'error';
      S.saveError = e && e.name === 'QuotaExceededError' ? 'Storage full — remove large attachments' : String(e);
    }
    S.emit('save');
  };
  S.saveSettings = function () {
    try { localStorage.setItem(KEY_SETTINGS, JSON.stringify(S.settings)); } catch (e) { /* ignore */ }
  };
  S.loadWorkspace = function (ws) {
    S.settings.workspace = ws;
    S.saveSettings();
    let data = null;
    try { data = JSON.parse(localStorage.getItem(KEY_WS(ws)) || 'null'); } catch (e) { data = null; }
    S.root = data && data.root ? data.root : ws === 'demo' ? PP.demoProject() : PP.blankProject();
    S.undoStack = []; S.redoStack = [];
    S.reindex();
    if (!data) S.saveNow();
    S.emit('workspace');
  };
  S.init = function () {
    try { Object.assign(S.settings, JSON.parse(localStorage.getItem(KEY_SETTINGS) || '{}')); } catch (e) { /* ignore */ }
    S.loadWorkspace(S.settings.workspace === 'demo' ? 'demo' : 'project');
    // First run with the EmotiTrack seed available: fill "My Project" once, only if it is still the blank template.
    if (S.settings.workspace === 'project' && !S.settings.emotitrackSeeded && PP.emotitrackProject && S.isPlaceholder(S.root)) {
      try { S.loadSeed(false); S.justSeeded = true; }
      catch (e) { console.error('EmotiTrack seed failed', e); S.loadWorkspace('project'); }
    }
  };
  /* Replace the current workspace with the EmotiTrack documentation. */
  S.loadSeed = function (undoable) {
    const root = PP.emotitrackProject();
    if (undoable) S.mutate(() => { S.root = root; });
    else { S.root = root; S.reindex(); }
    PP.finishSeed();
    S.settings.emotitrackSeeded = true;
    S.saveSettings();
    S.saveNow();
    S.emit('structure');
  };
  S.resetWorkspace = function () {
    S.mutate(() => { S.root = S.settings.workspace === 'demo' ? PP.demoProject() : PP.blankProject(); });
  };
  S.exportJSON = () => JSON.stringify({ app: 'pp-project-docmap', version: 1, exportedAt: new Date().toISOString(), workspace: S.settings.workspace, root: S.root }, null, 2);
  S.importJSON = function (text) {
    const data = JSON.parse(text);
    const root = data && data.root ? data.root : data;
    if (!root || typeof root !== 'object' || !root.id || !Array.isArray(root.children)) throw new Error('Not a project file: missing root node.');
    (function check(n) {
      if (!n.id || !n.type || !PP.TYPES[n.type]) throw new Error('Invalid node: ' + (n && n.title));
      if (!Array.isArray(n.children)) n.children = [];
      n.children.forEach(check);
    })(root);
    S.mutate(() => { S.root = root; });
  };
})();
