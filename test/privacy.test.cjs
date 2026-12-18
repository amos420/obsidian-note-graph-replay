'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { extract, clipping } = require('../src/clip');
const { vectorBackend } = require('../src/search');

test('Clipboard HTML reaches the Markdown converter as inert, allowlisted markup', () => {
  const html =
    '<article><h1>Paper &amp; data</h1><div style="background:url(https://example.org/)">' +
    '<style>body{}</style><img src="https://example.org/pixel"><svg><script>oops()</script></svg>' +
    '<form><input value="hidden"></form><iframe src="https://example.org/"></iframe>' +
    '<b onclick="oops()">Text</b><a href="https://example.org/read">Read</a>' +
    '<a href="file:example">File</a><a href="javascript:alert(0)">JS</a><a href="https://reader@example.org/">User</a>' +
    '<span>&lt;img src=&quot;none&quot;&gt;</span></div></article>';
  const result = extract(html, '', (s) => {
    assert.match(s, /<b>Text<\/b><a href="https:\/\/example.org\/read">Read<\/a>/);
    assert.match(s, /<a>File<\/a><a>JS<\/a><a>User<\/a>/);
    assert.doesNotMatch(
      s,
      /<img|<form|<iframe|<svg|style=|onclick|javascript:|file:|reader@|<script/
    );
    return '**Text**';
  });
  assert.deepEqual(result, { title: 'Paper & data', content: '**Text**', engine: 'Markdown' });
});
test('Plain text fallback and clipping cannot embed an external image', () => {
  assert.equal(extract('<div>Sample</div>', 'Text', () => '').content, 'Text');
  assert.equal(extract('<p>Text</p>', '', () => '').content, 'Text');
  assert.throws(() => clipping('Test', 'https://reader@example.org', 'Text'));
  const note = clipping('Test', '', '![example](https://example.org/test.png)');
  assert.match(note, /\\!\[example\]/);
});
test('The optional vector backend refuses remote providers even when enabled', () => {
  const instance = {
    settings: { embeddingProvider: 'http' },
    provider: { bootWorker() {} },
    store: {},
    search() {},
  };
  assert.equal(vectorBackend({ plugins: { plugins: { 'vault-curate': instance } } }), null);
});
