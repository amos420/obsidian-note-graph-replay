'use strict';
// Never write through the vault adapter. A matching timestamp and size avoid
// re-reading the full library. For a copied file, validate its content instead.
const safePath = (p) =>
  typeof p === 'string' &&
  /\.md$/i.test(p) &&
  p.split('/').every((x) => x && !x.startsWith('.') && !/[\\:\0]/.test(x));
async function digestFile(adapter, path) {
  const b = await adapter.readBinary(path);
  const digest = await crypto.subtle.digest('SHA-256', b);
  return Array.from(new Uint8Array(digest), (x) => x.toString(16).padStart(2, '0')).join('');
}
async function readIndex(v) {
  try {
    const x = JSON.parse(
      await v.adapter.read(v.configDir + '/plugins/note-graph-replay/history.json')
    );
    if (x.schema === 1 && x.records && typeof x.records === 'object' && !Array.isArray(x.records))
      return x;
  } catch {
    /* No readable date index. Fall back to file metadata. */
  }
  return null;
}
async function reconcile(v, index) {
  const appFiles = v.getMarkdownFiles(),
    rows = new Map();
  if (!index) return { files: appFiles, rows };
  const files = new Map(appFiles.map((f) => [f.path, f])),
    todo = [];
  for (const p of new Set([...files.keys(), ...Object.keys(index.records)])) {
    if (!safePath(p)) continue;
    const r = index.records[p],
      f = files.get(p);
    if (r && f && f.stat?.size === r.bytes && Math.abs(f.stat.mtime - r.ms) < 2) {
      rows.set(p, r);
      continue;
    }
    todo.push(p);
  }
  async function worker() {
    while (todo.length) {
      const p = todo.pop(),
        r = index.records[p],
        f = files.get(p);
      try {
        const stat = await v.adapter.stat(p);
        if (!stat || stat.type !== 'file') {
          files.delete(p);
          continue;
        }
        if (!f) {
          const name = p.split('/').at(-1);
          files.set(p, {
            path: p,
            basename: name.slice(0, -3),
            name,
            extension: 'md',
            stat,
            pending: true,
          });
        }
        if (r && stat.size === r.bytes && (await digestFile(v.adapter, p)) === r.sha256)
          rows.set(p, r);
      } catch {
        /* inaccessible / changed entries must not inherit an unrelated date */
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(todo.length, 5) }, worker));
  return { files: [...files.values()], rows };
}
module.exports = { readIndex, reconcile };
