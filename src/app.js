'use strict';
/**
 * The saved-search HTTP API. Node built-in http only — no framework, no install.
 *
 *   GET   /api/saved-searches/:id      -> 200 the search, or 404
 *   PATCH /api/saved-searches/:id      -> 200 the updated search, or 404 / 400
 *
 * This is the shipped server. It has defects. See docs/incident.md.
 */

const http = require('node:http');
const { createSavedSearchStore } = require('./server/savedSearchStore');

function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = '';
    request.on('data', (chunk) => { body += chunk; });
    request.on('end', () => {
      try { resolve(JSON.parse(body || '{}')); }
      catch { reject(new Error('Invalid JSON body')); }
    });
  });
}

function sendJson(response, status, value) {
  response.writeHead(status, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify(value));
}

function createApp() {
  const store = createSavedSearchStore();

  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    const match = url.pathname.match(/^\/api\/saved-searches\/([^/]+)$/);

    if (match && request.method === 'GET') {
      const search = store.get(match[1]);
      return search ? sendJson(response, 200, search) : sendJson(response, 404, { error: 'not_found' });
    }

    if (match && request.method === 'PATCH') {
      try {
        const body = await readJson(request);
        // As shipped: the whole body is treated as the filter patch. No version
        // check, no validation of keys or values.
        const search = store.patch(match[1], body.filters || body);
        return search ? sendJson(response, 200, search) : sendJson(response, 404, { error: 'not_found' });
      } catch (error) {
        return sendJson(response, 400, { error: error.message });
      }
    }

    return sendJson(response, 404, { error: 'not_found' });
  });

  // expose the store so the verification can reset between scenarios
  server._store = store;
  return server;
}

module.exports = { createApp };
