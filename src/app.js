'use strict';
const {
  Plugin,
  getLanguage,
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
function btn(p, label, action, cls = '', icon, hint) {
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
      new Notice('Action failed · ' + e.message);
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
function choose(app, label, items, accept) {
  if (!items.length) {
    new Notice(label + ' · No matching files');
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
  m.setPlaceholder(label + ' · ' + fmt(items.length) + ' files');
  m.open();
}
function pathFor(app, folder, stem, extension) {
  if (folder && !app.vault.getFolderByPath(folder)) throw new Error('Folder not found · ' + folder);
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
    return NAME;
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
    this.contentEl.textContent = 'Reading local index…';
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
      this.record(reason, fmt(d.nodes.length) + ' notes · dated ' + fmt(d.indexed));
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
      if (!current.length) this.record('No graph color rules', 'Use folder colors');
      this.groups = current;
      const classify = groupClassifier(current);
      for (const n of d.nodes) n.color = classify(n.f.path);
      if (this.graph?.recolor) this.graph.recolor();
      else this.graph?.paint();
      this.drawFlow();
    } catch {
      new Notice('Could not load the dashboard. Check the local indexes and try refreshing.');
    }
  }
  renderDesk() {
    const d = this.data,
      root = this.contentEl;
    root.replaceChildren();
    if (!this.node) {
      this.wrap = div(root, 'fo-wrap');
      div(
        this.wrap,
        'fo-note',
        'No Markdown notes yet. Create a note to start exploring your graph.'
      );
      btn(this.wrap, 'Clip a note', () => this.clip(), 'fo-solid', 'clipboard-paste');
      return;
    }
    this.wrap = div(root, 'fo-wrap');
    this.wrap.classList.toggle('fo-paused', this.paused);
    const top = div(this.wrap, 'fo-top');
    const brand = div(top, 'fo-brand');
    setIcon(span(brand, 'fo-logo'), 'orbit');
    const name = div(brand, '');
    div(name, 'fo-name', this.owner.zh ? '图谱搜索与时间轴' : NAME);
    const nums = div(top, 'fo-nums');
    const stat = (name, n, action, note) => {
      const s = btn(nums, '', action, 'fo-stat', null, note);
      span(s, 'fo-num', fmt(n));
      span(s, 'fo-stat-label', name);
    };
    stat(
      'Notes',
      d.nodes.length,
      () => this.find(d.hubs, 'All notes'),
      'Browse all Markdown notes'
    );
    stat(
      'Links',
      d.edges.length,
      () => this.help(),
      'Unique directed links between Markdown notes'
    );
    stat(
      'Orphans',
      d.orphan.length,
      () => this.find(d.orphan, 'Orphan notes'),
      'Browse notes with no links to other notes'
    );
    stat(
      'Canvases',
      this.canvases.length,
      () => choose(this.app, 'Open canvas', this.canvases, (f) => this.openFile(f)),
      'Browse canvases'
    );
    const tools = div(top, 'fo-tools');
    btn(tools, 'Clip', () => this.clip(), 'fo-solid', 'clipboard-paste', 'Paste a clipping');
    this.pauseButton = btn(
      tools,
      '',
      () => this.graph.toggle(),
      'fo-square',
      'pause',
      'Pause motion'
    );
    btn(
      tools,
      '',
      () => this.reloadData('Manual refresh'),
      'fo-square',
      'refresh-cw',
      'Refresh the local index and view'
    );
    btn(tools, '', () => this.help(), 'fo-square', 'circle-help', 'How to use ' + NAME);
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
    const [p1, t1] = panel(1, this.owner.zh ? '时间轴' : 'Timeline', '');
    const [p2, t2] = panel(2, this.owner.zh ? '直接链接' : 'Direct links', '');
    btn(t2, 'Export canvas', () => this.exportCanvas(), '', 'download');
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
    this.record('Resolved links', fmt(d.edges.length) + ' links');
    this.graph = mapGraph(this, p1, t1, { btn, span, div, el, setIcon, modal });
    this.select(this.node, true, this.queryState.line);
    this.deskSearch.start();
    if (this.index === undefined) div(p1, 'fo-loading-history', 'Checking note history…');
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
    b.title = value ? 'Resume motion' : 'Pause motion';
    b.setAttribute('aria-label', b.title);
  }
  find(nodes, label) {
    choose(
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
        return modal(this.app, 'Updating index · Read-only preview', (p) =>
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
      span(b, 'fo-mini', c ? 'Current note' : a.domain);
      span(b, 'fo-clamp', a.name);
    };
    card(n, 50, 50, true);
    sides(n).forEach((arr, j) => {
      if (!arr.length) span(w, 'fo-empty fo-side' + j, j ? 'No outgoing links' : 'No backlinks');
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
      (this.owner.zh ? '反向链接 ' : 'Backlinks ') + fmt(n.incoming.length),
      () => this.find(n.incoming, 'Links to this note'),
      '',
      'log-in'
    );
    span(f, 'fo-hint', 'Up to three notes per side');
    btn(
      f,
      (this.owner.zh ? '出链 ' : 'Outgoing ') + fmt(n.outgoing.length),
      () => this.find(n.outgoing, 'Links from this note'),
      '',
      'log-out'
    );
  }
  showTask() {
    const mode = this.mode,
      message = promptFor(mode, this.node);
    if (this.skills[mode] === undefined) {
      new Notice('Still scanning for local skills. Try again shortly.');
      return;
    }
    modal(this.app, 'Copy task · ' + mode, (p, m) => {
      div(
        p,
        'fo-note',
        'Copy the task, then review it in a Codex conversation for this vault before sending. The dashboard does not call a model.'
      );
      const ta = el(p, 'textarea', 'fo-text');
      ta.value = message;
      ta.readOnly = true;
      btn(
        p,
        'Copy task',
        async () => {
          await p.ownerDocument.defaultView.navigator.clipboard.writeText(message);
          this.record('Copy task', mode);
          new Notice('Copied task and file paths');
          m.close();
        },
        'fo-solid',
        'copy'
      ).disabled = !this.skills[mode];
    });
  }
  async save(folder, stem, ext, content) {
    const target = pathFor(this.app, folder, stem, ext);
    const f = await this.app.vault.create(target, content);
    this.record('New file', f.name);
    new Notice('Saved to ' + target);
    return f;
  }
  exportCanvas() {
    const n = this.node,
      stem = n.name + 'Links',
      folder = this.owner.options.canvasFolder,
      c = makeCanvas(n);
    modal(this.app, 'Export direct links to Canvas', (p, m) => {
      div(
        p,
        'fo-note',
        n.name +
          ' · ' +
          c.nodes.length +
          ' file cards, ' +
          c.edges.length +
          ' directed links. A note linked in both directions appears on each side.'
      );
      div(p, 'fo-note', pathFor(this.app, folder, stem, '.canvas'));
      btn(
        p,
        'Create and open',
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
    modal(this.app, 'Paste a clipping', (p, m) => {
      div(
        p,
        'fo-note',
        'Paste a selection from a web page. Formatted content is converted to Markdown locally. Plain text stays intact. Check the source and text before saving.'
      );
      const input = (label, tag = 'input') => {
        const a = el(p, tag, 'fo-text');
        a.placeholder = label;
        a.setAttribute('aria-label', label);
        return a;
      };
      const name = input('Title (required)'),
        source = input('Source URL (optional)'),
        ta = input('Paste here and edit before saving', 'textarea');
      const status = div(
        p,
        'fo-note',
        'Save to ' +
          (this.owner.options.clipFolder || 'Vault root') +
          ' as a draft. Images are not downloaded.'
      );
      ta.onpaste = (e) => {
        const html = e.clipboardData?.getData('text/html'),
          plain = e.clipboardData?.getData('text/plain') || '';
        if (!html) return;
        e.preventDefault();
        if (html.length > 3000000) {
          status.textContent = 'Selection too long. Paste it in smaller sections.';
          return;
        }
        try {
          const result = extract(html, plain, htmlToMarkdown);
          ta.setRangeText(result.content, ta.selectionStart, ta.selectionEnd, 'end');
          if (!name.value) name.value = result.title;
          status.textContent =
            result.engine +
            ' · Extracted ' +
            result.content.length +
            ' characters. Review before saving.';
        } catch {
          ta.setRangeText(plain, ta.selectionStart, ta.selectionEnd, 'end');
          status.textContent = 'Extraction failed. Using plain text instead.';
        }
      };
      btn(
        p,
        'Save draft',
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
    const n = this.node;
    modal(this.app, n.name, (p, m) => {
      m.modalEl.classList.add('fo-wide');
      const body = div(p, 'fo-full', this.body);
      body.style.fontSize = this.scale + 'px';
      btn(
        p,
        'Open full note',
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
    modal(this.app, NAME + ' guide', (p) => {
      const notes = [
        this.owner.zh
          ? '按 Ctrl+K 或 Cmd+K 搜索笔记。点击「回放结果」按时间查看命中的笔记，点击「完整图谱」返回。双击节点打开原文。'
          : 'Search for a project or phrase, then choose Replay results to see matching notes by date. Double-click a node to open the original note.',
        'The graph includes all Markdown notes, even those with no links. Links count once per direction. Self-links, unresolved targets and attachments are excluded.',
        'Drag the timeline to pause or use arrow keys to step through dates. Expand for new entries. Select a note and open Date source for details. Overview shows all notes in scope.',
        'Note history checks the history file, properties and file names in that order. Recorded dates may reflect imports. Recorded only excludes estimates. Undated notes appear last. Dates use UTC+8. Notes with no time on the same day appear together.',
        'File creation uses the current copy. Last modified uses each note once. Publication year reads paper properties. After rebuilding your local history index, click Refresh.',
        'Links reflect the current index. They appear when both notes are visible. Moving dots show link direction. Drag to pan, scroll to zoom, click to select or double-click to open. Totals and Direct links always use the full current index.',
        'Direct links ranks neighbors by their number of connections. Related notes finds shared references and two-hop paths without writing links.',
        'Click a lower panel heading to toggle the research panels. Expand search for more reading space. The two layouts remember their panel states for this session.',
        'Press Ctrl+K or Cmd+K to search. Combine terms with spaces, quote phrases or exclude words with a minus. Try type:paper, path:Garden, tag:idea, before:2020-01-01 or after:2015-01-01. Date filters use note dates. After includes that day. Undated notes are excluded. Properties are searchable.',
        'All fields checks text, paths and aliases. Optional Vault Curate results may include keyword matches. Scores are not probabilities. Exact search skips semantic results.',
        'Search pauses playback and highlights matches. Replay results plays only those notes. All dates limits the search to visible dates until clicked again. Clear search to return. Select a result to read it. Press Enter to record a search if history is enabled.',
        'Select a line or passage and click Save to keep its text and source. Recheck line numbers after edits. Only saved excerpts are exported or used in draft research prompts. Nothing is sent automatically.',
        'Saved searches and excerpts are kept in data.json. Syncing plugin settings may sync this file. Search history is off by default. Check Status for indexes, activity and skills. Confirm clipping and Canvas exports before creating files.',
      ];
      for (const text of notes) div(p, 'fo-note', text);
    });
  }
}
module.exports = class DashboardPlugin extends Plugin {
  async onload() {
    // getLanguage was added in 1.8.7. Earlier versions expose the UI language on the document.
    const lang = getLanguage?.() || globalThis.document?.documentElement?.lang || 'en';
    this.zh = /^zh(?:$|[-_])/i.test(lang);
    this.options = options(await this.loadData());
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
    const search = async () => {
      const leaf = await this.openDesk();
      leaf.view.deskSearch?.focus();
    };
    this.addCommand({
      id: 'search-vault',
      name: this.zh ? '图谱搜索并按时间轴回放' : 'Search notes on the graph',
      callback: search,
    });
    this.addCommand({
      id: 'open',
      name: this.zh ? '打开知识库仪表盘' : 'Open dashboard',
      callback: () => this.openDesk(),
    });
    this.addCommand({
      id: 'from-note',
      name: this.zh ? '在图谱中定位当前笔记' : 'Show current note on graph',
      checkCallback: (checking) => {
        const f = this.app.workspace.getActiveFile();
        if (f?.extension !== 'md') return false;
        if (!checking) this.openDesk(f.path);
        return true;
      },
    });
    this.addRibbonIcon('orbit', this.zh ? '图谱搜索与时间轴' : NAME, search);
    this.stopped = false;
    this.register(() => {
      this.stopped = true;
    });
    // A launcher may only reveal the local dashboard. No paths or commands are accepted.
    this.registerObsidianProtocolHandler('note-graph-replay', () => {
      this.app.workspace.onLayoutReady(() => {
        if (!this.stopped)
          this.openDesk().catch((e) => new Notice('Could not open dashboard · ' + e.message));
      });
    });
    this.addCommand({
      id: 'toggle-startup',
      name: this.zh ? '切换启动时自动打开仪表盘' : 'Toggle dashboard on startup',
      callback: async () => {
        const next = { ...this.options, autoOpen: !this.options.autoOpen };
        try {
          await this.saveData(next);
          this.options = next;
          new Notice(
            next.autoOpen
              ? NAME + ' will open with this vault.'
              : 'Startup disabled. Close this tab before exiting to prevent Obsidian from restoring it.'
          );
        } catch (e) {
          new Notice('Could not save startup preference · ' + e.message);
        }
      },
    });
    this.app.workspace.onLayoutReady(() => {
      if (this.stopped || this.options.autoOpen !== true) return;
      return this.openDesk().catch(
        (e) => new Notice('Could not start ' + NAME + ' · ' + e.message)
      );
    });
  }
  persist() {
    this.writes = (this.writes || Promise.resolve())
      .then(() => this.saveData(this.options))
      .catch((e) => new Notice('Could not save session · ' + e.message));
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
