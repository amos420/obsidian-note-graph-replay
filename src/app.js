'use strict';
const {
  Plugin,
  ItemView,
  Modal,
  FuzzySuggestModal,
  Notice,
  setIcon,
  htmlToMarkdown,
} = require('obsidian');
const {
  fmt,
  stamp,
  fileStem,
  snapshot,
  sides,
  makeCanvas,
  promptFor,
  groupClassifier,
} = require('./core');
const { readIndex, reconcile } = require('./history');
const mapGraph = require('./graph');
const { readGroups, assign } = require('./blocks');
const { extract, clipping } = require('./clip');
const { options, Preferences } = require('./settings');
const { name: NAME } = require('../manifest.json');
const { translator } = require('./i18n');
const TYPE = 'note-graph-replay-view';
const SKILLS = {
  Markdown: ['obsidian-markdown', 'file-text', 'Extract claims and sources'],
  Bases: ['obsidian-bases', 'table-2', 'Build filters from note properties'],
  Canvas: ['json-canvas', 'workflow', 'Map evidence and open questions'],
  CLI: ['obsidian-cli', 'terminal', 'Check backlinks and unresolved links'],
};
function el(parent, tag, cls = '', text) {
  const elem = parent.ownerDocument.createElement(tag);
  elem.className = cls;
  if (text !== undefined) elem.textContent = text;
  parent.append(elem);
  return elem;
}
const div = (p, cls, t) => el(p, 'div', cls, t);
const span = (p, cls, t) => el(p, 'span', cls, t);
function btn(tr, p, label, action, cls = '', icon, hint) {
  const b = el(p, 'button', cls);
  b.type = 'button';
  if (icon) setIcon(span(b, 'fo-icon'), icon);
  if (label) span(b, 'fo-btn-text', label);
  if (hint) {
    b.title = hint;
    b.setAttribute('aria-label', hint);
  }
  b.onclick = async () => {
    try {
      await action(b);
    } catch (e) {
      new Notice(tr('Action failed · ') + tr(e.message));
    }
  };
  return b;
}
function modal(app, heading, fill) {
  const m = new Modal(app);
  m.modalEl.classList.add('fo-dialog');
  m.setTitle(heading);
  fill(m.contentEl, m);
  m.open();
}
function choose(tr, app, label, items, accept) {
  if (!items.length) {
    new Notice(label + tr(' · No matching files'));
    return;
  }
  class FileSelector extends FuzzySuggestModal {
    getItems() {
      return items;
    }
    getItemText(i) {
      return i.path;
    }
    onChooseItem(i) {
      accept(i);
    }
  }
  const m = new FileSelector(app);
  m.setPlaceholder(label + ' · ' + fmt(items.length) + tr(' files'));
  m.open();
}
function pathFor(tr, app, folder, stem, extension) {
  if (folder && !app.vault.getFolderByPath(folder))
    throw new Error(tr('Folder not found · ') + folder);
  const base = (folder ? folder + '/' : '') + stamp().prefix + '_' + fileStem(stem);
  let path = base + extension,
    i = 1;
  while (app.vault.getAbstractFileByPath(path)) path = base + '_' + ++i + extension;
  return path;
}
const attach = require('./desk-search');
class Desk extends ItemView {
  getViewType() {
    return TYPE;
  }
  getIcon() {
    return 'orbit';
  }
  getDisplayText() {
    return this.owner?.tr(NAME) ?? NAME;
  }
  async onOpen() {
    this.alive = true;
    this.logs = [];
    this.mode = 'Markdown';
    this.scale = 15;
    this.serial = 0;
    this.rawId = 0;
    this.paused = this.contentEl.ownerDocument.defaultView.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    this.contentEl.classList.add('fo-shell');
    this.contentEl.textContent = this.owner.tr('Reading local index…');
    const plan = (f) => {
      if (!this.alive || (f?.extension && !['md', 'canvas', 'base'].includes(f.extension))) return;
      this.contentEl.ownerDocument.defaultView.clearTimeout(this.delay);
      this.delay = this.contentEl.ownerDocument.defaultView.setTimeout(
        () => this.reloadData('Index changed'),
        1150
      );
    };
    for (const event of ['create', 'modify', 'delete', 'rename'])
      this.registerEvent(this.app.vault.on(event, plan));
    this.registerEvent(this.app.metadataCache.on('resolved', () => plan()));
    this.app.workspace.onLayoutReady(() => this.reloadData('Open vault'));
  }
  async onClose() {
    this.alive = false;
    this.contentEl.ownerDocument.defaultView.clearTimeout(this.delay);
    this.deskSearch?.destroy();
    this.graph?.destroy();
    this.contentEl.replaceChildren();
  }
  async reloadData(reason) {
    if (!this.alive) return;
    const serial = ++this.serial;
    const v = this.app.vault,
      m = this.app.metadataCache;
    try {
      // First paint must work even while Obsidian is queuing adapter reads.
      const cold = this.index === undefined;
      if (!cold && reason === 'Manual refresh')
        [this.index, this.hints] = await Promise.all([
          readIndex(v),
          readGroups(v, this.owner.options.communityFile),
        ]);
      const { files, rows } = cold
        ? { files: v.getMarkdownFiles(), rows: new Map() }
        : await reconcile(v, this.index);
      if (!this.alive || serial !== this.serial) return;
      const groups = this.groups || [];
      this.skills = this.skills || {};
      this.deskSearch?.destroy();
      this.graph?.destroy();
      this.graph = null;
      this.data = snapshot(
        files,
        m.resolvedLinks,
        (f) => (f.pending ? null : m.getFileCache(f)),
        groups
      );
      for (const n of this.data.nodes) n.history = rows.get(n.f.path);
      this.data.indexed = rows.size;
      assign(this.data, this.hints, cold || !this.owner.options.vectors ? {} : this.app);
      const all = v.getFiles();
      this.bases = all.filter((f) => f.extension === 'base');
      this.canvases = all.filter((f) => f.extension === 'canvas');
      const d = this.data;
      this.node =
        d.byPath.get(this.chosen || this.node?.f.path) ||
        d.hubs.find((n) => n.incoming.length >= 3 && n.outgoing.length >= 3) ||
        d.hubs[0];
      this.chosen = null;
      const total = fmt(d.nodes.length),
        dated = fmt(d.indexed);
      this.record(reason, (tr) => total + tr(' notes · dated ') + dated);
      this.renderDesk();
      if (cold) {
        const [index, hints] = await Promise.all([
          readIndex(v),
          readGroups(v, this.owner.options.communityFile),
        ]);
        if (!this.alive || serial !== this.serial) return;
        this.index = index;
        this.hints = hints;
        if (
          index ||
          hints.size ||
          (this.owner.options.vectors && this.app.plugins?.plugins?.['vault-curate'])
        ) {
          if (this.timeline?.mode === 'history' && !this.paused) this.timeline.day = null;
          return this.reloadData('Date index');
        }
        this.wrap?.querySelector?.('.fo-loading-history')?.remove();
      }
      if (!this.node) return;
      if (this.groups && reason === 'Index changed') return;
      const colors = v.adapter
        .read(v.configDir + '/graph.json')
        .then((raw) => JSON.parse(raw).colorGroups || [])
        .catch(() => []);
      const checks = Object.values(SKILLS).map(
        ([name]) =>
          this.owner.options.checkSkills &&
          v.adapter.exists('.agents/skills/' + name + '/SKILL.md').catch(() => false)
      );
      const [current, ...has] = await Promise.all([colors, ...checks]);
      if (!this.alive || serial !== this.serial) return;
      this.skills = Object.fromEntries(Object.keys(SKILLS).map((k, i) => [k, has[i]]));
      this.record('Available skills', has.filter(Boolean).length + ' / 4');
      if (!current.length) this.record('No graph color rules', (tr) => tr('Use folder colors'));
      this.groups = current;
      const classify = groupClassifier(current);
      for (const n of d.nodes) n.color = classify(n.f.path);
      if (this.graph?.recolor) this.graph.recolor();
      else this.graph?.paint();
      this.drawFlow();
    } catch {
      new Notice(
        this.owner.tr('Could not load the dashboard. Check the local indexes and try refreshing.')
      );
    }
  }
  refreshLanguage() {
    if (!this.data) {
      this.contentEl.textContent = this.owner.tr('Reading local index…');
      return;
    }
    this.deskSearch?.destroy();
    this.graph?.destroy();
    this.renderDesk();
  }
  renderDesk() {
    const { btn, choose } = this.owner;
    const d = this.data,
      root = this.contentEl;
    for (const n of d.nodes) {
      if (n.block?.id === 'path/Vault root') n.block.label = this.owner.tr('Vault root');
    }
    root.replaceChildren();
    if (!this.node) {
      this.wrap = div(root, 'fo-wrap');
      div(
        this.wrap,
        'fo-note',
        this.owner.tr('No Markdown notes yet. Create a note to start exploring your graph.')
      );
      btn(
        this.wrap,
        this.owner.tr('Clip a note'),
        () => this.clip(),
        'fo-solid',
        'clipboard-paste'
      );
      return;
    }
    this.wrap = div(root, 'fo-wrap');
    this.wrap.classList.toggle('fo-paused', this.paused);
    const top = div(this.wrap, 'fo-top');
    const brand = div(top, 'fo-brand');
    setIcon(span(brand, 'fo-logo'), 'orbit');
    const name = div(brand, '');
    div(name, 'fo-name', this.owner.tr(NAME));
    const nums = div(top, 'fo-nums');
    const stat = (name, n, action, note) => {
      const s = btn(nums, '', action, 'fo-stat', null, note);
      span(s, 'fo-num', fmt(n));
      span(s, 'fo-stat-label', name);
    };
    stat(
      this.owner.tr('Notes'),
      d.nodes.length,
      () => this.find(d.hubs, this.owner.tr('All notes')),
      this.owner.tr('Browse all Markdown notes')
    );
    stat(
      this.owner.tr('Links'),
      d.edges.length,
      () => this.help(),
      this.owner.tr('Unique directed links between Markdown notes')
    );
    stat(
      this.owner.tr('Orphans'),
      d.orphan.length,
      () => this.find(d.orphan, this.owner.tr('Orphan notes')),
      this.owner.tr('Browse notes with no links to other notes')
    );
    stat(
      this.owner.tr('Canvases'),
      this.canvases.length,
      () => choose(this.app, this.owner.tr('Open canvas'), this.canvases, (f) => this.openFile(f)),
      this.owner.tr('Browse canvases')
    );
    const tools = div(top, 'fo-tools');
    btn(
      tools,
      this.owner.tr('Clip'),
      () => this.clip(),
      'fo-solid',
      'clipboard-paste',
      this.owner.tr('Paste a clipping')
    );
    this.pauseButton = btn(
      tools,
      '',
      () => this.graph.toggle(),
      'fo-square',
      'pause',
      this.owner.tr('Pause motion')
    );
    btn(
      tools,
      '',
      () => this.reloadData('Manual refresh'),
      'fo-square',
      'refresh-cw',
      this.owner.tr('Refresh the local index and view')
    );
    btn(
      tools,
      '',
      () => this.help(),
      'fo-square',
      'circle-help',
      this.owner.tr('How to use ') + this.owner.tr(NAME)
    );
    const grid = div(this.wrap, 'fo-grid');
    const panel = (i, name, en) => {
      const box = el(grid, 'section', 'fo-panel fo-p' + i),
        h = div(box, 'fo-head');
      span(h, 'fo-id', '0' + i);
      span(h, 'fo-h', name);
      span(h, 'fo-en', en);
      const tools = div(h, 'fo-tools');
      return [box, tools];
    };
    const [p1, t1] = panel(1, this.owner.tr('Timeline'), '');
    const [p2, t2] = panel(2, this.owner.tr('Direct links'), '');
    btn(t2, this.owner.tr('Export canvas'), () => this.exportCanvas(), '', 'download');
    this.wires = div(p2, 'fo-wire fo-dots');
    this.flow = div(p2, 'fo-foot fo-links');
    this.deskSearch = attach(this, {
      panel,
      grid,
      el,
      div,
      span,
      btn,
      setIcon,
      modal,
      tools,
      choose,
      skills: SKILLS,
    });
    const links = fmt(d.edges.length);
    this.record('Resolved links', (tr) => links + tr(' links'));
    this.graph = mapGraph(this, p1, t1, { btn, span, div, el, setIcon, modal });
    this.select(this.node, true, this.queryState.line);
    this.deskSearch.start();
    if (this.index === undefined)
      div(p1, 'fo-loading-history', this.owner.tr('Checking note history…'));
    if (this.locate) {
      this.locate = false;
      this.graph.reveal(this.node);
    }
  }
  setPaused(value) {
    this.paused = value;
    this.wrap.classList.toggle('fo-paused', value);
    const b = this.pauseButton;
    setIcon(b.firstChild, value ? 'play' : 'pause');
    b.title = value ? this.owner.tr('Resume motion') : this.owner.tr('Pause motion');
    b.setAttribute('aria-label', b.title);
  }
  find(nodes, label) {
    this.owner.choose(
      this.app,
      label,
      nodes.map((n) => n.f),
      (f) => this.select(this.data.byPath.get(f.path))
    );
  }
  async openFile(file, line) {
    if (file.pending) {
      const live = this.app.vault.getAbstractFileByPath(file.path);
      if (!live) {
        const text = await this.app.vault.adapter.read(file.path);
        return modal(this.app, this.owner.tr('Updating index · Read-only preview'), (p) =>
          div(p, 'fo-full', text)
        );
      }
      file = live;
    }
    await this.app.workspace
      .getLeaf('tab')
      .openFile(file, line === undefined ? {} : { eState: { line } });
  }
  async select(n, initial = false, line) {
    if (!n || !this.alive) return;
    this.node = n;
    if (!initial) this.graph.reveal(n);
    this.drawFlow();
    if (!initial) this.record('Selected note', n.name);
    return this.deskSearch.show(n, line, initial);
  }
  drawFlow() {
    const { btn } = this.owner;
    const w = this.wires,
      n = this.node,
      f = this.flow;
    w.replaceChildren();
    f.replaceChildren();
    const svg = w.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('preserveAspectRatio', 'none');
    w.append(svg);
    const card = (a, x, y, c) => {
      const b = btn(
        w,
        '',
        () => (c ? this.openFile(a.f) : this.select(a)),
        'fo-card' + (c ? ' fo-main' : ''),
        null,
        a.f.path
      );
      b.style.setProperty('--node', a.color);
      b.style.left = x + '%';
      b.style.top = y + '%';
      span(
        b,
        'fo-mini',
        c
          ? this.owner.tr('Current note')
          : a.domain === 'Vault root'
            ? this.owner.tr(a.domain)
            : a.domain
      );
      span(b, 'fo-clamp', a.name);
    };
    card(n, 50, 50, true);
    sides(n).forEach((arr, j) => {
      if (!arr.length)
        span(
          w,
          'fo-empty fo-side' + j,
          j ? this.owner.tr('No outgoing links') : this.owner.tr('No backlinks')
        );
      arr.forEach((a, i) => {
        const y = 50 + (i - (arr.length - 1) / 2) * 32;
        const path = svg.ownerDocument.createElementNS(svg.namespaceURI, 'path');
        path.setAttribute(
          'd',
          j ? 'M 64 50 C 71 50 69 ' + y + ' 74 ' + y : 'M 26 ' + y + ' C 31 ' + y + ' 29 50 36 50'
        );
        path.setAttribute('stroke', j ? '#88e7bf' : '#98bff7');
        path.setAttribute('vector-effect', 'non-scaling-stroke');
        svg.append(path);
        const beam = path.cloneNode();
        beam.classList.add('fo-beam');
        svg.append(beam);
        card(a, j ? 85 : 15, y, false);
      });
    });
    btn(
      f,
      this.owner.tr('Backlinks ') + fmt(n.incoming.length),
      () => this.find(n.incoming, this.owner.tr('Links to this note')),
      '',
      'log-in'
    );
    span(f, 'fo-hint', this.owner.tr('Up to three notes per side'));
    btn(
      f,
      this.owner.tr('Outgoing ') + fmt(n.outgoing.length),
      () => this.find(n.outgoing, this.owner.tr('Links from this note')),
      '',
      'log-out'
    );
  }
  showTask() {
    const { btn } = this.owner;
    const mode = this.mode,
      message = promptFor(mode, this.node, this.owner.tr);
    if (this.skills[mode] === undefined) {
      new Notice(this.owner.tr('Still scanning for local skills. Try again shortly.'));
      return;
    }
    modal(this.app, this.owner.tr('Copy task · ') + mode, (p, m) => {
      div(
        p,
        'fo-note',
        this.owner.tr(
          'Copy the task, then review it in a Codex conversation for this vault before sending. The dashboard does not call a model.'
        )
      );
      const ta = el(p, 'textarea', 'fo-text');
      ta.value = message;
      ta.readOnly = true;
      btn(
        p,
        this.owner.tr('Copy task'),
        async () => {
          await p.ownerDocument.defaultView.navigator.clipboard.writeText(message);
          this.record('Copy task', mode);
          new Notice(this.owner.tr('Copied task and file paths'));
          m.close();
        },
        'fo-solid',
        'copy'
      ).disabled = !this.skills[mode];
    });
  }
  async save(folder, stem, ext, content) {
    const target = pathFor(this.owner.tr, this.app, folder, stem, ext);
    const f = await this.app.vault.create(target, content);
    this.record('New file', f.name);
    new Notice(this.owner.tr('Saved to ') + target);
    return f;
  }
  exportCanvas() {
    const { btn } = this.owner;
    const n = this.node,
      stem = n.name + this.owner.tr('Links'),
      folder = this.owner.options.canvasFolder,
      c = makeCanvas(n, this.owner.tr);
    modal(this.app, this.owner.tr('Export direct links to Canvas'), (p, m) => {
      div(
        p,
        'fo-note',
        n.name +
          ' · ' +
          c.nodes.length +
          this.owner.tr(' file cards, ') +
          c.edges.length +
          this.owner.tr(' directed links. A note linked in both directions appears on each side.')
      );
      div(p, 'fo-note', pathFor(this.owner.tr, this.app, folder, stem, '.canvas'));
      btn(
        p,
        this.owner.tr('Create and open'),
        async (b) => {
          b.disabled = true;
          try {
            const f = await this.save(folder, stem, '.canvas', JSON.stringify(c, null, 2));
            m.close();
            await this.openFile(f);
          } finally {
            b.disabled = false;
          }
        },
        'fo-solid',
        'download'
      );
    });
  }
  clip() {
    const { btn } = this.owner;
    modal(this.app, this.owner.tr('Paste a clipping'), (p, m) => {
      div(
        p,
        'fo-note',
        this.owner.tr(
          'Paste a selection from a web page. Formatted content is converted to Markdown locally. Plain text stays intact. Check the source and text before saving.'
        )
      );
      const input = (label, tag = 'input') => {
        const a = el(p, tag, 'fo-text');
        a.placeholder = label;
        a.setAttribute('aria-label', label);
        return a;
      };
      const name = input(this.owner.tr('Title (required)')),
        source = input(this.owner.tr('Source URL (optional)')),
        ta = input(this.owner.tr('Paste here and edit before saving'), 'textarea');
      const status = div(
        p,
        'fo-note',
        this.owner.tr('Save to ') +
          (this.owner.options.clipFolder || this.owner.tr('Vault root')) +
          this.owner.tr(' as a draft. Images are not downloaded.')
      );
      ta.onpaste = (e) => {
        const html = e.clipboardData?.getData('text/html'),
          plain = e.clipboardData?.getData('text/plain') || '';
        if (!html) return;
        e.preventDefault();
        if (html.length > 3000000) {
          status.textContent = this.owner.tr('Selection too long. Paste it in smaller sections.');
          return;
        }
        try {
          const result = extract(html, plain, htmlToMarkdown);
          ta.setRangeText(result.content, ta.selectionStart, ta.selectionEnd, 'end');
          if (!name.value) name.value = result.title;
          status.textContent =
            this.owner.tr(result.engine) +
            this.owner.tr(' · Extracted ') +
            result.content.length +
            this.owner.tr(' characters. Review before saving.');
        } catch {
          ta.setRangeText(plain, ta.selectionStart, ta.selectionEnd, 'end');
          status.textContent = this.owner.tr('Extraction failed. Using plain text instead.');
        }
      };
      btn(
        p,
        this.owner.tr('Save draft'),
        async (b) => {
          const title = name.value.trim();
          const md = clipping(title, source.value.trim(), ta.value.trim());
          b.disabled = true;
          try {
            const f = await this.save(this.owner.options.clipFolder, title, '.md', md);
            m.close();
            this.chosen = f.path;
            await this.reloadData('Clip saved');
          } finally {
            b.disabled = false;
          }
        },
        'fo-solid',
        'save'
      );
    });
  }
  fullRead() {
    const { btn } = this.owner;
    const n = this.node;
    modal(this.app, n.name, (p, m) => {
      m.modalEl.classList.add('fo-wide');
      const body = div(p, 'fo-full', this.body);
      body.style.fontSize = this.scale + 'px';
      btn(
        p,
        this.owner.tr('Open full note'),
        () => {
          m.close();
          this.openFile(n.f);
        },
        'fo-solid',
        'arrow-up-right'
      );
    });
  }
  record(action, value) {
    this.logs.unshift([stamp().clock, action, value]);
    this.logs.length = Math.min(this.logs.length, 36);
  }
  help() {
    modal(this.app, this.owner.tr(NAME) + this.owner.tr(' guide'), (p) => {
      const notes = [
        this.owner.tr(
          'Search for a project or phrase, then choose Replay results to see matching notes by date. Double-click a node to open the original note.'
        ),
        this.owner.tr(
          'The graph includes all Markdown notes, even those with no links. Links count once per direction. Self-links, unresolved targets and attachments are excluded.'
        ),
        this.owner.tr(
          'Drag the timeline to pause or use arrow keys to step through dates. Expand for new entries. Select a note and open Date source for details. Overview shows all notes in scope.'
        ),
        this.owner.tr(
          'Note history checks the history file, properties and file names in that order. Recorded dates may reflect imports. Recorded only excludes estimates. Undated notes appear last. Dates use UTC+8. Notes with no time on the same day appear together.'
        ),
        this.owner.tr(
          'File creation uses the current copy. Last modified uses each note once. Publication year reads paper properties. After rebuilding your local history index, click Refresh.'
        ),
        this.owner.tr(
          'Links reflect the current index. They appear when both notes are visible. Moving dots show link direction. Drag to pan, scroll to zoom, click to select or double-click to open. Totals and Direct links always use the full current index.'
        ),
        this.owner.tr(
          'Direct links ranks neighbors by their number of connections. Related notes finds shared references and two-hop paths without writing links.'
        ),
        this.owner.tr(
          'Click a lower panel heading to toggle the research panels. Expand search for more reading space. The two layouts remember their panel states for this session.'
        ),
        this.owner.tr(
          'Press Ctrl+K or Cmd+K to search. Combine terms with spaces, quote phrases or exclude words with a minus. Try type:paper, path:Garden, tag:idea, before:2020-01-01 or after:2015-01-01. Date filters use note dates. After includes that day. Undated notes are excluded. Properties are searchable.'
        ),
        this.owner.tr(
          'All fields checks text, paths and aliases. Optional Vault Curate results may include keyword matches. Scores are not probabilities. Exact search skips semantic results.'
        ),
        this.owner.tr(
          'Search pauses playback and highlights matches. Replay results plays only those notes. All dates limits the search to visible dates until clicked again. Clear search to return. Select a result to read it. Press Enter to record a search if history is enabled.'
        ),
        this.owner.tr(
          'Select a line or passage and click Save to keep its text and source. Recheck line numbers after edits. Only saved excerpts are exported or used in draft research prompts. Nothing is sent automatically.'
        ),
        this.owner.tr(
          'Saved searches and excerpts are kept in data.json. Syncing plugin settings may sync this file. Search history is off by default. Check Status for indexes, activity and skills. Confirm clipping and Canvas exports before creating files.'
        ),
      ];
      for (const text of notes) div(p, 'fo-note', text);
    });
  }
}
module.exports = class DashboardPlugin extends Plugin {
  async onload() {
    this.options = options(await this.loadData());
    this.tr = translator(this.options.language);
    this.addSettingTab(new Preferences(this.app, this));
    this.research = this.options.research ||= {};
    if (!this.options.persistActivity) {
      this.research.recent = [];
      this.research.last = null;
    }
    for (const key of ['recent', 'pins', 'bag'])
      if (!Array.isArray(this.research[key])) this.research[key] = [];
    this.registerView(TYPE, (leaf) => {
      const v = new Desk(leaf);
      v.owner = this;
      return v;
    });
    this.search = async () => {
      const leaf = await this.openDesk();
      leaf.view.deskSearch?.focus();
    };
    this.registerCommands();
    this.ribbon = this.addRibbonIcon('orbit', this.tr(NAME), this.search);
    this.stopped = false;
    this.register(() => {
      this.stopped = true;
    });
    // A launcher may only reveal the local dashboard. No paths or commands are accepted.
    this.registerObsidianProtocolHandler('note-graph-replay', () => {
      this.app.workspace.onLayoutReady(() => {
        if (!this.stopped)
          this.openDesk().catch(
            (e) => new Notice(this.tr('Could not open dashboard · ') + e.message)
          );
      });
    });
    this.app.workspace.onLayoutReady(() => {
      if (this.stopped || this.options.autoOpen !== true) return;
      return this.openDesk().catch(
        (e) => new Notice(this.tr('Could not start ') + this.tr(NAME) + ' · ' + e.message)
      );
    });
  }
  registerCommands() {
    this.btn = btn.bind(null, this.tr);
    this.choose = choose.bind(null, this.tr);
    this.addCommand({
      id: 'search-vault',
      name: this.tr('Search notes on the graph'),
      callback: this.search,
    });
    this.addCommand({
      id: 'open',
      name: this.tr('Open dashboard'),
      callback: () => this.openDesk(),
    });
    this.addCommand({
      id: 'from-note',
      name: this.tr('Show current note on graph'),
      checkCallback: (checking) => {
        const f = this.app.workspace.getActiveFile();
        if (f?.extension !== 'md') return false;
        if (!checking) this.openDesk(f.path);
        return true;
      },
    });
    this.addCommand({
      id: 'toggle-startup',
      name: this.tr('Toggle dashboard on startup'),
      callback: async () => {
        const next = { ...this.options, autoOpen: !this.options.autoOpen };
        try {
          await this.saveData(next);
          this.options = next;
          new Notice(
            next.autoOpen
              ? this.tr(NAME) + this.tr(' will open with this vault.')
              : this.tr(
                  'Startup disabled. Close this tab before exiting to prevent Obsidian from restoring it.'
                )
          );
        } catch (e) {
          new Notice(this.tr('Could not save startup preference · ') + e.message);
        }
      },
    });
  }
  async changeLanguage(language) {
    if (language === this.options.language) return true;
    if (language !== 'en' && language !== 'zh-CN') return false;
    const write = (this.writes || Promise.resolve()).then(async () => {
      await this.saveData({ ...this.options, language });
      this.options.language = language;
    });
    this.writes = write.catch(() => {});
    try {
      await write;
    } catch {
      new Notice(this.tr('Could not save the language. Try again.'));
      return false;
    }
    this.tr = translator(language);
    for (const id of ['search-vault', 'open', 'from-note', 'toggle-startup'])
      this.removeCommand(id);
    this.registerCommands();
    this.ribbon?.setAttribute('aria-label', this.tr(NAME));
    for (const { view } of this.app.workspace.getLeavesOfType(TYPE)) {
      if (!view.alive || view.owner !== this) continue;
      view.refreshLanguage();
    }
    return true;
  }
  persist() {
    this.writes = (this.writes || Promise.resolve())
      .then(() => this.saveData(this.options))
      .catch((e) => new Notice(this.tr('Could not save session · ') + e.message));
    return this.writes;
  }
  async showDesk() {
    const ws = this.app.workspace;
    let leaf = ws.getLeavesOfType(TYPE)[0];
    if (!leaf) {
      leaf = ws.getLeaf('tab');
      await leaf.setViewState({ type: TYPE, active: true });
    }
    await ws.revealLeaf(leaf);
    return leaf;
  }
  async openDesk(path) {
    if (!this.opening)
      this.opening = this.showDesk().finally(() => {
        this.opening = null;
      });
    const leaf = await this.opening;
    if (path) {
      const view = leaf.view;
      view.queryState = undefined;
      view.chosen = path;
      view.locate = true;
      await view.reloadData('Locate note');
    }
    return leaf;
  }
};
