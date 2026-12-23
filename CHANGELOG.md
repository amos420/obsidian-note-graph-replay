# Changelog

## [0.2.1](https://github.com/amos420/obsidian-note-graph-replay/releases/tag/0.2.1)

- Start in English on all systems, including upgrades from 0.2.0. Choose **Language** in the plugin settings to switch between English and Simplified Chinese.
- Apply the selection to commands, search, the graph and timeline, settings, dialogs and help. Each vault saves its choice independently.
- Preserve command IDs, saved search filters, excerpts and source text across language changes.

## [0.2.0](https://github.com/amos420/obsidian-note-graph-replay/releases/tag/0.2.0)

- Note Graph Replay is now **Graph Search and Timeline**. Update in place. The plugin ID, commands, URI, settings and history paths are unchanged.
- Click the orbit icon to open the dashboard with search focused. Enter a topic and choose **Replay results**.
- Find commands and core search controls in Chinese when using Obsidian in Chinese. Other controls remain in English.

## [0.1.1](https://github.com/amos420/obsidian-note-graph-replay/releases/tag/0.1.1)

This is the first build prepared for the community directory under the corrected version number. If you installed an earlier build labeled 1.x, install 0.1.1 manually and keep your settings.

### Privacy and compatibility

- Convert pasted selections locally with parse5 and Obsidian's Markdown converter. The release no longer bundles site-specific downloaders.
- Discard images, form data, scripts and links containing login credentials before conversion.
- Make discovery of local skill files opt-in.
- Limit SQLite reads to indexes whose resolved paths are inside the vault.
- Make settings searchable in Obsidian 1.13 and later.
- Explain what the plugin stores, when it can write files and what optional integrations receive.
- Check privacy defaults and the final distribution in the release tests.

### Features on desktop

- Search local Markdown and highlight matches on a clustered graph.
- Replay the vault or a search by note date, modification time or publication year.
- Follow direct links, read matching lines, save excerpts and export a neighborhood to Canvas.
- Connect existing local indexes and optionally open the dashboard at startup.
- Try the [AI Archive](docs/ai-archive.md) sample with 1,517 public paper records.
