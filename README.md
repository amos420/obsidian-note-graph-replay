# Note Graph Replay for Obsidian

**English** · [Chinese](README.zh-CN.md) | Obsidian Desktop 1.8.0+

Note Graph Replay is an **Obsidian plugin** for exploring search results on a timeline and a knowledge graph.

Remember a project name but can’t find the note that explains a decision? Search for the project, replay just the matching notes, then follow a backlink to the meeting where the decision was made.

[**Add to Obsidian**][directory] · [Installation](#installation) · [Watch the 35-second demo][demo] · [Try the sample vault](#sample-vault)

![Obsidian graph timeline showing clusters of linked paper notes growing from 2012 to 2025](docs/timeline.webp)

*The [sample vault][vault] in Obsidian Desktop. Each dot is a Markdown note. Each line is a link between two notes.*

## What you can do

**Find a passage you remember.** Press `Ctrl+K` (`Cmd+K` on macOS) in the dashboard. Try a phrase in quotes, or narrow it down with `path:Projects`, `tag:meeting` or `-draft`. Matches light up on the graph. Select one to read the surrounding lines and open the original note.

**See how a topic developed.** Select **Replay results** to play just the search results. Pause on a date to see which notes appeared together. Clusters use folders and links, so you can spot connections across projects without reorganizing your vault.

**Trace a claim back to its source.** Click a node to see which notes link to it and which ones it links to. Select a passage in **Source** and click **Save** to save it with a source link and line number. You can also export the selected note and its neighbors to Obsidian Canvas.

## Installation

1. Open [Note Graph Replay in the community directory][directory] and select **Add to Obsidian**. You can also search for **Note Graph Replay** under **Settings → Community plugins → Browse** in Obsidian Desktop.
2. Select **Install**, then **Enable**.
3. Open the command palette and run **Note Graph Replay: Open dashboard**. Once Obsidian finishes indexing, search for a phrase from one of your notes.

**Manual installation.** If the listing hasn’t appeared in your app yet, [download the plugin ZIP][plugin] and extract it into your vault’s `.obsidian/plugins/` folder. Check that `.obsidian/plugins/note-graph-replay/main.js` exists. If you use a custom configuration folder, substitute its name for `.obsidian`. Restart Obsidian and enable **Note Graph Replay** under **Settings → Community plugins**.

The plugin reads the Markdown files and links already in your vault. Local search and playback work without an API key, a separate database or other plugins. You can search notes even if you haven't linked them yet.

## Privacy and file access

Note Graph Replay is free and open source. It has no account, analytics, ads or built-in network requests. Search and replay read Markdown, links, properties and graph color rules in the current vault. You can use both offline.

- **Saved data.** Saved searches, excerpts and preferences go into the plugin’s local `data.json`. Sync and backups may include this file. Search history and reading position are off by default.
- **Optional tools.** Local indexes, skill detection and Vault Curate are optional. Enabling Vault Curate passes search terms to that separate plugin’s local WASM backend. Check its own network settings first. Copying a task puts note paths on the clipboard. Review them before sharing.
- **File creation.** Clippings and Canvas exports create new files after confirmation. **Save Markdown** exports excerpts to a file you choose or to your downloads folder. This can write outside the vault. Pasted selections are converted locally without fetching the page or images.

See [Data handling](SECURITY.md) and [Optional integrations](docs/integrations.md).

## Sample vault

[Download AI Archive][vault] and open the extracted `AI Archive` folder as a separate Obsidian vault. [Install the plugin](#installation) in that vault. The example uses **1,517 public AI paper records** and **14,631 citation links** across eight research areas.

> [!TIP]
> To replay the animation above, choose **Publication year**, keep **Clusters** on, click **Expand**, then **Restart**. Collapse the graph to try the searches below.

<table>
  <tr>
    <th align="left" width="45%">Try this search</th>
    <th align="left" width="55%">What to look for · click to enlarge</th>
  </tr>
  <tr>
    <td valign="top">
      <strong>Which papers have Transformer in the title or an alias?</strong>
      <pre>Transformer</pre>
      <p><strong>417</strong> matches in <strong>All fields</strong>, including mentions in reference lists.</p>
      <p>Switch to <strong>Title or alias</strong> for <strong>72</strong> matches. Choose <strong>Replay results</strong> to replay just those papers.</p>
    </td>
    <td valign="top">
      <a href="docs/preview.png"><img src="docs/preview.png" alt="The 72 matching titles highlighted on the Obsidian graph"></a>
      <br><sub>Title matches across research areas</sub>
    </td>
  </tr>
  <tr>
    <td valign="top">
      <strong>Who cited the original Transformer paper?</strong>
      <pre>"Attention Is All You Need"</pre>
      <p>Switch back to <strong>Full graph</strong> and <strong>All fields</strong>. Keep the quotes. Select the paper at the top of the <strong>185</strong> results.</p>
      <p>In <strong>Direct links</strong>, <strong>184</strong> papers cite it. It cites <strong>4</strong> papers in this vault.</p>
    </td>
    <td valign="top">
      <a href="docs/citation.png"><img src="docs/citation.png" alt="Incoming and outgoing citation links for Attention Is All You Need, with source text below"></a>
      <br><sub>Incoming links on the left, outgoing links on the right</sub>
    </td>
  </tr>
</table>

Counts apply only to this sample, which favors highly cited papers. [Watch the 53-second walkthrough][guide] · [Full graph](docs/papers.png) · [Data and selection notes](docs/ai-archive.md)

## Using your own vault

<details>
<summary><strong>How are dates and links determined?</strong></summary>

**Note history** uses available history, note properties such as `created`, and dates in filenames. Select a note and click **Date source** to check the source. Notes without a date are grouped under **Undated**. Use **Last modified** to replay by last modification instead.

For papers, add `type: paper` and a year such as `publication_year: 2020` to the note properties. Choose **Publication year** to group papers by year. A search that also finds ordinary notes or papers without a year falls back to the vault's default timeline.

A link appears once both notes are visible. Playback uses current links and cannot tell when a link was added.

</details>

<details>
<summary><strong>What gets searched and saved?</strong></summary>

Search covers local Markdown, including properties. For example, `path:Projects "design review" -draft` searches paths containing `Projects` for the phrase `design review` and excludes `draft`. Date filters such as `after:2024-01-01 before:2025-01-01` use note dates, even when the graph shows publication years. It skips text inside PDFs and images. For existing SQLite indexes, community snapshots and optional local semantic search, see [Integrations](docs/integrations.md).

Searching, replaying and saving excerpts leave source notes unchanged. Search history and vector search are off by default. Saved searches, copied excerpts and settings live in the plugin's `data.json`. Syncing your configuration can sync this file too. Clipping and Canvas export create files when you confirm. [Data handling](SECURITY.md)

</details>

<details>
<summary><strong>How do I open the dashboard on startup or update it?</strong></summary>

Enable **Open on startup** in plugin settings. On Windows you can also put [Open-NoteGraphReplay.bat](extras/Open-NoteGraphReplay.bat) in the root of a registered vault. Use the setting if two vaults share a name.

To update, disable the plugin and back up its folder. Replace only `main.js`, `manifest.json`, `styles.css`, `NOTICE.txt` and `LICENSE`. Keep `data.json` and `history.json` if present. Re-enable the plugin. Export any excerpts you want to keep before uninstalling.

</details>

## Help and development

[Report an issue](https://github.com/amos420/obsidian-note-graph-replay/issues) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [MIT license](LICENSE)

If you report a problem, include your Obsidian and plugin versions and steps to reproduce it. Please use the sample vault or fictional notes to keep private data out of public issues.

[directory]: https://community.obsidian.md/plugins/note-graph-replay
[plugin]: https://github.com/amos420/obsidian-note-graph-replay/releases/download/0.1.1/note-graph-replay-0.1.1.zip
[demo]: https://github.com/amos420/obsidian-note-graph-replay/releases/download/0.1.1/demo.mp4
[guide]: https://github.com/amos420/obsidian-note-graph-replay/releases/download/0.1.1/guide.mp4
[vault]: https://github.com/amos420/obsidian-note-graph-replay/releases/download/0.1.1/ai-papers.zip
