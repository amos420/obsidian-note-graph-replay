'use strict';
const { byId, similarity } = require('./blocks');
const turn = Math.PI * 2;
function random(s) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967296;
}
// Pack non-intersecting ellipses into the actual drawing area. No force updates during playback.
function pack(groups, ratio) {
  if (!groups.length) return;
  const placed = [];
  const width = Math.sqrt(groups.reduce((s, b) => s + 4 * b.r * b.r, 0) * ratio);
  let row = 0,
    col = 0,
    height = 0;
  for (const a of groups) {
    if (groups.length > 90) {
      if (col && col + 2 * a.r > width) {
        row += height;
        height = 0;
        col = 0;
      }
      a.x = col + a.r;
      a.y = row + a.r;
      col += 2 * a.r;
      height = Math.max(height, 2 * a.r);
      continue;
    }
    let best = Infinity;
    a.x = a.y = 0;
    const linked = placed.filter((p) => a.neighbors.has(p));
    const peers = linked.length ? linked : placed;
    const weight = (p) =>
      linked.length ? Math.log1p(a.neighbors.get(p)) : similarity(a.block.center, p.block.center);
    const friend = peers.reduce((f, x) => (!f || weight(x) > weight(f) ? x : f), null);
    for (const p of placed) {
      const gap = a.r + p.r;
      for (let j = 0; j < 40; j++) {
        const q = turn * (j / 40 + random(a.id) * 0.025);
        const x = p.x + Math.cos(q) * gap,
          y = p.y + Math.sin(q) * gap;
        const w = (Math.abs(x) + a.r) / ratio,
          h = Math.abs(y) + a.r;
        const cost =
          Math.max(w, h) +
          0.2 * Math.hypot(w, h) +
          0.09 * Math.hypot((x - friend.x) / ratio, y - friend.y);
        if (
          cost >= best ||
          placed.some((v) => (x - v.x) ** 2 + (y - v.y) ** 2 < (v.r + a.r) ** 2 - 1e-6)
        )
          continue;
        best = cost;
        a.x = x;
        a.y = y;
      }
    }
    if (placed.length && !Number.isFinite(best)) {
      a.x = Math.max(...placed.map((p) => p.x + p.r)) + a.r;
      a.y = 0;
    }
    placed.push(a);
  }
}
function prepare(c, W, H) {
  const byBlock = new Map();
  for (const t of c.nodes) {
    const block = t.n.block || { id: t.n.domain, label: t.n.domain };
    if (!byBlock.has(block.id))
      byBlock.set(block.id, {
        id: block.id,
        block,
        label: block.label,
        items: [],
        neighbors: new Map(),
      });
    t.cloud = byBlock.get(block.id);
    t.cloud.items.push(t);
  }
  for (const e of c.edges) {
    const a = e.a.cloud,
      b = e.b.cloud;
    if (a === b) continue;
    a.neighbors.set(b, (a.neighbors.get(b) || 0) + 1);
    b.neighbors.set(a, (b.neighbors.get(a) || 0) + 1);
  }
  const clouds = [...byBlock.values()].sort(
    (a, b) => b.items.length - a.items.length || byId(a, b)
  );
  c.clouds = clouds;
  if (!clouds.length) return;
  for (const a of clouds) a.r = Math.sqrt(a.items.length) + 2.2;
  pack(clouds, Math.max(0.6, W / H / 1.25));
  const left = Math.min(...clouds.map((a) => a.x - a.r)),
    top = Math.min(...clouds.map((a) => a.y - a.r));
  const right = Math.max(...clouds.map((a) => a.x + a.r)),
    bottom = Math.max(...clouds.map((a) => a.y + a.r));
  const sx = W / (right - left),
    sy = H / (bottom - top);
  for (const a of clouds) {
    const total = a.items.length;
    a.cx = (a.x - left) * sx;
    a.cy = (a.y - top) * sy;
    a.rx = (a.r - 1.42) * sx;
    a.ry = (a.r - 1.42) * sy;
    const sorted = a.items.slice().sort((p, q) => q.links.length - p.links.length || p.i - q.i);
    const seed = random(a.id);
    for (let k = 0; k < total; k++) {
      const t = sorted[k],
        u = random(t.n.f.path),
        v = random(t.n.f.path + 'z');
      t.phase = turn * u;
      t.az = turn * (seed + 0.381966 * k + 0.047 * (u - 0.5));
      t.rho = Math.sqrt(k / total) * (0.84 + 0.145 * v);
      t.z = (v - 0.5) * 0.54;
      t.base =
        (1.05 + Math.min(2.75, Math.log2(1 + t.links.length) * 0.32)) *
        (c.nodes.length < 120 ? 1.5 : 1);
      t.origin = null;
      for (const e of t.links) {
        const p = e.a === t ? e.b : e.a;
        if (p.cloud === a && p.at < t.at && (!t.origin || p.at > t.origin.at)) t.origin = p;
      }
    }
  }
}
// Centres stay fixed in the time lapse. Stars orbit only inside their own block.
function project(c, m, ms, clock, overview, zoom, ox, oy, scale) {
  for (const a of c.clouds) {
    a.count = 0;
    a.hits = 0;
    a.px = ox + a.cx * zoom;
    a.py = oy + a.cy * zoom;
    a.turn = clock * 0.000042 * (0.8 + 0.4 * random(a.id));
  }
  for (let i = 0; i < m.count; i++) {
    const t = c.nodes[i],
      a = t.cloud,
      age = ms - t.at;
    const born = overview ? 1 : 1 - Math.max(0, 1 - age / (c.annual ? 1100 : 820)) ** 3;
    a.count++;
    const az = t.az + a.turn - 0.58 * (1 - born) + 0.042 * Math.sin(t.phase + clock * 0.00061);
    const r = t.rho * (0.965 + 0.03 * Math.sin(clock * 0.0007 + t.phase)) * zoom;
    const z = t.z + 0.35 * Math.sin(az) * t.rho;
    const x = a.px + a.rx * r * Math.cos(az),
      y = a.py + a.ry * r * Math.sin(az);
    const f = 0.12 + 0.88 * born;
    t.x = x * f + (t.origin?.x ?? a.px) * (1 - f);
    t.y = y * f + (t.origin?.y ?? a.py) * (1 - f);
    t.depth = z;
    t.light = overview ? 0 : Math.max(0, 1 - age / (c.annual ? 2200 : 1380));
    t.size =
      scale *
      t.base *
      (1 + 0.17 * z) *
      (1 - 0.16 * Math.min(1, Math.max(0, (m.count - 400) / 1100)));
  }
}
function title(ctx, label, max) {
  const name = label.split(' / ')[0];
  if (ctx.measureText(name).width <= max) return name;
  const parts = Array.from(name);
  while (parts.length && ctx.measureText(parts.join('') + '…').width > max) parts.pop();
  return parts.join('') + '…';
}
function badges(ctx, c, boxes, W, H, zoom, hit, near, lead) {
  const tags = [];
  if (near && zoom > 1.8) return tags;
  for (const a of c.clouds) {
    if (!a.count) continue;
    if (hit) for (let i = 0; i < a.count; i++) if (hit.has(a.items[i].n)) a.hits++;
  }
  const groups = c.clouds
    .filter((a) => (hit ? a.hits : a.count))
    .sort((a, b) => (hit ? b.hits - a.hits : b.count - a.count));
  const limit = Math.min(20, Math.max(4, Math.floor((W * H) / 26000)));
  ctx.font = '500 11px "Segoe UI","Microsoft YaHei",sans-serif';
  for (const a of groups) {
    if (tags.length >= limit) break;
    if (a.count < 2 && groups.length > 1 && !hit) continue;
    const name = title(ctx, a.label, W >= 880 ? 160 : W < 610 ? 86 : 121),
      num = '  ' + (hit ? a.hits : a.count);
    const tw = ctx.measureText(name).width,
      bw = Math.ceil(tw + ctx.measureText(num).width) + 14,
      bh = 19;
    const cx = a.px,
      cy = a.py,
      r = a.ry * zoom;
    if (cx < 0 || cx > W || cy < 0 || cy > H) continue;
    const x = Math.round(Math.max(3, Math.min(W - bw - 3, cx - bw / 2)));
    for (const target of [cy + r * 0.87, cy - r * 0.87 - bh]) {
      const y = Math.round(Math.max(2, Math.min(H - bh - 2, target)));
      if (
        lead &&
        Math.abs(lead.x - (x + bw / 2)) < bw / 2 + 7 &&
        Math.abs(lead.y - y - bh / 2) < bh / 2 + 6
      )
        continue;
      if (
        boxes.some(
          (o) =>
            x < o.x + o.w + 4 && o.x < x + bw + 4 && y < o.y + (o.h || 22) + 3 && o.y < y + bh + 3
        )
      )
        continue;
      const tag = { x, y, w: bw, h: bh, a };
      boxes.push(tag);
      tags.push(tag);
      ctx.beginPath();
      ctx.roundRect(x + 0.5, y + 0.5, bw, bh, 5);
      ctx.fillStyle = '#1a2739ed';
      ctx.fill();
      ctx.lineWidth = 0.7;
      ctx.strokeStyle = '#91acc270';
      ctx.stroke();
      ctx.fillStyle = '#f0f6fc';
      ctx.fillText(name, x + 7, y + 13.5);
      ctx.fillStyle = '#97e8d7';
      ctx.fillText(num, x + 7 + tw, y + 13.5);
      break;
    }
  }
  return tags;
}
module.exports = { prepare, project, badges };
