# Project DocMap

An interactive documentation workspace and mind map for a project presentation. It is a static web page: it needs no build step, no server and no install.

## Run

Double-click `index.html`, or open it in Chrome, Edge or Firefox.

Data is saved automatically to the browser's `localStorage` about 0.3 s after each edit, and it is still there after a refresh. Use **Export → Project JSON** to make a backup or to move the data to another browser or machine. **Import** loads that file back.

## Files

```
project-planner/
├── index.html          App shell: top bar, sidebar, centre workspace, details panel
├── css/styles.css      Dark (default) and light themes, responsive layout, print styles
├── js/schema.js        Node types and their fields, the blank placeholder template, the separate demo dataset
├── js/store.js         Tree state, save/load, workspaces, undo/redo, links and back-links, progress statistics
├── js/mindmap.js       SVG mind map with no dependencies: layout, pan/zoom, drag, collapse, relationship curves, SVG/PNG export
├── js/diagrams.js      Mermaid rendering, ER/DFD/SQL generators, diagram editor widget
├── js/views.js         Dashboard and section pages, tables and filters, story map, kanban, settings
├── js/io.js            JSON/CSV/SVG export, JSON import, print-friendly report
├── js/panel.js         Right-hand details panel: fields, relationships, notes, attachments, actions
├── js/app.js           Navigation, selection, search, keyboard shortcuts, event wiring
└── vendor/mermaid.min.js  Mermaid 10.9.1 (MIT), bundled so diagrams work offline
```

## Data model

Everything is a **node** in one tree: project → 15 sections (A–O) → topics, collections and records. Each node's `type` (requirement, story, module, use case, entity, test case and so on) decides which fields the details panel shows. Link fields, such as story → module, module → requirement, requirement → use case, use case → diagram, module → entity and test case → story, create cross-relationships. Back-links are computed for you, and deleting a node removes any links that pointed to it.

Overall progress counts every *tracked* node: Completed = 1, In Progress = ½, Not Started = 0. Text in square brackets, such as `[Add Module]`, is treated as a placeholder. Placeholders are not counted in the dashboard totals; the dashboard shows how many are left instead.

## Dependency

The only third-party code is [Mermaid](https://mermaid.js.org), which draws the UML, ER, DFD and architecture diagrams. It loads from `vendor/`. If that file is missing, the app tries the jsDelivr CDN. If that also fails, each diagram shows its source text and nothing is lost. The mind map does not use Mermaid.
