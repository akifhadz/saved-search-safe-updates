"""In-memory saved-search store. Shipped version — defects intact."""
import copy

_INITIAL = {
    "id": "cheap-laptops", "name": "Cheap laptops", "version": 1,
    "filters": {"query": "laptops", "category": "Electronics",
                "dateFrom": "2026-06-01", "dateTo": "2026-06-15", "priceMax": 500},
}

class SavedSearchStore:
    def __init__(self):
        self._search = copy.deepcopy(_INITIAL)

    def get(self, id):
        return copy.deepcopy(self._search) if id == self._search["id"] else None

    def patch(self, id, patch):
        if id != self._search["id"]:
            return None
        filters = dict(self._search["filters"])
        for k, v in patch.items():          # no validation, no version check
            if v is None:
                filters.pop(k, None)
            else:
                filters[k] = v
        self._search = {**self._search, "filters": filters,
                        "version": self._search["version"] + 1}
        return copy.deepcopy(self._search)
