'use strict';
// Run with node --test test.cjs. In-memory fixtures only.
const test = require('node:test'),
  assert = require('node:assert/strict');
const { stamp, fileStem, makeCanvas, snapshot, layout, promptFor } = require('../src/core');
const { clipping } = require('../src/clip');
const files = ['A', 'B', 'C', 'D'].map((basename) => ({
  basename,
  path: 'notes/' + basename + '.md',
}));
const [a, b, c, d] = files.map((f) => f.path);
function example() {
  return snapshot(
    files,
    { [a]: { [a]: 1, [b]: 8, [c]: 1, 'other.png': 1 }, [b]: { [a]: 1 }, [d]: { 'missing.md': 2 } },
    (f) => (f.path === d ? null : {}),
    [{ query: 'path:"notes"', color: { rgb: 0x08abef } }]
  );
}
test('Edges, missing caches, roles and colors', () => {
  const g = example(),
    n = g.byPath.get(a);
  assert.equal(g.nodes.length, 4);
  assert.equal(g.edges.length, 3);
  assert.equal(n.incoming.length, 1);
  assert.equal(n.outgoing.length, 2);
  assert.equal(n.adj.size, 2);
  assert.deepEqual(
    g.orphan.map((n) => n.f.path),
    [d]
  );
  assert.equal(g.missing[0].path, d);
  assert.equal(n.color, '#08abef');
  layout(g, 630, 330);
  assert(
    g.nodes.every((n) => Number.isFinite(n.x) && Number.isFinite(n.y) && n.x > 0 && n.y < 330)
  );
});
test('JSON Canvas has unique IDs, valid directions and file-backed nodes', () => {
  const g = example(),
    board = JSON.parse(JSON.stringify(makeCanvas(g.byPath.get(a))));
  const ids = board.nodes.concat(board.edges).map((n) => n.id);
  assert.equal(new Set(ids).size, 7);
  assert(ids.every((id) => /^[a-f0-9]{16}$/.test(id)));
  const file = new Map(board.nodes.map((n) => [n.id, n.file]));
  assert(board.nodes.every((x) => x.type === 'file' && g.byPath.has(x.file)));
  assert.deepEqual(
    board.edges.map((e) => [file.get(e.fromNode), file.get(e.toNode)]),
    [
      [b, a],
      [a, b],
      [a, c],
    ]
  );
  assert.equal(makeCanvas(g.byPath.get(d)).edges.length, 0);
});
test('Views limit a large neighborhood to three notes on each side', () => {
  const fs = Array.from({ length: 9 }, (_, i) => ({ basename: 'n' + i, path: 'n' + i + '.md' }));
  const g = snapshot(
    fs,
    Object.fromEntries(fs.map((f) => [f.path, Object.fromEntries(fs.map((p) => [p.path, 1]))])),
    () => ({}),
    []
  );
  const board = makeCanvas(g.nodes[0]);
  assert.equal(board.nodes.length, 7);
  assert.equal(board.edges.length, 6);
});
test('Clipboard task includes selected path, destination skill and limits', () => {
  for (const [mode, skill] of Object.entries({
    Markdown: 'obsidian-markdown',
    Canvas: 'json-canvas',
    Bases: 'obsidian-bases',
    CLI: 'obsidian-cli',
  })) {
    const p = promptFor(mode, example().byPath.get(b));
    assert(p.includes(b) && p.includes(skill) && p.includes('Do not write'));
  }
});
test('Clipping metadata, external images, source validation and China time', () => {
  assert.equal(stamp(new Date('2023-12-17T17:00:00Z')).prefix, '202312180100');
  assert(!/[\\/:*?"<>|]/.test(fileStem('a:*?/b\\invalid')));
  assert.throws(() => clipping('test', 'javascript:x', 'abc'));
  assert.throws(() => clipping('test', 'https://' + 'user:password' + '@site.test/', 'abc'));
  assert.throws(() => clipping('title', '', ''));
  const md = clipping(
    '标题',
    'https://example.org/',
    '# 标题\n\n# 子标题\n\n文本 ![图](https://example.org/1.png) <img src=x>'
  );
  assert.equal(md.match(/^# /gm).length, 1);
  assert(md.includes('## 子标题'));
  assert(md.includes('status: draft'));
  assert(md.includes('source: "https://example.org/"'));
  assert(md.includes('\\![图]'));
  assert(!md.includes('<img'));
});

function loadDashboardPlugin() {
  const Module = require('node:module');
  const previous = Module._load;
  let Plugin;
  try {
    Module._load = function (request, ...args) {
      if (request === 'obsidian')
        return {
          getLanguage: () => 'zh-CN', // The plugin must default to English even on a Chinese host.
          Plugin: class {
            addSettingTab() {}
          },
          PluginSettingTab: class {},
          ItemView: class {},
          Notice: class {},
          FuzzySuggestModal: class {},
          Modal: class {},
        };
      return previous.call(this, request, ...args);
    };
    Plugin = require('../src/app');
  } finally {
    Module._load = previous;
  }
  return Plugin;
}
test('File creation with a simulated vault does not overwrite or create folders', async () => {
  const Plugin = loadDashboardPlugin();
  let View;
  const plugin = new Plugin();
  plugin.addRibbonIcon =
    plugin.addCommand =
    plugin.register =
    plugin.registerObsidianProtocolHandler =
      () => {};
  plugin.loadData = async () => null;
  plugin.app = { workspace: { onLayoutReady() {} } };
  plugin.registerView = (id, create) => {
    View = create();
  };
  await plugin.onload();
  const writes = [];
  const store = new Map();
  View.record = () => {};
  View.app = {
    vault: {
      getFolderByPath: (folder) => ['Clippings', 'Canvas'].includes(folder),
      getAbstractFileByPath: (p) => store.get(p),
      create: async (path, content) => {
        assert(!store.has(path));
        store.set(path, content);
        writes.push(path);
        return { path, name: path.split('/').pop() };
      },
    },
  };
  const g = example(),
    json = JSON.stringify(makeCanvas(g.nodes[0]));
  const one = await View.save('Canvas', '关系', '.canvas', json);
  const two = await View.save('Canvas', '关系', '.canvas', json);
  assert.notEqual(one.path, two.path);
  assert.equal(JSON.parse(store.get(one.path)).edges.length, 3);
  const article = await View.save(
    'Clippings',
    '来源?测试',
    '.md',
    clipping('来源?测试', 'https://example.org', '测试段落')
  );
  assert.match(article.path, /^Clippings\/\d{12}_来源 测试\.md$/);
  assert(store.get(article.path).includes('status: draft'));
  await assert.rejects(View.save('missing', 'note', '.md', 'raw'));
  assert.equal(writes.length, 3);
});
test('Localized search and ribbon reuse the existing dashboard and command IDs', async () => {
  const Plugin = loadDashboardPlugin();
  for (const language of [undefined, 'en', 'zh-CN', 'fr']) {
    const p = new Plugin(),
      commands = {};
    let ribbon,
      count = 0,
      view;
    p.registerView = (id, create) => {
      assert.equal(id, 'note-graph-replay-view');
      view = create();
    };
    p.addRibbonIcon = (icon, title, callback) => {
      ribbon = { icon, title, callback };
    };
    p.addCommand = (c) => {
      commands[c.id] = c;
    };
    p.register = p.registerObsidianProtocolHandler = () => {};
    p.loadData = async () => ({ language, research: { pins: [{ q: 'example' }] } });
    p.app = { workspace: { onLayoutReady() {} } };
    p.showDesk = async () => ({ view });
    await p.onload();
    view.deskSearch = {
      focus() {
        count++;
      },
    };
    const chinese = language === 'zh-CN';
    assert.equal(
      view.getDisplayText(),
      chinese ? '图谱搜索与时间轴' : require('../manifest.json').name
    );
    assert.deepEqual(Object.keys(commands), [
      'search-vault',
      'open',
      'from-note',
      'toggle-startup',
    ]);
    assert.equal(ribbon.icon, view.getIcon());
    assert.equal(ribbon.title, chinese ? '图谱搜索与时间轴' : view.getDisplayText());
    assert.equal(
      commands['search-vault'].name,
      chinese ? '图谱搜索并按时间轴回放' : 'Search notes on the graph'
    );
    assert.equal(commands.open.name, chinese ? '打开知识库仪表盘' : 'Open dashboard');
    await ribbon.callback();
    await commands['search-vault'].callback();
    assert.equal(count, 2);
    assert.deepEqual(p.research.pins, [{ q: 'example' }]);
  }
});
test('Vault startup waits for layout, opens once, reuses restored tabs and honors the switch', async () => {
  const Plugin = loadDashboardPlugin();
  let setting = { autoOpen: true },
    opened = 0,
    revealed = 0,
    ready;
  const leaves = [],
    commands = {};
  const boot = async () => {
    const p = new Plugin();
    p.registerView = p.addRibbonIcon = p.register = p.registerObsidianProtocolHandler = () => {};
    p.addCommand = (c) => {
      commands[c.id] = c.callback;
    };
    p.loadData = async () => setting;
    p.saveData = async (s) => {
      setting = s;
    };
    p.app = {
      workspace: {
        onLayoutReady(fn) {
          ready = fn;
        },
        getLeavesOfType(t) {
          return leaves.filter((l) => l.type === t);
        },
        getLeaf(mode) {
          assert.equal(mode, 'tab');
          opened++;
          return {
            async setViewState(s) {
              await Promise.resolve();
              this.type = s.type;
              leaves.push(this);
            },
          };
        },
        async revealLeaf(leaf) {
          assert.equal(leaf, leaves[0]);
          revealed++;
        },
      },
    };
    await p.onload();
  };
  await boot();
  assert.equal(opened, 0);
  await Promise.all([ready(), commands.open()]);
  assert.equal(opened, 1);
  assert.equal(revealed, 1);
  await boot();
  await ready();
  assert.equal(revealed, 2);
  assert.equal(opened, 1);
  await commands['toggle-startup']();
  assert.equal(setting.autoOpen, false);
  leaves.length = 0;
  await boot();
  await ready();
  assert.equal(opened, 1);
  await commands.open();
  assert.equal(opened, 2);
});

test('The dashboard displays the in-memory index before config reads resolve', async () => {
  const Plugin = loadDashboardPlugin(),
    plugin = new Plugin();
  let view,
    finishRead,
    painted = false;
  plugin.registerView = (id, create) => {
    view = create();
  };
  plugin.addCommand =
    plugin.addRibbonIcon =
    plugin.register =
    plugin.registerObsidianProtocolHandler =
      () => {};
  plugin.loadData = async () => ({ autoOpen: false });
  plugin.app = { workspace: { onLayoutReady() {} } };
  await plugin.onload();
  const pending = new Promise((resolve) => {
    finishRead = resolve;
  });
  Object.assign(view, {
    serial: 0,
    alive: true,
    record() {},
    renderDesk() {
      painted = true;
    },
    drawFlow() {},
    wrap: {
      querySelectorAll() {
        return [];
      },
    },
    app: {
      vault: {
        getMarkdownFiles: () => files,
        getFiles: () => files,
        configDir: '.obsidian',
        adapter: { read: () => pending, exists: async () => true },
      },
      metadataCache: { getFileCache: () => ({}), resolvedLinks: {} },
    },
  });
  const ready = view.reloadData('Open vault');
  assert(painted);
  assert.equal(view.data.nodes.length, 4);
  view.graph = { paint() {}, destroy() {} };
  finishRead(JSON.stringify({ colorGroups: [{ query: 'path:"notes"', color: { rgb: 255 } }] }));
  await ready;
  assert.equal(view.skills.CLI, false);
  plugin.options.checkSkills = true;
  await view.reloadData('Manual refresh');
  assert.equal(view.skills.CLI, true);
  assert.equal(view.node.color, '#0000ff');
});

test('The launcher reopens a closed dashboard with startup off and ignores URI input', async () => {
  const Plugin = loadDashboardPlugin(),
    p = new Plugin();
  let uri, dispose;
  const shown = [];
  p.registerView = p.addRibbonIcon = p.addCommand = () => {};
  p.register = (fn) => {
    dispose = fn;
  };
  p.registerObsidianProtocolHandler = (action, fn) => {
    assert.equal(action, 'note-graph-replay');
    uri = fn;
  };
  p.app = { workspace: { onLayoutReady: (fn) => fn() } };
  p.loadData = async () => ({ autoOpen: false });
  p.openDesk = async (...args) => {
    shown.push(args);
  };
  await p.onload();
  assert.equal(shown.length, 0);
  uri({ file: 'test.md', command: 'ignored' });
  assert.deepEqual(shown, [[]]);
  dispose();
  uri({});
  assert.equal(shown.length, 1);
});

const { dating, parseDate, chronicle, moment, restore } = require('../src/timeline');
test('Valid dates normalize to Shanghai, preserving precision and rejecting rollover', () => {
  assert.deepEqual(parseDate('2023-12-17T23:43:18Z', 'created'), {
    day: '2023-12-18',
    time: '07:43:18',
    source: 'created',
  });
  assert.equal(parseDate('2024-02-29').time, '');
  assert.equal(parseDate('2024-02-29 01:02').time, '01:02');
  for (const v of [
    '2023-02-29',
    '2023-13-01',
    '{{date}}',
    '2023-02-01T24:59',
    '2023-02-01T19:00+15:00',
    undefined,
  ])
    assert.equal(parseDate(v), null);
});
test('Creation sources are explicit. Modification time and research dates never control birth', () => {
  const f = {
    path: 'a.md',
    basename: '202109231617_test',
    stat: { ctime: Date.UTC(2023, 7, 1), mtime: Date.UTC(2023, 10, 1) },
  };
  assert.equal(
    dating(f, { created: '2024-01-12', created_at: '2024-01-12T13:45' }).created.source,
    'created_at'
  );
  assert.equal(
    dating(f, { created: '2024-01-12', created_at: '2024-11-13T16:00' }).created.day,
    '2024-01-12'
  );
  assert.deepEqual(dating(f, { created: '?', updated: '2023-01-03' }).created, {
    day: '2021-09-23',
    time: '16:17',
    source: 'File name',
  });
  assert.equal(dating({ ...f, basename: 'B' }).created.source, 'File creation');
  assert.equal(dating({ ...f, basename: 'B', stat: { mtime: 123 } }).created, null);
  assert.equal(dating(f, { year: 2023 }).paper, false);
  assert.equal(
    dating(f, { type: 'paper', year: 2024, publication_year: 2020 }).published.day,
    '2020'
  );
});
function chronoExample() {
  const meta = [
    { type: 'paper', created: '2022-11-12T08:00', year: 2018 },
    { type: 'paper', created: '2022-11-12T08:01', year: 2018 },
    { type: 'paper', created: '2022-11-12T08:01' },
    { created: '2023-02-10' },
  ];
  return snapshot(
    files,
    { [a]: { [b]: 1, [c]: 1 }, [d]: { [a]: 1 } },
    (f) => ({ frontmatter: meta[files.indexOf(f)] }),
    []
  );
}
test('Sparse active days compress gaps, tied timestamps enter together and edges wait for both endpoints', () => {
  const c = chronicle(chronoExample(), 'all');
  assert.equal(c.days.length, 2);
  assert.equal(moment(c, 0).count, 1);
  assert.equal(moment(c, 0).links, 0);
  assert.equal(moment(c, c.nodes[1].at).count, 3);
  assert.equal(moment(c, c.nodes[1].at).links, 2);
  assert.equal(moment(c, c.days[1].start).count, 4);
  assert.equal(moment(c, c.days[1].start).links, 3);
  assert.equal(moment(c, restore(c, { day: '2023-02-10', fraction: 0.3 })).day.index, 1);
  assert.equal(moment(c, 0).count, 1);
});
test('Annual mode contains only explicitly dated literature, never substitutes note creation', () => {
  const g = chronoExample(),
    p = chronicle(g, 'published'),
    lit = chronicle(g, 'papers');
  assert.equal(p.nodes.length, 2);
  assert.equal(p.days[0].day, '2018');
  assert.equal(p.undated.length, 1);
  assert.equal(moment(p, 0).links, 1);
  assert.equal(lit.nodes.length, 3);
  assert.equal(lit.edges.length, 2);
  assert.equal(moment(chronicle(example(), 'published'), 100).count, 0);
});

test('Titles and domains distinguish multiple notes for the same paper', () => {
  const f = { path: 'Papers/A/README.md', basename: 'README' };
  const g = snapshot(
    [f, ...files],
    {},
    (a) => ({
      frontmatter:
        a === f ? {} : { type: 'paper', paper_title: 'Paper full title', title: 'Short' },
    }),
    []
  );
  assert.equal(g.nodes[0].caption, 'A / README');
  assert.equal(g.nodes[1].caption, 'Paper full title');
  assert.equal(g.nodes[0].dates.paper, true);
});
test('An active day with 320 notes can be rewound and replayed without stale links', () => {
  const fs = Array.from({ length: 320 }, (_, i) => ({
    path: 'papers/' + i + '.md',
    basename: String(i),
  }));
  const links = Object.fromEntries(fs.slice(1).map((f) => [f.path, { [fs[0].path]: 1 }]));
  const g = snapshot(
    fs,
    links,
    (f) => ({
      frontmatter: {
        type: 'paper',
        created:
          '2023-10-28T' +
          String(Math.floor(Number(f.basename) / 60)).padStart(2, '0') +
          ':' +
          String(Number(f.basename) % 60).padStart(2, '0'),
      },
    }),
    []
  );
  const story = chronicle(g, 'papers');
  assert.equal(story.days.length, 1);
  for (const limit of [1, 160, 320, 1, 320]) {
    const m = moment(story, story.nodes[limit - 1].at);
    assert.deepEqual([m.count, m.links], [limit, limit - 1]);
  }
});

test('Personal timeline separates evidence, estimates, unknowns and present-day links', () => {
  const g = example();
  g.nodes[0].history = {
    day: '2015-03-10',
    grade: 'Estimated',
    via: '手册日期',
    verified: { day: '2023-09-04', grade: 'Recorded', via: '转存' },
  };
  g.nodes[1].history = {
    day: '2020-06-03',
    grade: 'Estimated',
    via: '图组',
    verified: { day: '2023-05-04', grade: 'Historical evidence', via: '清单' },
  };
  g.nodes[2].history = { day: '', verified: null };
  const p = chronicle(g, 'history'),
    s = chronicle(g, 'verified');
  assert.deepEqual(
    p.days.map((d) => d.day),
    ['2015-03-10', '2020-06-03', 'Undated']
  );
  assert.deepEqual(
    s.days.map((d) => d.day),
    ['2023-05-04', '2023-09-04', 'Undated']
  );
  assert.equal(moment(p, 0).links, 0);
  assert.equal(moment(p, p.days[1].start).links, 2);
  assert.equal(moment(p, p.total).links, 3);
  assert.equal(moment(p, p.total).count, 4);
  assert.equal(moment(p, restore(p, { day: 'Undated', fraction: 0.5 })).count, 4);
});
test('New files do not inherit their file dates on a history axis', () => {
  const fs = [
    { basename: '20220607_abc', path: '20220607_abc.md' },
    { basename: 'undated', path: 'undated.md' },
  ].map((f) => ({ ...f, stat: { ctime: Date.UTC(2023, 0, 1), mtime: Date.UTC(2023, 2, 1) } }));
  const g = snapshot(fs, {}, () => ({ frontmatter: { type: 'paper' } }), []);
  for (const [mode, day] of [
    ['files', '2023-01-01'],
    ['activity', '2023-03-01'],
    ['papersHistory', '2022-06-07'],
    ['verified', 'Undated'],
  ]) {
    assert.equal(chronicle(g, mode).days[0].day, day);
  }
  assert.equal(chronicle(g, 'history').days.at(-1).day, 'Undated');
});
test('Read-only sidecar rejects traversal, stale content and phantom notes, checks migrated bytes', async () => {
  const { reconcile } = require('../src/history');
  const blob = Buffer.from('a'),
    sha256 = require('node:crypto').createHash('sha256').update(blob).digest('hex');
  const row = { bytes: 1, ms: 1, sha256 };
  const accessed = [];
  const vault = {
    getMarkdownFiles: () =>
      ['old.md', 'copied.md', 'edit.md'].map((path) => ({ path, stat: { mtime: 5, size: 1 } })),
    adapter: {
      stat: async (p) => {
        accessed.push(p);
        return p === 'old.md' ? null : { type: 'file', size: 1, mtime: 5 };
      },
      readBinary: async (p) => (p === 'edit.md' ? Buffer.from('b') : blob),
    },
  };
  const before = globalThis.crypto;
  if (!before)
    Object.defineProperty(globalThis, 'crypto', {
      value: require('node:crypto').webcrypto,
      configurable: true,
    });
  const { files, rows } = await reconcile(vault, {
    records: {
      '../bad.md': row,
      'a/.hidden/b.md': row,
      'new.md': row,
      'copied.md': row,
      'edit.md': row,
    },
  });
  assert.deepEqual(files.map((f) => f.path).sort(), ['copied.md', 'edit.md', 'new.md']);
  assert.deepEqual([...rows.keys()].sort(), ['copied.md', 'new.md']);
  assert.equal(accessed.length, 4);
  assert.ok(files.find((f) => f.path === 'new.md').pending);
  if (!before) delete globalThis.crypto;
});

test('Language selector updates live views, settings, commands and ribbon without changing saved searches', async () => {
  const Plugin = loadDashboardPlugin();
  const p = new Plugin();
  const commands = new Map();
  let tab,
    view,
    ribbon,
    saved,
    fail = false,
    updates = 0,
    renders = 0;
  const research = {
    pins: [{ q: 'Search', domain: 'Notes', kind: 'Paper', mode: 'mix' }],
    bag: [{ text: 'Open', tag: 'Evidence' }],
  };
  p.loadData = async () => ({ research: structuredClone(research) });
  p.saveData = async (data) => {
    if (fail) throw new Error('disk full');
    saved = structuredClone(data);
  };
  p.addCommand = (c) => {
    assert(!commands.has(c.id));
    commands.set(c.id, c.name);
  };
  p.removeCommand = (id) => assert(commands.delete(id));
  p.register = p.registerObsidianProtocolHandler = () => {};
  p.registerView = (_, create) => {
    view = create();
  };
  p.addRibbonIcon = (_, label) => {
    ribbon = label;
    return {
      setAttribute(k, v) {
        if (k === 'aria-label') ribbon = v;
      },
    };
  };
  p.addSettingTab = (t) => {
    tab = t;
    t.display = () => renders++;
    t.update = () => updates++;
  };
  p.app = {
    workspace: {
      onLayoutReady() {},
      getLeavesOfType() {
        return [{ view }];
      },
    },
  };
  await p.onload();
  view.alive = true;
  const screens = [];
  view.refreshLanguage = () => {
    screens.push(p.tr('Replay results'));
  };
  function menu() {
    const control = {
      options: {},
      addOption(k, v) {
        this.options[k] = v;
        return this;
      },
      setValue(v) {
        this.value = v;
        return this;
      },
      setDisabled(v) {
        this.disabled = v;
        return this;
      },
      onChange(fn) {
        this.change = fn;
        return this;
      },
    };
    tab.getSettingDefinitions()[0].render({
      addDropdown(fn) {
        fn(control);
      },
    });
    return control;
  }
  const initial = menu();
  assert.equal(initial.value, 'en');
  assert.deepEqual(initial.options, { en: 'English', 'zh-CN': '简体中文' });
  await initial.change('zh-CN');
  assert.equal(menu().value, 'zh-CN');
  assert.equal(commands.get('open'), '打开知识库仪表盘');
  assert.equal(ribbon, '图谱搜索与时间轴');
  assert.equal(saved.language, 'zh-CN');
  assert.deepEqual(saved.research.pins, research.pins);
  assert.deepEqual(saved.research.bag, research.bag);
  assert(
    tab
      .getSettingDefinitions()
      .every((r) => /[\u4e00-\u9fff]/.test(r.name) && /[\u4e00-\u9fff]/.test(r.desc))
  );
  assert.equal(p.tr('No backlinks'), '没有反向链接');
  assert.equal(p.tr('Open note'), '打开笔记');
  assert.equal(p.tr('Note history'), '笔记历史');
  assert.match(promptFor('Markdown', example().nodes[0], p.tr), /不要写入文件/);
  fail = true;
  const previous = menu();
  await previous.change('en');
  assert.equal(previous.value, 'zh-CN');
  assert.equal(previous.disabled, false);
  assert.equal(p.options.language, 'zh-CN');
  fail = false;
  await menu().change('en');
  assert.equal(saved.language, 'en');
  assert.equal(tab.getSettingDefinitions()[0].name, 'Language');
  assert.equal(commands.get('open'), 'Open dashboard');
  assert.equal(ribbon, require('../manifest.json').name);
  assert.deepEqual(screens, ['回放结果', 'Replay results']);
  assert.equal(renders, 2);
  assert.equal(updates, 2);
});
