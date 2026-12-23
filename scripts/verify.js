#!/usr/bin/env node
'use strict';
/**
 * scripts/verify.js — the acceptance gate. DO NOT EDIT.
 *
 * Spins up the real API on an ephemeral port and drives it exactly as the React
 * client does — across the client/API boundary, not through mocks. Each
 * criterion is binary so a human screener and an automated reviewer agree.
 *
 * Usage: npm run verify   (Node 18+, uses global fetch)
 */

const path = require('path');
const fs = require('fs');
const { createApp } = require('../src/app');
const { buildSavedSearchPatch } = require('../src/client/buildSavedSearchPatch');

const ID = 'cheap-laptops';

function withApp(run) {
  const app = createApp();
  return new Promise((resolve) => app.listen(0, '127.0.0.1', resolve)).then(async () => {
    const { port } = app.address();
    const base = `http://127.0.0.1:${port}`;
    try { return await run(base); }
    finally { await new Promise((r) => app.close(r)); }
  });
}

async function get(base) {
  const r = await fetch(`${base}/api/saved-searches/${ID}`);
  return { status: r.status, body: await r.json() };
}
async function patch(base, body) {
  const r = await fetch(`${base}/api/saved-searches/${ID}`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  let parsed; try { parsed = await r.json(); } catch { parsed = null; }
  return { status: r.status, body: parsed };
}

// ---------------------------------------------------------------------------
// B1 — editing one filter (via the CLIENT serializer) preserves the others
// ---------------------------------------------------------------------------
async function checkB1() {
  return withApp(async (base) => {
    const before = (await get(base)).body;
    const filters = buildSavedSearchPatch({ dateTo: '2026-06-20' }); // user changed only dateTo
    await patch(base, { expectedVersion: before.version, filters });
    const after = (await get(base)).body;
    const f = after.filters || {};
    const problems = [];
    if (f.dateTo !== '2026-06-20') problems.push('the edit did not apply');
    for (const k of ['query', 'category', 'dateFrom', 'priceMax']) {
      if (!(k in f)) problems.push(`untouched "${k}" was removed`);
    }
    return { pass: problems.length === 0, detail: problems.length ? problems.join('; ') : 'one-field edit preserved the other four filters' };
  });
}

// ---------------------------------------------------------------------------
// B2 — explicit clear removes only that filter; an empty patch changes nothing
// ---------------------------------------------------------------------------
async function checkB2() {
  return withApp(async (base) => {
    const v = (await get(base)).body.version;
    // user clears the price cap via the CLIENT serializer (edits = {priceMax:null})
    const filters = buildSavedSearchPatch({ priceMax: null });
    await patch(base, { expectedVersion: v, filters });
    const f = (await get(base)).body.filters || {};
    const problems = [];
    if ('priceMax' in f) problems.push('clearing priceMax did not remove it');
    for (const k of ['query', 'category', 'dateFrom', 'dateTo']) if (!(k in f)) problems.push(`clearing priceMax also removed "${k}"`);
    return { pass: problems.length === 0, detail: problems.length ? problems.join('; ') : 'clearing priceMax removed only priceMax' };
  });
}

// ---------------------------------------------------------------------------
// B3 — optimistic concurrency: a stale-version edit is rejected, not applied
// ---------------------------------------------------------------------------
async function checkB3() {
  return withApp(async (base) => {
    const v = (await get(base)).body.version;           // both editors read the same version
    const [a, b] = await Promise.all([
      patch(base, { expectedVersion: v, filters: { category: 'Books' } }),
      patch(base, { expectedVersion: v, filters: { category: 'Toys' } }),
    ]);
    const codes = [a.status, b.status].sort();
    const oneWon = codes[0] === 200 && codes[1] === 409;
    const after = (await get(base)).body;
    // the surviving value must be from the accepted write, and version advanced once
    const problems = [];
    if (!oneWon) problems.push(`expected one 200 and one 409, got ${a.status} and ${b.status} (lost update: last write silently wins)`);
    if (after.version !== v + 1) problems.push(`version went ${v} -> ${after.version}, expected exactly one increment`);
    return { pass: problems.length === 0, detail: problems.length ? problems.join('; ') : 'concurrent edits: one accepted (200), one rejected (409), single version bump' };
  });
}

const CHECKS = [
  ['B1  one-field edit preserves untouched filters', checkB1],
  ['B2  explicit clear removes only that filter', checkB2],
  ['B3  concurrent edits do not lose an update (409)', checkB3],
];

function pad(s, n) { return (s + ' '.repeat(n)).slice(0, n); }

(async () => {
  console.log('\nACCEPTANCE CRITERIA (drives the real client/API boundary)\n');
  let passing = 0;
  for (const [label, fn] of CHECKS) {
    let r; try { r = await fn(); } catch (e) { r = { pass: false, detail: 'threw: ' + e.message }; }
    if (r.pass) passing += 1;
    console.log('  ', r.pass ? 'PASS' : 'FAIL', ' ', pad(label, 48), r.detail);
  }
  console.log(`\nRESULT: ${passing} / ${CHECKS.length} criteria passing`,
    passing === CHECKS.length ? '- all clear\n' : '- the update contract is not safe\n');
  process.exit(passing === CHECKS.length ? 0 : 1);
})();
