/* views.js — centre-pane pages. Every page is rendered from the store; editing happens
 * inline (data-bind inputs) or in the detail panel. Event handling is delegated in app.js. */
(function () {
  'use strict';
  const PP = window.PP;
  const S = PP.store;
  const V = (PP.views = {});
  const UI = (V.ui = { filters: {}, storyMode: 'cards' });
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  V.esc = esc;
  const nl2br = (s) => esc(s).replace(/\n/g, '<br>');
  const statusClass = (s) => 'status-' + String(s || 'NotStarted').replace(/\s/g, '');

  /* ---------- column specs (shared with CSV / report) ---------- */
  V.COLS = {
    requirement: ['title', 'p:category', 'priority', 'l:useCases', 'status'],
    role: ['title', 'p:permissions', 'status'],
    epic: ['title', 'p:goal', 'priority', 'status'],
    feature: ['title', 'l:epic', 'priority', 'status'],
    persona: ['title', 'p:roleName', 'p:goals', 'p:frustrations'],
    journey: ['title', 'p:stage', 'l:persona', 'p:action', 'p:touchpoint'],
    story: ['title', 'story', 'l:modules', 'priority', 'status'],
    module: ['title', 'p:responsibilities', 'l:requirements', 'l:entities', 'l:dependsOn', 'priority', 'status'],
    usecase: ['title', 'p:actors', 'l:includes', 'l:extends', 'l:diagrams', 'status'],
    entity: ['title', 'p:tableName', 'keys', 'l:~modules', 'status'],
    relation: ['title', 'l:from', 'p:cardinality', 'l:to', 'p:label'],
    dfd: ['title', 'p:kind', 'p:level', 'l:from', 'l:to', 'p:explanation'],
    algorithm: ['title', 'p:purpose', 'p:complexity', 'l:modules', 'status'],
    screen: ['title', 'p:purpose', 'p:userRole', 'l:modules', 'l:stories', 'status'],
    scenario: ['title', 'l:modules', 'l:stories', 'priority', 'status'],
    testcase: ['title', 'p:testType', 'p:expected', 'p:actual', 'l:stories', 'result', 'status'],
    defect: ['title', 'p:severity', 'l:testcases', 'l:modules', 'priority', 'status'],
    challenge: ['title', 'p:problem', 'p:rootCause', 'p:implemented', 'p:outcome', 'status'],
    topic: ['title', 'p:content', 'status'],
  };
  V.colLabel = function (type, col) {
    if (col === 'title') return PP.TYPES[type] ? PP.TYPES[type].label : 'Title';
    if (col === 'story') return 'User Story';
    if (col === 'keys') return 'Keys';
    if (col === 'status') return 'Status';
    if (col === 'priority') return 'Priority';
    if (col === 'result') return 'Result';
    const key = col.slice(2).replace('~', '');
    if (col.startsWith('l:~')) return 'Used By Modules';
    const f = (PP.TYPES[type].fields || []).find((x) => x.key === key);
    return f ? f.label.replace(/\s*\(.*\)$/, '').replace(/ —.*$/, '') : key;
  };
  V.storySentence = (n) => `As a ${n.props.actor || '[user role]'}, I want ${n.props.iWant || '[functionality]'}, so that ${n.props.soThat || '[business benefit]'}.`;
  V.cellText = function (n, col) {
    if (col === 'title') return S.label(n);
    if (col === 'status') return n.status || '';
    if (col === 'priority') return n.priority || '';
    if (col === 'result') return n.props.result || 'Not Run';
    if (col === 'story') return V.storySentence(n);
    if (col === 'keys') return PP.diagrams.parseAttributes(n.props.attributes).filter((a) => a.pk || a.fk).map((a) => a.name + (a.pk ? ' (PK)' : ' (FK)')).join(', ');
    if (col.startsWith('l:~')) return S.backLinks(n.id).filter((b) => b.node.type === col.slice(3).replace(/s$/, '')).map((b) => S.label(b.node)).join('; ');
    if (col.startsWith('l:')) return (n.props[col.slice(2)] || []).map((id) => S.get(id)).filter(Boolean).map((x) => S.label(x)).join('; ');
    if (col.startsWith('p:')) return String(n.props[col.slice(2)] || '');
    return '';
  };
  const chips = (ids) => (ids || []).map((id) => S.get(id)).filter(Boolean)
    .map((x) => `<button class="chip link" data-select="${x.id}" title="${esc(S.path(x.id).map((p) => p.title).join(' › '))}">${esc(S.label(x))}</button>`).join(' ');
  const sel = (id, field, options, value, cls) =>
    `<select class="sm inline ${cls || ''}" data-set="${id}" data-field="${field}">${options.map((o) => `<option ${o === value ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
  V.statusSelect = (n) => sel(n.id, 'status', PP.STATUSES, n.status || 'Not Started', statusClass(n.status));
  V.cellHTML = function (n, col) {
    if (col === 'title') return `<button class="cell-title ${S.isPlaceholder(n) ? 'ph' : ''}" data-select="${n.id}">${esc(S.label(n))}</button>`;
    if (col === 'status') return S.typeDef(n).tracked ? V.statusSelect(n) : '';
    if (col === 'priority') return sel(n.id, 'priority', PP.PRIORITIES, n.priority || 'Medium', 'prio-' + (n.priority || 'Medium'));
    if (col === 'result') return sel(n.id, 'props.result', PP.TEST_RESULTS, n.props.result || 'Not Run', 'res-' + (n.props.result || 'NotRun').replace(/\s/g, ''));
    if (col === 'story') return `<span class="story-text">As a <b>${esc(n.props.actor || '[user role]')}</b>, I want <b>${esc(n.props.iWant || '[functionality]')}</b>, so that <b>${esc(n.props.soThat || '[business benefit]')}</b>.</span>`;
    if (col.startsWith('l:~')) return S.backLinks(n.id).filter((b) => b.node.type === col.slice(3).replace(/s$/, '')).map((b) => chips([b.node.id])).join(' ');
    if (col.startsWith('l:')) return chips(n.props[col.slice(2)]);
    const t = V.cellText(n, col);
    return `<span class="clamp">${esc(t)}</span>`;
  };

  /* ---------- filtering ---------- */
  function filterBar(group, type) {
    const F = UI.filters[group.id] || {};
    const def = PP.TYPES[type] || {};
    const hasMod = (def.fields || []).some((f) => f.key === 'modules');
    const mods = S.all('module');
    return `<div class="filter-bar" data-filter-group="${group.id}">
      <input class="sm" type="search" placeholder="Filter ${esc(group.title.toLowerCase())}…" data-filter="q" value="${esc(F.q || '')}">
      ${def.tracked ? `<select class="sm" data-filter="status"><option value="">All statuses</option>${PP.STATUSES.map((s) => `<option ${F.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select>` : ''}
      ${def.priority ? `<select class="sm" data-filter="priority"><option value="">All priorities</option>${PP.PRIORITIES.map((s) => `<option ${F.priority === s ? 'selected' : ''}>${s}</option>`).join('')}</select>` : ''}
      ${hasMod ? `<select class="sm" data-filter="module"><option value="">All modules</option>${mods.map((m) => `<option value="${m.id}" ${F.module === m.id ? 'selected' : ''}>${esc(m.title)}</option>`).join('')}</select>` : ''}
      ${type === 'testcase' ? `<select class="sm" data-filter="result"><option value="">All results</option>${PP.TEST_RESULTS.map((s) => `<option ${F.result === s ? 'selected' : ''}>${s}</option>`).join('')}</select>` : ''}
    </div>`;
  }
  V.matches = function (n, F) {
    if (!F) return true;
    if (F.status && (n.status || 'Not Started') !== F.status) return false;
    if (F.priority && n.priority !== F.priority) return false;
    if (F.module && !(n.props.modules || []).includes(F.module)) return false;
    if (F.result && (n.props.result || 'Not Run') !== F.result) return false;
    if (F.q) {
      const hay = (n.title + ' ' + n.description + ' ' + n.notes + ' ' + JSON.stringify(n.props)).toLowerCase();
      if (!hay.includes(F.q.toLowerCase())) return false;
    }
    return true;
  };
  const records = (group) => group.children.filter((c) => V.matches(c, UI.filters[group.id]));

  function recordTable(group, type) {
    const cols = V.COLS[type] || V.COLS.topic;
    const rows = records(group);
    return `<div class="table-wrap"><table class="grid">
      <thead><tr>${cols.map((c) => `<th>${esc(V.colLabel(type, c))}</th>`).join('')}</tr></thead>
      <tbody>${rows.map((n) => `<tr data-node="${n.id}" class="${n.id === PP.app.selected ? 'is-selected' : ''}">${cols.map((c) => `<td class="col-${c.replace(/[:~]/g, '-')}">${V.cellHTML(n, c)}</td>`).join('')}</tr>`).join('') ||
        `<tr><td colspan="${cols.length}" class="empty-row">${group.children.length ? 'No items match the filters.' : 'Nothing here yet — use “+ Add” to create the first one.'}</td></tr>`}</tbody>
    </table></div>`;
  }

  /* ---------- generic document rendering ---------- */
  function addBtn(parent, type, label) {
    return `<button class="btn sm" data-add="${parent.id}" data-type="${type}">+ ${esc(label || 'Add ' + PP.TYPES[type].label)}</button>`;
  }
  function groupBlock(g) {
    const type = S.defaultChildType(g);
    const custom = GROUP_RENDERERS[type];
    const extra = type === 'story' ? `<button class="btn sm" data-action="export-stories-csv">⬇ CSV</button>` : '';
    return `<section class="doc-group" data-node="${g.id}">
      <header class="group-head">
        <button class="h3 link-btn" data-select="${g.id}">${esc(g.title)}</button>
        <span class="count">${g.children.length}</span>
        <div class="spacer"></div>${extra}${addBtn(g, type)}
      </header>
      ${g.children.length > 2 || UI.filters[g.id] ? filterBar(g, type) : ''}
      ${custom ? custom(g) : recordTable(g, type)}
    </section>`;
  }
  function topicCard(n, depth) {
    const isCmp = n.type === 'comparison';
    let body;
    if (isCmp) {
      const rows = String(n.props.rows || '').split('\n').filter((l) => l.trim()).map((l) => l.split('|').map((x) => x.trim()));
      body = `<div class="table-wrap"><table class="grid compare"><thead><tr><th>Aspect</th><th>Existing System</th><th>Proposed System</th></tr></thead><tbody>
        ${rows.map((r) => `<tr><td><b>${esc(r[0] || '')}</b></td><td>${esc(r[1] || '')}</td><td>${esc(r[2] || '')}</td></tr>`).join('')}</tbody></table></div>
        <textarea class="inline-edit mono" data-bind-id="${n.id}" data-bind="props.rows" rows="3" placeholder="Aspect | Existing | Proposed">${esc(n.props.rows || '')}</textarea>`;
    } else if (n.type === 'topic') {
      body = `<textarea class="inline-edit ${/^\s*\[.*\]\s*$/.test(n.props.content || '') ? 'ph' : ''}" data-bind-id="${n.id}" data-bind="props.content" rows="2" placeholder="Write here…">${esc(n.props.content || '')}</textarea>`;
    } else {
      body = `<div class="muted small">${esc(PP.TYPES[n.type].label)} — open details to edit fields.</div>`;
    }
    const kids = n.children.map((c) => docItem(c, depth + 1)).join('');
    return `<article class="doc-card ${S.typeDef(n).tracked ? statusClass(n.status) : ''}" data-node="${n.id}">
      <header><button class="h4 link-btn ${S.isPlaceholder(n) ? 'ph' : ''}" data-select="${n.id}">${esc(n.title)}</button><div class="spacer"></div>
        ${S.typeDef(n).tracked ? V.statusSelect(n) : ''}
        <button class="icon-btn" data-add="${n.id}" data-type="topic" title="Add sub-topic">＋</button></header>
      ${body}${kids ? `<div class="doc-children">${kids}</div>` : ''}
    </article>`;
  }
  function docItem(n, depth) {
    if (n.type === 'group') return groupBlock(n);
    if (n.type === 'diagram') return `<div class="diagram-host" data-diagram-host="${n.id}"></div>`;
    return topicCard(n, depth || 0);
  }
  V.docSection = function (sec) {
    if (!sec) return '';
    const p = S.progress(sec);
    const color = PP.BRANCH_COLORS[S.root.children.indexOf(sec) % PP.BRANCH_COLORS.length];
    return `<section class="doc-section" data-node="${sec.id}" style="--branch:${color}">
      <header class="section-head">
        <span class="sec-key">${esc(sec.props.key || '•')}</span>
        <button class="h2 link-btn" data-select="${sec.id}">${esc(sec.title)}</button>
        <div class="mini-progress" title="${p.pct}% complete"><i style="width:${p.pct}%"></i></div><span class="pct">${p.pct}%</span>
        <div class="spacer"></div>
        <button class="btn sm ghost" data-reveal="${sec.id}" title="Show on mind map">◎ Map</button>
        ${addBtn(sec, 'topic', 'Topic')}
        <button class="btn sm ghost" data-add="${sec.id}" data-type="group" title="Add a collection of records">+ Collection</button>
        <button class="btn sm ghost" data-add="${sec.id}" data-type="diagram">+ Diagram</button>
      </header>
      ${sec.description ? `<p class="sec-desc">${nl2br(sec.description)}</p>` : ''}
      <div class="doc-items">${sec.children.map((c) => docItem(c, 0)).join('') || '<div class="empty">Empty section.</div>'}</div>
    </section>`;
  };
  V.mountDiagrams = function (el) {
    el.querySelectorAll('[data-diagram-host]').forEach((host) => {
      const n = S.get(host.dataset.diagramHost);
      if (n) PP.diagrams.editor(host, n);
    });
  };
  V.mountGraphs = function (el) {
    el.querySelectorAll('[data-graph]').forEach((host) => PP.diagrams.render(host, GRAPHS[host.dataset.graph]()));
  };
  function page(el, title, subtitle, html) {
    el.innerHTML = `<div class="page"><div class="page-head"><h1>${esc(title)}</h1>${subtitle ? `<p class="muted">${subtitle}</p>` : ''}</div>${html}</div>`;
    V.mountDiagrams(el);
    V.mountGraphs(el);
  }
  const sections = (...keys) => keys.map((k) => V.docSection(S.sectionByKey(k))).join('');

  /* ---------- generated relationship graphs ---------- */
  const gid = (n) => 'n' + n.id.replace(/[^A-Za-z0-9]/g, '');
  const gq = (s) => '"' + String(s).replace(/"/g, '#quot;') + '"';
  const GRAPHS = {
    storyDeps() {
      const st = S.all('story');
      const lines = ['flowchart LR'];
      st.forEach((s) => lines.push(`  ${gid(s)}[${gq(S.label(s))}]`));
      let edges = 0;
      st.forEach((s) => (s.props.dependsOn || []).forEach((d) => { if (S.get(d)) { lines.push(`  ${gid(S.get(d))} --> ${gid(s)}`); edges++; } }));
      if (!edges) lines.push('  %% no dependencies yet: set “Depends On” in a story');
      return lines.join('\n');
    },
    moduleDeps() {
      const ms = S.all('module');
      const lines = ['flowchart LR'];
      ms.forEach((m) => lines.push(`  ${gid(m)}[${gq(m.title)}]`));
      ms.forEach((m) => {
        (m.props.dependsOn || []).forEach((d) => S.get(d) && lines.push(`  ${gid(m)} -->|depends on| ${gid(S.get(d))}`));
        (m.props.entities || []).forEach((d) => { const e = S.get(d); if (e) { lines.push(`  ${gid(e)}[(${gq(e.props.tableName || e.title)})]`); lines.push(`  ${gid(m)} -.-> ${gid(e)}`); } });
      });
      return lines.join('\n');
    },
  };

  /* ---------- special group renderers ---------- */
  const GROUP_RENDERERS = {
    story(g) {
      const mode = UI.storyMode;
      const tabs = [['cards', 'Cards'], ['table', 'Table'], ['map', 'Story Map'], ['deps', 'Dependencies']]
        .map(([k, l]) => `<button class="tab ${mode === k ? 'active' : ''}" data-story-mode="${k}">${l}</button>`).join('');
      let body = '';
      const list = records(g);
      if (mode === 'table') body = recordTable(g, 'story');
      else if (mode === 'deps') body = `<div class="graph" data-graph="storyDeps"></div>`;
      else if (mode === 'map') body = storyMap();
      else body = `<div class="card-grid">${list.map(storyCard).join('') || '<div class="empty">No stories match.</div>'}</div>`;
      return `<div class="tabs">${tabs}</div>${body}`;
    },
    challenge(g) {
      return `<div class="card-grid wide">${records(g).map((n) => `
        <article class="rec-card ${statusClass(n.status)}" data-node="${n.id}">
          <header><span class="tag">${esc(n.props.challengeId || 'CH')}</span><button class="link-btn h4 ${S.isPlaceholder(n) ? 'ph' : ''}" data-select="${n.id}">${esc(n.title)}</button><div class="spacer"></div>${V.statusSelect(n)}</header>
          <dl class="kv">${[['Problem', 'problem'], ['Root Cause', 'rootCause'], ['Impact', 'impact'], ['Proposed Solution', 'proposed'], ['Implemented Solution', 'implemented'], ['Final Outcome', 'outcome']]
            .map(([l, k]) => `<dt>${l}</dt><dd>${n.props[k] ? nl2br(n.props[k]) : '<span class="muted">—</span>'}</dd>`).join('')}</dl>
        </article>`).join('') || '<div class="empty">No challenges match.</div>'}</div>`;
    },
    screen(g) {
      return `<div class="card-grid">${records(g).map((n) => `
        <article class="rec-card ${statusClass(n.status)}" data-node="${n.id}">
          <header><button class="link-btn h4 ${S.isPlaceholder(n) ? 'ph' : ''}" data-select="${n.id}">${esc(n.title)}</button><div class="spacer"></div>${V.statusSelect(n)}</header>
          <p class="small">${esc(n.props.purpose || '')}</p>
          ${n.props.wireframe ? `<pre class="wire">${esc(n.props.wireframe)}</pre>` : '<div class="wire empty-wire">No wireframe yet</div>'}
          <dl class="kv compact"><dt>Role</dt><dd>${esc(n.props.userRole || '—')}</dd><dt>Components</dt><dd>${esc((n.props.components || '').split('\n').filter(Boolean).join(', ') || '—')}</dd>
          <dt>Actions</dt><dd>${esc((n.props.actions || '').split('\n').filter(Boolean).join(', ') || '—')}</dd><dt>Module</dt><dd>${chips(n.props.modules) || '—'}</dd><dt>Stories</dt><dd>${chips(n.props.stories) || '—'}</dd></dl>
        </article>`).join('') || '<div class="empty">No screens match.</div>'}</div>`;
    },
  };
  function storyCard(n) {
    const deps = (n.props.dependsOn || []).filter((d) => S.get(d));
    return `<article class="rec-card story ${statusClass(n.status)} ${n.id === PP.app.selected ? 'is-selected' : ''}" data-node="${n.id}">
      <header><span class="tag">${esc(n.props.storyId || 'US')}</span><span class="prio prio-${n.priority}">${esc(n.priority)}</span><div class="spacer"></div>${V.statusSelect(n)}</header>
      <button class="link-btn h4 ${S.isPlaceholder(n) ? 'ph' : ''}" data-select="${n.id}">${esc(n.title)}</button>
      <p class="story-text">${V.cellHTML(n, 'story')}</p>
      ${n.props.acceptance ? `<ul class="ac">${n.props.acceptance.split('\n').filter(Boolean).map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}
      <footer>${chips(n.props.modules)} ${chips(n.props.requirements)} ${deps.length ? `<span class="muted small">⤷ depends on ${deps.length}</span>` : ''}</footer>
    </article>`;
  }
  function storyMap() {
    const epics = S.all('epic'), feats = S.all('feature'), stories = S.all('story');
    const featOf = (s) => S.get((s.props.feature || [])[0]);
    const epicOfFeat = (f) => (f && f.type === 'epic' ? f : S.get((f && f.props.epic || [])[0]));
    const mini = (s) => `<button class="map-card ${statusClass(s.status)}" data-select="${s.id}"><b>${esc(s.props.storyId || '')}</b> ${esc(s.title)}<i class="prio prio-${s.priority}"></i></button>`;
    const cols = epics.map((e) => {
      const fs = feats.filter((f) => (f.props.epic || [])[0] === e.id);
      const direct = stories.filter((s) => featOf(s) && featOf(s).id === e.id);
      return `<div class="map-col"><div class="map-epic" data-select="${e.id}">${esc(e.title)}</div>
        ${fs.map((f) => `<div class="map-feature" data-select="${f.id}">${esc(f.title)}</div>
          <div class="map-stack">${stories.filter((s) => featOf(s) && featOf(s).id === f.id).map(mini).join('') || '<span class="muted small">no stories</span>'}</div>`).join('')}
        ${direct.length ? `<div class="map-feature muted">(directly under epic)</div><div class="map-stack">${direct.map(mini).join('')}</div>` : ''}</div>`;
    });
    const loose = stories.filter((s) => !epicOfFeat(featOf(s)));
    cols.push(`<div class="map-col unassigned"><div class="map-epic">Unassigned</div><div class="map-stack">${loose.map(mini).join('') || '<span class="muted small">none</span>'}</div></div>`);
    return `<p class="muted small">Backbone = epics → features; stories hang below. Link a story to a feature (or epic) in its details panel.</p><div class="story-map">${cols.join('')}</div>`;
  }

  /* ---------- pages ---------- */
  V.overview = (el) => page(el, 'Project Overview', 'Sections A & B — what the project is and why it is needed.', projectCard() + sections('A', 'B'));
  V.requirements = (el) => page(el, 'Requirements', 'Section C — functional, non-functional, hardware and software requirements, roles and constraints.', sections('C'));
  V.stories = (el) => page(el, 'User Stories', 'Section D — epics, features, personas, stories, journey and story mapping. Format: “As a [user role], I want [functionality], so that [business benefit].”', sections('D'));
  V.architecture = (el) => page(el, 'Architecture & Modules', 'Sections E & F — system architecture and module design.',
    sections('E', 'F') + `<section class="doc-section"><header class="section-head"><span class="sec-key">⟷</span><span class="h2">Module Dependency Graph</span><span class="muted small">generated from modules’ “Depends On” and “Database Tables” links</span></header><div class="graph" data-graph="moduleDeps"></div></section>`);
  V.uml = (el) => page(el, 'UML Diagrams', 'Section G — use case, activity, sequence and class diagrams. Edit the Mermaid source on the left; the preview updates live.', sections('G'));
  V.database = (el) => {
    page(el, 'Database Design', 'Section H — entities, attributes, keys, relationships. “Generate from data” on the ER diagram builds it from your entities.',
      sections('H') + `<section class="doc-section"><header class="section-head"><span class="sec-key">⌗</span><span class="h2">Generated Database Schema (SQL)</span><div class="spacer"></div>
        <button class="btn sm" data-action="copy-sql">Copy</button><button class="btn sm" data-action="download-sql">⬇ .sql</button></header>
        <pre class="code-block">${esc(PP.diagrams.generateSQL())}</pre></section>`);
  };
  V.dfd = (el) => page(el, 'Data Flow Diagrams', 'Section I — add components (external entities, processes, data stores, flows) then “Generate from data”.', sections('I'));
  V.uiux = (el) => page(el, 'UI / UX Design', 'Section K — principles, navigation, screen inventory and wireframes.', sections('K'));
  V.development = (el) => page(el, 'Development', 'Sections J, L & M — algorithms, implementation and technology. Drag module cards between columns to change status.',
    kanban() + sections('J', 'L', 'M'));
  V.testing = (el) => {
    const t = S.testStats();
    const pass = t.executed ? Math.round((t.Pass / t.executed) * 100) : 0;
    page(el, 'Testing & Validation', 'Section N — strategy, scenarios, test cases, defects and validation.',
      `<div class="kpis">${kpi('Test cases', t.total)}${kpi('Executed', t.executed, t.total ? Math.round((t.executed / t.total) * 100) + '% of total' : '')}${kpi('Passed', t.Pass, pass + '% pass rate', 'ok')}${kpi('Failed', t.Fail, '', t.Fail ? 'bad' : '')}${kpi('Blocked', t.Blocked)}${kpi('Open defects', S.all('defect').filter((d) => d.status !== 'Completed' && !S.isPlaceholder(d)).length)}</div>` + sections('N'));
  };
  V.challenges = (el) => page(el, 'Challenges & Solutions', 'Section O — problem, root cause, impact, proposed and implemented solution, outcome.', sections('O'));

  function projectCard() {
    const r = S.root;
    return `<section class="doc-section project-card" data-node="${r.id}"><header class="section-head"><span class="sec-key">◎</span>
      <input class="title-input" data-bind-id="${r.id}" data-bind="title" value="${esc(r.title)}" placeholder="[Enter Project Title]"></header>
      <div class="two-col">
        <label>Domain<input data-bind-id="${r.id}" data-bind="props.domain" value="${esc(r.props.domain || '')}" placeholder="[Project Domain]"></label>
        <label>Guide<input data-bind-id="${r.id}" data-bind="props.guide" value="${esc(r.props.guide || '')}" placeholder="[Project Guide]"></label>
        <label>Institute / Department<input data-bind-id="${r.id}" data-bind="props.institute" value="${esc(r.props.institute || '')}" placeholder="[Institute]"></label>
        <label>Academic Year<input data-bind-id="${r.id}" data-bind="props.year" value="${esc(r.props.year || '')}" placeholder="[Year / Semester]"></label>
        <label class="full">Team Members<textarea class="inline-edit" data-bind-id="${r.id}" data-bind="props.team" rows="2" placeholder="[One per line]">${esc(r.props.team || '')}</textarea></label>
        <label class="full">One-line Summary<textarea class="inline-edit" data-bind-id="${r.id}" data-bind="description" rows="2" placeholder="[Summarise the project in one or two sentences]">${esc(r.description || '')}</textarea></label>
      </div></section>`;
  }
  function kanban() {
    const mods = S.all('module');
    return `<section class="doc-section"><header class="section-head"><span class="sec-key">▦</span><span class="h2">Module Development Board</span><span class="muted small">${mods.length} modules</span></header>
      <div class="kanban">${PP.STATUSES.map((st) => `<div class="kan-col ${statusClass(st)}" data-drop-status="${st}"><h4>${st} <span class="count">${mods.filter((m) => (m.status || 'Not Started') === st).length}</span></h4>
        ${mods.filter((m) => (m.status || 'Not Started') === st).map((m) => {
          const p = S.progress(m).pct;
          return `<div class="kan-card" draggable="true" data-drag="${m.id}" data-select="${m.id}"><b class="${S.isPlaceholder(m) ? 'ph' : ''}">${esc(m.title)}</b><span class="prio prio-${m.priority}">${esc(m.priority)}</span>
            <div class="small muted">${S.backLinks(m.id).filter((b) => b.node.type === 'story').length} stories · ${S.backLinks(m.id).filter((b) => b.node.type === 'testcase').length} tests</div></div>`;
        }).join('')}</div>`).join('')}</div></section>`;
  }
  function kpi(label, value, sub, tone) {
    return `<div class="kpi ${tone || ''}"><div class="kpi-label">${esc(label)}</div><div class="kpi-value">${esc(value)}</div>${sub ? `<div class="kpi-sub">${esc(sub)}</div>` : ''}</div>`;
  }
  function stacked(c, total) {
    if (!total) return '<div class="stack empty-stack" title="No items yet"></div>';
    return `<div class="stack">${PP.STATUSES.map((s) => c[s] ? `<i class="${statusClass(s)}" style="flex:${c[s]}" title="${s}: ${c[s]}"></i>` : '').join('')}</div>
      <div class="legend">${PP.STATUSES.map((s) => `<span><i class="dot ${statusClass(s)}"></i>${s} ${c[s] || 0}</span>`).join('')}</div>`;
  }

  V.dashboard = function (el) {
    const overall = S.progress(S.root);
    const mods = S.countBy('module'), stories = S.countBy('story'), reqs = S.countBy('requirement');
    const t = S.testStats();
    const ch = S.countBy('challenge'), diags = S.countBy('diagram');
    const ph = S.placeholderCount();
    const R = 46, C = 2 * Math.PI * R;
    const ring = `<svg viewBox="0 0 120 120" class="ring" role="img" aria-label="${overall.pct}% complete"><circle cx="60" cy="60" r="${R}" class="ring-bg"/><circle cx="60" cy="60" r="${R}" class="ring-fg" stroke-dasharray="${(C * overall.pct) / 100} ${C}" transform="rotate(-90 60 60)"/><text x="60" y="58" text-anchor="middle" class="ring-num">${overall.pct}%</text><text x="60" y="76" text-anchor="middle" class="ring-sub">complete</text></svg>`;
    const secRows = S.root.children.map((s, i) => {
      const p = S.progress(s);
      const meta = PP.SECTIONS.find((x) => x.key === s.props.key);
      return `<button class="sec-row" data-go="${meta ? meta.view : 'mindmap'}" data-select="${s.id}" title="${p.count} tracked items">
        <span class="sec-key" style="--branch:${PP.BRANCH_COLORS[i % PP.BRANCH_COLORS.length]}">${esc(s.props.key || '')}</span><span class="sec-name">${esc(s.title)}</span>
        <span class="bar"><i style="width:${p.pct}%;background:${PP.BRANCH_COLORS[i % PP.BRANCH_COLORS.length]}"></i></span><span class="pct">${p.pct}%</span></button>`;
    }).join('');
    const recent = S.all().filter((n) => n.updatedAt && n !== S.root).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 8);
    const storyList = S.all('story').filter((s) => !S.isPlaceholder(s));
    const trace = storyList.map((s) => {
      const tests = S.backLinks(s.id).filter((b) => b.node.type === 'testcase').map((b) => b.node);
      const screens = S.backLinks(s.id).filter((b) => b.node.type === 'screen').map((b) => b.node);
      return `<tr><td>${V.cellHTML(s, 'title')}</td><td>${chips(s.props.requirements) || '<span class="gap">—</span>'}</td><td>${chips(s.props.modules) || '<span class="gap">—</span>'}</td>
        <td>${chips(s.props.useCases) || '<span class="gap">—</span>'}</td><td>${chips(screens.map((x) => x.id)) || '<span class="muted">—</span>'}</td>
        <td>${tests.length ? tests.map((x) => `<button class="chip link res-${(x.props.result || 'NotRun').replace(/\s/g, '')}" data-select="${x.id}">${esc(x.props.tcId || x.title)} · ${esc(x.props.result || 'Not Run')}</button>`).join(' ') : '<span class="gap">untested</span>'}</td></tr>`;
    }).join('');
    el.innerHTML = `<div class="page dashboard">
      <div class="page-head"><h1>Project Dashboard</h1><p class="muted">${S.settings.workspace === 'demo' ? '<b class="demo-tag">DEMO DATA</b> ' : ''}Progress updates automatically as statuses change. Completed = 1, In Progress = ½, Not Started = 0.</p></div>
      <div class="hero">
        <div class="hero-ring">${ring}</div>
        <div class="hero-text"><div class="eyebrow">Project</div><h2 class="${S.isPlaceholder(S.root) ? 'ph' : ''}">${esc(S.root.title)}</h2>
          <p class="muted">${esc(S.root.props.domain || 'Domain not set')} · ${overall.count} tracked items</p>
          ${ph ? `<p class="warn-text">⚑ ${ph} placeholder${ph === 1 ? '' : 's'} still to fill in</p>` : '<p class="ok-text">✓ No placeholders left</p>'}
          <div class="hero-actions"><button class="btn accent" data-go="mindmap">Open Mind Map</button><button class="btn" data-go="report">Project Report</button></div></div>
      </div>
      <div class="kpis">
        ${kpi('Total modules', mods.total, `${mods.Completed} completed · ${mods.total - mods.Completed} pending`)}
        ${kpi('Completed modules', mods.Completed, mods.total ? Math.round((mods.Completed / mods.total) * 100) + '%' : '', 'ok')}
        ${kpi('Pending modules', mods.total - mods.Completed, `${mods['In Progress']} in progress`)}
        ${kpi('User stories', stories.total, `${stories.Completed} completed`)}
        ${kpi('Requirements', reqs.total, `${reqs.Completed} completed`)}
        ${kpi('Testing progress', t.total ? Math.round((t.executed / t.total) * 100) + '%' : '0%', `${t.executed}/${t.total} executed · ${t.Pass} pass · ${t.Fail} fail`, t.Fail ? 'bad' : '')}
        ${kpi('Diagrams done', diags.Completed + '/' + diags.total)}
        ${kpi('Challenges solved', ch.Completed + '/' + ch.total)}
      </div>
      <div class="dash-grid">
        <section class="panel-card"><h3>Section progress</h3><div class="sec-rows">${secRows}</div></section>
        <section class="panel-card"><h3>Status breakdown</h3>
          <div class="stack-block"><div class="stack-label">Modules</div>${stacked(mods, mods.total)}</div>
          <div class="stack-block"><div class="stack-label">User stories</div>${stacked(stories, stories.total)}</div>
          <div class="stack-block"><div class="stack-label">Requirements</div>${stacked(reqs, reqs.total)}</div>
          <h3 class="mt">Recently updated</h3>
          <ul class="recent">${recent.map((n) => `<li><button class="link-btn" data-select="${n.id}">${esc(S.label(n))}</button><span class="muted small">${esc(PP.TYPES[n.type].label)} · ${new Date(n.updatedAt).toLocaleString()}</span></li>`).join('')}</ul>
        </section>
      </div>
      <section class="panel-card"><h3>Traceability matrix <span class="muted small">— user stories → requirements, modules, use cases, screens, tests</span></h3>
        <div class="table-wrap"><table class="grid trace"><thead><tr><th>User Story</th><th>Requirements</th><th>Modules</th><th>Use Cases</th><th>Screens</th><th>Test Cases</th></tr></thead>
        <tbody>${trace || '<tr><td colspan="6" class="empty-row">Add user stories (non-placeholder) and link them to see traceability.</td></tr>'}</tbody></table></div>
      </section>
    </div>`;
  };

  V.settings = function (el) {
    let bytes = 0;
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('ppdoc:')) bytes += (localStorage.getItem(k) || '').length * 2; } } catch (e) { /* ignore */ }
    const ws = S.settings.workspace;
    el.innerHTML = `<div class="page"><div class="page-head"><h1>Settings & Data</h1><p class="muted">Everything is stored in this browser (localStorage). Export JSON regularly as a backup.</p></div>
      <section class="panel-card"><h3>Workspace</h3>
        <div class="ws-switch">
          <button class="ws ${ws === 'project' ? 'active' : ''}" data-action="ws-project"><b>My Project</b><span>Your real documentation. Starts with placeholders only.</span></button>
          <button class="ws ${ws === 'demo' ? 'active' : ''}" data-action="ws-demo"><b>Demo Dataset</b><span>Fictional “Campus Library Portal” sample, stored separately. Never mixes with your data.</span></button>
        </div></section>
      <section class="panel-card"><h3>Appearance</h3>
        <label class="row"><input type="checkbox" data-action="toggle-theme" ${S.settings.theme === 'light' ? 'checked' : ''}> Light theme (dark is default)</label>
        <label class="row"><input type="checkbox" data-action="toggle-links" ${S.settings.showAllLinks ? 'checked' : ''}> Always show all relationship lines on the mind map</label></section>
      <section class="panel-card"><h3>Import / Export</h3><div class="btn-row">
        <button class="btn" data-action="export-json">⬇ Export project JSON</button>
        <button class="btn" data-action="import-json">⬆ Import project JSON</button>
        <button class="btn" data-action="export-stories-csv">⬇ User stories CSV</button>
        <button class="btn" data-action="export-svg">⬇ Mind map SVG</button>
        <button class="btn" data-action="export-png">⬇ Mind map PNG</button>
        <button class="btn" data-action="export-diagrams">⬇ All diagrams (SVG)</button>
        <button class="btn" data-go="report">🖶 Print-friendly report</button></div></section>
      <section class="panel-card"><h3>Persistence</h3>
        <p>Storage key: <code>ppdoc:v1:ws:${ws}</code> · ${(bytes / 1024).toFixed(1)} KB used · last saved ${S.lastSaved ? S.lastSaved.toLocaleTimeString() : '—'}</p>
        <p class="muted small">Changes auto-save ~0.3 s after each edit. Refresh the page — everything comes back.</p>
        <div class="btn-row"><button class="btn accent" data-action="load-emotitrack">Load EmotiTrack project data</button><button class="btn danger" data-action="reset-ws">Reset this workspace to blank template</button></div></section>
      <section class="panel-card"><h3>Keyboard shortcuts</h3><table class="grid kb"><tbody>
        <tr><td><kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Y</kbd></td><td>Undo / redo</td></tr>
        <tr><td><kbd>Ctrl</kbd>+<kbd>K</kbd> or <kbd>/</kbd></td><td>Search everything</td></tr>
        <tr><td><kbd>Tab</kbd></td><td>Add child to selected node</td></tr>
        <tr><td><kbd>Enter</kbd></td><td>Add sibling after selected node</td></tr>
        <tr><td><kbd>F2</kbd> or double-click</td><td>Rename selected node</td></tr>
        <tr><td><kbd>Delete</kbd></td><td>Delete selected node (asks first)</td></tr>
        <tr><td><kbd>Space</kbd></td><td>Collapse / expand selected node</td></tr>
        <tr><td><kbd>+</kbd> <kbd>−</kbd> <kbd>0</kbd></td><td>Zoom in / out / fit (mind map)</td></tr>
        <tr><td><kbd>Esc</kbd></td><td>Clear selection / close menus</td></tr></tbody></table></section>
    </div>`;
  };

  V.report = function (el) { PP.io.renderReport(el); };
})();
