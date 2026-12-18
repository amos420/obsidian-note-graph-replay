'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const s = require('../src/search');
const a = {
  n: { f: { path: 'a.md', stat: { size: 22, mtime: 1 } } },
  path: 'a.md',
  day: '2015-03-10',
  type: '论文',
  t: 'paper',
  head: 'a.md',
  names: ['a'],
  tags: ['test'],
};
test('Field rules, phrase, exclusion, and missing dates', () => {
  const q = s.parse(
    'path:a tag:test type:paper before:2016-01-01 after:2015-03-10 "hello World" -other'
  );
  assert.equal(q.accept(a), true);
  assert.equal(q.accept({ ...a, day: 'Undated' }), false);
  assert.deepEqual(q.words, ['hello world']);
  assert.deepEqual(q.omit, ['other']);
  assert.throws(() => s.parse('before:2015-02-29'));
});
test('YAML and repeated heading are skipped in favor of the live paragraph', () => {
  assert.equal(s.locate('---\r\ntitle: 示例\r\n---\r\n# 示例\r\n\r\n正文示例。', ['示例']).line, 6);
  assert.equal(s.locate('标题\n原文片段', ['x'], '原文片段').line, 2);
});
test('No vector requests to external providers', () => {
  const app = {
    plugins: {
      plugins: {
        'vault-curate': {
          provider: { bootWorker() {} },
          store: {},
          settings: { embeddingProvider: 'http' },
          search() {
            throw Error('should not call');
          },
        },
      },
    },
  };
  assert.equal(s.vectorBackend(app), null);
});
test('All-time vector results intersect the live file set', async () => {
  let scope;
  const app = {
    vault: { cachedRead: async () => '原文片段' },
    plugins: {
      plugins: {
        'vault-curate': {
          provider: { bootWorker() {} },
          store: {},
          settings: { embeddingProvider: 'wasm' },
          search: async (t, o) => {
            scope = o.scope;
            return [{ path: 'a.md' }, { path: 'old.md' }];
          },
        },
      },
    },
  };
  const rows = await s.semantic(
    {
      contentEl: { ownerDocument: { defaultView: { setTimeout, clearTimeout } } },
      app,
      owner: { options: { vectors: true } },
    },
    [a],
    s.parse('问题'),
    () => true
  );
  assert.equal(rows.length, 1);
  assert.equal(scope, 'all');
  assert.equal(s.merge(new Map([['a.md', { ...a, rank: 2 }]]), rows, 'relevance').length, 1);
});
test('Read-only fallback for missing SQLite handles title-only exclusions and exact match', async () => {
  const view = { app: { vault: { adapter: {}, cachedRead: async () => 'unknown abcdef' } } };
  for (const [term, mode, n] of [
    ['abc', 'body', 1],
    ['unknown -abc', 'exact', 0],
    ['abc -other', 'title', 0],
    ['a -other', 'title', 1],
  ]) {
    const r = await s.exact(view, [a], s.parse(term), mode, () => true);
    assert.equal(r.out.size, n);
  }
});

test('Publication years are visible without inventing a note creation date', () => {
  const { describe } = require('../src/search');
  const view = { app: { metadataCache: { getFileCache: () => null } } };
  const note = {
    f: { path: 'Review.md' },
    name: 'Review',
    caption: 'Review',
    dates: { paper: true, published: { day: '2017' } },
  };
  const row = describe(view, note);
  assert.equal(row.day, 'Undated');
  assert.equal(row.dateLabel, 'Published 2017');
  assert.equal(row.shortDate, 'Pub. 2017');
  assert.equal(describe(view, { ...note, dates: {} }).dateLabel, 'Undated');
});
