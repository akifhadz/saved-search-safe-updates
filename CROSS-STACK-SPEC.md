# Full-stack cross-stack specification

The Node starter is the candidate-facing reference for this task. The additional
backend folders are implementation references only; they are not separate
candidate tasks.

## The API (identical across stacks)
- `GET   /api/saved-searches/:id`   -> 200 the search, or 404
- `PATCH /api/saved-searches/:id`   body `{ expectedVersion, filters }` -> 200 / 400 / 404 / 409

## Update contract (identical across stacks)
- filter key present with a value  -> set it
- filter key present with null      -> clear only that filter
- filter key absent                 -> leave unchanged
- `expectedVersion` mismatch        -> 409, apply nothing (optimistic concurrency)

## Acceptance criteria

- B1: one-field edit preserves untouched filters.
- B2: explicit clear removes only that filter.
- B3: concurrent edits do not lose an update; a stale version returns 409.

`test/regression.test.js` remains a required cross-boundary delivery item, but
it is reviewed separately from the three automated acceptance criteria.
