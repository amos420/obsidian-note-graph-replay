'use strict';
// Combine the local sidecar with in-memory metadata. Keep calendar days and explicit times distinct.
function beijing(ms, source) {
  if (!Number.isFinite(ms)) return null;
  const d = new Date(ms + 28800000);
  if (!(d.getUTCFullYear() >= 1000 && d.getUTCFullYear() <= 9999)) return null;
  const iso = d.toISOString();
  return { day: iso.slice(0, 10), time: iso.slice(11, 19), source };
}
function parseDate(value, source) {
  if (typeof value !== 'string') return null;
  const m =
    /^(\d{4})[-/](\d{2})[-/](\d{2})(?:[T ](\d\d):(\d\d)(?::(\d\d)(?:\.\d+)?)?(Z|[+-]\d\d:?\d\d)?)?$/.exec(
      value.trim()
    );
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1, 7).map((i) => Number(i || 0));
  const utc = Date.UTC(y, mo - 1, d, h, mi, s);
  if (
    y < 1000 ||
    mo < 1 ||
    mo > 12 ||
    d < 1 ||
    new Date(utc).getUTCDate() !== d ||
    h > 23 ||
    mi > 59 ||
    s > 59
  )
    return null;
  if (!m[4]) return { day: m[1] + '-' + m[2] + '-' + m[3], time: '', source };
  const tz = (m[7] || '+0800').replace(':', '');
  const hours = tz === 'Z' ? 0 : Number(tz.slice(1, 3)),
    mins = tz === 'Z' ? 0 : Number(tz.slice(3));
  if (hours > 14 || mins > 59 || (hours === 14 && mins)) return null;
  const at = beijing(utc - (tz[0] === '-' ? -1 : 1) * (hours * 60 + mins) * 60000, source);
  if (at && !m[6]) at.time = at.time.slice(0, 5);
  return at;
}
function dating(f, meta = {}) {
  const a = parseDate(meta.created, 'created'),
    b = parseDate(meta.created_at, 'created_at');
  let created = (a && (!b || a.day !== b.day || a.time) ? a : b) || parseDate(meta.date, 'date');
  if (!created) {
    const m = /^(\d{4})-?(\d\d)-?(\d\d)(?:(\d\d)(\d\d)(\d\d)?)?(?=$|[_ -])/.exec(f.basename);
    if (m)
      created = parseDate(
        m[1] +
          '-' +
          m[2] +
          '-' +
          m[3] +
          (m[4] ? 'T' + m[4] + ':' + m[5] + (m[6] ? ':' + m[6] : '') : ''),
        'File name'
      );
  }
  if (!created && f.stat?.ctime > 0) created = beijing(f.stat.ctime, 'File creation');
  const paper =
    /^(paper|article|literature|journal-article|conference-paper|论文|文献)$/i.test(
      String(meta.type || '')
    ) ||
    /\/(papers|literature|文献|论文)\//i.test('/' + f.path) ||
    !!(meta.paper_title || meta.doi || meta.publication_year || meta.card_type === 'paper');
  let published = null;
  if (paper)
    for (const source of [
      'publication_year',
      'published',
      'publication_date',
      'published_at',
      'year',
    ]) {
      const v = meta[source];
      if (typeof v !== 'number' && typeof v !== 'string') continue;
      const year = /^[1-9]\d{3}$/.test(String(v).trim())
        ? String(v).trim()
        : parseDate(v, source)?.day.slice(0, 4);
      if (year) {
        published = { day: year, time: '', source };
        break;
      }
    }
  return { created, paper, published, event: meta.type === 'daily-log' && !!meta.event_date };
}
// Earlier history exports may store their grade as a translated value.
const historyGrades = new Map([
  ['\u8bb0\u5f55\u65e5\u671f', 'Recorded'],
  ['\u5386\u53f2\u53ef\u8bc1', 'Historical evidence'],
  ['\u63a8\u65ad\u65e5\u671f', 'Estimated'],
  ['\u65f6\u95f4\u672a\u77e5', 'Undated'],
  ['\u672a\u5b9a\u5e74', 'Undated'],
]);
function historyPoint(n, strict) {
  const h = n.history;
  const missing = {
    day: 'Undated',
    time: '',
    source: 'Undated',
    via: strict ? 'No record' : 'Pending',
  };
  if (h) {
    const p = strict ? h.verified : h;
    if (!p?.day || !parseDate(p.day)) return missing;
    return {
      day: p.day,
      time: p.time || '',
      source: historyGrades.get(p.grade) || p.grade,
      via: p.via,
    };
  }
  // A missing / outdated row never inherits file creation as a writing date.
  const t = n.dates.created;
  if (!t || t.source === 'File creation' || t.day > beijing(Date.now()).day) return missing;
  const inferred = t.source === 'File name' || n.dates.event;
  if (strict && inferred) return missing;
  return {
    ...t,
    source: inferred ? 'Estimated' : 'Recorded',
    via: n.dates.event ? 'Event date' : t.source,
  };
}
// A publication timeline can represent the search only if every hit has a year.
function searchMode(current, fallback, hits) {
  if (current === 'published') {
    for (const n of hits || []) {
      if (!n.dates.paper || !n.dates.published) return fallback;
    }
    return current;
  }
  return fallback;
}
function chronicle(data, mode) {
  const history = ['history', 'verified', 'papersHistory'].includes(mode);
  const annual = mode === 'published',
    nodes = [],
    undated = [],
    days = [],
    byNode = new Map(),
    sources = new Map();
  for (const n of data.nodes) {
    if (['papers', 'published', 'papersHistory'].includes(mode) && !n.dates.paper) continue;
    const when = annual
      ? n.dates.published
      : history
        ? historyPoint(n, mode === 'verified')
        : mode === 'files'
          ? beijing(n.f.stat?.ctime, 'File created')
          : mode === 'activity'
            ? beijing(n.f.stat?.mtime, 'Last modified')
            : n.dates.created;
    if (!when) {
      undated.push(n);
      continue;
    }
    sources.set(when.source, 1 + (sources.get(when.source) || 0));
    const item = { n, ...when, order: when.time ? when.time.padEnd(8, ':00') : '', links: [] };
    byNode.set(n, item);
    nodes.push(item);
  }
  nodes.sort(
    (a, b) =>
      (a.day === 'Undated') - (b.day === 'Undated') ||
      a.day.localeCompare(b.day) ||
      a.order.localeCompare(b.order) ||
      a.n.f.path.localeCompare(b.n.f.path)
  );
  let total = 0;
  for (let i = 0; i < nodes.length; i++) {
    const item = nodes[i];
    item.i = i;
    let bucket = days.at(-1);
    if (!bucket || bucket.day !== item.day) {
      bucket = { day: item.day, first: i, items: [], index: days.length };
      days.push(bucket);
    }
    bucket.items.push(item);
    item.bucket = bucket;
  }
  for (const b of days) {
    b.start = total;
    b.length = annual ? 3100 : Math.min(4300, 590 + 180 * Math.sqrt(b.items.length));
    if (history) {
      const next = days[b.index + 1];
      if (b.index === 0) b.length = Math.max(4400, b.length);
      else if (b.day === 'Undated') b.length = 3400;
      else if (next && next.day.slice(0, 4) !== b.day.slice(0, 4))
        b.length = Math.max(2500, b.length);
      else if (b.day.slice(0, 4) !== new Date().getFullYear().toString())
        b.length = Math.max(1400, b.length);
    }
    // A day-only note belongs to the day's cohort. Never invent a time for it.
    const times = [...new Set(b.items.map((t) => t.order).filter(Boolean))];
    const offset = b.items.some((t) => !t.order) ? 1 : 0;
    const rank = new Map(times.map((k, i) => [k, i + offset]));
    for (const item of b.items) {
      item.at =
        total +
        ((rank.get(item.order) || 0) / Math.max(1, times.length + offset - 1)) * b.length * 0.68;
    }
    total += b.length;
    b.end = total;
  }
  const edges = [];
  for (const [u, v] of data.edges) {
    const a = byNode.get(u),
      b = byNode.get(v);
    if (!a || !b) continue;
    const edge = { a, b, at: Math.max(a.at, b.at) };
    edges.push(edge);
    a.links.push(edge);
    b.links.push(edge);
  }
  edges.sort((a, b) => a.at - b.at);
  return {
    nodes,
    days,
    edges,
    byNode,
    sources,
    undated,
    total,
    annual,
    history,
    duration: total + 4600,
  };
}
// The visible elements always form a chronological prefix, including simultaneous arrivals.
function through(list, ms) {
  let lo = 0,
    hi = list.length;
  while (lo < hi) {
    const j = (lo + hi) >>> 1;
    if (list[j].at <= ms) lo = j + 1;
    else hi = j;
  }
  return lo;
}
function moment(c, ms) {
  const count = through(c.nodes, ms),
    last = c.nodes[count - 1];
  return { count, last, day: last?.bucket, links: through(c.edges, ms) };
}
function restore(c, state) {
  if (!state || !c.days.length) return 0;
  const day = c.days.find((b) => b.day >= state.day);
  return day ? day.start + Math.min(0.999999, state.fraction) * day.length : c.total;
}
module.exports = { historyPoint, dating, parseDate, searchMode, chronicle, moment, restore };
