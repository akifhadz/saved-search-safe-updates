// Client serializer used by the React app. Shipped version - over-sends keys.
export const FILTER_KEYS = ["query", "category", "dateFrom", "dateTo", "priceMax"];
export function buildSavedSearchPatch(form) {
  const patch = {};
  for (const key of FILTER_KEYS) patch[key] = form[key] ?? null; // untouched -> null -> delete
  return patch;
}
