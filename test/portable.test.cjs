'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const s = require('../src/search');
const { snapshot } = require('../src/core');
const { assign } = require('../src/blocks');
const { dating } = require('../src/timeline');
test('Two connected topics in a single folder form separate blocks deterministically', () => {
  const files = Array.from({ length: 8 }, (_, i) => ({ basename: 'n' + i, path: 'n' + i + '.md' }));
  const edges = Object.fromEntries(
    files.map((f, i) => [
      f.path,
      Object.fromEntries(
        files
          .filter((g, j) => i !== j && (i < 4 === j < 4 || (i === 3 && j === 4)))
          .map((g) => [g.path, 1])
      ),
    ])
  );
  const run = (fs) => {
    const data = snapshot(fs, edges, () => ({}), []);
    assign(data, new Map(), {});
    assert.equal(data.blocks.count, 2);
    return files.map((f) => data.byPath.get(f.path).block.id);
  };
  const labels = run(files);
  assert.deepEqual(labels, run([...files].reverse()));
  assert.equal(labels[0], labels[3]);
  assert.notEqual(labels[3], labels[4]);
});
test('An optional SQL mirror is read-only and a stale note falls back to current Markdown', async (t) => {
  const DB = require('node:sqlite').DatabaseSync;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dashboard-test-'));
  const file = path.join(dir, 'example.sqlite');
  t.after(() => {
    fs.rmSync(file, { force: true });
    fs.rmdirSync(dir);
  });
  const db = new DB(file);
  try {
    db.exec(
      "CREATE TABLE meta(key TEXT,value TEXT); INSERT INTO meta VALUES('version','1'); CREATE TABLE files(path TEXT,size INT,mtime_ns INTEGER); INSERT INTO files VALUES('a.md',4,1000000),('b.md',4,5000000); CREATE VIRTUAL TABLE fts USING fts5(path UNINDEXED,body,tokenize='trigram'); INSERT INTO fts VALUES('a.md','moon'),('b.md','mist');"
    );
  } finally {
    db.close();
  }
  const before = fs.readFileSync(file),
    reads = [];
  const view = {
    owner: { options: { indexFile: 'example.sqlite' } },
    app: {
      vault: {
        adapter: { getBasePath: () => dir },
        cachedRead: async (f) => {
          reads.push(f.path);
          return 'moon';
        },
      },
    },
  };
  const rows = ['a.md', 'b.md'].map((path) => ({
    n: { f: { path, stat: { size: 4 } } },
    mtime: 1,
    path,
    head: path,
    names: [path],
  }));
  const result = await s.exact(view, rows, s.parse('moon'), 'body', () => true);
  assert.equal(result.out.size, 2);
  assert.equal(result.indexed, 1);
  assert.deepEqual(reads, ['b.md']);
  const child = path.join(dir, 'vault');
  fs.mkdirSync(child);
  try {
    view.app.vault.adapter.getBasePath = () => child;
    view.owner.options.indexFile = '../example.sqlite';
    const outside = await s.exact(view, rows, s.parse('moon'), 'body', () => true);
    assert.equal(outside.indexed, 0);
    assert.equal(outside.scanned, 2);
  } finally {
    fs.rmdirSync(child);
  }
  assert.deepEqual(fs.readFileSync(file), before);
});
test('Activity and external integrations are opt-in. Path escapes are rejected', () => {
  const Module = require('node:module'),
    load = Module._load;
  try {
    Module._load = function (name, ...a) {
      return name === 'obsidian' ? { PluginSettingTab: class {} } : load.call(this, name, ...a);
    };
    const { options, relativePath, Preferences } = require('../src/settings');
    const opt = options({ communityFile: '../unsafe.json' });
    for (const k of ['vectors', 'autoOpen', 'persistActivity', 'checkSkills'])
      assert.equal(opt[k], false);
    const rows = new Preferences({}, { options: opt }).getSettingDefinitions();
    assert.equal(rows[0].name, 'Language');
    assert.equal(opt.language, 'en');
    assert.equal(rows.length, 9);
    assert.equal(new Set(rows.map((r) => r.name)).size, 9);
    assert.ok(rows.every((r) => r.name && r.desc && typeof r.render === 'function'));
    assert.equal(opt.communityFile, '');
    for (const bad of ['../sample', 'a/../../b', '/absolute', 'C:\\outside', 'a/.private', 'x//y'])
      assert.throws(() => relativePath(bad));
    assert.equal(relativePath('Folder\\group.json', '.json'), 'Folder/group.json');
  } finally {
    Module._load = load;
  }
});
test('Local vector searches never run without explicit opt-in', async () => {
  let queries = 0;
  const v = {
    provider: { bootWorker() {} },
    store: {},
    settings: { embeddingProvider: 'wasm' },
    search() {
      queries++;
      return [];
    },
  };
  const app = { plugins: { plugins: { 'vault-curate': v } } };
  await assert.rejects(
    s.semantic({ app, owner: { options: { vectors: false } } }, [], s.parse('test'), () => true)
  );
  assert.equal(queries, 0);
});
test('Daily notes recognize ISO names and date frontmatter', () => {
  const file = { path: '2024-04-18.md', basename: '2024-04-18' };
  assert.equal(dating(file).created.day, '2024-04-18');
  assert.equal(dating(file, { date: '2023-04-18' }).created.day, '2023-04-18');
});
