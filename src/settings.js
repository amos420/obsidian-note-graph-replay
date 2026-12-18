'use strict';
const { PluginSettingTab, Setting, Notice } = require('obsidian');
function relativePath(s, extension = '') {
  if (typeof s !== 'string') return '';
  const path = s.trim().replace(/\\/g, '/').replace(/\/+$/, '');
  if (!path) return '';
  if (
    path.split('/').some((p) => !p || p.startsWith('.') || /[. ]$|[<>:"|?*\p{Cc}]/u.test(p)) ||
    !path.toLowerCase().endsWith(extension)
  )
    throw new Error(
      'Enter a path inside this vault without hidden folders, drive letters or parent segments' +
        (extension ? '. Expected file type · ' + extension : '')
    );
  return path;
}
const paths = [
  [
    'clipFolder',
    'Clippings folder',
    'Choose an existing folder or leave blank for the vault root.',
    '',
  ],
  [
    'canvasFolder',
    'Canvas folder',
    'Choose an existing folder or leave blank for the vault root.',
    '',
  ],
  [
    'communityFile',
    'Community snapshot',
    'Optional community JSON. Leave blank to group by folders and links.',
    '.json',
  ],
  [
    'indexFile',
    'Full-text index',
    'Optional SQLite index. Leave blank to search Markdown directly.',
    '.sqlite',
  ],
];
function options(raw) {
  const opt = { ...(raw && typeof raw === 'object' ? raw : {}) };
  for (const [k, , , ext] of paths)
    try {
      opt[k] = relativePath(opt[k], ext);
    } catch {
      opt[k] = '';
    }
  opt.checkSkills = opt.checkSkills === true;
  opt.autoOpen = opt.autoOpen === true;
  opt.vectors = opt.vectors === true;
  opt.persistActivity = opt.persistActivity === true;
  return opt;
}
class Preferences extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  // Older desktop releases call display(). Newer versions index these same rows for search.
  display() {
    this.containerEl.replaceChildren();
    for (const row of this.rows())
      row.render(new Setting(this.containerEl).setName(row.name).setDesc(row.desc));
  }
  getSettingDefinitions() {
    return this.rows();
  }
  rows() {
    const p = this.plugin;
    const rows = [];
    const reload = async () => {
      await p.persist();
      for (const leaf of this.app.workspace.getLeavesOfType('note-graph-replay-view'))
        await leaf.view.reloadData?.('Manual refresh');
    };
    for (const [k, name, desc] of [
      [
        'checkSkills',
        'Check local skills',
        'Check for four skill files under .agents/skills in this vault. Task previews are copied only when you click Copy task.',
      ],
      ['autoOpen', 'Open on startup', 'Show the dashboard when this vault opens.'],
      [
        'vectors',
        'Allow Vault Curate',
        'Requires the local WASM backend. When off, Note Graph Replay does not read vectors or forward queries. Check third-party settings separately.',
      ],
      [
        'persistActivity',
        'Remember searches and reading position',
        'Turning this off clears recent activity. Saved searches and excerpts are kept.',
      ],
    ]) {
      rows.push({
        name,
        desc,
        render: (setting) => {
          setting.addToggle((t) =>
            t.setValue(p.options[k]).onChange(async (v) => {
              p.options[k] = v;
              if (k === 'persistActivity' && !v) {
                p.research.recent = [];
                p.research.last = null;
              }
              await reload();
            })
          );
        },
      });
    }
    for (const [k, name, desc, ext] of paths) {
      rows.push({
        name,
        desc,
        render: (setting) => {
          let raw = p.options[k];
          setting
            .addText((t) =>
              t.setValue(raw).onChange((x) => {
                raw = x;
              })
            )
            .addButton((b) =>
              b.setButtonText('Apply').onClick(async () => {
                try {
                  const value = relativePath(raw, ext);
                  if (
                    value &&
                    !(ext
                      ? await this.app.vault.adapter.exists(value)
                      : this.app.vault.getFolderByPath(value))
                  )
                    throw Error('Location missing from vault');
                  p.options[k] = value;
                  await reload();
                  new Notice('Applied · ' + name);
                } catch (e) {
                  new Notice(e.message);
                }
              })
            );
        },
      });
    }
    return rows;
  }
}
module.exports = { options, relativePath, Preferences };
