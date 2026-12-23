'use strict';
const { historyPoint } = require('./timeline');
const lower = (x) => String(x ?? '').toLowerCase();
const wait = (view) =>
  new Promise((r) => view.contentEl?.ownerDocument.defaultView.setTimeout(r, 0) ?? r());
const types = {
  'reference-note': 'Reference',
  'personal-analysis': 'Analysis',
  'research-report': 'Research report',
  'paper-card': 'Paper card',
  overview: 'Overview',
  concept: 'Concept',
  paper: 'Paper',
  comparison: 'Comparison',
  topic: 'Topic',
  method: 'Method',
  question: 'Question',
  decision: 'Decision',
  report: 'Report',
  answer: 'Answer',
  project: 'Project',
  'daily-log': 'Daily log',
};
function describe(view, n) {
  const tr = view.owner?.tr || ((label) => label);
  const c = n.f.pending ? null : view.app.metadataCache.getFileCache(n.f),
    f = c?.frontmatter || {};
  const t = typeof f.type === 'string' ? f.type : '',
    type = types[t] || (n.dates.paper ? 'Paper' : t || 'Notes');
  const tags = [...[f.tags || f.tag || []].flat(), ...(c?.tags || []).map((i) => i.tag)].map((s) =>
    lower(s).replace(/^#/, '')
  );
  const names = [n.name, n.caption, ...[f.aliases || f.alias || []].flat()].map(lower);
  const history = historyPoint(n, false);
  // A publication year is useful context, but never a substitute for the note date in filters.
  const year = n.dates.published?.day;
  const known = history.day !== 'Undated';
  const dateLabel =
    [
      known && [history.day, tr(history.source)].filter(Boolean).join(' · '),
      year && tr('Published ') + year,
    ]
      .filter(Boolean)
      .join(' · ') || tr('Undated');
  return {
    dateLabel,
    shortDate: known ? history.day : year ? tr('Pub. ') + year : tr('Undated'),
    n,
    path: n.f.path,
    domain: n.domain,
    t,
    type,
    tags,
    names,
    day: history.day,
    via: history.source,
    verify: String(f.verification || ''),
    head: lower([n.f.path, ...names, tags.join(' ')].join(' ')),
    mtime: n.f.stat?.mtime || 0,
  };
}
function parse(raw) {
  const words = [],
    omit = [],
    rules = [];
  for (const m of raw.matchAll(
    /(-?)(?:(path|type|tag|before|after):)?(?:"([^"]+)"|“([^”]+)”|([^\s]+))/gi
  )) {
    const s = lower(m[3] || m[4] || m[5]).trim();
    if (!s) continue;
    if (!m[2]) {
      (m[1] ? omit : words).push(s);
      continue;
    }
    const name = lower(m[2]);
    if (['before', 'after'].includes(name) && !require('./timeline').parseDate(s))
      throw Error('Enter dates as YYYY-MM-DD');
    rules.push((a) => {
      const ok =
        name === 'path'
          ? lower(a.path).includes(s)
          : name === 'tag'
            ? a.tags.includes(s.replace(/^#/, ''))
            : name === 'type'
              ? [lower(a.t), lower(a.type)].includes(s)
              : a.day !== 'Undated' && (name === 'before' ? a.day < s : a.day >= s);
      return m[1] ? !ok : ok;
    });
  }
  return { words: [...new Set(words)], omit, accept: (a) => rules.every((fn) => fn(a)) };
}
const read = (v, n) => (n.f.pending ? v.adapter.read(n.f.path) : v.cachedRead(n.f));
const front = (s) =>
  s.match(/^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/)?.[0].length || 0;
const shorten = (line, at) => {
  let i = Math.max(0, at - 22);
  return (i ? '…' : '') + line.slice(i, i + 142).trim() + (line.length > i + 142 ? '…' : '');
};
function locate(text, words, anchor) {
  const folded = lower(text),
    start = front(text);
  let k = -1;
  const title = folded.slice(start).match(/^(?:\s*#\s+[^\r\n]*\r?\n)/);
  for (const at of [...new Set([start + (title?.[0].length || 0), start, 0])]) {
    for (const w of words) {
      const p = folded.indexOf(w, at);
      if (p >= 0 && (k < 0 || p < k)) k = p;
    }
    if (k >= 0) break;
  }
  if (k < 0 && anchor) {
    const parts = anchor
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter((s) => s.length > 3)
      .sort((a, b) => b.length - a.length);
    for (const s of parts) {
      k = folded.indexOf(lower(s));
      if (k >= 0) break;
    }
  }
  const found = k >= 0;
  if (!found) {
    k = start;
    const rest = text.slice(k).match(/^(?:[ \t]*(?:#[ \t][^\r\n]*)?\r?\n)*/)?.[0];
    k += rest?.length || 0;
    if (k >= text.length) k = Math.min(start, Math.max(text.length - 1, 0));
  }
  const i = text.lastIndexOf('\n', k - 1) + 1,
    z = text.indexOf('\n', k),
    s = text.slice(i, z < 0 ? text.length : z);
  return { line: text.slice(0, i).split('\n').length, excerpt: shorten(s, k - i), found };
}
function vectorBackend(app) {
  const v = app.plugins?.plugins?.['vault-curate'];
  // Only accept the local WASM backend. Never call a configured HTTP provider.
  return v?.settings?.embeddingProvider === 'wasm' &&
    typeof v?.provider?.bootWorker === 'function' &&
    v.store &&
    typeof v.search === 'function'
    ? v
    : null;
}
function openDB(v, path) {
  if (!path) throw Error('Full-text index not set');
  if (typeof process === 'undefined' || !process.getBuiltinModule || !v.adapter.getBasePath)
    throw Error('SQLite unavailable');
  const DB = process.getBuiltinModule('node:sqlite')?.DatabaseSync;
  if (!DB) throw Error('SQLite unavailable');
  const fs = process.getBuiltinModule('node:fs');
  const paths = process.getBuiltinModule('node:path');
  const root = fs.realpathSync(v.adapter.getBasePath());
  const index = fs.realpathSync(paths.resolve(root, path));
  const relative = paths.relative(root, index);
  if (
    !relative ||
    paths.isAbsolute(relative) ||
    relative.split(paths.sep).some((part) => part.startsWith('.')) ||
    !index.toLowerCase().endsWith('.sqlite')
  )
    throw Error('Index must be inside the vault');
  const db = new DB(index, { readOnly: true });
  try {
    db.exec('PRAGMA query_only=ON;PRAGMA trusted_schema=OFF;BEGIN');
    if (db.prepare("SELECT value FROM meta WHERE key='version'").get()?.value !== '1')
      throw Error('Unknown index version');
    return db;
  } catch (e) {
    db.close();
    throw e;
  }
}
function stamps(db) {
  return new Map(
    db
      .prepare('SELECT path,size,CAST(mtime_ns/1000000 AS INTEGER) ms FROM files')
      .all()
      .map((x) => [x.path, x])
  );
}
function fresh(a, x) {
  return !!x && a.n.f.stat?.size === x.size && Math.abs(x.ms - a.mtime) < 2;
}
function status(view, rows) {
  let db,
    fts = 0,
    vec = 0,
    chunks = 0;
  try {
    db = openDB(view.app.vault, view.owner?.options.indexFile);
    const m = stamps(db);
    fts = rows.filter((a) => fresh(a, m.get(a.path))).length;
  } catch {
    // A missing optional index has zero coverage.
  } finally {
    db?.close();
  }
  const v = view.owner?.options.vectors ? vectorBackend(view.app) : null;
  try {
    if (v) {
      const m = new Set(v.store.listNotePaths());
      vec = rows.filter((a) => m.has(a.path)).length;
      chunks = v.store.countChunks();
    }
  } catch {
    /* Vector coverage is optional. */
  }
  return { fts, vec, chunks, model: v?.provider.modelId || 'Unavailable' };
}
async function exact(view, rows, q, mode, live) {
  const out = new Map(),
    v = view.app.vault,
    meta = mode !== 'body',
    words = q.words;
  let scanned = 0,
    miss = 0,
    db,
    valid = new Set(),
    backend = 'Properties';
  function add(a, text = '') {
    const body = lower(text),
      has = (w) => body.includes(w),
      named = (w) => a.names.some((s) => s.includes(w));
    if (q.omit.some((t) => body.includes(t) || a.head.includes(t))) return;
    if (!words.every((w) => (mode === 'title' ? named(w) : has(w) || (meta && a.head.includes(w)))))
      return;
    const title = meta && words.every(named),
      inBody = words.every(has);
    const loc = text && words.some(has) ? locate(text, words) : {};
    const why = !words.length
      ? ''
      : title
        ? 'Title or alias'
        : inBody
          ? 'Open'
          : words.every((w) => a.head.includes(w))
            ? 'Path / tag'
            : 'Multiple matches';
    const rank = !words.length
      ? 0
      : title
        ? a.names.includes(words.join(' '))
          ? 5
          : 4
        : inBody
          ? 3
          : 2;
    out.set(a.path, { ...a, ...loc, why, rank });
  }
  if ((!words.length || mode === 'title') && !q.omit.length) {
    for (const a of rows) add(a);
    return { out, backend, scanned, miss, indexed: 0 };
  }
  const map = new Map(rows.map((a) => [a.path, a]));
  try {
    db = openDB(v, view.owner?.options.indexFile);
    const index = stamps(db);
    for (const a of rows) if (fresh(a, index.get(a.path))) valid.add(a.path);
    // FTS5 narrows the candidate set. Check mixed path/body matches and negatives against the same snapshot.
    const fast = words.length && words.every((w) => [...w].length >= 3) && !q.omit.length;
    const sql = fast
      ? 'SELECT path,body FROM fts WHERE fts MATCH ?'
      : 'SELECT path,body FROM fts' +
        (words.length && !q.omit.length
          ? ' WHERE ' + words.map(() => "body LIKE ? ESCAPE '\\'").join(' OR ')
          : '');
    const args = fast
      ? [words.map((s) => '"' + s.replace(/"/g, '""') + '"').join(' OR ')]
      : q.omit.length
        ? []
        : words.map((w) => '%' + w.replace(/[\\%_]/g, '\\$&') + '%');
    if (meta && !q.omit.length) for (const a of rows) if (valid.has(a.path)) add(a);
    let then = Date.now();
    for (const x of db.prepare(sql).iterate(...args)) {
      if (valid.has(x.path)) add(map.get(x.path), x.body);
      if (Date.now() - then > 16) {
        await wait(view);
        if (!live()) return;
        then = Date.now();
      }
    }
    backend = fast ? 'FTS5' : 'SQLite';
  } catch {
    valid.clear();
    out.clear();
    backend = 'Body text';
  } finally {
    db?.close();
  }
  const todo = rows.filter((a) => !valid.has(a.path));
  scanned = todo.length;
  async function consume() {
    while (todo.length && live()) {
      const a = todo.pop();
      try {
        add(a, await read(v, a.n));
      } catch {
        miss++;
        if (!q.omit.length) add(a);
      }
    }
  }
  await Promise.all(Array.from({ length: 5 }, consume));
  return { out, backend, scanned, miss, indexed: valid.size };
}
async function semantic(view, rows, q, live) {
  const vc = view.owner?.options.vectors ? vectorBackend(view.app) : null;
  if (!vc) throw Error('Local vectors not ready');
  const candidates = new Map(rows.map((a) => [a.path, a])),
    out = [];
  const win = view.contentEl?.ownerDocument.defaultView ?? window;
  let timeout;
  const res = await Promise.race([
    vc.search(q.words.join(' '), { scope: 'all' }),
    new Promise((_, reject) => {
      timeout = win.setTimeout(() => reject(Error('Semantic search timed out')), 15000);
    }),
  ]).finally(() => win.clearTimeout(timeout));
  if (!Array.isArray(res)) throw Error('Invalid vector results');
  for (const r of res) {
    if (!live()) break;
    const a = candidates.get(r.path);
    if (!a) continue;
    try {
      const text = await read(view.app.vault, a.n);
      if (q.omit.some((w) => a.head.includes(w) || lower(text).includes(w))) continue;
      const loc = locate(text, q.words, r.snippet?.anchor || r.snippet?.text);
      out.push({
        ...a,
        ...loc,
        why: 'Semantic match',
        rank: 1,
        vec: true,
        anchor: r.snippet?.anchor || r.snippet?.text,
        order: out.length,
      });
    } catch {
      /* The candidate may have been removed during the query. */
    }
  }
  return out;
}
function merge(hits, vec, order) {
  const rows = new Map(hits);
  for (const r of vec) {
    const h = rows.get(r.path);
    if (h) rows.set(r.path, { ...h, vec: true, order: r.order, anchor: r.anchor });
    else rows.set(r.path, r);
  }
  const day = (a, b) =>
    a.day === b.day
      ? 0
      : a.day === 'Undated'
        ? 1
        : b.day === 'Undated'
          ? -1
          : (order === 'asc' ? 1 : -1) * a.day.localeCompare(b.day);
  return [...rows.values()].sort(
    (a, b) =>
      (order === 'relevance'
        ? b.rank - a.rank || (a.order ?? Infinity) - (b.order ?? Infinity)
        : day(a, b)) ||
      b.mtime - a.mtime ||
      a.path.localeCompare(b.path)
  );
}
module.exports = {
  describe,
  parse,
  read,
  locate,
  front,
  vectorBackend,
  status,
  exact,
  semantic,
  merge,
};
