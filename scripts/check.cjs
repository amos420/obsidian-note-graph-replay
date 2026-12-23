'use strict';
const fs = require('node:fs'),
  assert = require('node:assert/strict');
const m = require('../manifest.json'),
  pkg = require('../package.json');
assert.equal(m.id, pkg.name);
assert.match(m.name, /^[A-Za-z0-9 ()+-]+$/, 'Use directory-compatible name characters');
assert.equal(m.version, pkg.version);
const lock = require('../package-lock.json');
assert.equal(lock.version, m.version);
assert.equal(lock.packages[''].version, m.version);
const versions = require('../versions.json');
assert.equal(versions[m.version], m.minAppVersion);
assert.equal(Object.keys(versions).at(-1), m.version, 'Check the latest compatibility entry');
if (process.env.GITHUB_REF_TYPE === 'tag') {
  assert.equal(process.env.GITHUB_REF_NAME, m.version, 'Release tag must match manifest');
}
for (const file of ['README.md', 'README.zh-CN.md']) {
  const guide = fs.readFileSync(file, 'utf8');
  assert(guide.split('\n')[0].includes(m.name), 'Check the display name in ' + file);
  const link = guide.match(/^\[plugin\]: (.+)$/m)?.[1];
  assert.equal(
    link,
    `https://github.com/amos420/obsidian-note-graph-replay/releases/download/${m.version}/${m.id}-${m.version}.zip`,
    'Check the plugin download in ' + file
  );
}
const files = ['main.js', 'manifest.json', 'styles.css', 'NOTICE.txt', 'LICENSE'];
for (const file of files) {
  const s = fs.readFileSync('dist/' + file, 'utf8');
  assert(s.length > 0, file);
  assert(
    !/([a-z]:[\\/]users[\\/]|\/Users\/[a-z0-9._-]+\/|\/home\/[a-z0-9._-]+\/|gh[pousr]_[A-Za-z0-9]{28,}|github_pat_[A-Za-z0-9_]{35,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/i.test(
      s
    ),
    'Unexpected local path or secret in ' + file
  );
}
const js = fs.readFileSync('dist/main.js', 'utf8');
assert(js.includes('require("obsidian")'));
assert(!js.includes('sourceMappingURL='));
assert(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(m.id) && !m.id.includes('obsidian'));
assert(/^\d+\.\d+\.\d+$/.test(m.version));
assert(m.description.length <= 250 && m.description.endsWith('.'));
assert.equal(m.isDesktopOnly, true);
assert.equal(m.author, 'amos420');
assert.deepEqual(
  require('../manifest.json'),
  JSON.parse(fs.readFileSync('dist/manifest.json', 'utf8'))
);
// Check the complete executable, including transitive dependencies.
assert(
  !/\b(?:fetch|requestUrl|sendBeacon|XMLHttpRequest|WebSocket|EventSource|importScripts|RTCPeerConnection)\b/.test(
    js
  ),
  'Review network API in bundle'
);
assert(
  !/\b(?:node:)?(?:child_process|node:net|node:http|node:https|node:tls)\b/.test(js),
  'Unexpected system or network access'
);
assert(
  !/(@import|url\s*\(\s*['"]?\s*(?:https?:|\/\/))/i.test(
    fs.readFileSync('dist/styles.css', 'utf8')
  ),
  'Unexpected external stylesheet resource'
);
assert.deepEqual(
  [...new Set(Array.from(js.matchAll(/\brequire\(["']([^"']+)["']\)/g), (m) => m[1]))],
  ['obsidian']
);
require('node:vm').createScript(js);
console.log('Release checks passed for ' + m.id + ' ' + m.version);
