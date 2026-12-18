'use strict';
// All assignments are ephemeral. Only the existing vault graph supplies links and colors.
const { vectorBackend } = require('./search');
const { divide } = require('./partition');
const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const inc = (m, k) => m.set(k, (m.get(k) || 0) + 1);
const normalize = (v) => {
  let length = 0;
  for (const x of v) length += x * x;
  if (!Number.isFinite(length) || length <= 0) return null;
  const k = 1 / Math.sqrt(length);
  for (let i = 0; i < v.length; i++) v[i] *= k;
  return v;
};
function similarity(x, y) {
  if (!x || !y || x.length !== y.length) return -1;
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i] * y[i];
  return s;
}
async function readGroups(v, source) {
  const hints = new Map();
  if (!source) return hints;
  try {
    const doc = JSON.parse(await v.adapter.read(source));
    if (!Array.isArray(doc.communities)) return hints;
    for (const g of doc.communities) {
      if (
        !g ||
        typeof g.label !== 'string' ||
        !g.label.trim() ||
        !Array.isArray(g.members) ||
        !g.id
      )
        continue;
      const label = g.label.trim().replace(/\s+/g, ' ');
      const group = { id: 'community/' + g.id, label };
      for (const p of g.members) {
        if (typeof p === 'string' && !hints.has(p))
          hints.set(p, { group, hash: doc.note_states?.[p]?.hash });
      }
    }
  } catch {
    /* Missing or rebuilding a derived view must not block the dashboard. */
  }
  return hints;
}
function vectors(app, nodes) {
  const result = new Map();
  try {
    const store = vectorBackend(app)?.store;
    if (!store?.getAllBodyVecs || !store?.listNoteMtimes) return result;
    const times = new Map(store.listNoteMtimes().map((t) => [t.path, t.mtime]));
    const vec = store.getAllBodyVecs();
    for (const n of nodes) {
      const p = n.f.path,
        x = vec.get(p);
      if (x?.length && Math.abs(times.get(p) - n.f.stat?.mtime) < 2) {
        const unit = normalize(Float32Array.from(x));
        if (unit) result.set(n, unit);
      }
    }
  } catch {
    /* Local embeddings are optional. No model startup, I/O writes or HTTP fallback. */
  }
  return result;
}
function centroid(ns, vec) {
  let v;
  for (const n of ns) {
    const x = vec.get(n);
    if (!x) continue;
    if (!v) v = new Float32Array(x.length);
    if (x.length === v.length) for (let i = 0; i < x.length; i++) v[i] += x[i];
  }
  return v && normalize(v);
}
function collect(nodes) {
  const m = new Map();
  for (const n of nodes) {
    if (!m.has(n.block)) m.set(n.block, []);
    m.get(n.block).push(n);
  }
  return m;
}
function folderName(path) {
  const label = path.split('/').at(-1);
  return label.replace(/^\d+[-_](?=.)/, '').replace(/[_-]20\d{6,12}$/, '') || label;
}
function assign(data, hints, app) {
  const { nodes } = data,
    vec = vectors(app, nodes),
    folders = new Map(),
    sizes = new Map(),
    raw = new Map();
  const folder = (name) => {
    if (!folders.has(name)) folders.set(name, { id: 'path/' + name, label: folderName(name) });
    return folders.get(name);
  };
  const source = { snapshot: 0, corroborated: 0, linked: 0, folder: 0, vectors: vec.size };
  for (const n of nodes) {
    const hint = hints?.get(n.f.path);
    n.block = null;
    n.blockVia = '';
    if (hint) raw.set(n, hint.group);
    if (hint?.hash && hint.hash === n.history?.sha256) {
      n.block = hint.group;
      n.blockVia = 'snapshot';
    }
  }
  // A changed note needs corroboration. Do not blindly attach a reused path to an old community.
  for (const n of nodes) {
    if (!n.block && raw.has(n) && [...n.adj].some((b) => raw.get(b) === raw.get(n))) {
      n.block = raw.get(n);
      n.blockVia = 'corroborated';
    }
    if (!n.block) {
      const dir = n.f.path.split('/').slice(0, -1);
      n.blockPath = dir.slice(0, 2).join('/') || 'Vault root';
      inc(sizes, n.blockPath);
    }
  }
  const minSize = Math.max(3, Math.ceil(Math.sqrt(nodes.length) / 4));
  // Large mixed collections can have several sizeable topic directories one level deeper.
  const branches = new Map();
  for (const n of nodes)
    if (!n.block && sizes.get(n.blockPath) > Math.max(40, nodes.length / 10)) {
      const dirs = n.f.path.split('/').slice(0, -1);
      if (dirs.length < 3) continue;
      if (!branches.has(n.blockPath)) branches.set(n.blockPath, new Map());
      inc(branches.get(n.blockPath), dirs.slice(0, 3).join('/'));
    }
  const split = new Set(
    [...branches]
      .filter(([, m]) => [...m.values()].filter((n) => n >= minSize).length >= 2)
      .map(([p]) => p)
  );
  for (const n of nodes)
    if (!n.block && split.has(n.blockPath)) {
      const sub = n.f.path.split('/').slice(0, -1).slice(0, 3).join('/');
      if (branches.get(n.blockPath).get(sub) >= minSize) {
        n.blockPath = sub;
        sizes.set(sub, branches.get(sub.split('/').slice(0, 2).join('/')).get(sub));
      }
    }
  for (const n of nodes)
    if (!n.block) {
      const path = n.blockPath;
      n.block = folder(sizes.get(path) >= minSize ? path : n.domain);
      n.blockVia = 'folder';
    }
  // Compare a single frozen generation of assignments, so file enumeration order cannot spread a vote.
  const seeds = collect(nodes),
    centers = new Map(),
    moves = [];
  for (const [g, list] of seeds) centers.set(g, centroid(list, vec));
  for (const n of nodes) {
    if (n.blockVia !== 'folder') continue;
    const neighbors = new Map();
    for (const b of n.adj) inc(neighbors, b.block);
    const x = vec.get(n),
      local = similarity(x, centers.get(n.block));
    const old = raw.get(n);
    if (old && x && seeds.get(old)?.length >= 3 && similarity(x, centers.get(old)) > local) {
      moves.push([n, old, 'corroborated']);
      continue;
    }
    const ranked = [...neighbors].sort(([a, x], [b, y]) => y - x || byId(a, b));
    if (!ranked.length) continue;
    const [g, count] = ranked[0];
    if (g === n.block || count < 2 || count <= n.adj.size / 2) continue;
    if (x && centers.get(g) && local >= similarity(x, centers.get(g))) continue;
    moves.push([n, g, 'linked']);
  }
  for (const [n, g, via] of moves) {
    n.block = g;
    n.blockVia = via;
  }
  // Keep a per-view group object. Cached snapshot entries must not retain nodes across refreshes.
  divide(collect(nodes), nodes.length);
  const groups = collect(nodes);
  for (const [g, list] of groups) {
    let label = g.label;
    if (g.id.startsWith('path/')) {
      const parts = g.id.split('/');
      if (
        parts.length > 3 &&
        parts
          .at(-2)
          .toLowerCase()
          .endsWith('-' + label.toLowerCase())
      )
        label = parts.at(-2);
      if ([...groups.keys()].some((other) => other !== g && other.label === g.label)) {
        const domain = parts[1],
          key = domain.match(/^\d+/)?.[0];
        label = (key || domain) + ' · ' + label;
      }
    }
    const item = { id: g.id, label, center: centroid(list, vec) };
    for (const n of list) {
      n.block = item;
      source[n.blockVia]++;
    }
  }
  data.blocks = { ...source, count: groups.size };
}
module.exports = { readGroups, assign, similarity, byId };
