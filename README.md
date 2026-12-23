# Graph Search and Timeline for Obsidian

**English** · [简体中文 · 图谱搜索与时间轴](README.zh-CN.md) · Obsidian Desktop 1.8.0+

**Find a topic in your notes and see how it developed.** Full-text search highlights matches on a knowledge graph. Replay only those notes on a timeline, then follow backlinks to the original passages. Search runs offline without an API key.

[**Install in Obsidian**][directory] · [35-second demo][demo] · [Sample vault](#sample-vault) · [Manual install](#manual-installation)

## Installation

1. Open **Settings → Community plugins → Browse**. Search for **Graph Search and Timeline** by **amos420**, then install and enable it.
2. Click the **orbit** icon in the left ribbon or run **Graph Search and Timeline: Search notes on the graph** from the command palette.
3. Enter a project name or a phrase in quotes. Choose **Replay results** to see the matches in date order. Double-click a node to open the note.

**Language**  The plugin starts in English, independently of Obsidian. Choose **Settings → Graph Search and Timeline → Language → 简体中文** to switch to Simplified Chinese. Select **English** in the same dropdown to switch back. Each vault remembers its choice.

Previously **Note Graph Replay**. If you already have it, update in place. Your settings, hotkeys and plugin folder stay the same. The demo and screenshots show the earlier name.

![Obsidian highlights 72 title or alias matches for Transformer, with the selected note’s links and source text alongside](docs/preview.png)

*In the [sample vault](#sample-vault), `Transformer` matches 417 notes. Search titles and aliases only and the graph highlights these 72.*

## What you can do

**Find a passage you remember.** Press `Ctrl+K` (`Cmd+K` on macOS) in the dashboard. Try a phrase in quotes, or narrow it down with `path:Projects`, `tag:meeting` or `-draft`. Matches light up on the graph. Select one to read the surrounding lines and open the original note.

**See how a topic developed.** Select **Replay results** to play just the search results. Pause on a date to see which notes appeared together. Clusters use folders and links, so you can spot connections across projects without reorganizing your vault.

**Trace a claim back to its source.** Click a node to see which notes link to it and which ones it links to. Select a passage in **Source** and click **Save** to save it with a source link and line number. You can export the selected note to Obsidian Canvas with up to three incoming and three outgoing links.

## Manual installation

1. [Download the plugin ZIP][plugin] and extract it into your vault’s `.obsidian/plugins/` folder. If you use a custom configuration folder, substitute its name for `.obsidian`.
2. Check that `.obsidian/plugins/note-graph-replay/main.js` exists. Restart Obsidian and enable **Graph Search and Timeline** under **Settings → Community plugins**.
3. Run `Graph Search and Timeline: Open dashboard` from the command palette.

The plugin reads the Markdown files and links already in your vault. Local search and playback work without an API key, a separate database or other plugins. You can search notes even if you haven't linked them yet.

## Privacy and file access

Graph Search and Timeline is free and open source. It has no account, analytics, ads or built-in network requests. Search and replay read Markdown, links, properties and graph color rules in the current vault. You can use both offline.

- **Saved data.** Saved searches, excerpts and preferences go into the plugin’s local `data.json`. Sync and backups may include this file. Search history and reading position are off by default.
- **Optional tools.** Local indexes, skill detection and Vault Curate are optional. Enabling Vault Curate passes search terms to that separate plugin’s local WASM backend. Check its own network settings first. Copying a task puts note paths on the clipboard. Review them before sharing.
- **File creation.** Clippings and Canvas exports create new files after confirmation. **Save Markdown** exports excerpts to a file you choose or to your downloads folder. This can write outside the vault. Pasted selections are converted locally without fetching the page or images.

See [Data handling](SECURITY.md) and [Optional integrations](docs/integrations.md).

## Sample vault

[Download AI Archive][vault] and open the extracted `AI Archive` folder as a separate Obsidian vault. [Install the plugin](#installation) in that vault. The example uses **1,517 public AI paper records** and **14,631 citation links** across eight research areas.

> [!TIP]
> Choose **Publication year** before searching. This sample has years only. All papers from the same year appear together.

**Reproduce the screenshot above.** Search for `Transformer` in **All fields**. The **417** matches include mentions in reference lists. Switch to **Title or alias** and select **Replay results** to play just the **72** matches.

**Who cited the original Transformer paper?** Return to **Full graph** and **All fields**. Search for `"Attention Is All You Need"` with the quotes. Select the original paper at the top of the **185** results. In **Direct links**, open **Backlinks** to see the **184** papers that cite it, or **Outgoing** to see the **4** papers it cites in this sample.

![The selected Transformer paper, its backlinks and outgoing links, and the matching passage in Source](docs/citation.png)

**Try a smaller replay.** Search for `"Attention Is All You Need" arxiv` in **All fields** and select **Replay results**. This gives you **28** notes with **55** links between them. **Direct links** still counts the entire vault.

**Replay the full archive.** Clear the search, select **Publication year**, keep **Clusters** on, click **Expand**, then **Restart**.

![Obsidian timeline showing 1,517 paper notes by publication year from 2012 to 2025](docs/timeline.webp)

*Each dot is a paper. A line shows a current citation once both papers are visible. The animation cannot tell when the link was added.*

Counts apply only to this sample, which favors highly cited papers. [Watch the 53-second walkthrough][guide] · [Full graph](docs/papers.png) · [Data and selection notes](docs/ai-archive.md)

## Using your own vault

<details>
<summary><strong>How are dates and links determined?</strong></summary>

**Note history** uses available history, note properties such as `created`, `created_at` or `date`, and dates in filenames. Select a note and click **Date source** to check the source. Notes without a date are grouped under **Undated**. Use **Last modified** to replay by last modification instead.

**Note history** steps through days with notes. Timestamps can order notes within a day. To explore one month, try `after:2024-05-01 before:2024-06-01` and **Replay results**. There is no monthly grouping.

For papers, add `type: paper` and a year such as `publication_year: 2020` to the note properties. **Publication year** groups papers by year even when a full publication date is available. A search that also finds ordinary notes or papers without a year falls back to the vault's default timeline.

A link appears once both notes are visible. Playback uses current links and cannot tell when a link was added.

</details>

<details>
<summary><strong>What gets searched and saved?</strong></summary>

Search covers local Markdown, including properties. For example, `path:Projects "design review" -draft` searches paths containing `Projects` for the phrase `design review` and excludes `draft`. Date filters such as `after:2024-01-01 before:2025-01-01` use note dates, even when the graph shows publication years. It skips text inside PDFs and images. For existing SQLite indexes, community snapshots and optional local semantic search, see [Integrations](docs/integrations.md).

Searching, replaying and saving excerpts leave source notes unchanged. Search history and vector search are off by default. Saved searches, copied excerpts and settings live in the plugin's `data.json`. Syncing your configuration can sync this file too. Clipping and Canvas export create files when you confirm. [Data handling](SECURITY.md)

</details>

<details>
<summary><strong>How do I open the dashboard on startup or update it?</strong></summary>

Enable **Open on startup** in plugin settings. On Windows you can also put [Open-GraphSearch.bat](extras/Open-GraphSearch.bat) in the root of a registered vault. Use the setting if two vaults share a name.

To update, disable the plugin and back up its folder. Replace only `main.js`, `manifest.json`, `styles.css`, `NOTICE.txt` and `LICENSE`. Keep `data.json` and `history.json` if present. Re-enable the plugin. Export any excerpts you want to keep before uninstalling.

</details>

## Help and development

[Report an issue](https://github.com/amos420/obsidian-note-graph-replay/issues) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [MIT license](LICENSE)

If you report a problem, include your Obsidian and plugin versions and steps to reproduce it. Please use the sample vault or fictional notes to keep private data out of public issues.

[directory]: https://community.obsidian.md/plugins/note-graph-replay
[plugin]: https://github.com/amos420/obsidian-note-graph-replay/releases/download/0.2.1/note-graph-replay-0.2.1.zip
[demo]: https://github.com/amos420/obsidian-note-graph-replay/releases/download/0.1.1/demo.mp4
[guide]: https://github.com/amos420/obsidian-note-graph-replay/releases/download/0.1.1/guide.mp4
[vault]: https://github.com/amos420/obsidian-note-graph-replay/releases/download/0.1.1/ai-papers.zip
