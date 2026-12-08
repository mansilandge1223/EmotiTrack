/* schema.js — node types, field definitions, the blank project template and the demo dataset.
 * Every piece of project information is a node in one tree. A node's `type` decides
 * which fields the detail panel shows; link fields create cross-relationships. */
(function () {
  'use strict';
  const PP = (window.PP = window.PP || {});

  PP.STATUSES = ['Not Started', 'In Progress', 'Completed'];
  PP.PRIORITIES = ['High', 'Medium', 'Low'];
  PP.TEST_RESULTS = ['Not Run', 'Pass', 'Fail', 'Blocked'];

  // Field kinds: text | textarea | code | select | links | number
  const f = (key, label, kind = 'text', extra = {}) => Object.assign({ key, label, kind }, extra);
  const links = (key, label, targets) => f(key, label, 'links', { targets });

  /* tracked: counts toward completion. priority: shows priority selector.
   * child: default type when "Add child" is used on a node of this type. */
  PP.TYPES = {
    project:  { label: 'Project', icon: '◎', child: 'topic',
                fields: [f('domain', 'Project Domain'), f('team', 'Team Members (one per line)', 'textarea', { rows: 3 }),
                         f('guide', 'Project Guide'), f('institute', 'Institute / Department'), f('year', 'Academic Year / Semester')] },
    section:  { label: 'Section', icon: '▣', child: 'topic' },
    topic:    { label: 'Topic', icon: '¶', tracked: true, child: 'topic',
                fields: [f('content', 'Content', 'textarea', { rows: 6 })] },
    group:    { label: 'Collection', icon: '☰', child: 'topic' },
    comparison: { label: 'Comparison Table', icon: '⇄', tracked: true, child: 'topic',
                fields: [f('rows', 'Rows (Aspect | Existing | Proposed — one per line)', 'textarea', { rows: 7, mono: true })] },
    requirement: { label: 'Requirement', icon: 'R', tracked: true, priority: true, child: 'requirement',
                fields: [f('reqId', 'Requirement ID'),
                         f('category', 'Category', 'select', { options: ['Functional', 'Non-Functional', 'Hardware', 'Software'] }),
                         f('rationale', 'Rationale', 'textarea'),
                         links('useCases', 'Related Use Cases', ['usecase'])] },
    role:     { label: 'User Role', icon: '☺', tracked: true, child: 'role',
                fields: [f('responsibilities', 'Responsibilities', 'textarea'),
                         f('permissions', 'Permissions (one per line)', 'textarea')] },
    epic:     { label: 'Epic', icon: 'E', tracked: true, priority: true, child: 'feature',
                fields: [f('epicId', 'Epic ID'), f('goal', 'Goal', 'textarea')] },
    feature:  { label: 'Feature', icon: 'F', tracked: true, priority: true, child: 'feature',
                fields: [f('featureId', 'Feature ID'), links('epic', 'Epic', ['epic'])] },
    persona:  { label: 'Persona', icon: '☻', tracked: false, child: 'persona',
                fields: [f('roleName', 'Role'), f('background', 'Background', 'textarea'),
                         f('goals', 'Goals', 'textarea'), f('frustrations', 'Pain Points', 'textarea')] },
    journey:  { label: 'Journey Step', icon: '→', tracked: false, child: 'journey',
                fields: [links('persona', 'Persona', ['persona']), f('stage', 'Stage'),
                         f('action', 'User Action', 'textarea'), f('touchpoint', 'Touchpoint / Screen'),
                         f('feeling', 'Feeling / Opportunity')] },
    story:    { label: 'User Story', icon: 'S', tracked: true, priority: true, child: 'story',
                fields: [f('storyId', 'Story ID'),
                         f('actor', 'User Role / Actor'),
                         f('iWant', 'I want…', 'textarea', { rows: 2 }),
                         f('soThat', 'So that…', 'textarea', { rows: 2 }),
                         f('businessValue', 'Business Value', 'textarea', { rows: 2 }),
                         f('points', 'Story Points', 'number'),
                         f('acceptance', 'Acceptance Criteria (one per line)', 'textarea', { rows: 4 }),
                         f('preconditions', 'Preconditions', 'textarea', { rows: 2 }),
                         f('postconditions', 'Postconditions', 'textarea', { rows: 2 }),
                         links('feature', 'Epic / Feature', ['feature', 'epic']),
                         links('requirements', 'Related Functional Requirements', ['requirement']),
                         links('modules', 'Related Module', ['module']),
                         links('useCases', 'Related Use Cases', ['usecase']),
                         links('dependsOn', 'Depends On (stories)', ['story'])] },
    module:   { label: 'Module', icon: 'M', tracked: true, priority: true, child: 'module',
                fields: [f('responsibilities', 'Responsibilities', 'textarea'),
                         f('inputs', 'Inputs', 'textarea', { rows: 2 }),
                         f('outputs', 'Outputs', 'textarea', { rows: 2 }),
                         f('logic', 'Business Logic', 'textarea'),
                         f('apis', 'APIs Used', 'textarea', { rows: 2 }),
                         links('requirements', 'Implements Requirements', ['requirement']),
                         links('entities', 'Database Tables / Entities', ['entity']),
                         links('dependsOn', 'Depends On (modules)', ['module'])] },
    usecase:  { label: 'Use Case', icon: 'U', tracked: true, priority: true, child: 'usecase',
                fields: [f('ucId', 'Use Case ID'), f('actors', 'Actors'),
                         f('flow', 'Main Flow (one step per line)', 'textarea'),
                         f('alternate', 'Alternate / Exception Flows', 'textarea', { rows: 2 }),
                         links('includes', '«include» Use Cases', ['usecase']),
                         links('extends', '«extend» Use Cases', ['usecase']),
                         links('diagrams', 'Shown In Diagrams', ['diagram'])] },
    diagram:  { label: 'Diagram', icon: '◇', tracked: true, child: 'topic',
                fields: [f('kind', 'Diagram Kind', 'select', { options: ['Flowchart', 'Use Case', 'Activity', 'Sequence', 'Class', 'ER', 'DFD', 'Architecture', 'State'] }),
                         f('source', 'Mermaid Source', 'code', { rows: 12 }),
                         f('explanation', 'Explanation of Components', 'textarea', { rows: 5 })] },
    entity:   { label: 'DB Entity', icon: '▤', tracked: true, child: 'entity',
                fields: [f('tableName', 'Table Name'),
                         f('attributes', 'Attributes — one per line: name type [PK] [FK>Table.col] [UNIQUE] [NOT NULL]', 'textarea', { rows: 6, mono: true }),
                         f('indexes', 'Indexes (one per line)', 'textarea', { rows: 2, mono: true }),
                         f('constraints', 'Constraints / Checks', 'textarea', { rows: 2 })] },
    relation: { label: 'Relationship', icon: '⟷', tracked: false, child: 'relation',
                fields: [links('from', 'From Entity', ['entity']), links('to', 'To Entity', ['entity']),
                         f('cardinality', 'Cardinality', 'select', { options: ['1:1', '1:N', 'N:1', 'N:M'] }),
                         f('label', 'Relationship Label (verb)')] },
    dfd:      { label: 'DFD Element', icon: '○', tracked: false, child: 'dfd',
                fields: [f('kind', 'Element Kind', 'select', { options: ['External Entity', 'Process', 'Data Store', 'Data Flow'] }),
                         f('level', 'DFD Level', 'select', { options: ['0', '1', '0 and 1'] }),
                         links('from', 'Flow From (Data Flow only)', ['dfd']),
                         links('to', 'Flow To (Data Flow only)', ['dfd']),
                         f('explanation', 'Explanation', 'textarea')] },
    algorithm:{ label: 'Algorithm', icon: 'λ', tracked: true, child: 'algorithm',
                fields: [f('purpose', 'Purpose', 'textarea', { rows: 2 }), f('input', 'Input', 'textarea', { rows: 2 }),
                         f('output', 'Output', 'textarea', { rows: 2 }), f('pseudocode', 'Pseudocode', 'code', { rows: 10 }),
                         f('complexity', 'Time / Space Complexity'), f('rules', 'Business Rules', 'textarea', { rows: 2 }),
                         f('errors', 'Error Handling', 'textarea', { rows: 2 }), links('modules', 'Used By Modules', ['module'])] },
    screen:   { label: 'Screen', icon: '▭', tracked: true, priority: true, child: 'screen',
                fields: [f('purpose', 'Purpose', 'textarea', { rows: 2 }), f('userRole', 'User Role'),
                         f('components', 'UI Components (one per line)', 'textarea'),
                         f('actions', 'Actions (one per line)', 'textarea'),
                         f('wireframe', 'Wireframe (ASCII sketch)', 'code', { rows: 8 }),
                         links('modules', 'Related Module', ['module']), links('stories', 'Related User Stories', ['story']),
                         links('navigatesTo', 'Navigates To', ['screen'])] },
    scenario: { label: 'Test Scenario', icon: 'T', tracked: true, priority: true, child: 'scenario',
                fields: [f('scenarioId', 'Scenario ID'), links('modules', 'Module', ['module']), links('stories', 'User Stories', ['story'])] },
    testcase: { label: 'Test Case', icon: '✓', tracked: true, priority: true, child: 'testcase',
                fields: [f('tcId', 'Test Case ID'),
                         f('testType', 'Test Type', 'select', { options: ['Unit', 'Integration', 'System', 'UI', 'Acceptance', 'Performance', 'Security'] }),
                         f('steps', 'Test Steps (one per line)', 'textarea'), f('testData', 'Test Data', 'textarea', { rows: 2 }),
                         f('expected', 'Expected Result', 'textarea', { rows: 2 }), f('actual', 'Actual Result', 'textarea', { rows: 2 }),
                         f('result', 'Pass / Fail Status', 'select', { options: PP.TEST_RESULTS }),
                         links('scenario', 'Test Scenario', ['scenario']), links('stories', 'Verifies User Stories', ['story']),
                         links('modules', 'Module', ['module'])] },
    defect:   { label: 'Defect', icon: '✗', tracked: true, priority: true, child: 'defect',
                fields: [f('defectId', 'Defect ID'), f('severity', 'Severity', 'select', { options: ['Critical', 'Major', 'Minor', 'Trivial'] }),
                         f('steps', 'Steps to Reproduce', 'textarea'), f('fix', 'Fix / Debugging Notes', 'textarea'),
                         links('testcases', 'Found By Test Case', ['testcase']), links('modules', 'Module', ['module'])] },
    challenge:{ label: 'Challenge', icon: '!', tracked: true, priority: true, child: 'challenge',
                fields: [f('challengeId', 'Challenge ID'), f('problem', 'Problem', 'textarea', { rows: 2 }),
                         f('rootCause', 'Root Cause', 'textarea', { rows: 2 }), f('impact', 'Impact', 'textarea', { rows: 2 }),
                         f('proposed', 'Proposed Solution', 'textarea', { rows: 2 }), f('implemented', 'Implemented Solution', 'textarea', { rows: 2 }),
                         f('outcome', 'Final Outcome', 'textarea', { rows: 2 }), links('modules', 'Affected Modules', ['module'])] },
  };

  /* Ordered list of the 15 main branches; `view` is the sidebar page that shows it. */
  PP.SECTIONS = [
    { key: 'A', title: 'Project Overview', view: 'overview' },
    { key: 'B', title: 'System Analysis', view: 'overview' },
    { key: 'C', title: 'Requirements Analysis', view: 'requirements' },
    { key: 'D', title: 'User Story Model', view: 'stories' },
    { key: 'E', title: 'System Architecture', view: 'architecture' },
    { key: 'F', title: 'Module Design', view: 'architecture' },
    { key: 'G', title: 'UML Diagrams', view: 'uml' },
    { key: 'H', title: 'Database Design', view: 'database' },
    { key: 'I', title: 'Data Flow Diagram', view: 'dfd' },
    { key: 'J', title: 'Algorithm & Process Design', view: 'development' },
    { key: 'K', title: 'User Interface Design', view: 'uiux' },
    { key: 'L', title: 'Module Development', view: 'development' },
    { key: 'M', title: 'Technical Implementation', view: 'development' },
    { key: 'N', title: 'Testing & Validation', view: 'testing' },
    { key: 'O', title: 'Challenges & Solutions', view: 'challenges' },
  ];

  PP.BRANCH_COLORS = ['#7c8cff', '#5ec8f2', '#4fd1a5', '#f2b84b', '#f2786b', '#c88bff', '#ff8fc8',
    '#6fd66f', '#ffa45c', '#59b0ff', '#e3d35a', '#62e0d0', '#b9a3ff', '#8fd3ff', '#ff7a9a'];

  /* ---------- Mermaid starter templates (syntax scaffolds with placeholder labels only) ---------- */
  PP.DIAGRAM_TEMPLATES = {
    'Use Case': `flowchart LR
  A1(["👤 [Actor 1]"])
  A2(["👤 [Actor 2]"])
  subgraph SYS["[System Name] — system boundary"]
    UC1(["[Use Case 1]"])
    UC2(["[Use Case 2]"])
    UC3(["[Use Case 3]"])
  end
  A1 --- UC1
  A1 --- UC2
  A2 --- UC3
  UC1 -.->|«include»| UC3
  UC2 -.->|«extend»| UC1`,
    Activity: `flowchart TD
  S((Start)) --> A1["[Activity 1]"]
  A1 --> D1{"[Decision?]"}
  D1 -- Yes --> A2["[Activity 2]"]
  D1 -- No --> A3["[Activity 3]"]
  A2 --> J(( ))
  A3 --> J
  J --> E(((End)))`,
    Sequence: `sequenceDiagram
  actor U as [Actor]
  participant UI as [Frontend]
  participant API as [Backend]
  participant DB as [(Database)]
  U->>UI: [User action]
  UI->>API: [Request]
  API->>DB: [Query]
  DB-->>API: [Result]
  API-->>UI: [Response]
  UI-->>U: [Display]`,
    Class: `classDiagram
  class ClassA {
    +String attribute1
    -int attribute2
    +method1() void
  }
  class ClassB {
    +String attribute
    +method() bool
  }
  class ClassC
  class ClassD
  ClassA <|-- ClassB : inheritance
  ClassA "1" --> "*" ClassC : association
  ClassA o-- ClassD : aggregation
  ClassB *-- ClassC : composition`,
    Architecture: `flowchart TB
  subgraph Client["Presentation Layer"]
    FE["[Frontend]"]
  end
  subgraph Server["Application Layer"]
    API["[API / Backend]"]
    AUTH["[Auth Service]"]
  end
  subgraph Data["Data Layer"]
    DB[("[Database]")]
  end
  EXT["[Third-Party Service]"]
  FE -->|HTTPS| API
  API --> AUTH
  API --> DB
  API -.-> EXT`,
    ER: `erDiagram
  ENTITY_A ||--o{ ENTITY_B : "[relationship]"
  ENTITY_A {
    int id PK
    string name
  }
  ENTITY_B {
    int id PK
    int entity_a_id FK
  }`,
    DFD: `flowchart LR
  E1["[External Entity]"]
  P1(("1.0 [Process]"))
  D1[("D1 [Data Store]")]
  E1 -->|"[input data]"| P1
  P1 -->|"[stored data]"| D1
  D1 -->|"[retrieved data]"| P1
  P1 -->|"[output data]"| E1`,
    Flowchart: `flowchart TD
  S([Start]) --> I[/"[Input]"/]
  I --> P["[Process step]"]
  P --> C{"[Condition?]"}
  C -- Yes --> O[/"[Output]"/]
  C -- No --> ERR["[Handle error]"]
  ERR --> P
  O --> E([End])`,
    State: `stateDiagram-v2
  [*] --> State1
  State1 --> State2 : [event]
  State2 --> [*]`,
  };

  /* ---------- builders ---------- */
  let seq = 0;
  PP.uid = () => 'n' + Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 6);

  PP.makeNode = function (type, title, props, children, extra) {
    const n = {
      id: PP.uid(), type, title,
      status: PP.TYPES[type] && PP.TYPES[type].tracked ? 'Not Started' : '',
      priority: PP.TYPES[type] && PP.TYPES[type].priority ? 'Medium' : '',
      description: '', notes: '', props: props || {}, attachments: [],
      children: children || [], collapsed: false, updatedAt: Date.now(),
    };
    return Object.assign(n, extra || {});
  };
  const N = PP.makeNode;
  const topic = (title, placeholder) => N('topic', title, { content: placeholder });
  const group = (title, child, kids) => N('group', title, { childType: child }, kids);
  const diagram = (title, kind, extra) => N('diagram', title, Object.assign({ kind, source: PP.DIAGRAM_TEMPLATES[kind] || '', explanation: '[Explain each component of this diagram]' }, extra || {}));

  /* Blank documentation structure: placeholders only, nothing project-specific. */
  PP.blankProject = function () {
    const S = (key, kids) => {
      const meta = PP.SECTIONS.find((s) => s.key === key);
      return N('section', meta.title, { key }, kids, { collapsed: true });
    };
    const root = N('project', '[Enter Project Title]', { domain: '', team: '', guide: '', institute: '' }, [
      S('A', [
        topic('Finalized Project Title', '[Enter Finalized Project Title]'),
        topic('Project Domain', '[Define Project Domain]'),
        topic('Problem Statement', '[Define Problem Statement]'),
        topic('Background and Motivation', '[Describe Background and Motivation]'),
        topic('Proposed Solution', '[Describe Proposed Solution]'),
        topic('Scope of the Project', '[Define Scope — in scope / out of scope]'),
        topic('Project Objectives', '[List Project Objectives]'),
        topic('Expected Outcomes', '[List Expected Outcomes]'),
      ]),
      S('B', [
        topic('Existing System', '[Describe Existing System]'),
        topic('Existing Approach', '[Describe Existing Approach]'),
        topic('Technologies Used (Existing)', '[List Technologies Used in Existing System]'),
        topic('Limitations of Existing System', '[List Limitations]'),
        topic('Proposed System', '[Describe Proposed System]'),
        topic('Advantages of Proposed System', '[List Advantages]'),
        N('comparison', 'Existing vs Proposed Comparison', { rows: '[Aspect] | [Existing] | [Proposed]' }),
      ]),
      S('C', [
        group('Functional Requirements', 'requirement', [N('requirement', '[Add Functional Requirement]', { reqId: 'FR-01', category: 'Functional' })]),
        group('Non-Functional Requirements', 'requirement', [N('requirement', '[Add Non-Functional Requirement]', { reqId: 'NFR-01', category: 'Non-Functional' })]),
        group('Hardware Requirements', 'requirement', [N('requirement', '[Add Hardware Requirement]', { reqId: 'HW-01', category: 'Hardware' })]),
        group('Software Requirements', 'requirement', [N('requirement', '[Add Software Requirement]', { reqId: 'SW-01', category: 'Software' })]),
        group('User Roles & Permissions', 'role', [N('role', '[Add User Role]')]),
        topic('Constraints and Assumptions', '[List Constraints and Assumptions]'),
      ]),
      S('D', [
        group('Epics', 'epic', [N('epic', '[Add Epic]', { epicId: 'EP-01' })]),
        group('Features', 'feature', [N('feature', '[Add Feature]', { featureId: 'FT-01' })]),
        group('User Personas', 'persona', [N('persona', '[Add User Persona]')]),
        group('User Stories', 'story', [N('story', '[Add User Story]', { storyId: 'US-01', actor: '[user role]', iWant: '[functionality]', soThat: '[business benefit]' })]),
        group('User Journey', 'journey', [N('journey', '[Add Journey Step]', { stage: '[Stage]' })]),
      ]),
      S('E', [
        topic('High-Level Architecture', '[Describe High-Level Architecture]'),
        topic('Frontend Architecture', '[Describe Frontend Architecture]'),
        topic('Backend Architecture', '[Describe Backend Architecture]'),
        topic('Database Architecture', '[Describe Database Architecture]'),
        topic('API Architecture', '[Describe API Architecture]'),
        topic('Third-Party Integrations', '[List Third-Party Integrations]'),
        topic('Authentication and Authorization', '[Describe Authentication and Authorization]'),
        topic('Security Architecture', '[Describe Security Architecture]'),
        topic('Deployment Architecture', '[Describe Deployment Architecture]'),
        diagram('Architecture Diagram', 'Architecture'),
      ]),
      S('F', [group('Modules', 'module', [N('module', '[Add Module]')])]),
      S('G', [
        diagram('Use Case Diagram', 'Use Case'),
        group('Use Cases', 'usecase', [N('usecase', '[Add Use Case]', { ucId: 'UC-01' })]),
        diagram('Activity Diagram', 'Activity'),
        diagram('Sequence Diagram', 'Sequence'),
        diagram('Class Diagram', 'Class'),
      ]),
      S('H', [
        group('Entities', 'entity', [N('entity', '[Add Database Entity]', { tableName: 'table_name', attributes: 'id INT PK\nname VARCHAR(100) NOT NULL' })]),
        group('Relationships', 'relation', []),
        diagram('ER Diagram', 'ER', { generated: 'er' }),
        topic('Indexes and Constraints', '[Describe Indexes and Constraints]'),
      ]),
      S('I', [
        diagram('DFD Level 0 (Context Diagram)', 'DFD', { generated: 'dfd0' }),
        diagram('DFD Level 1', 'DFD', { generated: 'dfd1' }),
        group('DFD Components', 'dfd', [N('dfd', '[Add External Entity]', { kind: 'External Entity', level: '0 and 1' }),
                                         N('dfd', '[Add Process]', { kind: 'Process', level: '0 and 1' })]),
      ]),
      S('J', [
        group('Algorithms', 'algorithm', [N('algorithm', '[Add Algorithm]', { pseudocode: 'BEGIN\n  [step 1]\n  [step 2]\nEND' })]),
        topic('Processing Logic', '[Describe Processing Logic]'),
        topic('Business Rules', '[List Business Rules]'),
        topic('Input and Output', '[Describe Inputs and Outputs]'),
        topic('Error Handling', '[Describe Error Handling Strategy]'),
        diagram('Process Flowchart', 'Flowchart'),
      ]),
      S('K', [
        topic('UI/UX Principles', '[List UI/UX Principles Followed]'),
        topic('Navigation Structure', '[Describe Navigation Structure]'),
        group('Screen Inventory', 'screen', [N('screen', '[Add Screen]')]),
        diagram('User Navigation Flow', 'Flowchart', { source: 'flowchart LR\n  S1["[Screen 1]"] --> S2["[Screen 2]"]\n  S2 --> S3["[Screen 3]"]' }),
        topic('Responsive Design', '[Describe Responsive Design Approach]'),
      ]),
      S('L', [
        topic('Module Implementation', '[Describe Module Implementation]'),
        topic('Core Features', '[List Core Features Implemented]'),
        topic('API Integration', '[Describe API Integration]'),
        topic('Frontend Development', '[Describe Frontend Development]'),
        topic('Backend Development', '[Describe Backend Development]'),
        topic('Database Integration', '[Describe Database Integration]'),
        topic('Screenshots', '[Attach Screenshots in the Attachments section]'),
        topic('Working Demonstration', '[Describe Demo Script / Video Link]'),
      ]),
      S('M', [
        topic('Technology Stack', '[List Technology Stack]'),
        topic('Programming Languages', '[List Programming Languages]'),
        topic('Frameworks', '[List Frameworks]'),
        topic('Libraries', '[List Libraries]'),
        topic('APIs', '[List APIs]'),
        topic('Algorithms', '[List Algorithms Implemented]'),
        topic('Database Implementation', '[Describe Database Implementation]'),
        topic('Authentication', '[Describe Authentication Implementation]'),
        topic('Security', '[Describe Security Measures]'),
        topic('Deployment', '[Describe Deployment]'),
      ]),
      S('N', [
        topic('Test Strategy', '[Describe Test Strategy]'),
        group('Test Scenarios', 'scenario', [N('scenario', '[Add Test Scenario]', { scenarioId: 'TS-01' })]),
        group('Test Cases', 'testcase', [N('testcase', '[Add Test Case]', { tcId: 'TC-01', result: 'Not Run' })]),
        group('Defects', 'defect', []),
        topic('Debugging', '[Describe Debugging Approach]'),
        topic('Validation Results', '[Summarise Validation Results]'),
      ]),
      S('O', [group('Challenges', 'challenge', [N('challenge', '[Add Challenge]', { challengeId: 'CH-01' })])]),
    ]);
    return root;
  };

  /* ---------- DEMO DATASET (clearly fictional sample: "Campus Library Portal") ---------- */
  PP.demoProject = function () {
    const root = PP.blankProject();
    root.title = 'DEMO — Campus Library Portal';
    root.description = 'Sample data for exploring the app. This is NOT your project.';
    root.props.domain = 'Web application (demo)';
    const sec = (k) => root.children.find((c) => c.props.key === k);
    const grp = (k, t) => sec(k).children.find((c) => c.title === t);
    const setTopic = (k, t, text, status) => { const n = sec(k).children.find((c) => c.title === t); if (n) { n.props.content = text; n.status = status || 'Completed'; } };

    root.children.forEach((s) => (s.collapsed = true));
    setTopic('A', 'Finalized Project Title', 'Campus Library Portal (demo)');
    setTopic('A', 'Project Domain', 'Web application — education');
    setTopic('A', 'Problem Statement', 'Students cannot see book availability online and must visit the library to reserve titles.');
    setTopic('A', 'Proposed Solution', 'A web portal for searching the catalogue, reserving books and tracking due dates.', 'In Progress');
    setTopic('B', 'Existing System', 'Paper register plus a desktop-only catalogue terminal inside the library.');
    setTopic('B', 'Limitations of Existing System', '• No remote access\n• Manual fine calculation\n• No reservation queue');
    sec('B').children.find((c) => c.type === 'comparison').props.rows =
      'Access | On-site terminal only | Any browser\nReservations | Verbal / paper | Online queue\nFines | Calculated manually | Automatic';

    const fr = grp('C', 'Functional Requirements');
    fr.children = [
      N('requirement', 'Search catalogue by title, author or ISBN', { reqId: 'FR-01', category: 'Functional' }, [], { priority: 'High', status: 'Completed' }),
      N('requirement', 'Reserve an available book', { reqId: 'FR-02', category: 'Functional' }, [], { priority: 'High', status: 'In Progress' }),
      N('requirement', 'Librarian manages inventory', { reqId: 'FR-03', category: 'Functional' }, [], { priority: 'Medium' }),
    ];
    grp('C', 'Non-Functional Requirements').children = [
      N('requirement', 'Search returns results in under 1 second', { reqId: 'NFR-01', category: 'Non-Functional' }, [], { priority: 'Medium' }),
    ];
    grp('C', 'User Roles & Permissions').children = [
      N('role', 'Student', { permissions: 'Search catalogue\nReserve books\nView own loans' }, [], { status: 'Completed' }),
      N('role', 'Librarian', { permissions: 'All student permissions\nAdd / edit books\nIssue and return books' }, [], { status: 'Completed' }),
    ];

    const mods = grp('F', 'Modules');
    const mAuth = N('module', 'Authentication', { responsibilities: 'Login, logout, session handling', inputs: 'Email, password', outputs: 'Session token' }, [], { status: 'Completed', priority: 'High' });
    const mCat = N('module', 'Catalogue Search', { responsibilities: 'Full-text search over books', inputs: 'Query string', outputs: 'Ranked book list', apis: 'GET /api/books?q=' }, [], { status: 'Completed', priority: 'High' });
    const mRes = N('module', 'Reservations', { responsibilities: 'Reservation queue and notifications', apis: 'POST /api/reservations' }, [], { status: 'In Progress', priority: 'High' });
    mods.children = [mAuth, mCat, mRes];
    mCat.props.requirements = [fr.children[0].id];
    mRes.props.requirements = [fr.children[1].id];
    mRes.props.dependsOn = [mAuth.id, mCat.id];

    const epic = N('epic', 'Self-service borrowing', { epicId: 'EP-01', goal: 'Let students borrow without queuing at the desk' }, [], { status: 'In Progress', priority: 'High' });
    grp('D', 'Epics').children = [epic];
    const feat = N('feature', 'Online reservations', { featureId: 'FT-01', epic: [epic.id] }, [], { status: 'In Progress', priority: 'High' });
    grp('D', 'Features').children = [feat];
    grp('D', 'User Personas').children = [N('persona', 'Priya — second-year student', { roleName: 'Student', goals: 'Find course textbooks quickly', frustrations: 'Walking to the library only to find the book is out' })];
    const s1 = N('story', 'Search books', { storyId: 'US-01', actor: 'student', iWant: 'to search the catalogue by title or author', soThat: 'I can check availability without visiting the library', businessValue: 'Reduces wasted trips', acceptance: 'Results appear within 1 s\nShows available copies count', feature: [feat.id], requirements: [fr.children[0].id], modules: [mCat.id] }, [], { status: 'Completed', priority: 'High' });
    const s2 = N('story', 'Reserve a book', { storyId: 'US-02', actor: 'student', iWant: 'to reserve an available book', soThat: 'it is held for me at the desk', acceptance: 'Reservation held for 48 h\nConfirmation e-mail sent', feature: [feat.id], requirements: [fr.children[1].id], modules: [mRes.id] }, [], { status: 'In Progress', priority: 'High' });
    s2.props.dependsOn = [s1.id];
    grp('D', 'User Stories').children = [s1, s2];
    grp('D', 'User Journey').children = [N('journey', 'Search', { stage: 'Discover', action: 'Types the course textbook name' }), N('journey', 'Reserve', { stage: 'Act', action: 'Clicks Reserve on an available copy' })];

    const uc = grp('G', 'Use Cases');
    uc.children = [N('usecase', 'Search Catalogue', { ucId: 'UC-01', actors: 'Student' }, [], { status: 'Completed' }),
                   N('usecase', 'Reserve Book', { ucId: 'UC-02', actors: 'Student' }, [], { status: 'In Progress' })];
    uc.children[1].props.includes = [uc.children[0].id];
    fr.children[0].props.useCases = [uc.children[0].id];
    fr.children[1].props.useCases = [uc.children[1].id];
    const ucd = sec('G').children.find((c) => c.title === 'Use Case Diagram');
    ucd.props.source = 'flowchart LR\n  ST(["👤 Student"])\n  LB(["👤 Librarian"])\n  subgraph SYS["Campus Library Portal"]\n    UC1(["Search Catalogue"])\n    UC2(["Reserve Book"])\n    UC3(["Manage Inventory"])\n  end\n  ST --- UC1\n  ST --- UC2\n  LB --- UC3\n  UC2 -.->|«include»| UC1';
    ucd.status = 'Completed';
    uc.children.forEach((u) => (u.props.diagrams = [ucd.id]));

    const eBook = N('entity', 'Book', { tableName: 'books', attributes: 'id INT PK\nisbn VARCHAR(13) UNIQUE NOT NULL\ntitle VARCHAR(200) NOT NULL\ncopies INT NOT NULL', indexes: 'idx_books_title (title)' }, [], { status: 'Completed' });
    const eStu = N('entity', 'Student', { tableName: 'students', attributes: 'id INT PK\nemail VARCHAR(120) UNIQUE NOT NULL\nname VARCHAR(100)' }, [], { status: 'Completed' });
    const eRes = N('entity', 'Reservation', { tableName: 'reservations', attributes: 'id INT PK\nbook_id INT FK>books.id\nstudent_id INT FK>students.id\nreserved_at DATETIME NOT NULL' }, [], { status: 'In Progress' });
    grp('H', 'Entities').children = [eBook, eStu, eRes];
    grp('H', 'Relationships').children = [
      N('relation', 'Student places Reservation', { from: [eStu.id], to: [eRes.id], cardinality: '1:N', label: 'places' }),
      N('relation', 'Book has Reservation', { from: [eBook.id], to: [eRes.id], cardinality: '1:N', label: 'has' }),
    ];
    mCat.props.entities = [eBook.id];
    mRes.props.entities = [eRes.id, eBook.id];

    const ext = N('dfd', 'Student', { kind: 'External Entity', level: '0 and 1', explanation: 'Library user who searches and reserves' });
    const proc = N('dfd', 'Library Portal', { kind: 'Process', level: '0', explanation: 'The whole system as one process' });
    const p1 = N('dfd', 'Search Catalogue', { kind: 'Process', level: '1' });
    const p2 = N('dfd', 'Reserve Book', { kind: 'Process', level: '1' });
    const ds = N('dfd', 'Books', { kind: 'Data Store', level: '1' });
    grp('I', 'DFD Components').children = [ext, proc, p1, p2, ds,
      N('dfd', 'search query', { kind: 'Data Flow', level: '0', from: [ext.id], to: [proc.id] }),
      N('dfd', 'search results', { kind: 'Data Flow', level: '0', from: [proc.id], to: [ext.id] }),
      N('dfd', 'query', { kind: 'Data Flow', level: '1', from: [ext.id], to: [p1.id] }),
      N('dfd', 'book records', { kind: 'Data Flow', level: '1', from: [ds.id], to: [p1.id] }),
      N('dfd', 'reservation request', { kind: 'Data Flow', level: '1', from: [ext.id], to: [p2.id] }),
      N('dfd', 'update copies', { kind: 'Data Flow', level: '1', from: [p2.id], to: [ds.id] })];

    grp('K', 'Screen Inventory').children = [
      N('screen', 'Search Page', { purpose: 'Find books', userRole: 'Student', components: 'Search bar\nFilter chips\nResult list', actions: 'Search\nOpen book', modules: [mCat.id], stories: [s1.id], wireframe: '+------------------------------+\n| [ search books…        ] (Go)|\n|------------------------------|\n| Title        Author   Avail  |\n| …                            |\n+------------------------------+' }, [], { status: 'Completed' }),
      N('screen', 'Book Detail', { purpose: 'Show copies and reserve', userRole: 'Student', components: 'Cover\nAvailability\nReserve button', actions: 'Reserve', modules: [mRes.id], stories: [s2.id] }, [], { status: 'In Progress' }),
    ];
    const tcs = grp('N', 'Test Cases');
    tcs.children = [
      N('testcase', 'Search by exact title', { tcId: 'TC-01', testType: 'System', expected: 'Book appears first', actual: 'Book appears first', result: 'Pass', stories: [s1.id], modules: [mCat.id] }, [], { status: 'Completed' }),
      N('testcase', 'Reserve unavailable book', { tcId: 'TC-02', testType: 'System', expected: 'Error: no copies available', actual: 'Reservation created', result: 'Fail', stories: [s2.id], modules: [mRes.id] }, [], { status: 'Completed' }),
      N('testcase', 'Reservation expiry after 48 h', { tcId: 'TC-03', testType: 'Integration', result: 'Not Run', stories: [s2.id] }),
    ];
    grp('N', 'Defects').children = [N('defect', 'Reservation allowed with zero copies', { defectId: 'BUG-01', severity: 'Major', testcases: [tcs.children[1].id], modules: [mRes.id] }, [], { status: 'In Progress', priority: 'High' })];
    grp('O', 'Challenges').children = [N('challenge', 'Concurrent reservations of last copy', { challengeId: 'CH-01', problem: 'Two students could reserve the final copy simultaneously', rootCause: 'Check-then-insert without a transaction', impact: 'Double booking', proposed: 'Row-level lock or atomic decrement', implemented: 'UPDATE … WHERE copies > 0 inside a transaction', outcome: 'No double bookings in load test' }, [], { status: 'Completed', priority: 'High' })];
    sec('A').collapsed = false;
    return root;
  };
})();
