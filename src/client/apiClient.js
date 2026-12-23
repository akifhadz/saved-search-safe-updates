'use strict';
/**
 * The client the React editor uses to talk to the API. This is the shipped
 * version. `saveEdit` reads nothing about versions and sends whatever
 * buildSavedSearchPatch produces.
 *
 * Read docs/api-contract.md before trusting the update semantics here.
 */

const { buildSavedSearchPatch } = require('./buildSavedSearchPatch');

async function getSavedSearch(baseUrl, id) {
  const res = await fetch(`${baseUrl}/api/saved-searches/${id}`);
  if (!res.ok) throw new Error(`get failed: ${res.status}`);
  return res.json();
}

/**
 * Persist an edit. `form` is the current state of the edit form.
 */
async function saveEdit(baseUrl, id, form) {
  const patch = buildSavedSearchPatch(form);
  const res = await fetch(`${baseUrl}/api/saved-searches/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return { status: res.status, body: await res.json() };
}

module.exports = { getSavedSearch, saveEdit };
