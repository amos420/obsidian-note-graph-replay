'use strict';
// One level of modularity optimization. We only split a dominant catch-all
// directory. Existing external assignments never move in this pass.
function partition(nodes) {
  const order = [...nodes].sort((a, b) => a.f.path.localeCompare(b.f.path, 'en'));
  const labels = new Map(order.map((n, i) => [n, i]));
  const local = new Map(order.map((n) => [n, [...n.adj].filter((x) => labels.has(x))]));
  const volume = order.map((n) => local.get(n).length);
  const twice = volume.reduce((a, b) => a + b, 0);
  if (!twice) return [];
  for (let pass = 0; pass < 12; pass++) {
    let moved = 0;
    for (const n of order) {
      const before = labels.get(n),
        neighbors = local.get(n),
        k = neighbors.length;
      if (!k) continue;
      const counts = new Map([[before, 0]]);
      for (const x of neighbors) {
        const g = labels.get(x);
        counts.set(g, (counts.get(g) || 0) + 1);
      }
      volume[before] -= k;
      const score = (g) => (counts.get(g) || 0) * twice - volume[g] * k;
      let best = before;
      for (const g of counts.keys())
        if (score(g) > score(best) || (score(g) === score(best) && best !== before && g < best))
          best = g;
      volume[best] += k;
      if (best !== before) {
        labels.set(n, best);
        moved++;
      }
    }
    if (!moved) break;
  }
  const sets = new Map();
  for (const n of order) {
    const key = labels.get(n);
    if (!sets.has(key)) sets.set(key, []);
    sets.get(key).push(n);
  }
  return [...sets.values()].filter((group) => group.length >= 3);
}
function divide(groups, total) {
  for (const [group, members] of groups) {
    if (!group.id.startsWith('path/') || members.length < Math.max(6, total * 0.4)) continue;
    const parts = partition(members);
    if (parts.length < 2) continue;
    for (const p of parts) {
      const set = new Set(p);
      const weights = new Map(p.map((n) => [n, [...n.adj].filter((t) => set.has(t)).length]));
      const hub = p.reduce((a, b) => (weights.get(a) >= weights.get(b) ? a : b));
      const block = { id: 'links/' + hub.f.path, label: hub.caption || hub.name || group.label };
      for (const n of p) {
        n.block = block;
        n.blockVia = 'linked';
      }
    }
  }
}
module.exports = { divide, partition };
