'use strict';
/**
 * In-memory saved-search store. A saved search has an id, a name, a set of
 * filters, and a version that increments on every successful write.
 *
 * This is the shipped implementation. It has defects. Read docs/incident.md and
 * docs/api-contract.md before changing anything.
 */

function initial() {
  return {
    id: 'cheap-laptops',
    name: 'Cheap laptops',
    version: 1,
    filters: {
      query: 'laptops',
      category: 'Electronics',
      dateFrom: '2026-06-01',
      dateTo: '2026-06-15',
      priceMax: 500,
    },
  };
}

function createSavedSearchStore() {
  let search = structuredClone(initial());

  return {
    get(id) {
      return id === search.id ? structuredClone(search) : null;
    },

    /**
     * Apply a patch. The patch is an object of filter keys to values.
     *
     * As shipped, this merges the patch over the existing filters and treats a
     * null value as "delete this filter". It does not look at versions, and it
     * does not validate the incoming keys or values.
     */
    patch(id, patch) {
      if (id !== search.id) return null;

      const filters = { ...search.filters };
      for (const [key, value] of Object.entries(patch)) {
        if (value === null) delete filters[key];
        else filters[key] = value;
      }

      search = { ...search, filters, version: search.version + 1 };
      return structuredClone(search);
    },

    _reset() { search = structuredClone(initial()); },
  };
}

module.exports = { createSavedSearchStore };
