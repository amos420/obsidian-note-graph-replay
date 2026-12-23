'use strict';
const { fmt } = require('./core');
const { chronicle, moment, restore, searchMode } = require('./timeline');
const scene = require('./scene');

function mapGraph(view, panel, tools, ui) {
  const { tr } = view.owner;
  const { btn, span, div, el, setIcon, modal } = ui;
  const doc = panel.ownerDocument,
    win = doc.defaultView;
  const dated = view.data.nodes.some(
    (n) => n.history?.day || (n.dates.created && n.dates.created.source !== 'File creation')
  );
  const defaultMode = dated ? 'history' : 'files';
  const state = (view.timeline ||= {
    mode: defaultMode,
    speed: 1,
    overview: view.paused,
    expanded: false,
    clock: 0,
  });
  let c,
    m,
    ms = 0,
    hot,
    start,
    raf = 0,
    previous = 0,
    visible = false,
    closed = false,
    W,
    H,
    resizeTimer;
  let highlight = null,
    topic = false;
  let hoverTimer,
    cachedCount = -1,
    cachedDay,
    shownTip,
    manual = false;
  const holder = div(tools, 'fo-choose'),
    mode = el(holder, 'select', 'fo-mode');
  setIcon(span(holder, 'fo-choice-icon'), 'chevron-down');
  mode.title = tr('Timeline source');
  mode.setAttribute('aria-label', mode.title);
  for (const [id, label] of [
    ['history', tr('Note history')],
    ['verified', tr('Recorded only')],
    ['files', tr('File creation')],
    ['papersHistory', tr('Paper history')],
    ['published', tr('Publication year')],
    ['activity', tr('Last modified')],
    ['all', tr('Legacy creation date')],
  ]) {
    el(mode, 'option', '', label).value = id;
  }
  mode.value = state.mode;
  view.clustered ??= true;
  const blocks = btn(
    tools,
    tr('Clusters'),
    () => {
      view.clustered = !view.clustered;
      c.clustered = view.clustered;
      hot = null;
      shownTip = null;
      sync();
      resize(true);
    },
    'fo-blocks',
    null,
    tr('Group notes into clusters')
  );
  const overview = btn(
    tools,
    tr('Overview'),
    () => {
      allAtOnce();
    },
    'fo-all',
    null,
    tr('Pause and show all notes in scope')
  );
  const focus = btn(
    tools,
    tr('Focus'),
    () => {
      view.focused = !view.focused;
      if (view.focused) reveal(view.node);
      sync();
      paint();
    },
    'fo-focus',
    'focus',
    tr('Highlight the current note and visible neighbors')
  );
  btn(
    tools,
    '',
    () => {
      art.reset();
      paint();
    },
    'fo-square fo-reset',
    'scan',
    tr('Reset view')
  );
  const enlarge = btn(
    tools,
    tr('Expand'),
    () => expand(!state.expanded),
    'fo-enlarge',
    'expand',
    tr('Expand graph and list new notes')
  );
  const body = div(panel, 'fo-space'),
    box = div(body, 'fo-map'),
    canvas = el(box, 'canvas');
  canvas.setAttribute(
    'aria-label',
    tr('Scroll to zoom, drag to pan, click to select, double-click to open')
  );
  const empty = div(box, 'fo-no-data'),
    art = scene(canvas);
  const aside = div(body, 'fo-chronicle'),
    summary = div(aside, 'fo-summary');
  const heading = div(summary, 'fo-period'),
    delta = div(summary, 'fo-delta'),
    stat = div(summary, 'fo-details');
  const feed = div(aside, 'fo-arrivals');
  const facts = div(aside, 'fo-facts');
  const player = div(panel, 'fo-player');
  const run = btn(player, '', () => toggle(), 'fo-square fo-run', 'play', tr('Play timeline'));
  const restart = btn(player, '', () => begin(), 'fo-square fo-again', 'rotate-ccw', tr('Restart'));
  const date = span(player, 'fo-date');
  const rail = div(player, 'fo-rail'),
    bars = div(rail, 'fo-bars');
  const range = el(rail, 'input', 'fo-scrub');
  range.type = 'range';
  range.min = 0;
  range.step = 1;
  range.setAttribute('aria-label', tr('Navigate between dates with notes using the arrow keys'));
  const count = span(player, 'fo-sofar');
  const speed = btn(
    player,
    '',
    () => {
      state.speed = { 0.5: 1, 1: 2, 2: 4, 4: 0.5 }[state.speed];
      sync();
    },
    'fo-speed',
    null,
    tr('Playback speed · 0.5×, 1×, 2× or 4×')
  );
  const foot = div(panel, 'fo-foot fo-mapfoot');
  const badge = btn(
    foot,
    '',
    () => {
      stop();
      const cohort = m.day?.items.slice(0, m.count - m.day.first).map((t) => t.n) || [];
      view.find(cohort, tr(m.day?.day) + tr(' · Visible notes'));
    },
    'fo-batch',
    null,
    tr('Browse notes visible on this date')
  );
  const tip = span(foot, 'fo-clip');
  const proof = btn(
    foot,
    tr('Date source'),
    () => {
      const t = current();
      if (!t) return;
      stop();
      const h = t.n.history;
      modal(view.app, tr('Date source'), (p) => {
        div(p, 'fo-evidence-title', t.n.caption);
        div(p, 'fo-note', t.n.f.path);
        const grid = div(p, 'fo-evidence-grid');
        const row = (label, value) => {
          span(grid, 'fo-evidence-label', label);
          span(grid, '', value);
        };
        const stamp = (p) =>
          p?.day ? [tr(p.day), p.time, tr(p.via)].filter(Boolean).join('  ·  ') : tr('Undated');
        row(
          tr('Order by'),
          [tr(t.day), t.time, tr(t.source), tr(t.via)].filter(Boolean).join('  ·  ')
        );
        if (h) {
          row(tr('Earliest evidence'), stamp(h));
          row(tr('Recorded only'), stamp(h.verified));
          row(tr('Legacy order'), h.old || tr('Unknown'));
        }
        for (const [key, label] of [
          ['ctime', tr('File created')],
          ['mtime', tr('Last modified')],
        ]) {
          const x = t.n.f.stat?.[key];
          if (Number.isFinite(x))
            row(
              label,
              new Date(x + 28800000).toISOString().slice(0, 19).replace('T', ' ') + '  UTC+8'
            );
        }
        if (!h)
          div(p, 'fo-note', tr('History unavailable or out of date. Showing current metadata.'));
        else for (const line of h.details || []) div(p, 'fo-note', line);
        if (c.annual)
          div(
            p,
            'fo-note',
            tr('Publication year uses paper properties, independently of note dates.')
          );
        div(
          p,
          'fo-evidence-end',
          tr(
            'Recorded dates may indicate an import. Historical evidence confirms existence only. Estimated dates may predate writing. Undated notes appear last.'
          )
        );
      });
    },
    'fo-proof',
    null,
    tr('Inspect date sources and limits')
  );
  const open = btn(
    foot,
    tr('Open note'),
    () => {
      const t = current();
      if (t) {
        stop();
        view.select(t.n);
        return view.openFile(t.n.f);
      }
    },
    'fo-original',
    'arrow-up-right'
  );
  function visibleBlock(a) {
    return a.items
      .filter((t) => t.i < m.count && (!highlight || highlight.has(t.n)))
      .map((t) => t.n);
  }
  function current() {
    return (
      hot ||
      ((view.focused || state.overview || manual) &&
      canSee(view.node) &&
      (!highlight || manual || highlight.has(view.node))
        ? c.byNode.get(view.node)
        : highlight && state.overview
          ? null
          : m.last)
    );
  }
  function canSee(n) {
    return c.byNode.get(n)?.i < m.count;
  }
  function expand(value) {
    state.expanded = value;
    view.wrap.classList.toggle('fo-expanded', value);
    enlarge.lastElementChild.textContent = value ? tr('Collapse') : tr('Expand');
    setIcon(enlarge.firstChild, value ? 'shrink' : 'expand');
    enlarge.setAttribute('aria-expanded', String(value));
    enlarge.title = value ? tr('Collapse graph · Esc') : tr('Expand graph and list new notes');
    enlarge.setAttribute('aria-label', enlarge.title);
    cachedDay = null;
    cachedCount = -1;
    if (c) {
      resize(true);
      paint();
    }
  }
  const onKey = (e) => {
    if (
      state.expanded &&
      e.key === 'Escape' &&
      view.app.workspace.activeLeaf === view.leaf &&
      !doc.querySelector('.modal-container')
    ) {
      e.preventDefault();
      expand(false);
    }
  };
  function sync() {
    view.setPaused(view.paused);
    setIcon(run.firstChild, view.paused ? 'play' : 'pause');
    run.title = view.paused ? tr('Play timeline') : tr('Pause timeline');
    run.setAttribute('aria-label', run.title);
    const stats = view.data.blocks;
    const hint = view.clustered
      ? tr('Switch to free layout. Click a cluster label to see its notes. ')
      : tr('Cluster notes. ');
    blocks.title =
      hint +
      tr(
        'Layout uses links, folders and optional community or vector data. Colors follow graph settings or folders. '
      ) +
      (stats ? tr('Vectors · ') + fmt(stats.vectors) + tr(' notes. ') : '') +
      tr('Clusters are estimates for this view.');
    blocks.setAttribute('aria-label', tr('Clusters'));
    for (const [b, val] of [
      [blocks, view.clustered],
      [overview, state.overview],
      [focus, !!view.focused],
    ]) {
      b.classList.toggle('is-on', val);
      b.setAttribute('aria-pressed', String(val));
    }
    speed.textContent = state.speed + '×';
    previous = 0;
  }
  function stop() {
    if (!view.paused) {
      view.paused = true;
      sync();
    }
    paint();
  }
  function toggle() {
    if (state.overview || (view.paused && ms >= c.duration - 850)) return begin();
    if (!c.nodes.length) return;
    view.paused = !view.paused;
    if (!view.paused) {
      manual = false;
      view.focused = false;
      hot = null;
    }
    sync();
    paint();
  }
  function begin() {
    if (!c.nodes.length) return;
    view.focused = false;
    manual = false;
    hot = null;
    view.paused = false;
    ms = 0;
    state.overview = false;
    art.reset();
    sync();
    paint();
  }
  function allAtOnce() {
    view.paused = true;
    ms = c.duration;
    hot = null;
    state.overview = true;
    manual = false;
    art.reset();
    sync();
    paint();
  }
  function seek(index) {
    const day = c.days[index];
    if (!day) return;
    view.paused = true;
    state.overview = false;
    manual = false;
    view.focused = false;
    hot = null;
    ms = day.end - 0.01;
    sync();
    paint();
  }
  function reveal(n) {
    view.paused = true;
    manual = true;
    hot = null;
    if (topic && !highlight?.has(n)) {
      results(highlight, false);
      view.deskSearch?.updateTopic(false);
      manual = true;
    }
    if (!c.byNode.has(n) && state.mode !== defaultMode) {
      state.mode = mode.value = defaultMode;
      state.overview = true;
      load();
    }
    const t = c.byNode.get(n);
    if (t && highlight) art.reset();
    if (t && t.at > ms) {
      ms = t.bucket.end - 0.01;
      art.reset();
    }
    sync();
    paint();
  }
  function results(nodes, only = false, play = false) {
    const wasTopic = topic;
    highlight = nodes ? new Set(nodes) : null;
    topic = !!(only && highlight?.size);
    manual = false;
    hot = null;
    view.focused = false;
    view.paused = true;
    state.overview = true;
    const next = searchMode(state.mode, defaultMode, highlight);
    if (state.mode !== next || topic || wasTopic) {
      state.mode = mode.value = next;
      load();
    } else {
      ms = c.duration;
      sync();
      paint();
    }
    if (play && topic) begin();
  }
  function resumeGraph(saved) {
    topic = false;
    highlight = null;
    manual = false;
    hot = null;
    Object.assign(state, saved.time, { expanded: state.expanded });
    mode.value = state.mode;
    view.paused = saved.paused;
    view.focused = saved.focused;
    load(true);
  }
  function list() {
    if (!state.expanded) return;
    const day = m.day;
    if (day !== cachedDay) {
      feed.replaceChildren();
      feed.scrollTop = 0;
      heading.textContent = day ? tr(day.day) : tr('No dates');
      cachedDay = day;
      cachedCount = day ? day.first : 0;
    }
    if (!day) {
      delta.textContent = tr('No entries to play');
      stat.textContent = '';
      return;
    }
    if (m.count === cachedCount) return;
    delta.textContent =
      (day.day === 'Undated'
        ? tr('Undated · ')
        : c.annual
          ? tr('Published · ')
          : state.mode === 'activity'
            ? tr('Modified · ')
            : tr('Added · ')) +
      fmt(m.count - day.first) +
      tr(' notes');
    stat.textContent =
      tr('Visible · ') + fmt(m.count) + tr(' notes · ') + fmt(m.links) + tr(' links');
    const batch = doc.createDocumentFragment();
    for (let i = m.count - 1; i >= cachedCount; i--) {
      const item = c.nodes[i],
        n = item.n;
      const b = btn(
        batch,
        '',
        () => view.select(n),
        'fo-arrival',
        null,
        n.caption + '\n' + n.f.path
      );
      b.style.setProperty('--node', n.color);
      const tag = span(
        b,
        'fo-stamp',
        [
          item.time,
          c.annual ? '' : tr(item.source),
          tr(item.via) || (n.domain === 'Vault root' ? tr(n.domain) : n.domain),
        ]
          .filter(Boolean)
          .join(' · ')
      );
      tag.dataset.source = item.source;
      span(b, 'fo-caption', n.caption);
    }
    feed.prepend(batch);
    cachedCount = m.count;
  }
  function describe() {
    const t = current();
    if (t !== shownTip || !t) {
      shownTip = t;
      tip.textContent = t
        ? [tr(t.day), t.time, c.annual ? tr('Published') : tr(t.source), tr(t.via), t.n.caption]
            .filter(Boolean)
            .join('  ·  ')
        : highlight
          ? tr('Matched · ') + highlight.size + tr(' notes · Select a match to open it')
          : tr('No date available');
      tip.title = t
        ? tip.textContent +
          '\n' +
          t.n.f.path +
          (view.clustered && t.n.block
            ? tr('\nCluster · ') +
              t.n.block.label +
              ' · ' +
              ({
                snapshot: tr('Community snapshot'),
                corroborated: tr('Community and links or vectors'),
                linked: tr('Link group'),
                folder: tr('Folder'),
              }[t.n.blockVia] || '')
            : '')
        : '';
      tip.style.setProperty('--node', t?.n.color || '#7488a1');
      open.disabled = proof.disabled = !t;
      proof.dataset.source = t?.source || '';
    }
    const b = m.day;
    const pos = b ? b.index : 0;
    if (range.value !== String(pos)) range.value = pos;
    const label =
      highlight && state.overview ? (topic ? tr('Results') : tr('Full graph')) : tr(b?.day) || '—';
    if (date.textContent !== label) {
      date.textContent = label;
      range.setAttribute('aria-valuetext', label);
      bars.style.setProperty(
        '--pos',
        (c.days.length === 1 ? 100 : (100 * pos) / Math.max(1, c.days.length - 1)) + '%'
      );
      for (let i = 0; i < bars.children.length; i++)
        bars.children[i].classList.toggle('lit', i <= pos);
    }
    const readout = fmt(m.count) + ' / ' + fmt(c.nodes.length);
    if (count.textContent !== readout) {
      count.textContent = readout;
      count.title =
        tr('Visible / total · Links · ') +
        fmt(m.links) +
        tr(' · Undated · ') +
        fmt(c.undated.length) +
        tr(' notes');
      badge.textContent = b
        ? (b.day === 'Undated' ? tr('Pending · ') : c.annual ? tr('New · ') : tr('Added · ')) +
          fmt(m.count - b.first)
        : tr('No entries');
    }
    list();
  }
  function paint() {
    if (closed || !c) return;
    m = moment(c, ms);
    const b = m.day;
    if (b) {
      state.day = b.day;
      state.fraction = (ms - b.start) / b.length;
    }
    const active =
      hot ||
      (view.focused || manual || (state.overview && (!highlight || highlight.has(view.node)))
        ? c.byNode.get(view.node)
        : null);
    art.draw(
      c,
      m,
      ms,
      state.clock,
      active,
      !!hot || view.focused,
      state.overview,
      view.paused,
      topic ? null : highlight
    );
    describe();
    animate();
  }
  function animate() {
    if (!closed && !raf && !view.paused && visible && !doc.hidden && c?.nodes.length)
      raf = win.requestAnimationFrame(frame);
  }
  function frame(now) {
    raf = 0;
    if (closed || !visible || view.paused || doc.hidden) return;
    if (!previous || now - previous >= 31) {
      const dt = previous ? Math.min(125, now - previous) : 0;
      previous = now;
      if (!hot && !start) {
        state.clock += dt;
        ms += dt * state.speed;
        if (ms >= c.duration) {
          ms = 0;
          manual = false;
          view.focused = false;
        }
        paint();
      } else previous = 0;
    }
    if (!hot && !start) animate();
  }
  function resize(force = false) {
    const w = box.clientWidth,
      h = box.clientHeight;
    if (!w || !h || !c || (!force && w === W && h === H)) return;
    W = w;
    H = h;
    art.reset();
    art.fit(c, w, h);
    paint();
  }
  function load(restorePosition = false) {
    c = chronicle(
      topic ? { nodes: Array.from(highlight), edges: view.data.edges } : view.data,
      state.mode
    );
    if (restorePosition && view.paused && view.focused && !c.byNode.has(view.node))
      view.focused = false;
    c.clustered = view.clustered;
    c.labels = c.nodes.slice().sort((a, b) => b.links.length - a.links.length);
    cachedCount = -1;
    cachedDay = null;
    shownTip = null;
    hot = null;
    if (!c.nodes.length) {
      view.paused = true;
      state.overview = false;
    }
    ms = state.overview ? c.duration : restorePosition && state.day ? restore(c, state) : 0;
    empty.hidden = !!c.nodes.length;
    empty.textContent = c.annual
      ? tr('No publication years found. Switch to file creation.')
      : tr('No creation dates available. Switch to all notes.');
    for (const control of [run, restart, badge, range, speed, overview])
      control.disabled = !c.nodes.length;
    range.max = Math.max(0, c.days.length - 1);
    range.value = 0;
    const a = c.days[0],
      z = c.days.at(-1);
    bars.replaceChildren();
    const peak = c.days.reduce((v, d) => Math.max(v, d.items.length), 1);
    for (const b of c.days) {
      const bar = span(bars, '');
      bar.style.height = 3 + 15 * Math.sqrt(b.items.length / peak) + 'px';
      bar.style.left = (c.days.length > 1 ? (b.index * 100) / (c.days.length - 1) : 100) + '%';
      bar.style.width = 'clamp(1px, ' + 88 / c.days.length + '%, 12px)';
    }
    date.textContent = '';
    count.textContent = '';
    date.title = a
      ? tr(a.day) +
        tr(' to ') +
        tr(z.day) +
        tr('. Empty dates skipped. Bar heights use the square root of new notes.')
      : '';
    const breakdown = [...c.sources].map(([s, n]) => tr(s) + ' · ' + fmt(n)).join('  /  ');
    facts.textContent =
      (c.annual
        ? tr('Papers appear by publication year. A link appears when both papers are visible.')
        : tr(
            'Dates use UTC+8. File creation can reflect a copy. Links come from the current vault.'
          )) + (c.undated.length ? tr(' Undated · ') + fmt(c.undated.length) : '');
    facts.title = breakdown;
    if (c.history) {
      facts.replaceChildren();
      const legend = div(facts, 'fo-grade-grid');
      for (const label of ['Recorded', 'Historical evidence', 'Estimated', 'Undated']) {
        const chip = span(legend, '', tr(label) + ' ' + fmt(c.sources.get(label) || 0));
        chip.dataset.source = label;
      }
      div(
        facts,
        '',
        (state.mode === 'verified'
          ? tr('Estimates excluded. Recorded dates may reflect imports. ')
          : tr('Estimates are approximate. ')) +
          tr('Undated notes appear last. Links use the current index.')
      );
      if (view.data.indexed < view.data.nodes.length)
        div(
          facts,
          'fo-index-warn',
          tr('Vault · ') +
            fmt(view.data.nodes.length - view.data.indexed) +
            tr(' notes use current metadata and file names until dated.')
        );
    } else if (state.mode === 'activity') {
      facts.textContent = tr(
        'Uses the latest modification per note. Bulk edits can change dates. Links use the current index.'
      );
    }
    const zKnown = z?.day === 'Undated' ? c.days.at(-2) : z;
    if (c.history && a)
      date.title =
        tr(a.day) + tr(' to ') + (zKnown?.day || tr('Undated')) + tr('. Skips empty dates.');
    mode.title = tr('Change timeline source. ') + facts.textContent;
    sync();
    resize(true);
    paint();
  }
  mode.onchange = () => {
    state.mode = mode.value;
    manual = false;
    view.focused = false;
    state.overview = false;
    view.paused = win.matchMedia('(prefers-reduced-motion: reduce)').matches;
    state.overview = view.paused;
    load();
  };
  range.oninput = () => seek(Number(range.value));
  range.onpointerdown = () => stop();
  range.onpointermove = (e) => {
    const r = range.getBoundingClientRect(),
      i = Math.max(
        0,
        Math.min(
          c.days.length - 1,
          Math.round(((e.clientX - r.left) / r.width) * (c.days.length - 1))
        )
      );
    const d = c.days[i];
    range.title = d ? tr(d.day) + tr(' · New ') + fmt(d.items.length) + tr(' notes') : '';
  };
  const pos = (e) => {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  function hover(t) {
    if (t === hot) return;
    win.clearTimeout(hoverTimer);
    if (t && !view.paused) hoverTimer = win.setTimeout(() => hover(null), 1800);
    hot = t;
    previous = 0;
    canvas.style.cursor = t ? 'pointer' : 'grab';
    paint();
  }
  canvas.onpointerdown = (e) => {
    start = { point: pos(e), base: art.offset, moved: false };
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (start) {
      const [x, y] = pos(e),
        dx = x - start.point[0],
        dy = y - start.point[1];
      if (Math.abs(dx) + Math.abs(dy) > 4) start.moved = true;
      if (start.moved) {
        art.pan(start.base[0] + dx, start.base[1] + dy);
        paint();
      }
    } else {
      const at = pos(e),
        a = art.tag(at);
      hover(a ? null : art.pick(c, m.count, at, highlight));
      const title = a
        ? a.label +
          tr(' · View ') +
          (highlight ? tr('Matching') : tr('Visible')) +
          tr(' in ') +
          (highlight && !topic ? a.hits : a.count) +
          tr(' notes')
        : '';
      if (canvas.title !== title) canvas.title = title;
      canvas.style.cursor = a || hot ? 'pointer' : 'grab';
    }
  };
  canvas.onpointerup = (e) => {
    if (start && !start.moved) {
      const at = pos(e),
        a = art.tag(at);
      if (a) {
        stop();
        const list = visibleBlock(a);
        if (list.length) view.find(list, a.label + ' · ' + list.length + tr(' notes'));
      } else {
        const item = art.pick(c, m.count, at, highlight);
        if (item) view.select(item.n);
      }
    }
    start = null;
    previous = 0;
    animate();
  };
  canvas.onpointercancel = () => {
    start = null;
    animate();
  };
  canvas.onpointerleave = () => hover(null);
  canvas.ondblclick = (e) => {
    if (art.tag(pos(e))) return;
    const t = art.pick(c, m.count, pos(e), highlight);
    if (t) view.openFile(t.n.f);
  };
  canvas.onwheel = (e) => {
    e.preventDefault();
    art.zoom(pos(e), e.deltaY);
    hot = null;
    paint();
  };
  const ro = new win.ResizeObserver(() => {
    win.clearTimeout(resizeTimer);
    resizeTimer = win.setTimeout(() => resize(), 85);
  });
  const io = new win.IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    previous = 0;
    animate();
  });
  const resume = () => {
    previous = 0;
    animate();
  };
  doc.addEventListener('visibilitychange', resume);
  doc.addEventListener('keydown', onKey);
  expand(state.expanded);
  load(true);
  ro.observe(box);
  io.observe(box);
  return {
    paint,
    toggle,
    reveal,
    stop,
    results,
    resumeGraph,
    expand,
    visibleNodes: () => new Set(c.nodes.slice(0, m.count).map((a) => a.n)),
    recolor() {
      cachedDay = null;
      shownTip = null;
      paint();
    },
    status() {
      return {
        clustered: c.clustered,
        blocks: c.clustered ? c.clouds?.filter((a) => a.count).length : 0,
        mode: state.mode,
        topic,
        hits: highlight?.size || 0,
        first: c.days[0]?.day,
        last: c.days.at(-1)?.day,
        ms,
        day: m.day?.day,
        count: m.count,
        links: m.links,
        total: c.nodes.length,
        days: c.days.length,
        duration: c.duration,
        sources: Object.fromEntries(c.sources),
        undated: c.undated.length,
        visible,
        paused: view.paused,
        expanded: state.expanded,
      };
    },
    destroy() {
      closed = true;
      win.clearTimeout(hoverTimer);
      win.clearTimeout(resizeTimer);
      ro.disconnect();
      io.disconnect();
      win.cancelAnimationFrame(raf);
      doc.removeEventListener('visibilitychange', resume);
      doc.removeEventListener('keydown', onKey);
    },
  };
}
module.exports = mapGraph;
