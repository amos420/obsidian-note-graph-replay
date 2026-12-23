# Contributing to Graph Search and Timeline

For a bug report, include the plugin version, Obsidian version, operating system, steps, expected result and actual result. Reproduce with [AI Archive](docs/ai-archive.md) or a few fictional notes. Check the full screen for private data before attaching an image.

## Build and test

Use Node.js 22.13 or newer, npm and Python 3. CI uses Node.js 24 and Python 3.12.

```sh
npm ci
npm run format:check
npm run package
```

The package task bundles the plugin with esbuild, runs the Node.js tests, checks the manifest and bundle, and builds a ZIP with Python's standard library. The build bundles parse5 and entities for offline clipboard parsing. Obsidian supplies the Markdown converter. Run `npm run build` to reproduce the release files in `dist/`. End users only need Obsidian Desktop.

Extract the ZIP in `dist/` into the test vault's `.obsidian/plugins/` and enable Graph Search and Timeline. Run `npm run papers` in an empty checkout to generate the sample folder if needed.

## Before opening a pull request

- Keep the change focused. Add a test for any behavior you change. Run `npm run format` before the checks above.
- Test search, date selection, replay and source navigation in Obsidian Desktop. Include the steps you tried.
- Keep English as the default. Test both plugin languages independently of the Obsidian language. Keep stored keys and user content unchanged. Update [the Chinese guide](README.zh-CN.md) if user instructions change.
- Keep build outputs, recording profiles, raw vaults, local indexes, credentials and user settings out of Git.
