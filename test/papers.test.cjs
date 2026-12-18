'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { build: sample, save } = require('../examples/papers.cjs');
const { chronicle, searchMode } = require('../src/timeline');
const { snapshot } = require('../src/core');
const { assign } = require('../src/blocks');
const { describe, parse, exact, merge } = require('../src/search');
test('Rebuild the paper graph, replay it and reproduce both searches', async () => {
  const notes = sample(),
    byPath = new Map(notes.map((n) => [n.path, n]));
  assert.equal(byPath.size, 1517);
  const files = notes.map((n) => ({
    path: n.path,
    basename: n.name,
    stat: { mtime: 0 },
  }));
  const links = Object.fromEntries(
    notes.map((n) => [
      n.path,
      Object.fromEntries(
        n.links.map((p) => {
          assert(byPath.has(p));
          return [p, 1];
        })
      ),
    ])
  );
  const cache = (f) => ({
    frontmatter: {
      publication_year: byPath.get(f.path).year,
      paper_title: byPath.get(f.path).title,
      type: 'paper',
    },
  });
  const data = snapshot(files, links, cache);
  assert.equal(data.edges.length, 14631);
  assign(data, new Map(), {});
  assert.equal(data.blocks.count, 8);
  const view = {
    app: {
      metadataCache: { getFileCache: cache },
      vault: { cachedRead: async (f) => byPath.get(f.path).text },
    },
  };
  const rows = data.nodes.map((n) => describe(view, n));
  const search = async (text, mode = 'mix') => {
    const q = parse(text);
    const results = await exact(view, rows.filter(q.accept), q, mode, () => true);
    return merge(results.out, [], 'relevance');
  };

  const graph = chronicle(data, 'published');
  assert.equal(graph.nodes.length, 1517);
  assert.equal(graph.days.length, 14);
  assert.equal(graph.days[0].day, '2012');
  assert.equal(graph.days.at(-1).day, '2025');
  assert.equal(new Set(notes.map((n) => n.doi)).size, notes.length);
  assert.equal(new Set(notes.map((n) => n.id)).size, notes.length);
  assert.equal(new Set(notes.map((n) => n.name.toLowerCase())).size, notes.length);
  const byName = new Map(notes.map((n) => [n.name, n]));
  for (const note of notes) {
    assert.match(note.doi, /^10[.][0-9]+\//);
    assert.equal(note.links.length, new Set(note.links).size);
    for (const to of note.links) assert(to !== note.path && byPath.get(to).year <= note.year);
    const links = [...note.text.matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => byName.get(m[1]).path);
    assert.deepEqual(links, note.links);
  }
  const focus = data.nodes.find((n) => n.caption === 'Attention Is All You Need');
  assert.equal(focus.incoming.length, 184);
  assert.equal(focus.outgoing.length, 4);
  assert.equal(new Set(focus.incoming.map((n) => n.domain)).size, 8);
  for (const id of ['W2963341956', 'W3094502228']) {
    assert(notes.find((n) => n.id === id).verified.W2626778328.includes('#page='));
  }
  assert.equal((await search('Transformer', 'title')).length, 72);
  const full = await search('Transformer');
  const att = await search('"Attention Is All You Need"');
  assert.equal(full.length, 417);
  assert.equal(att.length, 185);
  assert.equal(att[0].n, focus);
});
test('The archive generator never overwrites an existing folder', () => {
  assert.throws(() => save(__dirname), { code: 'EEXIST' });
});

test('Preserve the paper timeline on searches without dropping mixed or undated matches', () => {
  const paper = { dates: { paper: true, published: { day: '2017' } } };
  const hits = new Set([paper]);
  assert.equal(searchMode('published', 'files', hits), 'published');
  assert.equal(searchMode('published', 'files', null), 'published');
  assert.equal(searchMode('files', 'files', hits), 'files');
  hits.add({ dates: { paper: true, published: null } });
  assert.equal(searchMode('published', 'files', hits), 'files');
  assert.equal(searchMode('published', 'history', [{ dates: {} }]), 'history');
});
