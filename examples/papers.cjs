'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const papers = require('./papers.json');

const stem = (title) =>
  title
    .replace(/[\\/:*?"<>|#^\[\]\x00-\x1f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 72)
    .replace(/[ .]+$/, '');
function build() {
  const seen = new Set();
  const byId = new Map();
  for (const d of papers) {
    assert(/^W\d+$/.test(d.id) && !byId.has(d.id));
    assert(/^[A-Za-z]+(?: [A-Za-z]+)*$/.test(d.area));
    let name = stem(d.title);
    if (seen.has(name.toLowerCase())) name += ' ' + d.id;
    assert(name && !seen.has(name.toLowerCase()));
    seen.add(name.toLowerCase());
    byId.set(d.id, { ...d, name, path: d.area + '/' + name + '.md' });
  }
  return [...byId.values()].map((d) => {
    const refs = d.refs
      .map((id) => byId.get(id))
      .sort((a, b) => a.year - b.year || a.id.localeCompare(b.id, 'en'));
    const lines = [
      '---',
      'type: paper',
      'publication_year: ' + d.year,
      'paper_title: ' + JSON.stringify(d.title),
      'doi: ' + JSON.stringify(d.doi),
      'openalex: ' + d.id,
      '---',
      '',
      d.title,
      '',
      d.year +
        ' · ' +
        d.area +
        ' · [Paper](https://doi.org/' +
        encodeURI(d.doi).replaceAll('(', '%28').replaceAll(')', '%29').replaceAll('#', '%23') +
        ') · [OpenAlex](https://openalex.org/' +
        d.id +
        ')',
      '',
    ];
    if (refs.length) {
      lines.push('## References in this vault', '');
      for (const x of refs) {
        const proof = d.verified?.[x.id];
        lines.push(
          '- ' +
            x.year +
            ' · [[' +
            x.name +
            ']]' +
            (proof ? ' · [Verify source](' + proof + ')' : '')
        );
      }
    }
    return { ...d, text: lines.join('\n') + '\n', links: refs.map((n) => n.path) };
  });
}
function save(dir) {
  const notes = build();
  fs.mkdirSync(dir);
  for (const note of notes) {
    const target = path.join(dir, note.path);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, note.text, { flag: 'wx' });
  }
  console.log(notes.length + ' Markdown files in ' + dir);
}
if (require.main === module) save('AI Archive');
module.exports = { build, save };
