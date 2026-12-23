#!/usr/bin/env node
'use strict';
/**
 * The tests that shipped with the repo. They are green on the starter — read
 * what they actually assert before trusting them.
 */

const assert = require('node:assert');
const { createApp } = require('../src/app');
const { buildSavedSearchPatch } = require('../src/client/buildSavedSearchPatch');

let pass = 0, fail = 0;
function withApp(run) {
  const app = createApp();
  return new Promise((res) => app.listen(0, '127.0.0.1', res)).then(async () => {
    const { port } = app.address();
    try { await run(`http://127.0.0.1:${port}`); } finally { await new Promise((r) => app.close(r)); }
  });
}
async function test(name, fn) { try { await fn(); console.log('  ok    ', name); pass += 1; } catch (e) { console.log('  FAIL  ', name, '-', e.message); fail += 1; } }

(async () => {
  console.log('\ngiven tests\n');

  await test('GET returns the seeded saved search', () => withApp(async (base) => {
    const r = await fetch(`${base}/api/saved-searches/cheap-laptops`);
    const s = await r.json();
    assert.equal(r.status, 200);
    assert.equal(s.filters.category, 'Electronics');
  }));

  await test('a full-form save updates a field', () => withApp(async (base) => {
    // NB: this sends every filter with a value, so nothing gets dropped —
    // which is exactly why it fails to reveal the incident. See docs/incident.md.
    const filters = buildSavedSearchPatch({
      query: 'laptops', category: 'Electronics', dateFrom: '2026-06-01', dateTo: '2026-06-30', priceMax: 500,
    });
    const r = await fetch(`${base}/api/saved-searches/cheap-laptops`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ filters }),
    });
    const s = await r.json();
    assert.equal(s.filters.dateTo, '2026-06-30');
  }));

  console.log(`\n${pass} passing, ${fail} failing\n`);
  process.exit(fail === 0 ? 0 : 1);
})();
