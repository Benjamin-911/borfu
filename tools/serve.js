const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const port = Number(process.env.PORT || 4173);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

function loadHeaderRules() {
  try {
    const text = fs.readFileSync(path.join(root, '_headers'), 'utf8');
    const rules = [];
    let current = null;
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim() || line.trim().startsWith('#')) continue;
      if (!/^\s/.test(line)) {
        current = { pattern: line.trim(), headers: {} };
        rules.push(current);
      } else if (current) {
        const split = line.indexOf(':');
        if (split > 0) current.headers[line.slice(0, split).trim()] = line.slice(split + 1).trim();
      }
    }
    return rules;
  } catch (e) {
    return [];
  }
}

const headerRules = loadHeaderRules();

function headersFor(urlPath) {
  const headers = {};
  for (const rule of headerRules) {
    if (rule.pattern === '/*' || rule.pattern === urlPath) Object.assign(headers, rule.headers);
  }
  return headers;
}

const server = http.createServer((req, res) => {
  let urlPath = decodeURIComponent(req.url.split('?')[0]);
  if (urlPath === '/') urlPath = '/index.html';
  if (urlPath === '/privacy' || urlPath === '/privacy/') urlPath = '/index.html';
  const parts = urlPath.split('/').filter(Boolean);
  if (parts.some(part => part.startsWith('.'))) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  const file = path.resolve(root, '.' + urlPath);
  if (file !== root && !file.startsWith(root + path.sep)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404);
      return res.end('Not found');
    }
    res.writeHead(200, Object.assign({
      'Content-Type': types[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    }, headersFor(urlPath)));
    res.end(data);
  });
});

if (require.main === module) {
  server.listen(port, () => {
    console.log(`Borfu dev server: http://127.0.0.1:${port}`);
  });
}

module.exports = server;
