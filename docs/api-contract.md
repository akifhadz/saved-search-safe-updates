# Saved-search update contract

`PATCH /api/saved-searches/:id`

Request body:

```json
{ "expectedVersion": 3, "filters": { "dateTo": "2026-06-20" } }
```

Update semantics for `filters` — three distinct cases, all required:

| In the patch | Meaning |
|---|---|
| key present with a value | set that filter to the value |
| key present with `null` | **clear only that filter** |
| key **absent** | leave that filter unchanged |

So editing one filter must send only the keys the user actually changed.
Sending every known key on every edit — with `null` for the ones the user did
not touch — deletes filters the user never meant to remove.

Concurrency:

- `expectedVersion` is the `version` the client last read for this search.
- If it does not match the stored version, the server responds **409** and
  applies nothing. This prevents a second editor silently overwriting a first.
- On success the server increments `version` and returns the updated search.

Responses: `200` updated search · `400` invalid patch · `404` unknown id ·
`409` version conflict.
