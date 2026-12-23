# Connect an existing index

Start with **Graph Search and Timeline: Open dashboard**. By default, Graph Search and Timeline reads Markdown and resolved links from Obsidian. All integrations below are optional. Graph Search and Timeline does not generate embeddings or maintain a second search database.

| Setting | Existing data | Fallback |
| --- | --- | --- |
| Community snapshot | JSON file with groups | Folders and links |
| Full-text index | Read-only SQLite mirror | Read current Markdown |
| Allow Vault Curate | Compatible local vectors | Keyword search |
| Check local skills | Presence of four local skill files, off by default | Task buttons hidden |
| Note history | Optional `history.json` in the plugin folder | Properties and dates in filenames |

Use vault-relative paths like `Indexes/communities.json`. Settings reject hidden folders, absolute paths and parent directories. Use existing folders for clippings and Canvas exports. Keep symlinks inside the vault. Refresh the dashboard after replacing an index.

## Dates

Graph Search and Timeline looks for `created`, `created_at`, then `date` before trying filename prefixes such as `2023-04-15` and `20230415_Review`. A daily log can also carry an event date. Dates without a time zone use UTC+8. **Recorded only** leaves out estimates. **File creation** shows the operating system’s timestamp for the current copy, which may reflect a move or import.

For literature, use the paper's publication year separately from the date you wrote the note.

```yaml
---
type: paper
publication_year: 2017
created: 2024-09-20
---
```

Choose **Publication year** to place this paper in 2017. A search for `after:2024-01-01` still uses the note date. Papers with the same year appear together.

### Import a history file

Place `history.json` next to the plugin's `manifest.json`. Use `{"schema":1,"records":{}}` as the starting structure. Each key in `records` is a relative file path with extension. Each value holds these fields.

| Field | Meaning |
| --- | --- |
| `bytes`, `ms`, `sha256` | File length, modification time in milliseconds and lowercase SHA-256 of the original file bytes |
| `day`, `time` | `YYYY-MM-DD` and optional `HH:mm:ss` in UTC+8 |
| `grade`, `via` | Evidence category such as `Recorded`, `Historical evidence` or `Estimated`, and the source |
| `verified` | Optional object with its own day, time, grade and source for **Recorded only** |

Matching size and modification time allow a fast lookup. After a timestamp change, the plugin checks size and hash. A historical copy shows that a note existed by a date. Its original creation time may still be unknown.

## Groups and vectors

A community file can use this structure.

```json
{
  "communities": [
    { "id": "coast", "label": "Coast", "members": ["Tides/Moon.md", "Tides/Pool.md"] }
  ]
}
```

A matching `note_states[path].hash` in the history data lets the plugin reuse an assignment. Otherwise it looks for link or vector support. Without this file it starts from folders, checks neighbors and can split large groups. Groups affect only the dashboard. The plugin also reads simple path color rules from Obsidian's graph configuration.

**Allow Vault Curate** is off by default. The adapter requires a compatible `vault-curate` installation with the WASM backend, local worker, store and search interface. Clustering also needs `getAllBodyVecs` and `listNoteMtimes`. These internal interfaces may change. Check that plugin's own network and model settings before enabling access. Semantic matches are limited to the candidates it returns.

## SQLite

Choose a `.sqlite` file in **Full-text index**. This feature requires `DatabaseSync` from the host's `node:sqlite`. Use this schema in the producer.

```sql
CREATE TABLE meta(key TEXT PRIMARY KEY, value TEXT);
INSERT INTO meta VALUES('version','1');
CREATE TABLE files(path TEXT PRIMARY KEY, size INTEGER, mtime_ns INTEGER);
CREATE VIRTUAL TABLE fts USING fts5(path UNINDEXED, body, tokenize='trigram');
```

Store one matching row in each table per file. Use forward slashes, byte lengths and nanosecond timestamps. Graph Search and Timeline opens the database read-only and reads the original Markdown if a file's size or time no longer matches. Short queries may scan the table. Clear the setting to return to direct Markdown search. Treat this database like the vault itself.

[Back to Graph Search and Timeline](../README.md)
