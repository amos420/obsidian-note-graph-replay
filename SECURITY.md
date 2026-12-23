# Privacy and security

Graph Search and Timeline runs inside Obsidian Desktop. Search, graph playback and opening a match read local files. The plugin has no analytics service. It does not require an account or an API key.

- The plugin reads Markdown, link metadata and graph color rules from the active vault. It also looks for an optional date index in its own folder. **Check local skills** is off by default. Turning it on checks whether four known `SKILL.md` files exist under `.agents/skills/` in the vault. The plugin does not run them.
- Paste a clipping only from a selection you trust. The clipboard parser strips active HTML, images and credentialed link targets before calling Obsidian’s Markdown converter. Review the resulting text and URLs before saving. Links may contain private query parameters.
- Saved searches, copied excerpts and preferences live in the plugin folder in `data.json`. Recent searches and reading positions are optional. Turning off activity history leaves saved searches and excerpts intact.
- Configuration sync and backups can include these files. Treat search databases, vector indexes, community data and `history.json` as private.
- Clipboard actions can include note text and paths. Review copied tasks before pasting them into an external service. Graph Search and Timeline does not send those tasks to a model.
- Saving a clipping or exporting to Canvas creates a file after confirmation. Exporting excerpts writes to a location you choose or to the default downloads directory if the file picker is unavailable. Check the destination before sharing.
- Only connect indexes you trust. Review the permissions and network behavior of any optional third-party plugin separately.

## Report a problem

For security issues use GitHub's private vulnerability reporting option if available. Otherwise open an issue asking for a private contact channel. Leave out exploit details, logs, personal paths and vault contents. Reproduce ordinary bugs with the [sample vault](docs/ai-archive.md) where possible.
