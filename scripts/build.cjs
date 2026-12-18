'use strict';
const fs = require('node:fs');
const path = require('node:path');
const out = 'dist';
fs.mkdirSync(out, { recursive: true });
const { metafile } = require('esbuild').buildSync({
  entryPoints: ['src/app.js'],
  outfile: 'dist/main.js',
  bundle: true,
  external: ['obsidian'],
  platform: 'browser',
  format: 'cjs',
  target: 'chrome120',
  legalComments: 'inline',
  minify: false,
  metafile: true,
  charset: 'utf8',
});
const packages = new Set();
for (const input of Object.keys(metafile.inputs)) {
  if (!input.startsWith('node_modules/')) continue;
  // npm may resolve a license from a nested dependency.
  const offset = input.lastIndexOf('node_modules/') + 'node_modules/'.length;
  const parts = input.slice(offset).split('/');
  packages.add(input.slice(0, offset) + parts.slice(0, parts[0].startsWith('@') ? 2 : 1).join('/'));
}
const notices = Array.from(packages)
  .sort()
  .map((dir) => {
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
    const file = fs.readdirSync(dir).find((n) => /^licen[cs]e(\..*)?$/i.test(n));
    if (!file) throw Error('Missing license for ' + id);
    return (
      pkg.name + ' ' + pkg.version + '\n' + fs.readFileSync(path.join(dir, file), 'utf8').trim()
    );
  });
const notice = notices.join('\n\n---------\n\n') + '\n';
fs.writeFileSync('dist/NOTICE.txt', notice);
fs.appendFileSync(
  'dist/main.js',
  '\n/*! Third-party notices\n' + notice.replace(/\*\//g, '* /') + '*/\n'
);
for (const name of ['styles.css', 'manifest.json', 'LICENSE'])
  fs.copyFileSync(name, path.join(out, name));
console.log('Built desktop plugin with notices for', Array.from(packages).join(', '));
