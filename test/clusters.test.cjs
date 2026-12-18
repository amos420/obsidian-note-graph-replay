'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const { readGroups, assign } = require('../src/blocks');
const { prepare, project, badges } = require('../src/clouds');
const node = (name, i) => ({
  f: { path: name + '.md', stat: { mtime: 1 } },
  domain: name.split('/')[0],
  adj: new Set(),
  history: { sha256: 'h' + i },
});
test('Only supported community members or corroborated changes remain. Missing cache still works.', async () => {
  const nodes = ['a/1', 'b/2', 'c/3', 'd/4', 'e/5'].map(node);
  const doc = {
    communities: [
      { id: 'group', label: '同主题', members: nodes.slice(0, 4).map((n) => n.f.path) },
    ],
    note_states: { 'a/1.md': { hash: 'h0' }, 'b/2.md': { hash: 'h1' } },
  };
  const hints = await readGroups(
    { adapter: { read: async () => JSON.stringify(doc) } },
    'groups.json'
  );
  nodes[2].adj.add(nodes[0]);
  nodes[4].adj = new Set(nodes.slice(0, 2));
  const data = { nodes };
  assign(data, hints, {});
  assert.equal(nodes[2].block, nodes[0].block);
  assert.notEqual(nodes[3].block, nodes[0].block);
  assert.equal(nodes[4].block, nodes[0].block);
  assert.equal(data.blocks.snapshot, 2);
  const empty = await readGroups({ adapter: { read: async () => '{' } }, 'groups.json');
  assert.equal(empty.size, 0);
  assign(data, empty, {});
  assert.ok(nodes.every((n) => n.block));
  const row = new Float32Array([0, 1]);
  const store = {
    listNoteMtimes: () => nodes.map((n, i) => ({ path: n.f.path, mtime: i === 4 ? 8 : 1 })),
    getAllBodyVecs: () => new Map(nodes.map((n) => [n.f.path, row])),
  };
  const backend = {
    store,
    settings: { embeddingProvider: 'wasm' },
    provider: { bootWorker() {} },
    search() {},
  };
  assign(data, hints, { plugins: { plugins: { 'vault-curate': backend } } });
  assert.equal(data.blocks.vectors, 4);
  assert.deepEqual([...row], [0, 1]);
});
test('Motion is bounded and respects visible prefixes on each desktop layout', () => {
  for (const [w, h] of [
    [725, 279],
    [494, 195],
    [1000, 530],
  ]) {
    let nodes = Array.from({ length: 2048 }, (_, i) => ({
      n: node('folder' + (i % 32) + '/' + i, i),
      i,
      at: i,
      links: [],
    }));
    const c = { nodes, edges: [] };
    prepare(c, w, h);
    assert.equal(c.clouds.length, 32);
    for (const [count, clock] of [
      [13, 13],
      [428, 50000],
      [2048, 30000],
      [2048, 700000],
    ]) {
      project(c, { count }, count, clock, false, 1, 0, 0, 1);
      assert.equal(
        c.clouds.reduce((s, a) => s + a.count, 0),
        count
      );
      for (const t of nodes.slice(0, count)) {
        let a = t.cloud;
        assert.ok(t.x >= 0 && t.x < w && t.y >= 0 && t.y < h);
        assert.ok(Math.hypot((t.x - a.cx) / a.rx, (t.y - a.cy) / a.ry) < 1);
      }
      for (const a of c.clouds)
        for (const b of c.clouds)
          if (a !== b)
            assert.ok(Math.hypot((a.cx - b.cx) / (a.rx + b.rx), (a.cy - b.cy) / (a.ry + b.ry)) > 1);
    }
    const ctx = new Proxy(
      { measureText: (s) => ({ width: s.length * 6 }) },
      { get: (o, k) => o[k] || (() => {}) }
    );
    const hit = new Set([nodes[0].n, nodes[128].n]);
    project(c, { count: 90 }, 90, 1000, false, 1, 0, 0, 1);
    const tags = badges(ctx, c, [], w, h, 1, hit, null, null);
    assert.equal(tags.length, 1);
    assert.equal(tags[0].a.hits, 1);
  }
});
test('Empty and single-note collections are drawable', () => {
  for (const nodes of [[], [{ n: node('root/only', 0), i: 0, at: 0, links: [] }]]) {
    const c = { nodes, edges: [] };
    prepare(c, 700, 270);
    project(c, { count: nodes.length }, 0, 0, true, 1, 0, 0, 1);
    assert.equal(c.clouds.length, nodes.length);
    if (nodes.length) assert.equal(c.nodes[0].x, 350);
  }
});
