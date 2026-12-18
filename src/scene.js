'use strict';
const { layout, short } = require('./core');
const clusters = require('./clouds');
const TAU = Math.PI * 2;
const clamp = (x) => Math.max(0, Math.min(1, x));
const ease = (t) => 1 - (1 - clamp(t)) ** 3;
function hash(s) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967296;
}
// Place related notes near each other in a thick, slowly turning disc.
// Time controls arrival and expansion. Spatial distance is only a layout aid.
function arrange(c, W, H) {
  const groups = new Map(),
    nodes = c.nodes.map((t) => t.n),
    edges = c.edges.map((e) => [e.a.n, e.b.n]);
  for (const n of nodes) {
    const k = n.domain;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(n);
  }
  const w = Math.max(930, W),
    h = Math.max(620, H);
  layout({ nodes, edges, domains: groups }, w, h);
  for (const t of c.nodes) {
    const n = t.n,
      q = hash(n.f.path),
      z = hash(n.f.path + '@z') - 0.5;
    let x = 2 * (n.x / w - 0.5),
      y = 2 * (n.y / h - 0.5);
    if (c.nodes.length < 100) {
      const r = 0.23 + 0.68 * Math.sqrt(q),
        a = TAU * hash(n.f.path + '@azimuth');
      x = 0.32 * x + r * Math.cos(a);
      y = 0.32 * y + r * Math.sin(a);
    }
    const d = Math.hypot(x, y);
    t.rho = Math.min(0.975, d * (1.04 - 0.13 * d));
    t.az = Math.atan2(y, x) + 1.12 * (1 - d) + z * 0.13;
    t.z = z * (0.4 - 0.16 * t.rho);
    t.base =
      (1.2 + Math.min(3.6, Math.log2(1 + t.links.length) * 0.39)) *
      (c.nodes.length < 120 ? 1.55 : 1);
    t.phase = TAU * q;
    const neighbor = t.links
      .map((e) => (e.a === t ? e.b : e.a))
      .filter((a) => a.at < t.at)
      .sort((a, b) => b.at - a.at)[0];
    t.origin = neighbor;
  }
}
function scene(canvas) {
  const ctx = canvas.getContext('2d', { alpha: true }),
    doc = canvas.ownerDocument;
  let tags = [];
  let W,
    H,
    R,
    zoom = 1,
    ox = 0,
    oy = 0;
  const glows = new Map();
  function glow(color) {
    if (!glows.has(color)) {
      const a = doc.createElement('canvas');
      a.width = a.height = 80;
      const b = a.getContext('2d'),
        g = b.createRadialGradient(40, 40, 0, 40, 40, 40);
      for (const [x, alpha] of [
        [0, 'ff'],
        [0.12, 'a9'],
        [0.32, '4a'],
        [0.6, '16'],
        [1, '00'],
      ])
        g.addColorStop(x, color + alpha);
      b.fillStyle = g;
      b.fillRect(0, 0, 80, 80);
      glows.set(color, a);
    }
    return glows.get(color);
  }
  function halo(x, y, r, color) {
    ctx.drawImage(glow(color), x - r, y - r, 2 * r, 2 * r);
  }
  function fit(c, w, h) {
    W = w;
    H = h;
    R = Math.min(2, doc.defaultView.devicePixelRatio || 1);
    canvas.width = Math.round(W * R);
    canvas.height = Math.round(H * R);
    ctx.setTransform(R, 0, 0, R, 0, 0);
    tags = [];
    if (c.clustered) clusters.prepare(c, W, H);
    else arrange(c, W, H);
  }
  function draw(c, m, ms, clock, active, focus, overview, paused, hit) {
    if (!W || !H) return;
    const b = ctx,
      rotation = clock * 0.000081;
    const pitch = 0.63 + 0.135 * Math.sin(clock * 0.00017),
      cp = Math.cos(pitch),
      sp = Math.sin(pitch);
    const scale =
      Math.min(1.42, Math.max(0.76, Math.sqrt((W * H) / 290000))) * Math.min(1.8, Math.sqrt(zoom));
    const alive = active && active.i < m.count ? active : null;
    const near = focus && alive ? new Set([alive]) : null;
    if (near)
      for (const e of alive.links)
        if (e.at <= ms) {
          near.add(e.a);
          near.add(e.b);
        }
    const dimmed = (t) => (near ? !near.has(t) : !!hit && !hit.has(t.n) && alive !== t);
    const rw = 0.46 * W * zoom,
      rh = 0.5 * H * zoom,
      midX = ox + W * 0.5 * zoom,
      midY = oy + H * 0.5 * zoom;
    const fade = overview || paused ? 1 : clamp((c.duration - ms) / 800);
    b.globalAlpha = 1;
    b.clearRect(0, 0, W, H);
    tags = [];
    if (!m.count) return;
    b.save();
    b.globalAlpha = fade;
    // Project the same coordinates for the graph, labels and pointer hit tests.
    if (c.clustered) {
      clusters.project(c, m, ms, clock, overview, zoom, ox, oy, scale);
    } else {
      const extent = overview ? 1 : 0.75 + 0.25 * Math.sqrt(m.count / c.nodes.length);
      for (let i = 0; i < m.count; i++) {
        const t = c.nodes[i],
          age = ms - t.at;
        const born = overview ? 1 : ease(age / (c.annual ? 1100 : 820));
        const drift = rotation * (1.08 - 0.26 * t.rho),
          az = t.az + drift - (1 - born) * 0.75;
        const depth = t.rho * Math.sin(az),
          z = depth * sp + t.z * cp;
        const persp = 1 / (1 - z * 0.14);
        const x = midX + Math.cos(az) * t.rho * rw * persp * extent;
        const y = midY + (depth * cp - t.z * sp) * rh * persp * extent;
        const seed = t.origin;
        const f = 0.12 + 0.88 * born;
        t.x = x * f + (seed?.x ?? midX) * (1 - f);
        t.y = y * f + (seed?.y ?? midY) * (1 - f);
        t.light = overview ? 0 : clamp(1 - age / (c.annual ? 2200 : 1380));
        t.size = scale * t.base * (1 + 0.17 * z) * (1 - 0.17 * clamp((m.count - 400) / 1100));
        t.depth = z;
      }
    }
    // Batch historical lines by color. A line enters only with its later endpoint.
    const paths = new Map(),
      bridges = new Map(),
      flares = [],
      rays = [];
    for (let i = 0; i < m.links; i++) {
      const { a, b: v, at } = c.edges[i],
        color = a.n.color;
      const layer = c.clustered && a.cloud !== v.cloud ? bridges : paths;
      if (!layer.has(color)) layer.set(color, new Path2D());
      const p = layer.get(color);
      p.moveTo(a.x, a.y);
      p.lineTo(v.x, v.y);
      if (alive && (a === alive || v === alive)) rays.push(c.edges[i]);
      if (!overview && ms - at < 850 && flares.length < 140) flares.push(c.edges[i]);
    }
    b.lineWidth = H < 330 ? 0.58 : 0.77;
    b.globalAlpha =
      fade * (near || hit ? 0.024 : m.count < 150 ? 0.32 : m.links > 3500 ? 0.092 : 0.2);
    if (c.clustered) {
      b.globalAlpha = fade * (near || hit ? 0.012 : m.links > 2000 ? 0.021 : 0.067);
      for (const [color, path] of bridges) {
        b.strokeStyle = color;
        b.stroke(path);
      }
      b.globalAlpha = fade * (near || hit ? 0.035 : m.count < 150 ? 0.32 : 0.154);
    }
    for (const [color, path] of paths) {
      b.strokeStyle = color;
      b.stroke(path);
    }
    b.globalCompositeOperation = 'lighter';
    if (!near) {
      b.lineWidth = 1;
      for (const e of flares) {
        const u = (ms - e.at) / 850,
          a = e.a.at < e.b.at ? e.a : e.b,
          v = e.a === a ? e.b : e.a;
        b.globalAlpha = fade * (1 - u) * 0.58;
        b.strokeStyle = v.n.color;
        b.beginPath();
        b.moveTo(a.x, a.y);
        b.lineTo(a.x + (v.x - a.x) * ease(u * 1.8), a.y + (v.y - a.y) * ease(u * 1.8));
        b.stroke();
      }
    }
    if (alive && c.clustered) {
      // Batch rays in source-over mode to avoid additive white streaks around large hubs.
      const outgoing = new Path2D(),
        incoming = new Path2D();
      for (const { a, b: v } of rays) {
        const path = a === alive ? outgoing : incoming;
        path.moveTo(a.x, a.y);
        path.lineTo(v.x, v.y);
      }
      b.globalCompositeOperation = 'source-over';
      b.lineWidth = near ? 1.05 : 0.8;
      b.globalAlpha = fade * (near ? 0.66 : rays.length > 24 ? 0.25 : 0.48);
      b.strokeStyle = '#75e8cf';
      b.stroke(outgoing);
      b.strokeStyle = '#a1c6fc';
      b.stroke(incoming);
      b.globalCompositeOperation = 'lighter';
    } else if (alive) {
      b.lineWidth = 1.1;
      b.globalAlpha = fade * (near ? 0.63 : 0.37);
      for (const { a, b: v } of rays) {
        b.strokeStyle = a === alive ? '#78e7cc' : '#92bafa';
        b.beginPath();
        b.moveTo(a.x, a.y);
        b.lineTo(v.x, v.y);
        b.stroke();
      }
    }
    if (!paused) {
      const paths = alive ? rays : c.edges,
        len = alive ? rays.length : m.links;
      const step = Math.max(1, Math.ceil(len / 16));
      for (let i = 0; i < len; i += step) {
        const { a, b: v } = paths[i],
          p = (clock / (2700 + 130 * (i % 8)) + i * 0.3819) % 1;
        const dx = v.x - a.x,
          dy = v.y - a.y,
          x = a.x + p * dx,
          y = a.y + p * dy;
        b.globalAlpha = fade * 0.75;
        b.strokeStyle = '#bdeaff';
        b.lineWidth = 1.2;
        b.beginPath();
        b.moveTo(x - dx * 0.042, y - dy * 0.042);
        b.lineTo(x, y);
        b.stroke();
        b.fillStyle = '#f5ffff';
        b.fillRect(x - 0.85, y - 0.85, 1.7, 1.7);
      }
    }
    for (let i = 0; i < m.count; i++) {
      const t = c.nodes[i],
        { x, y, size: r, light: l, n } = t;
      if (x < -50 || y < -50 || x > W + 50 || y > H + 50) continue;
      const dim = dimmed(t);
      if (!dim) {
        b.globalAlpha = fade * Math.min(0.93, 0.155 + r * 0.05 + l * 0.6);
        halo(x, y, r * (4.1 + 5 * l), n.color);
        if (l > 0.12) {
          b.globalAlpha = fade * l * 0.89;
          halo(x, y, r * 4, '#d8fffe');
          const q = 1 - l;
          b.globalAlpha = fade * l * 0.74;
          b.lineWidth = 0.9;
          b.strokeStyle = '#bbf8ed';
          b.beginPath();
          b.arc(x, y, r + q * 18 * scale, 0, TAU);
          b.stroke();
        }
      }
    }
    b.globalCompositeOperation = 'source-over';
    for (let i = 0; i < m.count; i++) {
      const t = c.nodes[i],
        { x, y, size: r, n, light: l } = t;
      if (x < -10 || y < -10 || x > W + 10 || y > H + 10) continue;
      b.globalAlpha = fade * (dimmed(t) ? 0.13 : Math.min(1, 0.84 + 0.19 * t.depth + l));
      b.fillStyle = n.color;
      b.beginPath();
      b.arc(x, y, r * (1 + 0.35 * l), 0, TAU);
      b.fill();
      if (l > 0.08 || r > 3.7 || near?.has(t)) {
        b.fillStyle = l > 0.08 ? '#fff' : '#ecf8ffc0';
        b.beginPath();
        b.arc(x, y, r * (0.32 + 0.49 * l), 0, TAU);
        b.fill();
      }
    }
    b.globalAlpha = fade;
    if (hit && !near) {
      b.lineWidth = 1.2;
      b.strokeStyle = '#93f5d5';
      b.globalAlpha = fade * 0.94;
      for (let i = 0; i < m.count; i++) {
        const t = c.nodes[i];
        if (!hit.has(t.n)) continue;
        b.beginPath();
        b.arc(t.x, t.y, t.size + (hit.size > 150 ? 1 : 3), 0, TAU);
        b.stroke();
      }
      b.globalAlpha = fade;
    }
    const boxes = [];
    function label(t, txt, main = false) {
      b.font = (main ? '600 12px' : '11px') + ' "Segoe UI","Microsoft YaHei",sans-serif';
      const w = b.measureText(txt).width + 16,
        h = 22;
      const x = Math.max(4, Math.min(W - w - 4, t.x - w / 2)),
        y = Math.max(3, Math.min(H - h - 4, t.y > 39 ? t.y - 34 : t.y + 11));
      if (
        t.x < 0 ||
        t.x > W ||
        t.y < 0 ||
        t.y > H ||
        boxes.some((o) => x < o.x + o.w + 6 && o.x < x + w + 6 && Math.abs(y - o.y) < h + 2)
      )
        return;
      boxes.push({ x, y, w });
      b.fillStyle = main ? '#d9fff2' : '#0b1423ec';
      b.strokeStyle = main ? '#91efce' : t.n.color;
      b.lineWidth = 0.8;
      b.beginPath();
      b.roundRect(x, y, w, h, 5);
      b.fill();
      b.stroke();
      b.fillStyle = main ? '#0b2721' : '#e1eaf6';
      b.fillText(txt, x + 8, y + 15);
    }
    const lead = alive || (!overview ? m.last : null);
    if (lead) {
      b.beginPath();
      b.arc(lead.x, lead.y, lead.size + 5, 0, TAU);
      b.strokeStyle = '#cefff1';
      b.lineWidth = 1.25;
      b.stroke();
      label(lead, short(lead.n.caption, W > 850 ? 34 : W > 610 ? 26 : 19), true);
    }
    if (c.clustered) {
      tags = clusters.badges(b, c, boxes, W, H, zoom, hit, near, lead);
    }
    if (
      c.clustered
        ? near || zoom > 1.8 || c.nodes.length < 12
        : near || overview || zoom > 1.45 || H > 410 || m.count < 15
    ) {
      const limit = Math.min(12, Math.max(2, Math.floor(H / 64))),
        done = new Set();
      for (const a of c.labels) {
        if (boxes.length >= limit) break;
        if (a.i >= m.count || a === lead || dimmed(a)) continue;
        const d = a.n.domain;
        if (hit || near || zoom > 1.45 || c.nodes.length < 120 || m.count < 15)
          label(a, short(a.n.name, 12));
        else if (!done.has(d) && d !== 'Vault root') {
          done.add(d);
          label(a, d.replace(/^\d+-/, ''));
        }
      }
    }
    b.restore();
  }
  function pick(c, count, [x, y], hit) {
    let k = 105,
      t;
    for (let i = 0; i < count; i++) {
      const a = c.nodes[i],
        d = (x - a.x) ** 2 + (y - a.y) ** 2;
      const score = hit?.has(a.n) && d <= 72 ? d * 0.22 : d;
      if (score < k) {
        k = score;
        t = a;
      }
    }
    return t;
  }
  return {
    fit,
    draw,
    pick,
    tag([x, y]) {
      return tags.find((o) => x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h)?.a;
    },
    get offset() {
      return [ox, oy];
    },
    pan(x, y) {
      ox = x;
      oy = y;
    },
    zoom([x, y], d) {
      const z = Math.min(6, Math.max(1, zoom * Math.exp(-d * 0.0015)));
      ox = z === 1 ? 0 : x - ((x - ox) * z) / zoom;
      oy = z === 1 ? 0 : y - ((y - oy) * z) / zoom;
      zoom = z;
    },
    reset() {
      zoom = 1;
      ox = oy = 0;
    },
  };
}
module.exports = scene;
