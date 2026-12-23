'use strict';
/**
 * FROZEN copy of the API exactly as it shipped, defects intact. Do NOT edit.
 *
 * The verification runs your test/regression.test.js against this to confirm
 * your check would actually have caught the original defect — not just that it
 * passes against your fix. Self-contained on purpose, so fixing src/ does not
 * change it.
 */

const http = require('node:http');

function initial() {
  return {
    id: 'cheap-laptops', name: 'Cheap laptops', version: 1,
    filters: { query: 'laptops', category: 'Electronics', dateFrom: '2026-06-01', dateTo: '2026-06-15', priceMax: 500 },
  };
}

function createApp() {
  let search = structuredClone(initial());

  const readJson = (req) => new Promise((resolve, reject) => {
    let b = ''; req.on('data', (c) => { b += c; });
    req.on('end', () => { try { resolve(JSON.parse(b || '{}')); } catch { reject(new Error('Invalid JSON body')); } });
  });
  const send = (res, s, v) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(v)); };

  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const m = url.pathname.match(/^\/api\/saved-searches\/([^/]+)$/);
    if (m && req.method === 'GET') return m[1] === search.id ? send(res, 200, structuredClone(search)) : send(res, 404, { error: 'not_found' });
    if (m && req.method === 'PATCH') {
      const body = await readJson(req);
      if (m[1] !== search.id) return send(res, 404, { error: 'not_found' });
      const patch = body.filters || body;          // ignores expectedVersion; no validation
      const filters = { ...search.filters };
      for (const [k, v] of Object.entries(patch)) { if (v === null) delete filters[k]; else filters[k] = v; }
      search = { ...search, filters, version: search.version + 1 };
      return send(res, 200, structuredClone(search));
    }
    return send(res, 404, { error: 'not_found' });
  });
}

// the client serializer as shipped: sends every key, null for empties
const FILTER_KEYS = ['query', 'category', 'dateFrom', 'dateTo', 'priceMax'];
function buildSavedSearchPatch(form) {
  const patch = {};
  for (const key of FILTER_KEYS) patch[key] = form[key] ?? null;
  return patch;
}

module.exports = { createApp, buildSavedSearchPatch, FILTER_KEYS };
