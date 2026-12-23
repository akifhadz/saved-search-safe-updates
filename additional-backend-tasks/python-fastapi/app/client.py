"""Client serializer used by the React app's data layer (mirrors the JS one).
   Shipped version — over-sends every key, nulling untouched fields."""
FILTER_KEYS = ["query", "category", "dateFrom", "dateTo", "priceMax"]

def build_saved_search_patch(form: dict) -> dict:
    return {k: form.get(k) for k in FILTER_KEYS}   # untouched -> None -> delete
