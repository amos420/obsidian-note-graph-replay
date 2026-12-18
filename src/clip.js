'use strict';
const { parseFragment, serialize } = require('parse5');
const { stamp } = require('./core');

const allowed = new Set(
  'article main section div p span h1 h2 h3 h4 h5 h6 figure figcaption blockquote pre code strong em del s mark b u i small sub sup time a hr br ol ul li table thead tbody tr td th caption dl dd dt'.split(
    ' '
  )
);
const omit = new Set(
  'script style noscript template iframe frame object link svg base form img audio picture source video meta math embed applet canvas portal nav'.split(
    ' '
  )
);
function webLink(value) {
  if (!/^https?:\/\/[^\s]+$/i.test(value)) return false;
  try {
    const url = new URL(value);
    return !url.username && !url.password;
  } catch {
    return false;
  }
}

// Parse pasted markup as data. No element from the clipboard reaches a browser document.
function extract(html, plain, toMarkdown) {
  const tree = parseFragment(html);
  let title = '';
  function clean(node, depth) {
    if (depth > 100) throw Error('Selection is nested too deeply');
    const children = [];
    let text = '';
    for (const child of node.childNodes || []) {
      if (child.nodeName === '#text') {
        children.push(child);
        text += child.value;
        continue;
      }
      if (
        !child.tagName ||
        omit.has(child.tagName) ||
        child.namespaceURI !== 'http://www.w3.org/1999/xhtml'
      )
        continue;
      const value = clean(child, depth + 1);
      if (!title && ['h1', 'h2'].includes(child.tagName)) title = value.trim().slice(0, 160);
      text += value;
      if (allowed.has(child.tagName)) {
        child.attrs = child.attrs.filter(
          (attr) => child.tagName === 'a' && attr.name === 'href' && webLink(attr.value)
        );
        children.push(child);
      } else {
        for (const item of child.childNodes) children.push(item);
      }
    }
    node.childNodes = children;
    for (const item of children) item.parentNode = node;
    return text;
  }
  const text = clean(tree, 0);
  const content = toMarkdown(serialize(tree)).trim();
  return content
    ? { content, title, engine: 'Markdown' }
    : { content: plain || text.trim(), title, engine: 'Plain text' };
}
function clipping(title, source, body) {
  if (!title || !body) throw new Error('Enter a title and body');
  if (source && !webLink(source)) throw new Error('Use an HTTP or HTTPS URL without credentials');
  const { time } = stamp(),
    q = JSON.stringify;
  const flat = title
    .replace(/[\r\n]/g, ' ')
    .replace(/</g, '&lt;')
    .replace(/!\[/g, '\\![');
  const safe = body
    .replace(/^\s*#\s+(.+)$/gm, (_, text) => (text.trim() === title ? '' : '## ' + text))
    .replace(/(^|[^\\])!\[/gm, '$1\\![')
    .replace(/</g, '&lt;')
    .replace(
      /^\x60\x60\x60(?:dataviewjs|dataview|js-engine|query|base|tasks)\s*$/gim,
      '\x60\x60\x60text'
    )
    .trim();
  if (!safe) throw new Error('Enter the note body');
  return [
    '---',
    'title: ' + q(title),
    'created: ' + time,
    'updated: ' + time,
    'timezone: Asia/Shanghai',
    'type: clipping',
    'status: draft',
    'tags: [clipping]',
    ...(source ? ['source: ' + q(source)] : []),
    '---',
    '',
    '# ' + flat,
    '',
    safe,
    '',
  ].join('\n');
}
module.exports = { extract, clipping };
