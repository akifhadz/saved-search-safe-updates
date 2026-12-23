'use strict';
/**
 * Turn the edit form into the request body sent to PATCH /api/saved-searches/:id.
 *
 * This is the shipped client serializer. It walks every known filter key and
 * sends its current form value, using null when the field is empty.
 *
 * Read docs/api-contract.md carefully before deciding whether this is right.
 */

const FILTER_KEYS = ['query', 'category', 'dateFrom', 'dateTo', 'priceMax'];

function buildSavedSearchPatch(form) {
  const patch = {};
  for (const key of FILTER_KEYS) {
    patch[key] = form[key] ?? null;
  }
  return patch;
}

module.exports = { buildSavedSearchPatch, FILTER_KEYS };
